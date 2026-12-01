/** Editing logic: what a click on a hole means while placing or moving; no React, so it can be tested. */
import type { Circuit } from '../circuit/circuit';
import { partRef } from '../circuit/labels';
import { dipRows, getType, pinsFromClicks, type ComponentType, type PartProps } from '../components/catalog';
import { msg, placementMsg, type Msg, type Text } from '../i18n';
import type { Point } from './layout';

export type Tool = 'select' | ComponentType;

/** A placement in progress: the holes clicked so far. */
export interface Pending {
  type: ComponentType;
  clicks: string[];
  /** Set when an existing part is being moved rather than a new one placed. */
  movingId?: string;
  /** For wires: corner positions so far (Shift+click). Shape only, not connections. */
  bends?: string[];
}

export type ClickOutcome =
  | { kind: 'pending'; pending: Pending; message: Text }
  | { kind: 'placed'; partId: string; message: Text }
  | { kind: 'moved'; partId: string; message: Text }
  /** The click was refused; `pending` is unchanged. */
  | { kind: 'refused'; pending: Pending | null; message: Text };

/** First instruction when a placing tool is chosen. */
export function firstInstruction(type: ComponentType): Msg {
  const def = getType(type);
  if (def.footprint.kind === 'dip') {
    const { upper } = dipRows(def.footprint.wide);
    return msg('ed.chipFirst', { pin: 2 * def.footprint.pinsPerSide, row: upper, columns: def.footprint.pinsPerSide });
  }
  if (def.footprint.kind === 'relay') return msg('ed.relayFirst');
  return msg('ed.partFirst', { type, pin: def.pins[0] });
}

/**
 * A part was removed: a move of that part is cancelled (null), so the next click starts afresh;
 * a placement or a move of another part stays as it was.
 */
export function pendingAfterRemove(pending: Pending | null, partId: string): Pending | null {
  return pending?.movingId === partId ? null : pending;
}

/** Start moving an existing part: its pins are clicked again, like placing it. */
export function startMove(circuit: Circuit, partId: string): { pending: Pending; message: Msg } | null {
  const part = circuit.getPart(partId);
  if (!part) return null;
  const def = getType(part.type);
  const ref = partRef(part, circuit);
  const message =
    def.footprint.kind === 'dip'
      ? msg('ed.moveChip', { ref, pin: 2 * def.footprint.pinsPerSide, row: dipRows(def.footprint.wide).upper })
      : def.footprint.kind === 'relay'
        ? msg('ed.moveRelay', { ref })
        : msg('ed.movePart', { ref, type: part.type, pin: def.pins[0] });
  return { pending: { type: part.type, clicks: [], movingId: partId }, message };
}

/** Backspace while drawing a wire: remove its last corner. Null if there is none. */
export function removeLastBend(pending: Pending | null): { pending: Pending; message: Msg } | null {
  if (!pending?.bends?.length) return null;
  const bends = pending.bends.slice(0, -1);
  return { pending: { ...pending, bends }, message: msg('ed.cornerRemoved', { left: bends.length }) };
}

const sameList = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((x, i) => x === b[i]);
const cornersText = (n: number) => msg('ed.corners', { n });

