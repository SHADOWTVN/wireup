/** One moment of the circuit with its chips and relays. */
import { ALL_ZERO, display, IO_BOARD_ID, ioOutputLevel, ioSignalInfo, type IoBoard, type SwitchValues } from '../board/ioboard';
import type { Circuit, NetlistOptions } from '../circuit/circuit';
import { chipBlocks, getType, type BlockMemory, type ChipBlock, type ChipInfo, type ChipOutputs, type Level, type OutputDrive, type Part, type RelayInfo } from '../components/catalog';
import { inUse } from '../circuit/inUse';
import { solve, type SimResult, type SimWarning } from './engine';
import type { Netlist, ResistorElement } from './netlist';

/** Example values. */
export const LOGIC = {
  lowBelowV: 1.5,
  /** In between: undefined. */
  highAboveV: 3.5,
  poweredAboveV: 4.0,
  outputOverloadA: 0.025,
};

const MAX_CYCLES = 40;
/** Then outputs change one at a time. */
const SEQUENTIAL_AFTER = 6;

export type ChipPower = 'ok' | 'none' | 'reversed';

export interface ChipState {
  power: ChipPower;
  inputs: Record<string, Level>;
  outputs: Record<string, OutputDrive>;
  /** Tri-state outputs turned off on purpose. */
  released: Record<string, true>;
}

export type ChipMemories = Record<string, (BlockMemory | undefined)[]>;

export type Driver = { kind: 'io'; signal: string } | { kind: 'chip'; chip: string; pin: string; partId: string };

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
  | { code: 'io-input-undefined'; target: 'led' | 'segment' | 'hex' | 'board'; name: string }
  /** The simple computer board's BUS with 2 or more drivers on (`drivers` are their enables). */
  | { code: 'board-bus-conflict'; drivers: string[] }
  /** A control pin at 1 keeps the chip's outputs off: output enable (OE′, G′) or chip select (CE′). */
  | { code: 'outputs-off'; partId: string; chip: string; number: string; pin: string; name: string; fn: 'output-enable' | 'chip-select' }
  /** 74HC4511: LT′ at 0 lights every segment; BL′ at 0 blanks the display. */
  | { code: 'display-test'; partId: string; chip: string; pin: string }
  | { code: 'display-blank'; partId: string; chip: string; pin: string };

export type BenchWarningCode = BenchWarning['code'];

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
  'board-bus-conflict',
] as const satisfies readonly (SimWarning | BenchWarning)['code'][];

export interface IoReading {
  powered: boolean;
  switches: SwitchValues;
  leds: Record<string, 'on' | 'off' | 'undefined'>;
  segments: Record<string, 'on' | 'off' | 'undefined'>;
  /** Empty with 2 cables. */
  hex: Record<string, 'on' | 'off' | 'undefined'>;
  /** The simple computer board's inputs, by its signal names; empty in the other setups. */
  board: Record<string, 'on' | 'off' | 'undefined'>;
}

export interface BenchOptions extends Omit<NetlistOptions, 'logicOutputs' | 'extraElements' | 'relayStates'> {
  io?: IoBoard;
  ioValues?: SwitchValues;
  /** Absent: relays settle instantly. */
  fixedRelays?: Record<string, boolean>;
  extraElements?: NetlistOptions['extraElements'];
  initialLogic?: ChipOutputs;
  /** Absent: random power-up contents. */
  initialMemory?: ChipMemories;
  /** Tests pass a fixed one. */
  random?: () => number;
}

export interface RelayState {
  energized: boolean;
  coilCurrentA: number;
}

export interface BenchResult extends SimResult {
  allWarnings: (SimWarning | BenchWarning)[];
  chips: Record<string, ChipState>;
  chipsInUse: Record<string, boolean>;
  settled: boolean;
  relays: Record<string, RelayState>;
  io: IoReading | null;
  logic: ChipOutputs;
  memory: ChipMemories;
}

export function levelOf(v: number | null): Level {
  if (v === null) return 'X';
  if (v < LOGIC.lowBelowV) return 0;
  if (v > LOGIC.highAboveV) return 1;
  return 'X';
}

interface BenchChip {
  part: Part;
  info: ChipInfo;
  blocks: ChipBlock[];
  label: string;
}

interface BenchRelay {
  part: Part;
  info: RelayInfo;
}

function benchChips(circuit: Circuit): BenchChip[] {
  return circuit
    .getParts()
    .filter((p) => getType(p.type).chip)
    .map((part, i) => {
      const info = getType(part.type).chip as ChipInfo;
      return { part, info, blocks: chipBlocks(info), label: `U${i + 1}` };
    });
}

