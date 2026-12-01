/**
 * Time: only relays have delays. The clock jumps from one relay event to the next: solve with relays
 * held, compare each coil current with its thresholds, and move a relay once its delay has passed
 * (cancelled if the current changes back). Example values: pull-in 5 ms, drop-out 3 ms.
 */
import type { Circuit } from '../circuit/circuit';
import { getType, type RelayInfo } from '../components/catalog';
import type { BenchResult } from './bench';

/** Example values. */
export const RELAY_TIMING = { pullInMs: 5, dropOutMs: 3 };
/**
 * A limit on relay events in one advance. Relay delays already limit the events per frame (a relay
 * moves at most once per 3 ms of clock), so this only guards against a bug that would create endless
 * events at the same moment.
 */
const MAX_EVENTS_PER_ADVANCE = 20000;
/** How much history the time graph keeps, in simulated ms. */
export const TRACE_WINDOW_MS = 200;

export interface RelayClock {
  energized: boolean;
  /** When the armature will move, in ms; null if it is not about to move. */
  pendingAt: number | null;
}

export interface TraceSample {
  t: number;
  currentA: number;
  energized: boolean;
}

export interface TimeState {
  /** Simulated time, in ms. */
  t: number;
  relays: Record<string, RelayClock>;
  /** Recent coil current of each relay, for the time graph. */
  trace: Record<string, TraceSample[]>;
}

export interface RelayEvent {
  t: number;
  relayId: string;
  energized: boolean;
}

export function createTimeState(): TimeState {
  return { t: 0, relays: {}, trace: {} };
}

/** Each relay's position, as the bench needs it. */
export function relayPositions(st: TimeState): Record<string, boolean> {
  return Object.fromEntries(Object.entries(st.relays).map(([id, r]) => [id, r.energized]));
}

export function hasPending(st: TimeState): boolean {
  return Object.values(st.relays).some((r) => r.pendingAt !== null);
}

/** Start the clock again from 0 without changing anything physical. */
export function resetClock(st: TimeState): void {
  for (const r of Object.values(st.relays)) if (r.pendingAt !== null) r.pendingAt -= st.t;
  st.t = 0;
  st.trace = {};
}

function record(st: TimeState, id: string, currentA: number, energized: boolean) {
  const list = (st.trace[id] ??= []);
  const last = list[list.length - 1];
  if (last && last.t === st.t) {
    last.currentA = currentA;
    last.energized = energized;
  } else if (!last || last.currentA !== currentA || last.energized !== energized) {
    list.push({ t: st.t, currentA, energized });
  }
  // Keep one sample before the window, so the graph knows the value at its left edge.
  while (list.length > 2 && list[1].t < st.t - TRACE_WINDOW_MS) list.shift();
}

/** Run the clock forward to targetT (ms), solving with relays held; returns the end result and every relay move. */
export function advance(
  st: TimeState,
  circuit: Circuit,
  targetT: number,
  solve: (relays: Record<string, boolean>) => BenchResult,
): { result: BenchResult; events: RelayEvent[] } {
  // Keep the clock's relays in step with the circuit: new relays start released.
  const ids = circuit.getParts().filter((p) => getType(p.type).relay).map((p) => p.id);
  for (const id of Object.keys(st.relays)) {
    if (!ids.includes(id)) {
      delete st.relays[id];
      delete st.trace[id];
    }
  }
  for (const id of ids) st.relays[id] ??= { energized: false, pendingAt: null };

  const events: RelayEvent[] = [];
  let result = solve(relayPositions(st));
  for (let n = 0; ; n++) {
    for (const id of ids) {
      const info = getType((circuit.getPart(id) as { type: Parameters<typeof getType>[0] }).type).relay as RelayInfo;
      const i = result.relays[id]?.coilCurrentA ?? 0;
      const rc = st.relays[id];
      record(st, id, i, rc.energized);
      const want = i >= info.operateA ? true : i <= info.releaseA ? false : rc.energized;
      if (want === rc.energized) rc.pendingAt = null;
      else if (rc.pendingAt === null) rc.pendingAt = st.t + (want ? RELAY_TIMING.pullInMs : RELAY_TIMING.dropOutMs);
    }
    const pending = Object.values(st.relays).map((r) => r.pendingAt).filter((x): x is number => x !== null);
    const next = pending.length ? Math.min(...pending) : null;
    if (next === null || next > targetT) {
      st.t = Math.max(st.t, targetT);
      for (const id of ids) record(st, id, result.relays[id]?.coilCurrentA ?? 0, st.relays[id].energized);
      break;
    }
    if (n >= MAX_EVENTS_PER_ADVANCE) break; // try again next time
    st.t = next;
    for (const id of ids) {
      const rc = st.relays[id];
      if (rc.pendingAt !== null && Math.abs(rc.pendingAt - next) < 1e-9) {
        rc.energized = !rc.energized;
        rc.pendingAt = null;
        events.push({ t: next, relayId: id, energized: rc.energized });
      }
    }
    result = solve(relayPositions(st));
  }
  return { result, events };
}
