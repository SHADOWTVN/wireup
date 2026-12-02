/** Types shared by every part: pins, footprints, properties, logic levels, and part definitions. */
import type { Breadboard, Occupancy } from '../board/breadboard';
import type { Element, LedModel } from '../sim/netlist';

export type { LedModel };

export type ComponentType =
  | 'wire' | 'resistor' | 'led' | 'microswitch' | 'relay'
  | 'ic7402' | 'ic7404' | 'ic7408' | 'ic7432' | 'ic7486' | 'ic4511' | 'ic74283'
  | 'ic74257' | 'ic74573' | 'ic74574' | 'ic62256';
export type PropValue = string | number | boolean | string[];
export type PartProps = Record<string, PropValue>;

/** A placed part: which hole each pin is in, plus its properties. */
export interface Part {
  id: string;
  type: ComponentType;
  pins: Record<string, string>;
  props: PartProps;
}

export type Footprint =
  | { kind: 'any' }
  /** Pins in a straight line, `spacing` holes apart, in pin order. */
  | { kind: 'line'; spacing: number }
  /** A DIP chip across the channel, notch on the left; a wide (0.6-inch) chip has its pins two rows further out. */
  | { kind: 'dip'; pinsPerSide: number; wide?: boolean }
  /** A relay across the central channel, coil on the left. */
  | { kind: 'relay' };

/** A logic level: 0, 1, or 'X' (undefined: floating or in between). */
export type Level = 0 | 1 | 'X';

/** What a logic output does: drive 0 or 1, or drive nothing ('Z'). */
export type OutputDrive = '0' | '1' | 'Z';
/** What each chip's output pins drive, by chip id and pin: carried from one solve to the next. */
export type ChipOutputs = Record<string, Record<string, OutputDrive>>;

export interface Gate {
  /** Gate number: the channel number in the datasheet's pin names (1A, 1B, 1Y is gate 1). */
  number: number;
  inputs: string[];
  output: string;
  op: 'and' | 'or' | 'xor' | 'not' | 'nor';
}

/** A block output: a level, or 'Z' when deliberately off (tri-state). 'X' also drives nothing: an input is undefined. */
export type BlockOutput = Level | 'Z';

/** What a block with storage (latch, flip-flop, memory) keeps from one moment to the next; its own shape. */
export type BlockMemory = Record<string, unknown>;

/** A chip's logic as blocks reading input pins and driving output pins; a pin may be both (memory data pins). */
export interface ChipBlock {
  inputs: string[];
  outputs: string[];
  /** Outputs from inputs ('X' = undefined), in pin order; `previous` and `memory` are from the moment before. */
  evaluate(inputs: Level[], previous: Level[], memory?: BlockMemory): BlockOutput[];
  /** Storage just after power-up; real chips wake up unpredictable, so this may use `random`. */
  power?(random: () => number): BlockMemory;
  /** Storage to keep for the next moment, from this moment's settled inputs. */
  remember?(inputs: Level[], memory: BlockMemory): BlockMemory;
  /** Which inputs matter now (default: all); a memory reads its data pins only while writing. */
  listening?(inputs: Level[]): boolean[];
  /** True if its outputs can be turned off ('Z'), so they may share a bus wire. */
  tristate?: boolean;
}

/** The manufacturer's datasheet a chip's facts come from. */
export interface Datasheet {
  maker: string;
  part: string;
  /** Document number and revision, as printed (e.g. "SCLS081J", "v1.2"). */
  doc: string;
  /** When that revision was issued, as YYYY-MM or YYYY-MM-DD. */
  revised: string;
}

/** A datasheet's function table in its own symbols (H, L, X, ↑, Z, Q0, DIN, DOUT); `mode` names a row. */
export interface FunctionTable {
  /** What one row describes: each gate, each latch... or the whole chip. */
  scope: 'gate' | 'inverter' | 'latch' | 'flip-flop' | 'multiplexer' | 'chip';
  inputs: string[];
  outputs: string[];
  rows: { mode?: 'standby' | 'output-disable' | 'read' | 'write'; in: string[]; out: string[] }[];
}