function benchRelays(circuit: Circuit): BenchRelay[] {
  return circuit
    .getParts()
    .filter((p) => getType(p.type).relay)
    .map((part) => ({ part, info: getType(part.type).relay as RelayInfo }));
}

const asLevel = (d: OutputDrive | undefined): Level => (d === '0' ? 0 : d === '1' ? 1 : 'X');

const nodeOf = (circuit: Circuit, chip: BenchChip, pin: string) => circuit.breadboard.nodeOfHole(chip.part.pins[pin]) as string;

function chipPower(circuit: Circuit, chip: BenchChip, result: SimResult): ChipPower {
  const vcc = result.voltageOf(nodeOf(circuit, chip, chip.info.power.vcc));
  const gnd = result.voltageOf(nodeOf(circuit, chip, chip.info.power.gnd));
  if (vcc !== null && gnd !== null) {
    if (vcc - gnd > LOGIC.poweredAboveV) return 'ok';
    if (gnd - vcc > LOGIC.poweredAboveV) return 'reversed';
  }
  return 'none';
}

function evaluateChip(circuit: Circuit, chip: BenchChip, result: SimResult, before: Record<string, OutputDrive>, memory: (BlockMemory | undefined)[]): ChipState {
  const power = chipPower(circuit, chip, result);
  const inputs: Record<string, Level> = {};
  const outputs: Record<string, OutputDrive> = {};
  const released: Record<string, true> = {};
  chip.blocks.forEach((block, b) => {
    const ins = block.inputs.map((pin) => (inputs[pin] = levelOf(result.voltageOf(nodeOf(circuit, chip, pin)))));
    const outs = block.evaluate(ins, block.outputs.map((pin) => asLevel(before[pin])), memory[b]);
    block.outputs.forEach((pin, i) => {
      outputs[pin] = power === 'ok' && (outs[i] === 0 || outs[i] === 1) ? (String(outs[i]) as OutputDrive) : 'Z';
      if (power === 'ok' && outs[i] === 'Z') released[pin] = true;
    });
  });
  return { power, inputs, outputs, released };
}

/** A memory chip ignores its data pins unless writing. */
function listenedInputs(block: ChipBlock, st: ChipState): string[] {
  const care = block.listening?.(block.inputs.map((pin) => st.inputs[pin]));
  return care ? block.inputs.filter((_, i) => care[i]) : block.inputs;
}

function waitingOnGate(circuit: Circuit, chip: BenchChip, block: ChipBlock, st: ChipState, drivenByGate: (node: string) => boolean): boolean {
  return listenedInputs(block, st).some((pin) => st.inputs[pin] === 'X' && drivenByGate(nodeOf(circuit, chip, pin)));
}

/** An output waiting on a loop. */
function findStuckGate(circuit: Circuit, chips: BenchChip[], states: Record<string, ChipState>, drivenByGate: (node: string) => boolean): { chipId: string; pin: string } | null {
  for (const chip of chips) {
    const st = states[chip.part.id];
    if (!st || st.power !== 'ok') continue;
    for (const block of chip.blocks) {
      if (!waitingOnGate(circuit, chip, block, st, drivenByGate)) continue;
      const pin = block.outputs.find((p) => st.outputs[p] === 'Z' && !st.released[p]);
      if (pin) return { chipId: chip.part.id, pin };
    }
  }
  return null;
}

interface Carried {
  logic: ChipOutputs;
  /** For blocks that read their own outputs. */
  before: ChipOutputs;
  memory: ChipMemories;
}

function carriedInto(chips: BenchChip[], initialLogic: ChipOutputs, initialMemory: ChipMemories, random: () => number): Carried {
  const carried: Carried = { logic: {}, before: {}, memory: {} };
  for (const { part } of chips) {
    carried.logic[part.id] = { ...(initialLogic[part.id] ?? {}) };
    carried.before[part.id] = { ...(initialLogic[part.id] ?? {}) };
  }
  for (const { part, blocks } of chips) {
    carried.memory[part.id] = blocks.map((block, b) => (block.power ? initialMemory[part.id]?.[b] ?? block.power(random) : undefined));
  }
  return carried;
}

interface Settled {
  netlist: Netlist;
  result: SimResult;
  states: Record<string, ChipState>;
  relayStates: Record<string, boolean>;
  settled: boolean;
}

const coilCurrent = (result: SimResult, relay: BenchRelay) => Math.abs((result.element(`${relay.part.id}:coil`) as { currentA: number } | undefined)?.currentA ?? 0);

