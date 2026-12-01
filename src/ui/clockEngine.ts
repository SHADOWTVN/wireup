/**
 * The simulation clock without React: relays move after a delay, chips remember outputs, and time
 * runs at real time × speed, frame by frame. The time on screen goes to a TimeStore, so a clock update
 * redraws only what shows the time; the app hears from the clock only when a relay moves (`onRelays`).
 */
import type { IoBoard, SwitchValues } from '../board/ioboard';
import type { Circuit } from '../circuit/circuit';
import type { OutputDrive } from '../components/catalog';
import { simulateBench, type ChipMemories } from '../sim/bench';
import { advance, createTimeState, hasPending, relayPositions, resetClock, type TimeState, type TraceSample } from '../sim/timing';
import { createTimeStore, type TimeStore } from './timeStore';

export type Logic = Record<string, Record<string, OutputDrive>>;

/** What the clock reads each frame: the latest values from the screen. */
export interface ClockNow {
  circuit: Circuit;
  io: IoBoard;
  powerOn: boolean;
  ioValues: SwitchValues;
  speed: number;
  paused: boolean;
}

export interface ClockEngine {
  /** The time on screen. */
  time: TimeStore;
  /** Chip outputs and memories, carried from one solve to the next. */
  logic: Logic;
  memory: ChipMemories;
  /** Something changed that the clock must react to (an edit, the power, a switch). */
  markDirty(): void;
  /** Start counting real time from `now` (ms). */
  start(now: number): void;
  /** One animation frame at real time `now` (ms). */
  frame(now: number): void;
  /** Move the clock on by 1 ms (used while paused). */
  step(): void;
  /** Show exactly where the clock is now (after pausing). */
  showNow(): void;
  /** Set the clock to 0 without changing anything physical. */
  resetClock(): void;
  /** Forget all time and memory: every relay released, every chip fresh. */
  forget(): void;
  trace(relayId: string): TraceSample[];
  relays(): Record<string, boolean>;
  /** The time state itself, for tests. */
  state(): TimeState;
}

/** At most this much real time counts per frame (a tab in the background). */
const MAX_FRAME_MS = 100;
/** The time on screen is updated at most this often (ms of real time). */
const SHOW_EVERY_MS = 100;

export function createClockEngine(now: () => ClockNow, onRelays: (relays: Record<string, boolean>) => void): ClockEngine {
  let st = createTimeState();
  let dirty = true;
  let last = 0;
  let lastShown = 0;
  const time = createTimeStore();

  const engine: ClockEngine = {
    time,
    logic: {},
    memory: {},
    markDirty: () => {
      dirty = true;
    },
    start: (t) => {
      last = t;
    },
    frame: (t) => {
      const N = now();
      // Simulated time = real time × speed (at most 100 ms of real time per frame).
      const dt = N.paused ? 0 : Math.min(t - last, MAX_FRAME_MS) * N.speed;
      last = t;
      if (dt > 0 || dirty) run(dt);
      if (t - lastShown > SHOW_EVERY_MS) {
        lastShown = t;
        time.set(st.t);
      }
    },
    step: () => {
      run(1);
      time.set(st.t);
    },
    showNow: () => time.set(st.t),
    resetClock: () => {
      resetClock(st);
      time.set(0);
    },
    forget: () => {
      st = createTimeState();
      engine.logic = {};
      engine.memory = {};
      dirty = true;
      onRelays({});
      time.set(0);
    },
    trace: (id) => st.trace[id] ?? [],
    relays: () => relayPositions(st),
    state: () => st,
  };

  /** Run the clock forward by dtMs of simulated time. */
  function run(dtMs: number) {
    if (!dirty && !hasPending(st)) {
      st.t += dtMs; // nothing can move: just let time pass
      return;
    }
    dirty = false;
    const before = JSON.stringify(relayPositions(st));
    const N = now();
    advance(st, N.circuit, st.t + dtMs, (fixedRelays) => {
      const r = simulateBench(N.circuit, { powerOn: N.powerOn, io: N.io, ioValues: N.ioValues, fixedRelays, initialLogic: engine.logic, initialMemory: engine.memory });
      engine.logic = r.logic;
      engine.memory = r.memory;
      return r;
    });
    const after = relayPositions(st);
    if (JSON.stringify(after) !== before) onRelays(after);
  }

  return engine;
}

/**
 * One frame, with any error caught: `report` gets it and the result is false (stop the loop), so an
 * error in the clock reaches the recovery screen instead of stopping the clock without a word.
 */
export function runFrame(engine: Pick<ClockEngine, 'frame'>, now: number, report: (error: unknown) => void): boolean {
  try {
    engine.frame(now);
    return true;
  } catch (error) {
    report(error);
    return false;
  }
}
