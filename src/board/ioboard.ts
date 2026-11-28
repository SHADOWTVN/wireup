/**
 * The trainer board's connectors, in rows A-B of module 1, in one of two setups (see CONNECTOR_TABLE):
 * 2 cables bring the switches and the LEDs with the 7-segment display; 3 cables bring the keypad
 * (K15...K0), six switches with LEDs 0-7, and the hex display (L15...L0). Outputs are 5 V or 0 V
 * behind a small resistance; every input (LED, segment, hex display bit) has a weak pull-down.
 * Signal names: "A'" is the complement of switch A, "K0" keypad bit 0, "L0" hex display bit 0.
 */
import type { ResistorElement } from '../sim/netlist';
import { SUPPLY_GROUND, SUPPLY_PLUS, type Breadboard } from './breadboard';

export type SwitchName = 'Q' | 'M' | 'N' | 'A' | 'B' | 'C' | 'D' | 'E';
export const SWITCHES: readonly SwitchName[] = ['Q', 'M', 'N', 'A', 'B', 'C', 'D', 'E'];
/** Q, M and N keep their value (each press flips it). */
export const MEMORY_SWITCHES: readonly SwitchName[] = ['Q', 'M', 'N'];
/** A to E are 1 only while pressed. */
export const MOMENTARY_SWITCHES: readonly SwitchName[] = ['A', 'B', 'C', 'D', 'E'];

/** The switches, and the 16-bit number the keypad last sent (absent: 0). */
export type SwitchValues = Record<SwitchName, 0 | 1> & { keypad?: number };
/** Power-up state: every switch at 0, the keypad sending 0000. */
export const ALL_ZERO: SwitchValues = { Q: 0, M: 0, N: 0, A: 0, B: 0, C: 0, D: 0, E: 0, keypad: 0 };

/** Switch connector (2 cables), left to right; the first position is unused. */
export const SWITCH_CONNECTOR: readonly (string | null)[] = [null, 'Q', "Q'", 'M', "M'", 'N', "N'", 'A', "A'", 'B', "B'", 'C', "C'", 'D', "D'", 'E', "E'"];
/** Output connector (2 cables): LEDs 0-7, an unused "X", segments a-g, DP. */
export const LED_CONNECTOR: readonly (string | null)[] = ['0', '1', '2', '3', '4', '5', '6', '7', null, 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'DP'];
/** Keypad connector (3 cables), left to right: bit 15 (most significant) to bit 0. */
export const KEYPAD_CONNECTOR: readonly string[] = Array.from({ length: 16 }, (_, k) => `K${15 - k}`);
/** Middle connector (3 cables): six switches with their complements, then LEDs 0-7. */
export const MIDDLE_CONNECTOR: readonly string[] = ['M', "M'", 'N', "N'", 'A', "A'", 'B', "B'", 'C', "C'", 'D', "D'", '0', '1', '2', '3', '4', '5', '6', '7'];
/** Hex display connector (3 cables), left to right: bit 15 (most significant) to bit 0. */
export const HEX_CONNECTOR: readonly string[] = Array.from({ length: 16 }, (_, k) => `L${15 - k}`);

/** How the trainer board is cabled to the breadboard. */
export type IoSetup = 'two-cables' | 'three-cables';
export const IO_SETUPS: readonly IoSetup[] = ['two-cables', 'three-cables'];
export const DEFAULT_SETUP: IoSetup = 'two-cables';

export type ConnectorId = 'switches' | 'leds' | 'keypad' | 'middle' | 'hex';

/**
 * Every connector of each setup, in one place. All sit in rows A-B of the top module, so three
 * holes of each column stay free. The columns are approximate, not yet checked on a real bench.
 */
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
};
export const IO_PLACEMENT = { module: 1, rows: ['A', 'B'] as readonly string[] };

/** The switches each setup brings to the breadboard: with 3 cables, Q and E are not connected. */
export const connectedSwitches = (setup: IoSetup): readonly SwitchName[] =>
  setup === 'two-cables' ? SWITCHES : (['M', 'N', 'A', 'B', 'C', 'D'] as const);
/** What a setup brings to the breadboard, counted from CONNECTOR_TABLE: one ribbon cable per connector. */
export interface SetupContents {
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
    cables: CONNECTOR_TABLE[setup].length,
    switches: new Set(infos.flatMap((i) => (i.what === 'switch' ? [i.name] : []))).size,
    leds: infos.filter((i) => i.what === 'led').length,
    segmentDisplay: infos.some((i) => i.what === 'segment'),
    keypad: infos.some((i) => i.what === 'keypad'),
    hexDisplay: infos.some((i) => i.what === 'hex'),
  };
}