function settle(circuit: Circuit, chips: BenchChip[], relays: BenchRelay[], build: (relayStates: Record<string, boolean>) => Netlist, carried: Carried, fixedRelays: Record<string, boolean> | undefined, random: () => number): Settled {
  const outputNodes = new Set<string>();
  for (const chip of chips) for (const block of chip.blocks) for (const pin of block.outputs) outputNodes.add(nodeOf(circuit, chip, pin));

  const relayStates: Record<string, boolean> = {};
  for (const r of relays) relayStates[r.part.id] = fixedRelays ? !!fixedRelays[r.part.id] : false;

  let netlist = build(relayStates);
  let result = solve(netlist);
  const resolve = () => {
    netlist = build(relayStates);
    result = solve(netlist);
  };
  let states: Record<string, ChipState> = {};
  let tieBreaks = 0;
  let settled = chips.length === 0 && (relays.length === 0 || !!fixedRelays);

  for (let cycle = 0; cycle < MAX_CYCLES && !settled; cycle++) {
    // Through wires too.
    const drivenByGate = (node: string) => [...outputNodes].some((n) => n === node || result.sameGroup(n, node));
    const relaysMoved = fixedRelays ? false : moveRelays(relays, result, relayStates);
    const round = readChips(circuit, chips, result, carried, drivenByGate);
    states = round.states;
    const outputsChanged = applyChanges(round.changes, carried.logic, cycle, random);
    if (relaysMoved || outputsChanged) {
      resolve();
      continue;
    }
    // A loop cannot decide: break the tie at random.
    const stuck = tieBreaks < 20 ? findStuckGate(circuit, chips, states, drivenByGate) : null;
    if (!stuck) {
      settled = true;
      break;
    }
    tieBreaks++;
    carried.logic[stuck.chipId][stuck.pin] = random() < 0.5 ? '0' : '1';
    resolve();
  }
  return { netlist, result, states, relayStates, settled };
}

/** Between the two currents, a relay stays put. */
function moveRelays(relays: BenchRelay[], result: SimResult, relayStates: Record<string, boolean>): boolean {
  let moved = false;
  for (const r of relays) {
    const i = coilCurrent(result, r);
    const next = i >= r.info.operateA ? true : i <= r.info.releaseA ? false : relayStates[r.part.id];
    if (next !== relayStates[r.part.id]) {
      relayStates[r.part.id] = next;
      moved = true;
    }
  }
  return moved;
}

/** WireUp settling rule: a block keeps its last output while its input settles. */
function readChips(circuit: Circuit, chips: BenchChip[], result: SimResult, carried: Carried, drivenByGate: (node: string) => boolean) {
  const states: Record<string, ChipState> = {};
  const changes: [string, string, OutputDrive][] = [];
  for (const chip of chips) {
    const id = chip.part.id;
    const st = evaluateChip(circuit, chip, result, carried.before[id], carried.memory[id]);
    states[id] = st;
    if (st.power === 'ok') {
      for (const block of chip.blocks) {
        if (!waitingOnGate(circuit, chip, block, st, drivenByGate)) continue;
        for (const pin of block.outputs) {
          const last = carried.logic[id][pin];
          if (st.outputs[pin] === 'Z' && !st.released[pin] && (last === '0' || last === '1')) st.outputs[pin] = last;
        }
      }
    }
    for (const [pin, drive] of Object.entries(st.outputs)) {
      if (carried.logic[id][pin] !== drive) changes.push([id, pin, drive]);
    }
  }
  return { states, changes };
}

/** Then one change at a time, picked at random, so lockstep loops settle. */
function applyChanges(changes: [string, string, OutputDrive][], logic: ChipOutputs, cycle: number, random: () => number): boolean {
  const pick = changes.length > 1 ? Math.min(changes.length - 1, Math.floor(random() * changes.length)) : 0;
  const applied = cycle < SEQUENTIAL_AFTER ? changes : changes.slice(pick, pick + 1);
  for (const [chipId, pin, drive] of applied) logic[chipId][pin] = drive;
  return applied.length > 0;
}

/** A chip without power forgets. */
function memoryAfter(chips: BenchChip[], states: Record<string, ChipState>, before: ChipMemories): ChipMemories {
  const memory: ChipMemories = {};
  for (const { part, blocks } of chips) {
    const st = states[part.id];
    if (!blocks.some((b) => b.power)) continue;
    if (!st || st.power !== 'ok') continue;
    memory[part.id] = blocks.map((block, b) => {
      const held = before[part.id][b];
      return block.remember && held ? block.remember(block.inputs.map((pin) => st.inputs[pin]), held) : held;
    });
  }
  return memory;
}

