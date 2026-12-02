/** Structural checks: mistakes found without voltages. */
import type { Breadboard, Polarity } from '../board/breadboard';
import type { IoBoard } from '../board/ioboard';
import { inUse } from '../circuit/inUse';
import { partRefIn } from '../circuit/labels';
import { chipBlocks, getType, pinKind, type ChipInfo, type Part } from '../components/catalog';
import { netState, RAIL_NODE, type PinThing, type Thing } from './nets';

export interface PinRef {
  partId: string;
  pin: string;
}

export type Source = PinThing | { kind: 'io'; signal: string; dir: 'out' };

export type StructuralCheck =
  | { code: 'short-circuit' }
  /** + on the chip's ground pin and ground on its power pin. */
  | { code: 'chip-power-reversed'; partId: string; chip: string; number: string; vcc: string; gnd: string }
  /** The power pin is not on the + line, or the ground pin not on the − line (or both). */
  | { code: 'chip-power-missing'; partId: string; chip: string; number: string; missing: 'vcc' | 'gnd' | 'both'; vcc: string; gnd: string }
  | { code: 'output-to-rail'; source: Source; polarity: Polarity }
  /** Two outputs on one net (not two tri-state outputs, which may share a bus). */
  | { code: 'outputs-joined'; a: Source; b: Source }
  | { code: 'io-switches-joined'; a: string; b: string }
  /** A chip input whose net holds nothing but such inputs; `alone` when it holds nothing at all. */
  | { code: 'input-floating'; target: PinThing; alone: boolean };

export interface Found<W> {
  warning: W;
  parts: string[];
  pins: PinRef[];
}

const chipsOf = (parts: readonly Part[]) => parts.filter((p) => getType(p.type).chip);

export function structuralChecks(board: Breadboard, parts: readonly Part[], io?: IoBoard): Found<StructuralCheck>[] {
  const net = netState(board, parts, io);
  const out: Found<StructuralCheck>[] = [];
  const nodeOf = (part: Part, pin: string) => board.nodeOfHole(part.pins[pin]);
  const sameNet = (a: string | undefined, b: string | undefined) => !!a && !!b && net.find(a) === net.find(b);
  const onRail = (node: string | undefined, polarity: Polarity) => sameNet(node, RAIL_NODE[polarity]);
  const pinThing = (part: Part, pin: string) => net.byKey.get(`${part.id}:${pin}`)?.thing as PinThing;
  const wiresOn = (node: string) => parts.filter((w) => w.type === 'wire' && sameNet(board.nodeOfHole(w.pins.end1), node)).map((w) => w.id);

  // A short: + and ground joined by wires.
  const shorted = sameNet(RAIL_NODE['+'], RAIL_NODE['-']);
  if (shorted) {
    const onNet = wiresOn(RAIL_NODE['+']);
    const needed = onNet.filter((id) => {
      const without = netState(board, parts, io, id);
      return without.find(RAIL_NODE['+']) !== without.find(RAIL_NODE['-']);
    });
    out.push({ warning: { code: 'short-circuit' }, parts: needed.length ? needed : onNet, pins: [] });
  }

  const used = inUse(board, parts, io);

  for (const chip of chipsOf(parts)) {
    const def = getType(chip.type);
    const info = def.chip as ChipInfo;
    if (!used.part(chip)) continue;
    if (shorted) continue;
    const label = `U${partRefIn(chip, parts).n}`;
    const { vcc, gnd } = info.power;
    const v = nodeOf(chip, vcc);
    const g = nodeOf(chip, gnd);
    if (onRail(v, '-') && onRail(g, '+')) {
      out.push({ warning: { code: 'chip-power-reversed', partId: chip.id, chip: label, number: info.number, vcc, gnd }, parts: [chip.id], pins: [{ partId: chip.id, pin: vcc }, { partId: chip.id, pin: gnd }] });
      continue;
    }
    const noV = !onRail(v, '+');
    const noG = !onRail(g, '-');
    if (noV || noG) {
      const missing = noV && noG ? 'both' : noV ? 'vcc' : 'gnd';
      const pins = [...(noV ? [{ partId: chip.id, pin: vcc }] : []), ...(noG ? [{ partId: chip.id, pin: gnd }] : [])];
      out.push({ warning: { code: 'chip-power-missing', partId: chip.id, chip: label, number: info.number, missing, vcc, gnd }, parts: [chip.id], pins });
    }
  }

  const sources: { source: Source; node: string; tristate: boolean; pin?: PinRef }[] = [];
  for (const s of io?.signals ?? []) if (s.kind === 'out') sources.push({ source: { kind: 'io', signal: s.name, dir: 'out' }, node: s.node, tristate: false });
  for (const chip of chipsOf(parts)) {
    for (const block of chipBlocks(getType(chip.type).chip as ChipInfo)) {
      for (const pin of block.outputs) {
        const node = nodeOf(chip, pin);
        if (node) sources.push({ source: pinThing(chip, pin), node, tristate: !!block.tristate, pin: { partId: chip.id, pin } });
      }
    }
  }

  // Outputs on a power line.
  for (const s of sources) {
    const role = s.source.kind === 'pin' ? getType(s.source.type).pinRoles[s.source.pin] : null;
    if (role && pinKind(role) !== 'output') continue;
    for (const polarity of ['+', '-'] as Polarity[]) {
      if (onRail(s.node, polarity)) out.push({ warning: { code: 'output-to-rail', source: s.source, polarity }, parts: [], pins: s.pin ? [s.pin] : [] });
    }
  }

  for (let i = 0; i < sources.length; i++) {
    for (let j = i + 1; j < sources.length; j++) {
      const [a, b] = [sources[i], sources[j]];
      if (!sameNet(a.node, b.node)) continue;
      if (a.source.kind === 'io' && b.source.kind === 'io') {
        out.push({ warning: { code: 'io-switches-joined', a: a.source.signal, b: b.source.signal }, parts: wiresOn(a.node), pins: [] });
      } else if (!(a.tristate && b.tristate)) {
        out.push({ warning: { code: 'outputs-joined', a: a.source, b: b.source }, parts: [], pins: [a.pin, b.pin].filter((p): p is PinRef => !!p) });
      }
    }
  }

  // Floating inputs.
  for (const chip of chipsOf(parts)) {
    const def = getType(chip.type);
    const info = def.chip as ChipInfo;
    if (!used.part(chip)) continue;
    const reported = new Set<string>();
    for (const block of chipBlocks(info)) {
      if (!block.outputs.some((pin) => used.pin(chip, pin))) continue;
      for (const pin of block.inputs) {
        if (reported.has(pin) || def.pinRoles[pin]?.role === 'data') continue;
        const others = net.on(nodeOf(chip, pin)).filter((p) => !(p.partId === chip.id && p.thing.kind === 'pin' && p.thing.pin === pin));
        const onlyInputs = others.every((p) => isChipInput(p.thing));
        if (!onlyInputs) continue;
        reported.add(pin);
        out.push({ warning: { code: 'input-floating', target: pinThing(chip, pin), alone: others.length === 0 }, parts: [], pins: [{ partId: chip.id, pin }] });
      }
    }
  }
  return out;
}

function isChipInput(t: Thing): boolean {
  if (t.kind !== 'pin' || !getType(t.type).chip) return false;
  const k = pinKind(getType(t.type).pinRoles[t.pin]);
  return k === 'input' || k === 'control';
}