/** A click on a hole while placing or moving; for wires, Shift+click after the first end adds a corner (shape only). */
export function clickHole(
  circuit: Circuit,
  pending: Pending | null,
  tool: ComponentType,
  holeId: string,
  newProps: PartProps = {},
  options: { shift?: boolean } = {},
): ClickOutcome {
  const type = pending?.type ?? tool;
  const def = getType(type);
  const movingId = pending?.movingId;
  const refuse = (message: Text): ClickOutcome => ({ kind: 'refused', pending, message });

  if (type === 'wire' && options.shift && pending && pending.clicks.length === 1) {
    const bends = pending.bends ?? [];
    const last = bends.length ? bends[bends.length - 1] : pending.clicks[0];
    if (holeId === last) return refuse(msg('ed.cornerDuplicate'));
    const next = [...bends, holeId];
    return {
      kind: 'pending',
      pending: { ...pending, bends: next },
      message: msg('ed.cornerAt', { n: next.length, hole: holeId }),
    };
  }

  const taken = circuit.occupantOf(holeId);
  if (taken?.kind === 'fixed') return refuse([placementMsg({ code: 'hole-fixed', hole: holeId, occupant: taken.reservation.occupant }), msg('ed.pickEmpty')]);
  if (taken && taken.partId !== movingId) return refuse([placementMsg({ code: 'hole-taken', hole: holeId }), msg('ed.pickEmpty')]);

  const clicks = [...(pending?.clicks ?? []), holeId];
  if (clicks.length > 1 && clicks[clicks.length - 1] === clicks[0]) {
    return refuse(msg('ed.pickDifferent', { type, pin: def.pins[1] }));
  }

  const r = pinsFromClicks(type, clicks, circuit.breadboard);
  if (r.status === 'need-more') {
    const next = def.pins[clicks.length];
    return {
      kind: 'pending',
      pending: { type, clicks, movingId, bends: type === 'wire' ? [] : undefined },
      message: msg('ed.firstGoesIn', { type, pin: def.pins[0], hole: holeId, next, spacing: def.footprint.kind === 'line' ? def.footprint.spacing : null, wire: type === 'wire' }),
    };
  }
  if (r.status === 'error') return refuse(placementMsg(r.problem));

  const bends = type === 'wire' ? pending?.bends ?? [] : undefined;

  if (movingId) {
    const before = circuit.getPart(movingId);
    const oldBends = (before?.props.bends as string[] | undefined) ?? [];
    const moved = circuit.movePart(movingId, r.pins, bends ? { bends } : undefined);
    if (!moved.ok) return refuse(placementMsg(moved.problem));
    const part = circuit.getPart(movingId);
    if (!part) return refuse(placementMsg({ code: 'no-such-part', id: movingId }));
    const ref = partRef(part, circuit);
    const shapeChanged = bends !== undefined && !sameList(oldBends, bends);
    if (moved.changes.length === 0) {
      return shapeChanged
        ? { kind: 'moved', partId: movingId, message: [msg('ed.reshaped', { ref }), cornersText(bends.length)] }
        : { kind: 'moved', partId: movingId, message: msg('ed.sameHoles', { ref }) };
    }
    // Chips and relays move as one piece: name only the pin they are placed by, not every pin.
    const anchor = def.footprint.kind === 'dip' ? String(2 * def.footprint.pinsPerSide) : def.footprint.kind === 'relay' ? 'coilE' : null;
    const anchorChange = anchor ? moved.changes.find((c) => c.pin === anchor) : undefined;
    const movedMsg = !anchorChange
      ? msg('ed.moved', { ref, type: part.type, changes: moved.changes })
      : def.footprint.kind === 'dip'
        ? msg('ed.movedChip', { ref, pin: Number(anchor), from: anchorChange.from, to: anchorChange.to })
        : msg('ed.movedRelay', { ref, from: anchorChange.from, to: anchorChange.to });
    return { kind: 'moved', partId: movingId, message: shapeChanged ? [movedMsg, cornersText(bends.length)] : movedMsg };
  }

  const verdict = circuit.checkPlacement(type, r.pins);
  if (!verdict.ok) return refuse(placementMsg(verdict.problem));
  const part = circuit.addPart(type, r.pins, bends?.length ? { ...newProps, bends } : newProps);
  return { kind: 'placed', partId: part.id, message: msg('ed.placed', { ref: partRef(part, circuit) }) };
}

/* Reshaping a wire by dragging its corners: the ends never move, and nothing changes until it is dropped on the board. */

/** A drag only starts once the pointer has moved this far, in screen pixels, so a plain click still selects. */
export const DRAG_THRESHOLD_PX = 4;

/** Where a press on a selected wire landed: on a corner, or on the stretch after path point `index`. */
export type BendTarget = { kind: 'corner'; index: number } | { kind: 'segment'; index: number };

/** A wire corner being dragged. `index` is its place in the corner list; `inserted` if this drag made it. */
export interface BendDrag {
  partId: string;
  index: number;
  inserted: boolean;
  /** The pointer, in board units: the corner follows it until it is dropped on a hole. */
  at: Point;
}

export const movedEnough = (from: Point, to: Point, threshold = DRAG_THRESHOLD_PX) => Math.hypot(to.x - from.x, to.y - from.y) >= threshold;

export const wireCorners = (circuit: Circuit, partId: string): string[] => (circuit.getPart(partId)?.props.bends as string[] | undefined) ?? [];

const distToSegment = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