function relayReport(circuit: Circuit, relays: BenchRelay[], s: Settled, io: IoBoard | undefined, warnings: BenchWarning[]): Record<string, RelayState> {
  const out: Record<string, RelayState> = {};
  for (const r of relays) {
    const i = coilCurrent(s.result, r);
    out[r.part.id] = { energized: s.relayStates[r.part.id], coilCurrentA: i };
    // I/O board signals are too weak for a coil.
    const coilNodes = [r.part.pins.coilE, r.part.pins.coilF].map((h) => circuit.breadboard.nodeOfHole(h) as string);
    const ioFeed = io?.signals.find((sg) => sg.kind === 'out' && coilNodes.some((n) => n === sg.node || s.result.sameGroup(n, sg.node)));
    const mA = Math.round(i * 1000);
    const needMA = Math.round(r.info.operateA * 1000);
    if (ioFeed) {
      warnings.push({ code: 'relay-weak-drive', partId: r.part.id, signal: display(ioFeed.name), mA, needMA });
    } else if (s.result.supply.status === 'on' && i > r.info.releaseA && i < r.info.operateA) {
      warnings.push({ code: 'relay-weak-drive', partId: r.part.id, mA, needMA });
    }
  }
  return out;
}

function chipWarnings(chips: BenchChip[], states: Record<string, ChipState>, used: ReturnType<typeof inUse>, warnings: BenchWarning[]) {
  for (const { part, info, blocks, label: chip } of chips) {
    const st = states[part.id];
    const number = info.number;
    if (!used.part(part)) continue;
    if (st.power === 'reversed') {
      warnings.push({ code: 'chip-power-reversed', partId: part.id, chip, number, vcc: info.power.vcc, gnd: info.power.gnd });
    } else if (st.power !== 'ok') {
      warnings.push({ code: 'chip-no-power', partId: part.id, chip, number, vcc: info.power.vcc, gnd: info.power.gnd });
    } else {
      // A pin shared by several blocks is reported once.
      const reported = new Set<string>();
      for (const block of blocks) {
        if (!block.outputs.some((pin) => used.pin(part, pin))) continue;
        for (const pin of listenedInputs(block, st)) {
          if (st.inputs[pin] === 'X' && !reported.has(pin)) {
            reported.add(pin);
            warnings.push({ code: 'chip-input-undefined', partId: part.id, chip, number, pin });
          }
        }
      }
    }
  }
}

function overloadWarnings(chips: BenchChip[], s: Settled, warnings: BenchWarning[]) {
  const labelOf = new Map(chips.map((c) => [c.part.id, c.label]));
  const drivers = s.netlist.elements.filter((e): e is ResistorElement & { driver: NonNullable<ResistorElement['driver']> } => e.kind === 'resistor' && !!e.driver);
  for (const d of drivers) {
    const current = Math.abs((s.result.element(d.id) as { currentA: number } | undefined)?.currentA ?? 0);
    if (current > LOGIC.outputOverloadA) {
      const driver: Driver = d.driver.partId === IO_BOARD_ID ? { kind: 'io', signal: display(d.driver.pin) } : { kind: 'chip', chip: labelOf.get(d.driver.partId) ?? '?', pin: d.driver.pin, partId: d.driver.partId };
      warnings.push({ code: 'output-overloaded', partId: d.driver.partId, mA: Math.round(current * 1000), driver });
    }
  }
}

/** Two driving outputs on one net. */
function contentionWarnings(circuit: Circuit, chips: BenchChip[], s: Settled, used: ReturnType<typeof inUse>, io: IoBoard | undefined, ioValues: SwitchValues, warnings: BenchWarning[]) {
  const outs: { node: string; driver: Driver; owner: string; level: OutputDrive | null }[] = [];
  for (const sg of io?.signals ?? []) {
    if (sg.kind !== 'out') continue;
    const level: OutputDrive = ioOutputLevel(sg.name, ioValues) ? '1' : '0';
    outs.push({ node: sg.node, driver: { kind: 'io', signal: display(sg.name) }, owner: IO_BOARD_ID, level });
  }
  for (const chip of chips) {
    const st = s.states[chip.part.id];
    for (const block of chip.blocks) {
      for (const pin of block.outputs) {
        if (!used.pin(chip.part, pin)) continue;
        const drive = st?.power === 'ok' ? st.outputs[pin] : 'Z';
        outs.push({ node: nodeOf(circuit, chip, pin), driver: { kind: 'chip', chip: chip.label, pin, partId: chip.part.id }, owner: chip.part.id, level: drive === 'Z' ? null : drive });
      }
    }
  }
  for (let i = 0; i < outs.length; i++) {
    for (let j = i + 1; j < outs.length; j++) {
      const [a, b] = [outs[i], outs[j]];
      if (a.owner === IO_BOARD_ID && b.owner === IO_BOARD_ID) continue;
      if (a.level === null || b.level === null) continue;
      if (!(a.node === b.node || s.result.sameGroup(a.node, b.node))) continue;
      warnings.push({ code: a.level === b.level ? 'outputs-agree' : 'outputs-fighting', a: a.driver, b: b.driver, more: 0 });
    }
  }
}

