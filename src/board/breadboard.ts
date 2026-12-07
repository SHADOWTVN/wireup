/** Breadboard geometry and connectivity. */

export const SUPPLY_PLUS = 'SUPPLY+';
export const SUPPLY_GROUND = 'SUPPLY-';

export type TopRow = 'A' | 'B' | 'C' | 'D' | 'E';
export type BottomRow = 'F' | 'G' | 'H' | 'I' | 'J';
export type Row = TopRow | BottomRow;
export type Polarity = '+' | '-';
export type RailSide = 'L' | 'R';

export interface BreadboardConfig {
  modules: number;
  columns: number;
  splitAfterColumn: number;
  railGroupStarts: number[];
  railGroupSize: number;
}

export const DEFAULT_CONFIG: BreadboardConfig = {
  modules: 4,
  columns: 64,
  splitAfterColumn: 32,
  // Drawing only: each half-line is one node.
  railGroupStarts: [3, 9, 15, 21, 27, 34, 40, 46, 52, 58],
  railGroupSize: 5,
};

export const TOP_ROWS: readonly TopRow[] = ['A', 'B', 'C', 'D', 'E'];
export const BOTTOM_ROWS: readonly BottomRow[] = ['F', 'G', 'H', 'I', 'J'];

export const RAIL_LINES = [
  { polarity: '+', colorName: 'red', supplyNode: SUPPLY_PLUS, bridgeColor: 'red' },
  { polarity: '-', colorName: 'blue', supplyNode: SUPPLY_GROUND, bridgeColor: 'black' },
] as const;

export interface TerminalHole {
  id: string;
  kind: 'terminal';
  module: number;
  row: Row;
  col: number;
  half: 'top' | 'bottom';
  node: string;
}

export interface RailHole {
  id: string;
  kind: 'rail';
  module: number;
  polarity: Polarity;
  col: number;
  side: RailSide;
  node: string;
}

export type Hole = TerminalHole | RailHole;

export interface BoardNode {
  id: string;
  holeIds: string[];
}

export interface FixedConnection {
  id: string;
  a: string;
  b: string;
  kind: 'bridge' | 'supply' | 'link';
  color?: 'red' | 'black';
  holes?: [string, string];
}

export type Occupancy =
  | { kind: 'bridge' }
  /** A pin of the I/O board's connector; `signal` is null for an unused position. */
  | { kind: 'io-pin'; connector: 'switches' | 'leds' | 'keypad' | 'middle' | 'hex' | 'control'; signal: string | null };

export interface Reservation {
  id: string;
  occupant: Occupancy;
}

export interface Breadboard {
  config: BreadboardConfig;
  holes: Map<string, Hole>;
  nodes: Map<string, BoardNode>;
  fixedConnections: FixedConnection[];
  reservedHoles: Map<string, Reservation>;
  supply: { plus: string; ground: string; volts: number };
  getHole(holeId: string): Hole | undefined;
  nodeOfHole(holeId: string): string | undefined;
  getNode(nodeId: string): BoardNode | undefined;
  /** Never crosses the channel. */
  stepHole(holeId: string, dRow: number, dCol: number): string | undefined;
}

export function createBreadboard(userConfig: Partial<BreadboardConfig> = {}): Breadboard {
  const config: BreadboardConfig = { ...DEFAULT_CONFIG, ...userConfig };
  const holes = new Map<string, Hole>();
  const nodes = new Map<string, BoardNode>();

  const addNode = (id: string) => nodes.set(id, { id, holeIds: [] });
  const addHole = (hole: Hole) => {
    holes.set(hole.id, hole);
    (nodes.get(hole.node) as BoardNode).holeIds.push(hole.id);
  };
  const railSideOf = (col: number): RailSide => (col <= config.splitAfterColumn ? 'L' : 'R');

  for (let m = 1; m <= config.modules; m++) {
    // Each column's five holes are one node.
    for (let col = 1; col <= config.columns; col++) {
      const topId = `M${m}.top.${col}`;
      const botId = `M${m}.bot.${col}`;
      addNode(topId);
      addNode(botId);
      for (const row of TOP_ROWS) addHole({ id: `M${m}.${row}${col}`, kind: 'terminal', module: m, row, col, half: 'top', node: topId });
      for (const row of BOTTOM_ROWS) addHole({ id: `M${m}.${row}${col}`, kind: 'terminal', module: m, row, col, half: 'bottom', node: botId });
    }

    // Each rail line is two halves.
    for (const line of RAIL_LINES) {
      for (const side of ['L', 'R'] as const) {
        addNode(`R${m}.${line.polarity}${side}`);
      }
      for (const start of config.railGroupStarts) {
        for (let k = 0; k < config.railGroupSize; k++) {
          const col = start + k;
          if (col > config.columns) continue;
          const side = railSideOf(col);
          addHole({ id: `R${m}.${line.polarity}${col}`, kind: 'rail', module: m, polarity: line.polarity, col, side, node: `R${m}.${line.polarity}${side}` });
        }
      }
    }
  }

  const fixedConnections: FixedConnection[] = [];
  const reservedHoles = new Map<string, Reservation>();
  for (let m = 1; m <= config.modules; m++) {
    for (const line of RAIL_LINES) {
      const p = line.polarity;
      // Bridges join the two halves of each rail line.
      const cols = { L: [] as number[], R: [] as number[] };
      holes.forEach((h) => {
        if (h.kind === 'rail' && h.module === m && h.polarity === p) cols[h.side].push(h.col);
      });
      const fromHole = `R${m}.${p}${Math.max(...cols.L)}`;
      const toHole = `R${m}.${p}${Math.min(...cols.R)}`;
      const id = `bridge-R${m}${p}`;
      fixedConnections.push({
        id, a: `R${m}.${p}L`, b: `R${m}.${p}R`, kind: 'bridge', color: line.bridgeColor, holes: [fromHole, toHole],
      });
      const reservation: Reservation = { id, occupant: { kind: 'bridge' } };
      reservedHoles.set(fromHole, reservation);
      reservedHoles.set(toHole, reservation);

      if (m === 1) {
        fixedConnections.push({ id: `supply${p}`, a: line.supplyNode, b: `R1.${p}R`, kind: 'supply' });
      } else {
        fixedConnections.push({ id: `link-R${m}${p}`, a: `R${m - 1}.${p}R`, b: `R${m}.${p}R`, kind: 'link' });
      }
    }
  }

  const stepHole = (holeId: string, dRow: number, dCol: number): string | undefined => {
    const h = holes.get(holeId);
    if (!h) return undefined;
    let id: string;
    if (h.kind === 'terminal') {
      const rows: readonly Row[] = h.half === 'top' ? TOP_ROWS : BOTTOM_ROWS;
      const ri = rows.indexOf(h.row) + dRow;
      if (ri < 0 || ri >= rows.length) return undefined;
      id = `M${h.module}.${rows[ri]}${h.col + dCol}`;
    } else {
      if (dRow !== 0) return undefined;
      id = `R${h.module}.${h.polarity}${h.col + dCol}`;
    }
    return holes.has(id) ? id : undefined;
  };

  return {
    config,
    holes,
    nodes,
    fixedConnections,
    reservedHoles,
    // Example value.
    supply: { plus: SUPPLY_PLUS, ground: SUPPLY_GROUND, volts: 5 },
    getHole: (id) => holes.get(id),
    nodeOfHole: (id) => holes.get(id)?.node,
    getNode: (id) => nodes.get(id),
    stepHole,
  };
}