/** What a press at `p` on a wire grabs: a corner within `grab`, else the nearest stretch; null near the ends. */
export function bendTarget(path: Point[], p: Point, grab: number): BendTarget | null {
  const near = (q: Point) => Math.hypot(p.x - q.x, p.y - q.y) <= grab;
  if (near(path[0]) || near(path[path.length - 1])) return null;
  for (let i = 1; i < path.length - 1; i++) if (near(path[i])) return { kind: 'corner', index: i - 1 };
  let best = 0;
  for (let i = 1; i < path.length - 1; i++) if (distToSegment(p, path[i], path[i + 1]) < distToSegment(p, path[best], path[best + 1])) best = i;
  return { kind: 'segment', index: best };
}

/** Start dragging: an existing corner, or a new one inserted on the stretch that was grabbed. */
export function startBendDrag(circuit: Circuit, partId: string, target: BendTarget, at: Point): BendDrag | null {
  if (circuit.getPart(partId)?.type !== 'wire') return null;
  if (target.kind === 'corner') return target.index < wireCorners(circuit, partId).length ? { partId, index: target.index, inserted: false, at } : null;
  return { partId, index: target.index, inserted: true, at };
}

/** The wire's path while dragging, in board units: the dragged corner follows the pointer. */
export function dragPath(circuit: Circuit, drag: BendDrag, holeAt: (holeId: string) => Point | undefined): Point[] {
  const part = circuit.getPart(drag.partId);
  if (!part) return [];
  const corners: (Point | undefined)[] = wireCorners(circuit, drag.partId).map(holeAt);
  corners.splice(drag.index, drag.inserted ? 0 : 1, drag.at);
  return [holeAt(part.pins.end1), ...corners, holeAt(part.pins.end2)].filter((q): q is Point => !!q);
}

/** The hole nearest to `p`, or null if none is within `maxDist` (the pointer is off the board's holes). */
export function nearestHole(holes: Map<string, Point>, p: Point, maxDist: number): string | null {
  let best: string | null = null;
  let bestDist = maxDist;
  for (const [id, q] of holes) {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= bestDist) {
      best = id;
      bestDist = d;
    }
  }
  return best;
}

export interface BendOutcome {
  changed: boolean;
  message: Text;
}

/** Leave the wire as it was. */
export function cancelBendDrag(circuit: Circuit, drag: BendDrag): BendOutcome {
  const part = circuit.getPart(drag.partId);
  return { changed: false, message: msg('ed.unchanged', { ref: part ? partRef(part, circuit) : null }) };
}

/** Drop the corner on `holeId`; null means it was let go off the board, which cancels the drag. */
export function finishBendDrag(circuit: Circuit, drag: BendDrag, holeId: string | null): BendOutcome {
  const part = circuit.getPart(drag.partId);
  if (!part || holeId === null) return cancelBendDrag(circuit, drag);
  const ref = partRef(part, circuit);
  const before = wireCorners(circuit, drag.partId);
  const after = [...before];
  after.splice(drag.index, drag.inserted ? 0 : 1, holeId);
  const path = [part.pins.end1, ...after, part.pins.end2];
  const at = drag.index + 1;
  if (path[at - 1] === holeId || path[at + 1] === holeId) {
    const neighbour = path[at - 1] === holeId ? at - 1 : at + 1;
    const end = neighbour === 0 || neighbour === path.length - 1;
    return { changed: false, message: [msg('ed.cornerUseless', { end }), msg('ed.unchanged', { ref })] };
  }
  if (sameList(before, after)) return { changed: false, message: msg('ed.unchanged', { ref }) };
  circuit.setProp(drag.partId, 'bends', after);
  return { changed: true, message: [drag.inserted ? msg('ed.cornerAdded', { hole: holeId }) : msg('ed.cornerMoved', { hole: holeId }), cornersText(after.length)] };
}

/** Double-click on a corner: remove it. */
export function removeCorner(circuit: Circuit, partId: string, index: number): BendOutcome {
  const part = circuit.getPart(partId);
  const before = wireCorners(circuit, partId);
  if (!part || index < 0 || index >= before.length) return { changed: false, message: msg('ed.noCorner') };
  const after = before.filter((_, i) => i !== index);
  circuit.setProp(partId, 'bends', after);
  return { changed: true, message: [msg('ed.cornerRemovedAt', { hole: before[index] }), cornersText(after.length)] };
}
