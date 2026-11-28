/** Drawing order, lowest first: chips under wires (as on a real breadboard), switches on top so they stay clickable. */
import type { ComponentType, Part } from '../components/catalog';

const DRAW_ORDER: Record<ComponentType, number> = { ic7408: 0, ic7432: 0, ic7404: 0, ic7486: 0, ic4511: 0, ic74283: 0, ic7402: 0, ic74257: 0, ic74573: 0, ic74574: 0, ic62256: 0, relay: 0, wire: 1, resistor: 2, led: 3, microswitch: 4 };

/** Parts sorted for drawing; placement order is kept within each kind of part. */
export function drawingOrder(parts: Part[]): Part[] {
  return parts
    .map((p, i) => ({ p, i }))
    .sort((a, b) => DRAW_ORDER[a.p.type] - DRAW_ORDER[b.p.type] || a.i - b.i)
    .map(({ p }) => p);
}
