/** The I/O board's connectors and signals. */
import { CONTROL_RIBBON, isDatapathOutput, type DatapathOutput } from '../components/datapath';
import type { ResistorElement } from '../sim/netlist';
import { SUPPLY_GROUND, SUPPLY_PLUS, type Breadboard } from './breadboard';

export type SwitchName = 'Q' | 'M' | 'N' | 'A' | 'B' | 'C' | 'D' | 'E';
export const SWITCHES: readonly SwitchName[] = ['Q', 'M', 'N', 'A', 'B', 'C', 'D', 'E'];
/** Each press flips them. */
export const MEMORY_SWITCHES: readonly SwitchName[] = ['Q', 'M', 'N'];
/** 1 only while pressed. */
export const MOMENTARY_SWITCHES: readonly SwitchName[] = ['A', 'B', 'C', 'D', 'E'];

/** `board`: the simple computer board's outputs to the breadboard. */
export type SwitchValues = Record<SwitchName, 0 | 1> & { keypad?: number; board?: Partial<Record<DatapathOutput, 0 | 1>> };
export const ALL_ZERO: SwitchValues = { Q: 0, M: 0, N: 0, A: 0, B: 0, C: 0, D: 0, E: 0, keypad: 0 };

export const SWITCH_CONNECTOR: readonly (string | null)[] = [null, 'Q', "Q'", 'M', "M'", 'N', "N'", 'A', "A'", 'B', "B'", 'C', "C'", 'D', "D'", 'E', "E'"];
export const LED_CONNECTOR: readonly (string | null)[] = ['0', '1', '2', '3', '4', '5', '6', '7', null, 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'DP'];
export const KEYPAD_CONNECTOR: readonly string[] = Array.from({ length: 16 }, (_, k) => `K${15 - k}`);
export const MIDDLE_CONNECTOR: readonly string[] = ['M', "M'", 'N', "N'", 'A', "A'", 'B', "B'", 'C', "C'", 'D', "D'", '0', '1', '2', '3', '4', '5', '6', '7'];
export const HEX_CONNECTOR: readonly string[] = Array.from({ length: 16 }, (_, k) => `L${15 - k}`);
/** The simple computer board's control ribbon; the order is not verified. */
export const CONTROL_CONNECTOR: readonly string[] = CONTROL_RIBBON.map((r) => r.pin);

export type IoSetup = 'two-cables' | 'three-cables' | 'computer-board';
export const IO_SETUPS: readonly IoSetup[] = ['two-cables', 'three-cables', 'computer-board'];
export const DEFAULT_SETUP: IoSetup = 'two-cables';

export type ConnectorId = 'switches' | 'leds' | 'keypad' | 'middle' | 'hex' | 'control';

/** Column positions not yet checked on a real bench. */
export const CONNECTOR_TABLE: Record<IoSetup, readonly { id: ConnectorId; list: readonly (string | null)[]; firstCol: number }[]> = {
  'two-cables': [
    { id: 'switches', list: SWITCH_CONNECTOR, firstCol: 3 }, // columns 3-19
    { id: 'leds', list: LED_CONNECTOR, firstCol: 45 }, // columns 45-61
  ],
  'three-cables': [
    { id: 'keypad', list: KEYPAD_CONNECTOR, firstCol: 3 }, // columns 3-18
    { id: 'middle', list: MIDDLE_CONNECTOR, firstCol: 23 }, // columns 23-42
    { id: 'hex', list: HEX_CONNECTOR, firstCol: 47 }, // columns 47-62
  ],
  'computer-board': [
    { id: 'control', list: CONTROL_CONNECTOR, firstCol: 3 }, // columns 3-21
    { id: 'middle', list: MIDDLE_CONNECTOR, firstCol: 23 }, // columns 23-42
  ],
};
export const IO_PLACEMENT = { module: 1, rows: ['A', 'B'] as readonly string[] };

export const connectedSwitches = (setup: IoSetup): readonly SwitchName[] =>
  setup === 'two-cables' ? SWITCHES : (['M', 'N', 'A', 'B', 'C', 'D'] as const);
export interface SetupContents {
  computerBoard: boolean;
  cables: number;
  switches: number;
  leds: number;
  segmentDisplay: boolean;
  keypad: boolean;
  hexDisplay: boolean;
}

export function setupContents(setup: IoSetup): SetupContents {
  const signals = CONNECTOR_TABLE[setup].flatMap((c) => c.list).filter((n): n is string => n !== null);
  const infos = signals.map(ioSignalInfo);
  return {
    computerBoard: infos.some((i) => i.what === 'board'),
    // The keypad's link to the board's ExtBus is a cable of its own.
    cables: CONNECTOR_TABLE[setup].length + (setup === 'computer-board' ? 1 : 0),
    switches: new Set(infos.flatMap((i) => (i.what === 'switch' ? [i.name] : []))).size,
    leds: infos.filter((i) => i.what === 'led').length,
    segmentDisplay: infos.some((i) => i.what === 'segment'),
    keypad: infos.some((i) => i.what === 'keypad') || setup === 'computer-board',
    hexDisplay: infos.some((i) => i.what === 'hex'),
  };
}

/** `hexDisplay`: the module works (its keypad line); `hexCircuit`: its circuit line has inputs. */
export const setupConnects = (setup: IoSetup) => ({
  segments: setup === 'two-cables',
  keypad: setup !== 'two-cables',
  hexDisplay: setup !== 'two-cables',
  hexCircuit: setup === 'three-cables',
  computerBoard: setup === 'computer-board',
});