function controlPinFacts(chips: BenchChip[], states: Record<string, ChipState>, used: ReturnType<typeof inUse>, warnings: BenchWarning[]) {
  for (const { part, info, blocks, label: chip } of chips) {
    const st = states[part.id];
    if (st?.power !== 'ok') continue;
    if (!blocks.some((b) => b.outputs.some((pin) => used.pin(part, pin)))) continue;
    for (const [pin, role] of Object.entries(getType(part.type).pinRoles)) {
      if (role.role !== 'control') continue;
      const level = st.inputs[pin];
      if ((role.fn === 'output-enable' || role.fn === 'chip-select') && level === 1) {
        warnings.push({ code: 'outputs-off', partId: part.id, chip, number: info.number, pin, name: role.name, fn: role.fn });
      } else if (role.fn === 'lamp-test' && level === 0) {
        warnings.push({ code: 'display-test', partId: part.id, chip, pin });
      } else if (role.fn === 'blanking' && level === 0) {
        warnings.push({ code: 'display-blank', partId: part.id, chip, pin });
      }
    }
  }
}

function readIoBoard(io: IoBoard, ioValues: SwitchValues, result: SimResult, warnings: BenchWarning[]): IoReading {
  const powered = result.supply.status === 'on';
  const reading: IoReading = { powered, switches: { ...ioValues }, leds: {}, segments: {}, hex: {}, board: {} };
  for (const s of io.signals) {
    if (s.kind !== 'in') continue;
    // Unconnected inputs read 0.
    const level = powered ? levelOf(result.voltageOf(s.node)) : 0;
    const state = level === 1 ? 'on' : level === 0 ? 'off' : 'undefined';
    const info = ioSignalInfo(s.name);
    if (info.what === 'led') reading.leds[s.name] = state;
    else if (info.what === 'hex') reading.hex[String(info.bit)] = state;
    else if (info.what === 'board') reading.board[info.signal] = state;
    else reading.segments[s.name] = state;
    if (state === 'undefined') {
      const target = info.what === 'led' ? 'led' : info.what === 'hex' ? 'hex' : info.what === 'board' ? 'board' : 'segment';
      warnings.push({ code: 'io-input-undefined', target, name: info.what === 'hex' ? String(info.bit) : s.name });
    }
  }
  return reading;
}

/** One moment; warnings come in a fixed order. */
export function simulateBench(circuit: Circuit, benchOptions: BenchOptions): BenchResult {
  const { io, ioValues = ALL_ZERO, fixedRelays, extraElements = [], initialLogic = {}, initialMemory = {}, random = Math.random, ...netOptions } = benchOptions;
  const options: Omit<NetlistOptions, 'logicOutputs' | 'relayStates'> = { ...netOptions, extraElements: [...(io ? io.elements(ioValues) : []), ...extraElements] };
  const chips = benchChips(circuit);
  const relays = benchRelays(circuit);
  const carried = carriedInto(chips, initialLogic, initialMemory, random);

  const s = settle(circuit, chips, relays, (relayStates) => circuit.toNetlist({ ...options, logicOutputs: carried.logic, relayStates }), carried, fixedRelays, random);
  const memory = memoryAfter(chips, s.states, carried.memory);

  const warnings: BenchWarning[] = [];
  if (!s.settled) warnings.push({ code: 'logic-unstable' });
  const relayStates = relayReport(circuit, relays, s, io, warnings);
  const used = inUse(circuit.breadboard, circuit.getParts(), io);
  const chipsInUse = Object.fromEntries(chips.map((c) => [c.part.id, used.part(c.part)]));
  if (s.result.supply.status === 'on') {
    chipWarnings(chips, s.states, used, warnings);
    overloadWarnings(chips, s, warnings);
    contentionWarnings(circuit, chips, s, used, io, ioValues, warnings);
    controlPinFacts(chips, s.states, used, warnings);
  }
  const reading = io ? readIoBoard(io, ioValues, s.result, warnings) : null;

  return { ...s.result, allWarnings: [...s.result.warnings, ...warnings], chips: s.states, chipsInUse, settled: s.settled, io: reading, relays: relayStates, logic: carried.logic, memory };
}