/** Chip data: identity, power pins and logic. */
export interface ChipInfo {
  /** The generic part number, as printed on the chip's drawing. */
  number: string;
  /** Each pin's name as the datasheet prints it (1A, OE′, VCC...); the same in every language. */
  pinNames: Record<string, string>;
  /** Where the pin numbers, names and behaviour come from. */
  datasheet: Datasheet;
  /** True while the pin numbers have not been checked against the datasheet. */
  pending?: boolean;
  /** Only where the datasheet has a short one. */
  functionTable?: FunctionTable;
  power: { vcc: string; gnd: string };
  gates?: Gate[];
  /** For other chips (e.g. the 4511). */
  blocks?: ChipBlock[];
  /** What each pin does, for chips that are not made of gates. */
  pinRoles?: Record<string, PinRole>;
  /** Ohms between an output pin and the chip's own + or ground pin. */
  outputOhms: number;
}

/** AND/OR/XOR with undefined ('X') inputs: a 0 decides AND, a 1 decides OR. */
export function gateLevel(op: Gate['op'], ins: Level[]): Level {
  if (op === 'not') return ins[0] === 'X' ? 'X' : ins[0] === 1 ? 0 : 1;
  if (op === 'nor') return gateLevel('not', [gateLevel('or', ins)]);
  if (op === 'xor') return ins.includes('X') ? 'X' : ((ins.filter((x) => x === 1).length % 2) as Level);
  const decides: Level = op === 'and' ? 0 : 1;
  if (ins.includes(decides)) return decides;
  return ins.every((x) => x === (op === 'and' ? 1 : 0)) ? (op === 'and' ? 1 : 0) : 'X';
}

/** Every chip as blocks: gates become one-output blocks. */
export function chipBlocks(info: ChipInfo): ChipBlock[] {
  if (info.blocks) return info.blocks;
  return (info.gates ?? []).map((g) => ({ inputs: g.inputs, outputs: [g.output], evaluate: (ins: Level[]): BlockOutput[] => [gateLevel(g.op, ins)] }));
}

/** Relay data (example values, see relay.ts). */
export interface RelayInfo {
  coilOhms: number;
  /** Coil current at or above which the armature pulls in. */
  operateA: number;
  /** Coil current at or below which it drops out. In between it stays as it was. */
  releaseA: number;
}

/** Extra information some parts need to produce their elements. */
export interface ElementContext {
  /** For chips: what each output pin currently drives. */
  logicOutputs?: ChipOutputs;
  /** For relays: true while the coil holds the armature in. */
  relayStates?: Record<string, boolean>;
}

export interface ComponentDef {
  type: ComponentType;
  pins: readonly string[];
  /** What each pin is, as data: the UI turns it into words. */
  pinRoles: Record<string, PinRole>;
  footprint: Footprint;
  colors?: readonly string[];
  defaults: PartProps;
  /** Properties that change while the circuit is used and are never saved. */
  runtimeProps?: readonly string[];
  chip?: ChipInfo;
  relay?: RelayInfo;
  /** A problem with the part's properties, or null. */
  propsProblem?(props: PartProps, board: Breadboard): PlacementProblem | null;
  /** Produce engine elements; nodeOf maps each pin to its electrical node. */
  toElements(part: Part, nodeOf: Record<string, string>, ctx?: ElementContext): Element[];
}

