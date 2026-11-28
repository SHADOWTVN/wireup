/**
 * The bench: the circuit simulated with its chips, repeating solve -> read inputs -> drive outputs
 * until nothing changes (or reporting that it never settles). "Example value" marks typical choices.
 */
import { ALL_ZERO, display, IO_BOARD_ID, ioOutputLevel, ioSignalInfo, type IoBoard, type SwitchValues } from '../board/ioboard';
import type { Circuit, NetlistOptions } from '../circuit/circuit';
import { chipBlocks, getType, type BlockMemory, type ChipBlock, type ChipInfo, type Level, type OutputDrive, type Part, type RelayInfo } from '../components/catalog';
import { solve, type SimResult, type SimWarning } from './engine';
import type { Netlist, ResistorElement } from './netlist';

/** Example values: logic thresholds; real values depend on the chip family. */
export const LOGIC = {
  /** Below this an input reads 0. */
  lowBelowV: 1.5,
  /** Above this an input reads 1. In between: undefined. */
  highAboveV: 3.5,
  /** A chip works only if its + pin is this much above its ground pin. */
  poweredAboveV: 4.0,
  /** More current than this through an output: overloaded. */
  outputOverloadA: 0.025,
};

const MAX_CYCLES = 40;
/** After this many rounds without settling, outputs change one at a time. */
const SEQUENTIAL_AFTER = 6;

export type ChipPower = 'ok' | 'none' | 'reversed';

export interface ChipState {
  power: ChipPower;
  /** Level read on each input pin. */
  inputs: Record<string, Level>;
  /** What each output pin drives. */
  outputs: Record<string, OutputDrive>;
  /** Output pins turned off on purpose (a tri-state output, disabled): they drive nothing, and that is fine. */
  released: Record<string, true>;
}

/** What each chip's storage blocks hold (latches, flip-flops, memory words), by chip id and block. */
export type ChipMemories = Record<string, (BlockMemory | undefined)[]>;

/** Who drives an output: an I/O board signal, or a chip's output pin. */
export type Driver = { kind: 'io'; signal: string } | { kind: 'chip'; chip: string; pin: string; partId: string };

/** Bench warnings as codes plus values; the UI turns them into words. */
export type BenchWarning =
  | { code: 'logic-unstable' }
  /** A relay coil fed from an I/O board signal (`signal`), or with too little current. */
  | { code: 'relay-weak-drive'; partId: string; signal?: string; mA: number; needMA: number }
  | { code: 'chip-power-reversed'; partId: string; chip: string; number: string; vcc: string; gnd: string }
  | { code: 'chip-no-power'; partId: string; chip: string; number: string; vcc: string; gnd: string }
  | { code: 'chip-input-undefined'; partId: string; chip: string; number: string; pin: string }
  | { code: 'output-overloaded'; partId: string; mA: number; driver: Driver }
  /** Two outputs on one net, both driving, at different levels (`more` is set by src/explain/warnings.ts). */
  | { code: 'outputs-fighting'; a: Driver; b: Driver; more: number }
  /** The same, both at the same level for now. */
  | { code: 'outputs-agree'; a: Driver; b: Driver; more: number }
  | { code: 'io-input-undefined'; target: 'led' | 'segment' | 'hex'; name: string }
  /** A control pin at 1 keeps the chip's outputs off: output enable (OE′, G′) or chip select (CE′). */
  | { code: 'outputs-off'; partId: string; chip: string; number: string; pin: string; name: string; fn: 'output-enable' | 'chip-select' }
  /** 74HC4511: LT′ at 0 lights every segment; BL′ at 0 blanks the display. */
  | { code: 'display-test'; partId: string; chip: string; pin: string }
  | { code: 'display-blank'; partId: string; chip: string; pin: string };

export type BenchWarningCode = BenchWarning['code'];

/** Every warning code the simulator can give (engine and bench). */
export const WARNING_CODES = [
  'short-circuit',
  'led-overloaded',
  'supply-overcurrent',
  'not-converged',
  'logic-unstable',
  'relay-weak-drive',
  'chip-power-reversed',
  'chip-no-power',
  'chip-input-undefined',
  'output-overloaded',
  'outputs-fighting',
  'outputs-agree',
  'io-input-undefined',
  'outputs-off',
  'display-test',
  'display-blank',
] as const satisfies readonly (SimWarning | BenchWarning)['code'][];

