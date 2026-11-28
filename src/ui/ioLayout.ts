/** Where the trainer board's connectors and ribbon cables are drawn on the breadboard. Pure geometry. */
import type { IoBoard } from '../board/ioboard';
import type { Layout } from './layout';

export interface ConnectorDrawing {
  id: string;
  x0: number;
  x1: number;
  yTop: number;
  yBottom: number;
  labels: { x: number; text: string }[];
}

export function connectorDrawings(layout: Layout, io: IoBoard): ConnectorDrawing[] {
  const P = layout.pitch;
  return io.connectors.map((c) => {
    const hole = (col: number, row: string) => layout.hole.get(`M${io.module}.${row}${col}`);
    const first = hole(c.firstCol, c.rows[0]);
    const last = hole(c.firstCol + c.labels.length - 1, c.rows[c.rows.length - 1]);
    if (!first || !last) throw new Error('connector outside the board');
    return {
      id: c.id,
      x0: first.x - 0.5 * P,
      x1: last.x + 0.5 * P,
      yTop: first.y - 0.55 * P,
      yBottom: last.y + 0.55 * P,
      labels: c.labels.map((text, i) => ({ x: (hole(c.firstCol + i, c.rows[0]) as { x: number }).x, text })),
    };
  });
}

/** The column numbers a ribbon cable passes over: drawn again on top of it, so they stay readable. */
export function numbersOverRibbons(layout: Layout, drawings: ConnectorDrawing[]): Layout['labels'] {
  return layout.labels.filter((l) => l.kind === 'col' && drawings.some((d) => l.y < d.yTop && l.x >= d.x0 && l.x <= d.x1));
}
