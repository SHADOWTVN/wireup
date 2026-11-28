/** Placement rules: where each part's pins may go, and how clicks become pins. */
import { BOTTOM_ROWS, TOP_ROWS, type Breadboard } from '../board/breadboard';
import { getType } from './registry';
import type { ComponentDef, ComponentType, PlacementProblem } from './types';

/** [rows, columns] */
const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];

function lineFits(def: ComponentDef, pins: Record<string, string>, board: Breadboard, spacing: number): boolean {
  return DIRECTIONS.some(([dr, dc]) =>
    def.pins.every((pin, i) => i === 0 || board.stepHole(pins[def.pins[i - 1]], dr * spacing, dc * spacing) === pins[pin]),
  );
}

/**
 * A chip straddles the channel, notch on the left: pins 1-7 along row F left to right, 8-14 along row E
 * right to left. A wide (0.6-inch) chip has its pins in rows H and D, and its body covers E, F and G.
 */
export function dipRows(wide = false): { lower: string; upper: string } {
  return wide ? { lower: BOTTOM_ROWS[2], upper: TOP_ROWS[TOP_ROWS.length - 2] } : { lower: BOTTOM_ROWS[0], upper: TOP_ROWS[TOP_ROWS.length - 1] };
}

/** A chip is placed by its upper-left (highest-numbered) pin; it extends to the right, pin 1 below the clicked hole. */
function dipPins(upperLeft: string, board: Breadboard, pinsPerSide: number, wide = false): ClickResult {
  const n = 2 * pinsPerSide;
  const h = board.getHole(upperLeft);
  const { lower, upper } = dipRows(wide);
  if (!h || h.kind !== 'terminal' || h.row !== upper) {
    return { status: 'error', problem: { code: 'dip-row', pin: n, upper, lower, wide } };
  }
  if (h.col + pinsPerSide - 1 > board.config.columns) {
    return { status: 'error', problem: { code: 'dip-off-board', columns: pinsPerSide } };
  }
  const pins: Record<string, string> = {};
  for (let k = 1; k <= pinsPerSide; k++) pins[String(k)] = `M${h.module}.${lower}${h.col + k - 1}`;
  for (let k = pinsPerSide + 1; k <= n; k++) pins[String(k)] = `M${h.module}.${upper}${h.col + n - k}`;
  return { status: 'ok', pins };
}

/** The holes under a placed part's body, where no lead can go (only a wide chip has any). */
export function coveredHoles(type: ComponentType, pins: Record<string, string>, board: Breadboard): string[] {
  const def = getType(type);
  if (def.footprint.kind !== 'dip' || !def.footprint.wide) return [];
  const first = board.getHole(pins['1']);
  if (!first || first.kind !== 'terminal') return [];
  const rows = [...TOP_ROWS, ...BOTTOM_ROWS] as string[];
  const { lower, upper } = dipRows(true);
  const between = rows.slice(rows.indexOf(upper) + 1, rows.indexOf(lower));
  const out: string[] = [];
  for (let k = 0; k < def.footprint.pinsPerSide; k++) for (const row of between) out.push(`M${first.module}.${row}${first.col + k}`);
  return out;
}

/**
 * A relay sits in rows E and F, next to the channel, coil on the left
 * (example footprint, see relay.ts). Click either coil pin; the rest follows
 * at +6, +8 and +10 columns.
 */
function relayPins(firstHole: string, board: Breadboard): ClickResult {
  const h = board.getHole(firstHole);
  const upper = TOP_ROWS[TOP_ROWS.length - 1];
  const lower = BOTTOM_ROWS[0];
  if (!h || h.kind !== 'terminal' || (h.row !== upper && h.row !== lower)) {
    return { status: 'error', problem: { code: 'relay-row', upper, lower } };
  }
  const x = h.col;
  if (x + 10 > board.config.columns) return { status: 'error', problem: { code: 'relay-off-board', columns: 11 } };
  const at = (row: string, col: number) => `M${h.module}.${row}${col}`;
  return {
    status: 'ok',
    pins: {
      coilE: at(upper, x), coilF: at(lower, x),
      restE: at(upper, x + 6), poleE: at(upper, x + 8), activeE: at(upper, x + 10),
      restF: at(lower, x + 6), poleF: at(lower, x + 8), activeF: at(lower, x + 10),
    },
  };
}