/** What the I/O board shows: each LED and segment is on, off, or neither ('undefined'). */
export interface IoReading {
  powered: boolean;
  switches: SwitchValues;
  leds: Record<string, 'on' | 'off' | 'undefined'>;
  segments: Record<string, 'on' | 'off' | 'undefined'>;
  /** The hex display's 16 inputs, by bit number ("0" least significant); empty with 2 cables. */
  hex: Record<string, 'on' | 'off' | 'undefined'>;
}

export interface BenchOptions extends Omit<NetlistOptions, 'logicOutputs' | 'extraElements' | 'relayStates'> {
  /** The I/O board, if it is attached to this breadboard. */
  io?: IoBoard;
  ioValues?: SwitchValues;
  /** Relay positions from the clock (sim/timing.ts); absent: every relay starts released and settles instantly. */
  fixedRelays?: Record<string, boolean>;
  /** Temporary connections, e.g. a wire touched to a pin for a moment. */
  extraElements?: NetlistOptions['extraElements'];
  /** Chip outputs from the moment before, kept unless inputs change them (so gate loops remember); absent: power-up. */
  initialLogic?: Record<string, Record<string, OutputDrive>>;
  /** What storage blocks held at the end of the moment before; absent for a chip: just powered up, random contents. */
  initialMemory?: ChipMemories;
  /** Random numbers in [0, 1) for breaking ties and power-up contents (tests pass a fixed one). */
  random?: () => number;
}

export interface RelayState {
  /** True while the coil holds the armature in (switches in their "active" position). */
  energized: boolean;
  coilCurrentA: number;
}

export interface BenchResult extends SimResult {
  /** Engine warnings and bench warnings together. */
  allWarnings: (SimWarning | BenchWarning)[];
  chips: Record<string, ChipState>;
  /** False if the chips and relays never settled. */
  settled: boolean;
  relays: Record<string, RelayState>;
  /** Null when there is no I/O board. */
  io: IoReading | null;
  /** Every chip's outputs at the end: pass them back as initialLogic next time. */
  logic: Record<string, Record<string, OutputDrive>>;
  /** What every storage block holds at the end: pass it back as initialMemory next time. */
  memory: ChipMemories;
}

export function levelOf(v: number | null): Level {
  if (v === null) return 'X';
  if (v < LOGIC.lowBelowV) return 0;
  if (v > LOGIC.highAboveV) return 1;
  return 'X';
}

const chipParts = (circuit: Circuit) => circuit.getParts().filter((p) => getType(p.type).chip);
const chipLabel = (circuit: Circuit, part: Part) => `U${chipParts(circuit).findIndex((p) => p.id === part.id) + 1}`;

const asLevel = (d: OutputDrive | undefined): Level => (d === '0' ? 0 : d === '1' ? 1 : 'X');

function chipPower(circuit: Circuit, part: Part, info: ChipInfo, result: SimResult): ChipPower {
  const v = (pin: string) => result.voltageOf(circuit.breadboard.nodeOfHole(part.pins[pin]) as string);
  const vcc = v(info.power.vcc);
  const gnd = v(info.power.gnd);
  if (vcc !== null && gnd !== null) {
    if (vcc - gnd > LOGIC.poweredAboveV) return 'ok';
    if (gnd - vcc > LOGIC.poweredAboveV) return 'reversed';
  }
  return 'none';
}

