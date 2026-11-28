/**
 * Undo and redo: a list of board changes, each kept as the circuit's state before and after it.
 * Only what is built counts (placing, moving, removing, reshaping, clearing, loading, and the
 * trainer board's cable setup); pressing switches, the power, the clock and the keypad are not. No React, so it can be tested.
 */
import type { IoSetup } from '../board/ioboard';
import type { CircuitState } from './circuit';
import { partRefIn, type PartRef } from './labels';

/** What a step did, as data: the UI turns it into words ("Wire 3 placed"). */
export type StepWhat =
  | { kind: 'placed' | 'moved' | 'removed' | 'reshaped'; ref: PartRef }
  | { kind: 'cleared' }
  | { kind: 'loaded'; name: string }
  | { kind: 'setup'; setup: IoSetup }
  | { kind: 'changed' };

/** The circuit, and the setup when the trainer board is attached. */
export type BenchState = CircuitState & { setup?: IoSetup };

export interface Step {
  what: StepWhat;
  before: BenchState;
  after: BenchState;
}

export interface History {
  /** Oldest first; the last one is undone next. */
  past: Step[];
  /** The steps undone, the last one redone next. */
  future: Step[];
}

/** How many steps are kept: the oldest go first. */
export const HISTORY_LIMIT = 100;

export const emptyHistory = (): History => ({ past: [], future: [] });

/** A new change: it goes on top, and the steps that were undone can no longer be redone. */
export function record(h: History, step: Step, limit = HISTORY_LIMIT): History {
  return { past: [...h.past, step].slice(-limit), future: [] };
}

export function undo(h: History): { history: History; step: Step } | null {
  const step = h.past.at(-1);
  return step ? { history: { past: h.past.slice(0, -1), future: [...h.future, step] }, step } : null;
}

export function redo(h: History): { history: History; step: Step } | null {
  const step = h.future.at(-1);
  return step ? { history: { past: [...h.past, step], future: h.future.slice(0, -1) }, step } : null;
}

const key = (s: BenchState) => JSON.stringify([s.parts, s.setup ?? null]);

/** Whether two states hold the same parts in the same holes with the same shape, and the same setup. */
export const sameBoard = (a: BenchState, b: BenchState): boolean => key(a) === key(b);

/** What changed from `before` to `after`: the setup, or the one part it touched. */
export function describeStep(before: BenchState, after: BenchState): StepWhat {
  if (before.setup !== after.setup && after.setup && JSON.stringify(before.parts) === JSON.stringify(after.parts)) return { kind: 'setup', setup: after.setup };
  const was = new Map(before.parts.map((p) => [p.id, p]));
  const is = new Map(after.parts.map((p) => [p.id, p]));
  const added = after.parts.filter((p) => !was.has(p.id));
  const removed = before.parts.filter((p) => !is.has(p.id));
  const changed = after.parts.filter((p) => was.has(p.id) && JSON.stringify(p) !== JSON.stringify(was.get(p.id)));
  if (added.length + removed.length + changed.length !== 1) return { kind: 'changed' };
  if (added.length) return { kind: 'placed', ref: partRefIn(added[0], after.parts) };
  if (removed.length) return { kind: 'removed', ref: partRefIn(removed[0], before.parts) };
  const part = changed[0];
  const old = was.get(part.id)!;
  const moved = Object.keys(part.pins).some((pin) => part.pins[pin] !== old.pins[pin]);
  return { kind: moved ? 'moved' : 'reshaped', ref: partRefIn(part, after.parts) };
}

/** The history of one circuit: call `note` after every change; `undo` and `redo` put the board back. */
export interface Tracker {
  /** The circuit may have changed: record it, named by `what` or by what changed. Returns whether a step was added. */
  note(what?: StepWhat): boolean;
  undo(): StepWhat | null;
  redo(): StepWhat | null;
  /** What undo and redo would do next, or null. */
  nextUndo(): StepWhat | null;
  nextRedo(): StepWhat | null;
}

/** What a tracker records: a circuit, or the circuit with the trainer board's setup. */
export interface Undoable {
  state(): BenchState;
  restore(state: BenchState): void;
}

export function createTracker(circuit: Undoable, limit = HISTORY_LIMIT): Tracker {
  let h = emptyHistory();
  let last = circuit.state();
  const go = (r: { history: History; step: Step } | null, to: 'before' | 'after') => {
    if (!r) return null;
    h = r.history;
    circuit.restore(r.step[to]);
    last = circuit.state();
    return r.step.what;
  };
  return {
    note: (what) => {
      const now = circuit.state();
      if (sameBoard(now, last)) return false;
      h = record(h, { what: what ?? describeStep(last, now), before: last, after: now }, limit);
      last = now;
      return true;
    },
    undo: () => go(undo(h), 'before'),
    redo: () => go(redo(h), 'after'),
    nextUndo: () => h.past.at(-1)?.what ?? null,
    nextRedo: () => h.future.at(-1)?.what ?? null,
  };
}