/** Why the pins don't fit the part's footprint, or null. */
export function footprintProblem(type: ComponentType, pins: Record<string, string>, board: Breadboard): PlacementProblem | null {
  const def = getType(type);
  if (def.footprint.kind === 'relay') {
    const expected = relayPins(pins.coilE, board);
    if (expected.status !== 'ok') return expected.status === 'error' ? expected.problem : { code: 'pin-missing', type, pin: 'coilE' };
    return def.pins.every((p) => expected.pins[p] === pins[p]) ? null : { code: 'relay-mismatch' };
  }
  if (def.footprint.kind === 'dip') {
    const top = 2 * def.footprint.pinsPerSide;
    const expected = dipPins(pins[String(top)], board, def.footprint.pinsPerSide, def.footprint.wide);
    if (expected.status !== 'ok') return expected.status === 'error' ? expected.problem : { code: 'pin-missing', type, pin: String(top) };
    const { upper, lower } = dipRows(def.footprint.wide);
    return def.pins.every((p) => expected.pins[p] === pins[p]) ? null : { code: 'dip-mismatch', pin: top, upper, lower };
  }
  if (def.footprint.kind !== 'line') return null;
  const { spacing } = def.footprint;
  if (lineFits(def, pins, board, spacing)) return null;
  return { code: 'line-mismatch', type, spacing };
}

export type ClickResult =
  | { status: 'need-more' }
  | { status: 'error'; problem: PlacementProblem }
  | { status: 'ok'; pins: Record<string, string> };

/** Given the holes clicked so far, work out the part's pins. */
export function pinsFromClicks(type: ComponentType, clicks: string[], board: Breadboard): ClickResult {
  const def = getType(type);
  if (def.footprint.kind === 'dip') {
    return clicks.length < 1 ? { status: 'need-more' } : dipPins(clicks[0], board, def.footprint.pinsPerSide, def.footprint.wide);
  }
  if (def.footprint.kind === 'relay') return clicks.length < 1 ? { status: 'need-more' } : relayPins(clicks[0], board);
  if (def.footprint.kind === 'any') {
    if (clicks.length < def.pins.length) return { status: 'need-more' };
    const pins: Record<string, string> = {};
    def.pins.forEach((p, i) => (pins[p] = clicks[i]));
    return { status: 'ok', pins };
  }
  // 'line': first click = first pin, second click sets the direction.
  if (clicks.length < 2) return { status: 'need-more' };
  const s = def.footprint.spacing;
  const dir = DIRECTIONS.find(([dr, dc]) => board.stepHole(clicks[0], dr * s, dc * s) === clicks[1]);
  if (!dir) {
    return { status: 'error', problem: { code: 'line-second', type, spacing: s } };
  }
  const pins: Record<string, string> = {};
  let hole: string | undefined = clicks[0];
  for (let i = 0; i < def.pins.length; i++) {
    if (i > 0) hole = board.stepHole(hole as string, dir[0] * s, dir[1] * s);
    if (!hole) return { status: 'error', problem: { code: 'line-no-hole', type, pin: def.pins[i] } };
    pins[def.pins[i]] = hole;
  }
  return { status: 'ok', pins };
}

/** Holes that could be the second click of a 'line' part, given the first. */
export function secondClickOptions(type: ComponentType, firstHole: string, board: Breadboard): string[] {
  const def = getType(type);
  if (def.footprint.kind !== 'line') return [];
  const s = def.footprint.spacing;
  return DIRECTIONS.map(([dr, dc]) => board.stepHole(firstHole, dr * s, dc * s))
    .filter((id): id is string => !!id && pinsFromClicks(type, [firstHole, id], board).status === 'ok');
}
