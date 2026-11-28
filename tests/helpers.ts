/** Shared helpers and fixtures for the tests. */
import { createBreadboard } from '../src/board/breadboard';
import { attachIoBoard, type IoBoard, type IoSetup } from '../src/board/ioboard';
import { createCircuit, type Circuit } from '../src/circuit/circuit';
import { getType, pinsFromClicks, type ComponentType, type Part, type PartProps, type PlacementProblem } from '../src/components/catalog';
import { placementMsg, render, storageMsg, type Text } from '../src/i18n';
import type { StorageProblem } from '../src/storage/format';
import type { SimWarning } from '../src/sim/engine';
import { simulateBench, type BenchResult, type BenchWarning } from '../src/sim/bench';
import type { LedState, SimResult } from '../src/sim/engine';

export function freshCircuit(): Circuit {
  return createCircuit(createBreadboard());
}

/** Simulate the whole bench (chips included). */
export function simulate(c: Circuit, powerOn = true, overrides?: Record<string, PartProps>): BenchResult {
  return simulateBench(c, { powerOn, overrides });
}

export function ledState(result: SimResult, id: string): LedState['state'] | undefined {
  return (result.element(id) as LedState | undefined)?.state;
}

/** A breadboard with the I/O board attached, as in the app (2 cables unless asked). */
export function ioBench(setup: IoSetup = 'two-cables'): { c: Circuit; io: IoBoard } {
  const board = createBreadboard();
  return { c: createCircuit(board), io: attachIoBoard(board, setup) };
}

export const addWire = (c: Circuit, end1: string, end2: string) => c.addPart('wire', { end1, end2 });

/** Place a push-button switch: common pin, then pin 1 (pressed), then pin 0 (released). */
export const addSwitch = (c: Circuit, com: string, one: string, zero: string) => c.addPart('microswitch', { COM: com, '1': one, '0': zero });

/** Place a relay by its coil hole (row E or F), as a click would. */
export function addRelay(c: Circuit, coilHole: string) {
  const r = pinsFromClicks('relay', [coilHole], c.breadboard);
  if (r.status !== 'ok') throw new Error(`bad relay position ${coilHole}`);
  return c.addPart('relay', r.pins);
}

/**
 * The one fixture circuit that may look like a textbook first circuit: a
 * resistor from the + line below module 2 down to module 3, column 12, and a
 * red LED from that column to the − line below module 3. Parts: resistor, LED.
 */
export const LED_FIXTURE = { resistor: { lead1: 'R2.+10', lead2: 'M3.C12' }, led: { anode: 'M3.D12', cathode: 'R3.-15' } };
export function ledWithResistor(c: Circuit = freshCircuit()): Circuit {
  c.addPart('resistor', LED_FIXTURE.resistor);
  c.addPart('led', LED_FIXTURE.led);
  return c;
}

/** Another free hole in the same group of five as `hole`. */
export function freeHoleBeside(c: Circuit, hole: string): string {
  const node = c.breadboard.nodeOfHole(hole) as string;
  // Farthest from the channel first, so a wide chip's body is never in the way.
  const ids = [...(c.breadboard.getNode(node)?.holeIds ?? [])];
  const h0 = c.breadboard.getHole(hole);
  if (h0?.kind === 'terminal' && h0.half === 'bottom') ids.reverse();
  const free = ids.find((h) => h !== hole && c.occupantOf(h) === null);
  if (!free) throw new Error(`no free hole beside ${hole}`);
  return free;
}

/** A free hole on a power strip line: '+' or '-'. */
export function freeRailHole(c: Circuit, polarity: '+' | '-', strip = 3): string {
  for (const [id, h] of c.breadboard.holes) {
    if (h.kind === 'rail' && h.module === strip && h.polarity === polarity && c.occupantOf(id) === null) return id;
  }
  throw new Error(`no free hole on strip ${strip} ${polarity}`);
}

/** Tie a hole's group to + (1) or ground (0) with a wire. Returns the wire. */
export const tie = (c: Circuit, hole: string, level: 0 | 1): Part => addWire(c, freeHoleBeside(c, hole), freeRailHole(c, level ? '+' : '-'));

/** Join two holes' groups with a wire, using free holes beside them. */
export const join = (c: Circuit, a: string, b: string): Part => addWire(c, freeHoleBeside(c, a), freeHoleBeside(c, b));

/**
 * A chip placed by clicking `at`, the hole for its upper-left (highest-numbered)
 * pin, in module 3 by default; its power pins wired to + and ground. `hole(pin)` is where a pin sits.
 */
export function poweredChip(type: ComponentType, at = 'M3.E20', c: Circuit = freshCircuit()) {
  const r = pinsFromClicks(type, [at], c.breadboard);
  if (r.status !== 'ok') throw new Error(`cannot place ${type} at ${at}`);
  const chip = c.addPart(type, r.pins);
  const info = getType(type).chip;
  if (!info) throw new Error(`${type} is not a chip`);
  tie(c, r.pins[info.power.vcc], 1);
  tie(c, r.pins[info.power.gnd], 0);
  return { c, chip, hole: (pin: string | number) => r.pins[String(pin)] };
}

/**
 * Run one moment after another: each call simulates with the power on,
 * starting from what the chips held at the end of the previous call.
 */
export function stepper(c: Circuit, random: () => number = () => 0.25) {
  let last: BenchResult | null = null;
  return (): BenchResult => {
    last = simulateBench(c, { powerOn: true, random, initialLogic: last?.logic, initialMemory: last?.memory });
    return last;
  };
}

/** Messages, problems and warnings as English text, as a test reads them. */
export const say = (text?: Text): string | undefined => (text === undefined ? undefined : render(text, 'en'));
export const problemText = (p?: PlacementProblem): string | undefined => (p ? render(placementMsg(p), 'en') : undefined);
export const storageText = (p?: StorageProblem): string | undefined => (p ? render(storageMsg(p), 'en') : undefined);
export const warnText = (w?: SimWarning | BenchWarning): string | undefined => (w ? render({ key: `warning.${w.code}`, params: w }, 'en') : undefined);
/** An outcome with its message as English text, to compare whole objects. */
export const shown = <T extends { message?: Text }>(o: T) => ({ ...o, message: say(o.message) });
