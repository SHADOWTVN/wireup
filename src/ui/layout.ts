/** Layout in SVG units, pure geometry: one hole pitch is 10 units (2.54 mm); rows E and F are 3 pitches apart. */
import { BOTTOM_ROWS, TOP_ROWS, type Breadboard, type Row } from '../board/breadboard';

export const PITCH = 10;

export interface Point {
  x: number;
  y: number;
}

export interface ModuleBody {
  module: number;
  x: number;
  y: number;
  w: number;
  h: number;
  channelY: number;
  channelH: number;
}

export interface RailBody {
  module: number;
  x: number;
  y: number;
  w: number;
  h: number;
  plusY: number;
  minusY: number;
  redLineY: number;
  blueLineY: number;
  /** Printed line segments [x1, x2]; the gap marks the split. */
  segments: [number, number][];
  signXs: number[];
}

export interface Label extends Point {
  text: string;
  kind: 'row' | 'col';
}

export interface FixedWire {
  id: string;
  color: string;
  a: Point;
  b: Point;
}

export interface Layout {
  pitch: number;
  width: number;
  height: number;
  hole: Map<string, Point>;
  moduleBodies: ModuleBody[];
  railBodies: RailBody[];
  fixedWires: FixedWire[];
  labels: Label[];
}

export function computeLayout(board: Breadboard): Layout {
  const P = PITCH;
  const cfg = board.config;
  const left = 4 * P;
  const top = 2 * P;
  const stride = 18 * P;
  const xOf = (col: number) => left + (col - 1) * P;
  const xFirst = xOf(1);
  const xLast = xOf(cfg.columns);
  const bodyX = xFirst - 2.6 * P;
  const bodyW = xLast - xFirst + 5.2 * P;

  const hole = new Map<string, Point>();
  const moduleBodies: ModuleBody[] = [];
  const railBodies: RailBody[] = [];
  const labels: Label[] = [];

  for (let m = 1; m <= cfg.modules; m++) {
    const yA = top + 1.6 * P + (m - 1) * stride;
    const rowY = {} as Record<Row, number>;
    TOP_ROWS.forEach((row, k) => (rowY[row] = yA + k * P));
    const yF = rowY.E + 3 * P;
    BOTTOM_ROWS.forEach((row, k) => (rowY[row] = yF + k * P));
    const yJ = rowY.J;

    moduleBodies.push({ module: m, x: bodyX, y: yA - 1.6 * P, w: bodyW, h: yJ - yA + 3.2 * P, channelY: rowY.E + 0.9 * P, channelH: 1.2 * P });

    for (const row of [...TOP_ROWS, ...BOTTOM_ROWS]) {
      labels.push({ x: xFirst - 1.6 * P, y: rowY[row], text: row, kind: 'row' });
      labels.push({ x: xLast + 1.6 * P, y: rowY[row], text: row, kind: 'row' });
      for (let col = 1; col <= cfg.columns; col++) hole.set(`M${m}.${row}${col}`, { x: xOf(col), y: rowY[row] });
    }
    // Every column is numbered: odd numbers above row A, even below row J.
    for (let col = 1; col <= cfg.columns; col++) {
      labels.push({ x: xOf(col), y: col % 2 === 1 ? yA - 1.0 * P : yJ + 1.0 * P, text: String(col), kind: 'col' });
    }

    // Power strip below the module: red (+) line above blue (-) line.
    const yPlus = yJ + 3 * P;
    const yMinus = yJ + 4 * P;
    const breakLeft = xOf(cfg.splitAfterColumn) - 0.5 * P;
    const breakRight = xOf(cfg.splitAfterColumn + 1) + 0.5 * P;
    railBodies.push({
      module: m,
      x: bodyX,
      y: yJ + 2 * P,
      w: bodyW,
      h: 3 * P,
      plusY: yPlus,
      minusY: yMinus,
      redLineY: yPlus - 0.62 * P,
      blueLineY: yMinus + 0.62 * P,
      segments: [
        [bodyX + 3 * P, breakLeft],
        [breakRight, bodyX + bodyW - 3 * P],
      ],
      signXs: [xFirst - 1.6 * P, xLast + 1.6 * P],
    });
    board.holes.forEach((h, id) => {
      if (h.kind === 'rail' && h.module === m) hole.set(id, { x: xOf(h.col), y: h.polarity === '+' ? yPlus : yMinus });
    });
  }

  const fixedWires: FixedWire[] = board.fixedConnections
    .filter((fc) => fc.holes)
    .map((fc) => {
      const [h0, h1] = fc.holes as [string, string];
      return { id: fc.id, color: fc.color ?? 'red', a: hole.get(h0) as Point, b: hole.get(h1) as Point };
    });

  const last = railBodies[railBodies.length - 1];
  return { pitch: P, width: bodyX * 2 + bodyW, height: last.y + last.h + 1.5 * P, hole, moduleBodies, railBodies, fixedWires, labels };
}
