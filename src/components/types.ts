/** Types shared by every part. */
import type { Breadboard, Occupancy } from '../board/breadboard';
import type { Element, LedModel } from '../sim/netlist';

export type { LedModel };

export type ComponentType =
  | 'wire' | 'resistor' | 'led' | 'microswitch' | 'relay'
  | 'ic7402' | 'ic7404' | 'ic7408' | 'ic7432' | 'ic7486' | 'ic4511' | 'ic74283'
  | 'ic74257' | 'ic74573' | 'ic74574' | 'ic62256';
export type PropValue = string | number | boolean | string[];
export type PartProps = Record<string, PropValue>;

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

/** 'X': undefined. */
export type Level = 0 | 1 | 'X';

/** 'Z': drives nothing. */
export type OutputDrive = '0' | '1' | 'Z';
export type ChipOutputs = Record<string, Record<string, OutputDrive>>;

export interface Gate {
  /** The channel number in the datasheet's pin names. */
  number: number;
  inputs: string[];
  output: string;
  op: 'and' | 'or' | 'xor' | 'not' | 'nor';
}

/** 'Z': deliberately off. */
export type BlockOutput = Level | 'Z';

/** What a latch, flip-flop or memory keeps between moments. */
export type BlockMemory = Record<string, unknown>;

export interface ChipBlock {
  inputs: string[];
  outputs: string[];
  evaluate(inputs: Level[], previous: Level[], memory?: BlockMemory): BlockOutput[];
  /** May be random. */
  power?(random: () => number): BlockMemory;
  remember?(inputs: Level[], memory: BlockMemory): BlockMemory;
  /** Default: all inputs. */
  listening?(inputs: Level[]): boolean[];
  /** Its outputs can be off ('Z'). */
  tristate?: boolean;
}

export interface Datasheet {
  maker: string;
  part: string;
  doc: string;
  revised: string;
}

export interface FunctionTable {
  scope: 'gate' | 'inverter' | 'latch' | 'flip-flop' | 'multiplexer' | 'chip';
  inputs: string[];
  outputs: string[];
  rows: { mode?: 'standby' | 'output-disable' | 'read' | 'write'; in: string[]; out: string[] }[];
}

export interface ChipInfo {
  number: string;
  /** The same in every language. */
  pinNames: Record<string, string>;
  datasheet: Datasheet;
  /** Pin numbers not yet checked against the datasheet. */
  pending?: boolean;
  /** Only where the datasheet has a short one. */
  functionTable?: FunctionTable;
  power: { vcc: string; gnd: string };
  gates?: Gate[];
  blocks?: ChipBlock[];
  pinRoles?: Record<string, PinRole>;
  /** To the chip's own + or ground pin. */
  outputOhms: number;
}

/** With 'X' inputs: a 0 decides AND, a 1 decides OR. */
export function gateLevel(op: Gate['op'], ins: Level[]): Level {
  if (op === 'not') return ins[0] === 'X' ? 'X' : ins[0] === 1 ? 0 : 1;
  if (op === 'nor') return gateLevel('not', [gateLevel('or', ins)]);
  if (op === 'xor') return ins.includes('X') ? 'X' : ((ins.filter((x) => x === 1).length % 2) as Level);
  const decides: Level = op === 'and' ? 0 : 1;
  if (ins.includes(decides)) return decides;
  return ins.every((x) => x === (op === 'and' ? 1 : 0)) ? (op === 'and' ? 1 : 0) : 'X';
}

export function chipBlocks(info: ChipInfo): ChipBlock[] {
  if (info.blocks) return info.blocks;
  return (info.gates ?? []).map((g) => ({ inputs: g.inputs, outputs: [g.output], evaluate: (ins: Level[]): BlockOutput[] => [gateLevel(g.op, ins)] }));
}

/** Example values. */
export interface RelayInfo {
  coilOhms: number;
  /** Pull-in current. */
  operateA: number;
  /** Drop-out current. */
  releaseA: number;
}

export interface ElementContext {
  logicOutputs?: ChipOutputs;
  relayStates?: Record<string, boolean>;
}

export interface ComponentDef {
  type: ComponentType;
  pins: readonly string[];
  pinRoles: Record<string, PinRole>;
  footprint: Footprint;
  colors?: readonly string[];
  defaults: PartProps;
  /** Never saved. */
  runtimeProps?: readonly string[];
  chip?: ChipInfo;
  relay?: RelayInfo;
  propsProblem?(props: PartProps, board: Breadboard): PlacementProblem | null;
  toElements(part: Part, nodeOf: Record<string, string>, ctx?: ElementContext): Element[];
}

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

export interface PinBit {
  group: 'named' | 'address' | 'data' | 'sum';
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

/** Which kind of body a part has, for the messages about holes under it. */
export type BodyKind = 'chip' | 'relay' | 'switch';

export type PlacementProblem =
  /** `hole` is the clicked hole; `row` its row (null on a power strip); a wide chip's body covers rows `from` to `to`. */
  | { code: 'dip-row'; pin: number; upper: string; lower: string; wide: boolean; hole: string; row: string | null; columns: number; from: string; to: string }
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
  | { code: 'under-body'; hole: string; body: BodyKind; number: string }
  | { code: 'covers-fixed'; hole: string; occupant: Occupancy; body: BodyKind }
  | { code: 'covers-taken'; hole: string; body: BodyKind }
  | { code: 'bends-not-list' }
  | { code: 'bend-no-hole'; hole: string }
  | { code: 'no-such-part'; id: string };

export class PlacementError extends Error {
  constructor(readonly problem: PlacementProblem) {
    super(problem.code);
  }
}