function evaluateChip(circuit: Circuit, part: Part, info: ChipInfo, result: SimResult, before: Record<string, OutputDrive>, memory: (BlockMemory | undefined)[]): ChipState {
  const v = (pin: string) => result.voltageOf(circuit.breadboard.nodeOfHole(part.pins[pin]) as string);
  const power = chipPower(circuit, part, info, result);
  const inputs: Record<string, Level> = {};
  const outputs: Record<string, OutputDrive> = {};
  const released: Record<string, true> = {};
  chipBlocks(info).forEach((block, b) => {
    const ins = block.inputs.map((pin) => (inputs[pin] = levelOf(v(pin))));
    const outs = block.evaluate(ins, block.outputs.map((pin) => asLevel(before[pin])), memory[b]);
    block.outputs.forEach((pin, i) => {
      outputs[pin] = power === 'ok' && (outs[i] === 0 || outs[i] === 1) ? (String(outs[i]) as OutputDrive) : 'Z';
      if (power === 'ok' && outs[i] === 'Z') released[pin] = true;
    });
  });
  return { power, inputs, outputs, released };
}

/** The inputs a block reads right now (a memory chip ignores its data pins unless writing). */
function listenedInputs(block: ChipBlock, st: ChipState): string[] {
  const care = block.listening?.(block.inputs.map((pin) => st.inputs[pin]));
  return care ? block.inputs.filter((_, i) => care[i]) : block.inputs;
}

/**
 * A powered chip's output that drives nothing only because one of its inputs
 * is undefined, where that input is driven by some gate's output (so it is
 * waiting on a loop, not left unconnected). Null if there is none. Outputs
 * turned off on purpose (tri-state) are not stuck.
 */
function findStuckGate(
  circuit: Circuit,
  chips: Part[],
  states: Record<string, ChipState>,
  outputNodes: Set<string>,
  result: SimResult,
): { chipId: string; pin: string } | null {
  // "Driven by a gate" means electrically connected to a gate output, through wires too.
  const drivenByGate = (node: string) => [...outputNodes].some((n) => n === node || result.sameGroup(n, node));
  for (const c of chips) {
    const st = states[c.id];
    if (!st || st.power !== 'ok') continue;
    for (const block of chipBlocks(getType(c.type).chip as ChipInfo)) {
      const waiting = listenedInputs(block, st).some((pin) => st.inputs[pin] === 'X' && drivenByGate(circuit.breadboard.nodeOfHole(c.pins[pin]) as string));
      if (!waiting) continue;
      const pin = block.outputs.find((p) => st.outputs[p] === 'Z' && !st.released[p]);
      if (pin) return { chipId: c.id, pin };
    }
  }
  return null;
}

/** How many part pins sit in each electrical node of the breadboard. */
function pinsPerNode(circuit: Circuit): Map<string, number> {
  const count = new Map<string, number>();
  for (const part of circuit.getParts()) {
    for (const hole of Object.values(part.pins)) {
      const node = circuit.breadboard.nodeOfHole(hole) as string;
      count.set(node, (count.get(node) ?? 0) + 1);
    }
  }
  return count;
}