export type IoSignalInfo =
  | { what: 'switch'; name: string; inverted: boolean }
  | { what: 'led'; name: string }
  | { what: 'segment'; name: string }
  | { what: 'keypad'; bit: number }
  | { what: 'hex'; bit: number }
  /** A control-ribbon pin; `signal` is the board's name for it. */
  | { what: 'board'; pin: string; signal: string; dir: 'in' | 'out' };

export function ioSignalInfo(name: string): IoSignalInfo {
  const ribbon = CONTROL_RIBBON.find((r) => r.pin === name);
  if (ribbon) return { what: 'board', pin: name, signal: ribbon.signal, dir: isDatapathOutput(ribbon.signal) ? 'out' : 'in' };
  const k = /^K(\d+)$/.exec(name);
  if (k) return { what: 'keypad', bit: Number(k[1]) };
  const l = /^L(\d+)$/.exec(name);
  if (l) return { what: 'hex', bit: Number(l[1]) };
  if (/^[0-7]$/.test(name)) return { what: 'led', name };
  if (/^[a-g]$|^DP$/.test(name)) return { what: 'segment', name };
  return { what: 'switch', name: name.replace("'", ''), inverted: name.endsWith("'") };
}

export function ioOutputLevel(name: string, values: SwitchValues): 0 | 1 {
  const info = ioSignalInfo(name);
  if (info.what === 'keypad') return (((values.keypad ?? 0) >> info.bit) & 1) as 0 | 1;
  if (info.what === 'board') return isDatapathOutput(info.signal) ? (values.board?.[info.signal] ?? 0) : 0;
  const v = values[name.charAt(0) as SwitchName];
  return (name.endsWith("'") ? 1 - v : v) as 0 | 1;
}

export const IO_ELECTRICAL = {
  /** Example value: too weak for relay coils. */
  driverOhms: 50,
  /** Example value. */
  pullDownOhms: 10000,
};

export const IO_BOARD_ID = 'io-board';

export interface IoSignal {
  name: string;
  /** 'out' drives your circuit. */
  kind: 'out' | 'in';
  col: number;
  node: string;
}

export interface IoConnector {
  id: ConnectorId;
  firstCol: number;
  rows: readonly string[];
  labels: string[];
}

export interface IoBoard {
  setup: IoSetup;
  signals: IoSignal[];
  connectors: IoConnector[];
  module: number;
  signalOfNode(node: string): IoSignal | undefined;
  elements(values: SwitchValues): ResistorElement[];
  detach(): void;
}

export const display = (name: string) => (name.endsWith("'") ? `${name.slice(0, -1)}\u0305` : name);

export function stripLabel(name: string): string {
  const info = ioSignalInfo(name);
  if (info.what === 'keypad' || info.what === 'hex') return String(info.bit);
  if (info.what === 'board') return info.pin;
  return display(name);
}

export function setupHoles(setup: IoSetup): string[] {
  const { module, rows } = IO_PLACEMENT;
  return CONNECTOR_TABLE[setup].flatMap((c) => c.list.flatMap((_, i) => rows.map((row) => `M${module}.${row}${c.firstCol + i}`)));
}

const kindOf = (name: string): IoSignal['kind'] => {
  const info = ioSignalInfo(name);
  if (info.what === 'board') return info.dir;
  return info.what === 'switch' || info.what === 'keypad' ? 'out' : 'in';
};

export function attachIoBoard(board: Breadboard, setup: IoSetup = DEFAULT_SETUP): IoBoard {
  const placement = IO_PLACEMENT;
  const rows = placement.rows;
  const signals: IoSignal[] = [];
  const byNode = new Map<string, IoSignal>();
  const connectors: IoConnector[] = [];
  const mine: string[] = [];

  for (const { id, list, firstCol } of CONNECTOR_TABLE[setup]) {
    list.forEach((name, i) => {
      const col = firstCol + i;
      for (const row of rows) {
        const hole = `M${placement.module}.${row}${col}`;
        if (!board.getHole(hole)) throw new Error(`io connector outside the board: ${hole}`);
        board.reservedHoles.set(hole, { id: `io-${id}-${col}`, occupant: { kind: 'io-pin', connector: id, signal: name } });
        mine.push(hole);
      }
      if (!name) return;
      const node = board.nodeOfHole(`M${placement.module}.${rows[0]}${col}`) as string;
      const sig: IoSignal = { name, kind: kindOf(name), col, node };
      signals.push(sig);
      byNode.set(node, sig);
    });
    connectors.push({ id, firstCol, rows, labels: list.map((n) => (n ? stripLabel(n) : id === 'leds' ? 'X' : '')) });
  }

  const elements = (values: SwitchValues): ResistorElement[] =>
    signals.flatMap((s): ResistorElement[] => {
      if (s.kind === 'in') {
        return [{ id: `io:in:${s.name}`, kind: 'resistor', a: s.node, b: SUPPLY_GROUND, ohms: IO_ELECTRICAL.pullDownOhms }];
      }
      return [
        {
          id: `io:out:${s.name}`,
          kind: 'resistor',
          a: s.node,
          b: ioOutputLevel(s.name, values) ? SUPPLY_PLUS : SUPPLY_GROUND,
          ohms: IO_ELECTRICAL.driverOhms,
          driver: { partId: IO_BOARD_ID, pin: s.name },
        },
      ];
    });

  const detach = () => {
    for (const hole of mine) if (board.reservedHoles.get(hole)?.id.startsWith('io-')) board.reservedHoles.delete(hole);
  };

  return { setup, signals, connectors, module: placement.module, signalOfNode: (n) => byNode.get(n), elements, detach };
}