/** Which parts of the trainer board a setup connects. */
export const setupConnects = (setup: IoSetup) => ({
  segments: setup === 'two-cables',
  keypad: setup === 'three-cables',
  hexDisplay: setup === 'three-cables',
});

/** What a trainer-board signal is, as data: the UI turns it into words. */
export type IoSignalInfo =
  | { what: 'switch'; name: string; inverted: boolean }
  | { what: 'led'; name: string }
  | { what: 'segment'; name: string }
  | { what: 'keypad'; bit: number }
  | { what: 'hex'; bit: number };

export function ioSignalInfo(name: string): IoSignalInfo {
  const k = /^K(\d+)$/.exec(name);
  if (k) return { what: 'keypad', bit: Number(k[1]) };
  const l = /^L(\d+)$/.exec(name);
  if (l) return { what: 'hex', bit: Number(l[1]) };
  if (/^[0-7]$/.test(name)) return { what: 'led', name };
  if (/^[a-g]$|^DP$/.test(name)) return { what: 'segment', name };
  return { what: 'switch', name: name.replace("'", ''), inverted: name.endsWith("'") };
}

/** The level an output signal (a switch, its complement, or a keypad bit) drives now. */
export function ioOutputLevel(name: string, values: SwitchValues): 0 | 1 {
  const info = ioSignalInfo(name);
  if (info.what === 'keypad') return (((values.keypad ?? 0) >> info.bit) & 1) as 0 | 1;
  const v = values[name.charAt(0) as SwitchName];
  return (name.endsWith("'") ? 1 - v : v) as 0 | 1;
}

export const IO_ELECTRICAL = {
  /** Example value: switch and keypad outputs are strong enough for chips and LEDs, too weak for relay coils. */
  driverOhms: 50,
  /** Example value: unconnected LED, segment and hex display inputs read 0. */
  pullDownOhms: 10000,
};

/** The part id used for the trainer board's outputs in warnings. */
export const IO_BOARD_ID = 'io-board';

export interface IoSignal {
  /** e.g. "A", "A'", "3", "d", "K7", "L12" */
  name: string;
  /** 'out' = a signal coming to your circuit (a switch, a keypad bit); 'in' = an LED, segment or hex display input. */
  kind: 'out' | 'in';
  col: number;
  node: string;
}

export interface IoConnector {
  id: ConnectorId;
  firstCol: number;
  /** The two breadboard rows its pins sit in. */
  rows: readonly string[];
  /** One label per column, as printed on the connector's label strip. */
  labels: string[];
}

export interface IoBoard {
  setup: IoSetup;
  signals: IoSignal[];
  connectors: IoConnector[];
  module: number;
  signalOfNode(node: string): IoSignal | undefined;
  /** Engine elements for the current switch and keypad values. */
  elements(values: SwitchValues): ResistorElement[];
  /** Take the connectors off the breadboard: their holes become free again. */
  detach(): void;
}

/** "A'" -> "A" with a bar over it, as printed on the board; other signals keep their name. */
export const display = (name: string) => (name.endsWith("'") ? `${name.slice(0, -1)}\u0305` : name);

/** What the label strip shows for a signal: "A̅", "3", "15" for keypad or hex display bit 15. */
export function stripLabel(name: string): string {
  const info = ioSignalInfo(name);
  if (info.what === 'keypad' || info.what === 'hex') return String(info.bit);
  return display(name);
}

/** The holes a setup's connectors take: every column of each connector, in rows A-B of the top module. */
export function setupHoles(setup: IoSetup): string[] {
  const { module, rows } = IO_PLACEMENT;
  return CONNECTOR_TABLE[setup].flatMap((c) => c.list.flatMap((_, i) => rows.map((row) => `M${module}.${row}${c.firstCol + i}`)));
}

/** Whether a signal comes from the trainer board to your circuit ('out') or goes to the board ('in'). */
const kindOf = (name: string): IoSignal['kind'] => {
  const what = ioSignalInfo(name).what;
  return what === 'switch' || what === 'keypad' ? 'out' : 'in';
};

/** Put the trainer board's connectors for `setup` on the breadboard. Their holes become taken. */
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