export function simulateBench(circuit: Circuit, benchOptions: BenchOptions): BenchResult {
  const { io, ioValues = ALL_ZERO, fixedRelays, extraElements = [], initialLogic = {}, initialMemory = {}, random = Math.random, ...netOptions } = benchOptions;
  const options: Omit<NetlistOptions, 'logicOutputs' | 'relayStates'> = { ...netOptions, extraElements: [...(io ? io.elements(ioValues) : []), ...extraElements] };
  const chips = chipParts(circuit);
  const relayParts = circuit.getParts().filter((p) => getType(p.type).relay);
  const logicOutputs: Record<string, Record<string, OutputDrive>> = {};
  for (const c of chips) logicOutputs[c.id] = { ...(initialLogic[c.id] ?? {}) };
  // What each chip drove at the moment before, for chips with memory (the 4511 latch).
  const before: Record<string, Record<string, OutputDrive>> = {};
  for (const c of chips) before[c.id] = { ...(initialLogic[c.id] ?? {}) };
  // Storage from the moment before, fixed while this moment settles; none yet: just powered up, random contents.
  const memoryBefore: ChipMemories = {};
  for (const c of chips) {
    memoryBefore[c.id] = chipBlocks(getType(c.type).chip as ChipInfo).map((block, b) => (block.power ? initialMemory[c.id]?.[b] ?? block.power(random) : undefined));
  }
  // Nodes that some chip output pin sits in: an input there is driven by a gate.
  const outputNodes = new Set<string>();
  for (const c of chips) {
    for (const pin of chipBlocks(getType(c.type).chip as ChipInfo).flatMap((b) => b.outputs)) outputNodes.add(circuit.breadboard.nodeOfHole(c.pins[pin]) as string);
  }
  let tieBreaks = 0;
  const relayStates: Record<string, boolean> = {};
  for (const r of relayParts) relayStates[r.id] = fixedRelays ? !!fixedRelays[r.id] : false;

  const build = () => circuit.toNetlist({ ...options, logicOutputs, relayStates });
  let netlist: Netlist = build();
  let result = solve(netlist);
  let states: Record<string, ChipState> = {};
  const coilCurrent = (id: string) => Math.abs((result.element(`${id}:coil`) as { currentA: number } | undefined)?.currentA ?? 0);
  let settled = chips.length === 0 && (relayParts.length === 0 || !!fixedRelays);
  for (let cycle = 0; cycle < MAX_CYCLES && !settled; cycle++) {
    states = {};
    let changed = false;
    for (const r of fixedRelays ? [] : relayParts) {
      const info = getType(r.type).relay as RelayInfo;
      const i = coilCurrent(r.id);
      const next = i >= info.operateA ? true : i <= info.releaseA ? false : relayStates[r.id];
      if (next !== relayStates[r.id]) {
        relayStates[r.id] = next;
        changed = true;
      }
    }
    const drivenByGate = (node: string) => [...outputNodes].some((n) => n === node || result.sameGroup(n, node));
    const changes: [string, string, OutputDrive][] = [];
    for (const c of chips) {
      const info = getType(c.type).chip as ChipInfo;
      const st = evaluateChip(circuit, c, info, result, before[c.id], memoryBefore[c.id]);
      states[c.id] = st;
      if (st.power === 'ok') {
        // An input still being decided by another gate is "in transition", not
        // unconnected: the output holds its last value meanwhile, as real gates do.
        for (const block of chipBlocks(info)) {
          if (!listenedInputs(block, st).some((pin) => st.inputs[pin] === 'X' && drivenByGate(circuit.breadboard.nodeOfHole(c.pins[pin]) as string))) continue;
          for (const pin of block.outputs) {
            const last = logicOutputs[c.id][pin];
            if (st.outputs[pin] === 'Z' && !st.released[pin] && (last === '0' || last === '1')) st.outputs[pin] = last;
          }
        }
      }
      for (const [pin, drive] of Object.entries(st.outputs)) {
        if (logicOutputs[c.id][pin] !== drive) changes.push([c.id, pin, drive]);
      }
    }
    // Gates updating in lockstep can chase each other forever (two inverters in
    // a loop, both flipping at once at power-up). Real gates are never exactly
    // equally fast, and which one wins the race depends on tiny asymmetries.
    // So after a few rounds, one output changes at a time, picked
    // at random: a symmetric loop falls either way, and always settles.
    const pick = changes.length > 1 ? Math.min(changes.length - 1, Math.floor(random() * changes.length)) : 0;
    for (const [chipId, pin, drive] of cycle < SEQUENTIAL_AFTER ? changes : changes.slice(pick, pick + 1)) {
      logicOutputs[chipId][pin] = drive;
      changed = true;
    }
    if (!changed) {
      // A loop of gates with no outside input (two inverters feeding each other,
      // just powered up) cannot decide: each waits for the other. A real circuit
      // falls one way or the other; break the tie at random, one gate at a time.
      const stuck = tieBreaks < 20 ? findStuckGate(circuit, chips, states, outputNodes, result) : null;
      // (findStuckGate only finds outputs still undriven after the hold rule above.)
      if (stuck) {
        tieBreaks++;
        logicOutputs[stuck.chipId][stuck.pin] = random() < 0.5 ? '0' : '1';
        netlist = build();
        result = solve(netlist);
        continue;
      }
      settled = true;
    } else {
      netlist = build();
      result = solve(netlist);
    }
  }

  // What every storage block keeps for the next moment. A chip without power forgets.
  const memory: ChipMemories = {};
  for (const c of chips) {
    const st = states[c.id];
    const blocks = chipBlocks(getType(c.type).chip as ChipInfo);
    if (!blocks.some((b) => b.power)) continue;
    if (!st || st.power !== 'ok') continue;
    memory[c.id] = blocks.map((block, b) => {
      const held = memoryBefore[c.id][b];
      return block.remember && held ? block.remember(block.inputs.map((pin) => st.inputs[pin]), held) : held;
    });
  }

  const warnings: BenchWarning[] = [];
  if (!settled) {
    warnings.push({ code: 'logic-unstable' });
  }

  const relays: Record<string, RelayState> = {};
  for (const r of relayParts) {
    const info = getType(r.type).relay as RelayInfo;
    const i = coilCurrent(r.id);
    relays[r.id] = { energized: relayStates[r.id], coilCurrentA: i };
    // A coil wired to an I/O board switch signal: too weak, whatever its value.
    const coilNodes = [r.pins.coilE, r.pins.coilF].map((h) => circuit.breadboard.nodeOfHole(h) as string);
    const ioFeed = io?.signals.find((sg) => sg.kind === 'out' && coilNodes.some((n) => n === sg.node || result.sameGroup(n, sg.node)));
    if (ioFeed) {
      warnings.push({ code: 'relay-weak-drive', partId: r.id, signal: display(ioFeed.name), mA: Math.round(i * 1000), needMA: Math.round(info.operateA * 1000) });
    } else if (result.supply.status === 'on' && i > info.releaseA && i < info.operateA) {
      warnings.push({ code: 'relay-weak-drive', partId: r.id, mA: Math.round(i * 1000), needMA: Math.round(info.operateA * 1000) });
    }
  }

  if (result.supply.status === 'on') {
    const board = circuit.breadboard;
    const used = pinsPerNode(circuit);
    // A pin "is connected" if something besides itself sits in its group of five.
    // The I/O board's signals count as something sitting in their column.
    for (const s of io?.signals ?? []) used.set(s.node, (used.get(s.node) ?? 0) + 1);
    const connected = (hole: string) => (used.get(board.nodeOfHole(hole) as string) ?? 0) > 1;

    for (const c of chips) {
      const info = getType(c.type).chip as ChipInfo;
      const st = states[c.id];
      const chip = chipLabel(circuit, c);
      const number = info.number;
      if (!getType(c.type).pins.some((pin) => connected(c.pins[pin]))) continue; // nothing wired to it yet
      if (st.power === 'reversed') {
        warnings.push({ code: 'chip-power-reversed', partId: c.id, chip, number, vcc: info.power.vcc, gnd: info.power.gnd });
      } else if (st.power !== 'ok') {
        warnings.push({ code: 'chip-no-power', partId: c.id, chip, number, vcc: info.power.vcc, gnd: info.power.gnd });
      } else {
        // A pin shared by several blocks (a latch chip's load or enable) is reported once.
        const reported = new Set<string>();
        for (const block of chipBlocks(info)) {
          if (!block.outputs.some((pin) => connected(c.pins[pin]))) continue; // unused gate or block
          for (const pin of listenedInputs(block, st)) {
            if (st.inputs[pin] === 'X' && !reported.has(pin)) {
              reported.add(pin);
              warnings.push({ code: 'chip-input-undefined', partId: c.id, chip, number, pin });
            }
          }
        }
      }
    }

    const drivers = netlist.elements.filter((e): e is ResistorElement & { driver: NonNullable<ResistorElement['driver']> } => e.kind === 'resistor' && !!e.driver);
    for (const d of drivers) {
      const current = Math.abs((result.element(d.id) as { currentA: number } | undefined)?.currentA ?? 0);
      if (current > LOGIC.outputOverloadA) {
        const owner = circuit.getPart(d.driver.partId);
        const driver: Driver = d.driver.partId === IO_BOARD_ID ? { kind: 'io', signal: display(d.driver.pin) } : { kind: 'chip', chip: owner ? chipLabel(circuit, owner) : '?', pin: d.driver.pin, partId: d.driver.partId };
        warnings.push({ code: 'output-overloaded', partId: d.driver.partId, mA: Math.round(current * 1000), driver });
      }
    }

    // Two outputs on one net, both driving: at different levels they fight;
    // at the same level they only agree for now. One warning per pair; the
    // warnings list (src/explain/warnings.ts) counts the nets between the same
    // two parts together. Pairs of I/O board switches, and outputs that are not
    // driving, are the structural checks' job.
    const outs: { node: string; driver: Driver; owner: string; level: OutputDrive | null }[] = [];
    for (const s of io?.signals ?? []) {
      if (s.kind !== 'out') continue;
      const level: OutputDrive = ioOutputLevel(s.name, ioValues) ? '1' : '0';
      outs.push({ node: s.node, driver: { kind: 'io', signal: display(s.name) }, owner: IO_BOARD_ID, level });
    }
    for (const c of chips) {
      const st = states[c.id];
      for (const block of chipBlocks(getType(c.type).chip as ChipInfo)) {
        for (const pin of block.outputs) {
          if (!connected(c.pins[pin])) continue;
          const drive = st?.power === 'ok' ? st.outputs[pin] : 'Z';
          const label = chipLabel(circuit, c);
          outs.push({ node: board.nodeOfHole(c.pins[pin]) as string, driver: { kind: 'chip', chip: label, pin, partId: c.id }, owner: c.id, level: drive === 'Z' ? null : drive });
        }
      }
    }
    for (let i = 0; i < outs.length; i++) {
      for (let j = i + 1; j < outs.length; j++) {
        const [a, b] = [outs[i], outs[j]];
        if (a.owner === IO_BOARD_ID && b.owner === IO_BOARD_ID) continue;
        if (a.level === null || b.level === null) continue;
        if (!(a.node === b.node || result.sameGroup(a.node, b.node))) continue;
        warnings.push({ code: a.level === b.level ? 'outputs-agree' : 'outputs-fighting', a: a.driver, b: b.driver, more: 0 });
      }
    }

    // Facts about control pins: outputs turned off, the 4511's lamp test and blanking.
    for (const c of chips) {
      const st = states[c.id];
      if (st?.power !== 'ok') continue;
      const info = getType(c.type).chip as ChipInfo;
      const roles = getType(c.type).pinRoles;
      if (!chipBlocks(info).some((b) => b.outputs.some((pin) => connected(c.pins[pin])))) continue;
      const chip = chipLabel(circuit, c);
      for (const [pin, role] of Object.entries(roles)) {
        if (role.role !== 'control') continue;
        const level = st.inputs[pin];
        if ((role.fn === 'output-enable' || role.fn === 'chip-select') && level === 1) {
          warnings.push({ code: 'outputs-off', partId: c.id, chip, number: info.number, pin, name: role.name, fn: role.fn });
        } else if (role.fn === 'lamp-test' && level === 0) {
          warnings.push({ code: 'display-test', partId: c.id, chip, pin });
        } else if (role.fn === 'blanking' && level === 0) {
          warnings.push({ code: 'display-blank', partId: c.id, chip, pin });
        }
      }
    }
  }

  let reading: IoReading | null = null;
  if (io) {
    const powered = result.supply.status === 'on';
    reading = { powered, switches: { ...ioValues }, leds: {}, segments: {}, hex: {} };
    for (const s of io.signals) {
      if (s.kind !== 'in') continue;
      // Without power everything is dark; an input with nothing on it reads 0 (its pull-down).
      const level = powered ? levelOf(result.voltageOf(s.node)) : 0;
      const state = level === 1 ? 'on' : level === 0 ? 'off' : 'undefined';
      const info = ioSignalInfo(s.name);
      if (info.what === 'led') reading.leds[s.name] = state;
      else if (info.what === 'hex') reading.hex[String(info.bit)] = state;
      else reading.segments[s.name] = state;
      if (state === 'undefined') {
        warnings.push({ code: 'io-input-undefined', target: info.what === 'led' ? 'led' : info.what === 'hex' ? 'hex' : 'segment', name: info.what === 'hex' ? String(info.bit) : s.name });
      }
    }
  }

  return { ...result, allWarnings: [...result.warnings, ...warnings], chips: states, settled, io: reading, relays, logic: logicOutputs, memory };
}
