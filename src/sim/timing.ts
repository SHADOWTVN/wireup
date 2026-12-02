/** Relay timing: the clock jumps from one relay event to the next. */
import type { Circuit } from '../circuit/circuit';
import { getType, type RelayInfo } from '../components/catalog';
import type { BenchResult } from './bench';

/** Example values. */
export const RELAY_TIMING = { pullInMs: 5, dropOutMs: 3 };
/** Guards against endless events from a bug. */
const MAX_EVENTS_PER_ADVANCE = 20000;
/** In simulated ms. */
export const TRACE_WINDOW_MS = 200;

export interface RelayClock {
  energized: boolean;
  /** Null if it is not about to move. */
  pendingAt: number | null;
}

export interface TraceSample {
  t: number;
  currentA: number;
  energized: boolean;
}

export interface TimeState {
  t: number;
  relays: Record<string, RelayClock>;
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

export function relayPositions(st: TimeState): Record<string, boolean> {
  return Object.fromEntries(Object.entries(st.relays).map(([id, r]) => [id, r.energized]));
}

export function hasPending(st: TimeState): boolean {
  return Object.values(st.relays).some((r) => r.pendingAt !== null);
}

/** Without changing anything physical. */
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
  // One sample before the window, for its left edge.
  while (list.length > 2 && list[1].t < st.t - TRACE_WINDOW_MS) list.shift();
}

/** Solves with relays held. */
export function advance(
  st: TimeState,
  circuit: Circuit,
  targetT: number,
  solve: (relays: Record<string, boolean>) => BenchResult,
): { result: BenchResult; events: RelayEvent[] } {
  // New relays start released.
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