/** What a pin does. Pin and signal names (COM, OE′, 1D, Q3) are the same in every language. */
export type PinRole =
  | { role: 'wire-end'; n: 1 | 2 }
  | { role: 'lead'; n: 1 | 2 }
  | { role: 'anode' }
  | { role: 'cathode' }
  | { role: 'switch-com' }
  | { role: 'switch-1' }
  | { role: 'switch-0' }
  | { role: 'relay-coil'; row: string }
  | { role: 'relay-rest'; row: string }
  | { role: 'relay-pole'; row: string }
  | { role: 'relay-active'; row: string }
  | { role: 'power' }
  | { role: 'ground' }
  | { role: 'gate-in'; gate: number }
  | { role: 'gate-out'; gate: number }
  | { role: 'inverter-in'; gate: number }
  | { role: 'inverter-out'; gate: number }
  | { role: 'input'; name: string; bit?: 'lsb' | 'msb' }
  | { role: 'output'; name: string; of?: string; bit?: 'lsb' | 'msb' }
  | { role: 'data'; name: string; bit?: 'lsb' | 'msb' }
  | { role: 'address'; name: string; bit?: 'lsb' | 'msb' }
  | { role: 'sum'; name: string; bit?: 'lsb' | 'msb' }
  | { role: 'carry-in'; name: string }
  | { role: 'carry-out'; name: string }
  | { role: 'segment'; seg: string }
  | { role: 'mux-in'; mux: number; input: 'A' | 'B' }
  | { role: 'mux-out'; mux: number }
  | { role: 'control'; name: string; fn: 'output-enable' | 'latch-enable' | 'latch-hold' | 'clock' | 'lamp-test' | 'blanking' | 'select' | 'chip-select' | 'write-enable' };

/** Which bit of which group a pin carries, read from its role's name (A0 is bit 0 of A, S2 bit 2 of the sum). */
export interface PinBit {
  /** 'named' groups are called by their letters (A, B, D); the others are the address, the data and the sum. */
  group: 'named' | 'address' | 'data' | 'sum';
  /** The letters before the bit number (A, B, D, DQ, S). */
  bus: string;
  bit: number;
}

export function pinBit(role: PinRole | undefined): PinBit | null {
  if (!role || !('name' in role)) return null;
  const m = /^([A-Z]+)(\d+)$/.exec(role.name);
  if (!m) return null;
  const bit = Number(m[2]);
  switch (role.role) {
    case 'input':
    case 'output':
      return { group: 'named', bus: m[1], bit };
    case 'address':
      return { group: 'address', bus: m[1], bit };
    case 'data':
      return { group: 'data', bus: m[1], bit };
    case 'sum':
      return { group: 'sum', bus: m[1], bit };
    default:
      return null;
  }
}

/** How a pin is drawn on a chip's card: what kind of pin it is. */
export type PinKind = 'input' | 'output' | 'inout' | 'control' | 'power' | 'ground';

export function pinKind(role: PinRole | undefined): PinKind {
  switch (role?.role) {
    case 'power':
      return 'power';
    case 'ground':
      return 'ground';
    case 'control':
      return 'control';
    case 'data':
      return 'inout';
    case 'gate-out':
    case 'inverter-out':
    case 'output':
    case 'sum':
    case 'carry-out':
    case 'segment':
    case 'mux-out':
      return 'output';
    default:
      return 'input';
  }
}

/** Why a part cannot go where it was asked to. The UI turns this into words. */
export type PlacementProblem =
  | { code: 'dip-row'; pin: number; upper: string; lower: string; wide: boolean }
  | { code: 'dip-off-board'; columns: number }
  | { code: 'dip-mismatch'; pin: number; upper: string; lower: string }
  | { code: 'relay-row'; upper: string; lower: string }
  | { code: 'relay-off-board'; columns: number }
  | { code: 'relay-mismatch' }
  | { code: 'pin-missing'; type: ComponentType; pin: string }
  | { code: 'line-mismatch'; type: ComponentType; spacing: number }
  | { code: 'line-second'; type: ComponentType; spacing: number }
  | { code: 'line-no-hole'; type: ComponentType; pin: string }
  | { code: 'no-such-hole'; hole: string }
  | { code: 'same-hole' }
  | { code: 'hole-fixed'; hole: string; occupant: Occupancy }
  | { code: 'hole-taken'; hole: string }
  | { code: 'under-chip'; hole: string; number: string }
  | { code: 'covers-fixed'; hole: string; occupant: Occupancy }
  | { code: 'covers-taken'; hole: string }
  | { code: 'bends-not-list' }
  | { code: 'bend-no-hole'; hole: string }
  | { code: 'no-such-part'; id: string };

/** Thrown when a part cannot be added; carries the problem as data. */
export class PlacementError extends Error {
  constructor(readonly problem: PlacementProblem) {
    super(problem.code);
  }
}
