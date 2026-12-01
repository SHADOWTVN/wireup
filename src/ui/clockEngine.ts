/**
 * The simulation clock without React: relays move after a delay, chips remember outputs, and time
 * runs at real time × speed, frame by frame. The time on screen goes to a TimeStore, so a clock update
 * redraws only what shows the time; the app hears from the clock (`onRelays`) at every relay event.
 *
 * Moments. A moment is a stretch of time with no relay event. The engine starts a new moment at every
 * relay event and at `forget()`, and only then: `moment` counts them, and every increase comes with
 * exactly one call to `onRelays`, so React redraws once per moment. A new way for the engine to start
 * a moment must also increase `moment` and notify.
 *
 * One write path. The chip outputs (`logic`) and storage (`memory`) carried from solve to solve live
 * here, private, and change only in `run()`, `forget()` and `adopt()`.
 *
 * The same-moment rule. Re-solving a settled moment (an edit, a switch, a frame with a relay pending
 * but not yet due) leaves `logic` and `memory` as they were, because a chip's behaviour depends only on
 * its inputs and its memory; anything that depends on time must reach the clock as relay events. This
 * is checked for every current chip by tests/clock.test.ts ("the same-moment rule"), with random input
 * patterns; it is not proven for every possible circuit.
 */
import type { IoBoard, SwitchValues } from '../board/ioboard';
import type { Circuit } from '../circuit/circuit';
import type { OutputDrive } from '../components/catalog';
import { simulateBench, type ChipMemories } from '../sim/bench';
import { advance, createTimeState, hasPending, relayPositions, resetClock, type TimeState, type TraceSample } from '../sim/timing';
import { createTimeStore, type TimeStore } from './timeStore';

export type Logic = Record<string, Record<string, OutputDrive>>;
/** Read-only views of the carried state: only the engine changes it. */
export type ReadonlyLogic = Readonly<Record<string, Readonly<Record<string, OutputDrive>>>>;
export type ReadonlyMemories = Readonly<ChipMemories>;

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
  /** Chip outputs and memories, carried from one solve to the next (read only: see adopt). */
  readonly logic: ReadonlyLogic;
  readonly memory: ReadonlyMemories;
  /** How many moments the engine has started: one per relay event and per forget(). */
  readonly moment: number;
  /**
   * The write-back from the screen's own solve: take `logic` and `memory` only if they describe the
   * engine's current moment (`fromMoment` is still `moment`). Returns whether they were taken.
   */
  adopt(fromMoment: number, logic: Logic, memory: ChipMemories): boolean;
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
  let logic: Logic = {};
  let memory: ChipMemories = {};
  let moment = 0;

  /** Start a new moment: count it and tell React, always together. */
  const newMoment = (relays: Record<string, boolean>) => {
    moment += 1;
    onRelays(relays);
  };

  const engine: ClockEngine = {
    time,
    get logic() {
      return logic;
    },
    get memory() {
      return memory;
    },
    get moment() {
      return moment;
    },
    adopt: (fromMoment, nextLogic, nextMemory) => {
      // The screen's result becomes the engine's state only if it describes the engine's current moment.
      if (fromMoment !== moment) return false;
      logic = nextLogic;
      memory = nextMemory;
      return true;
    },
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
      logic = {};
      memory = {};
      dirty = true;
      newMoment({});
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
    const relaysBefore = Object.keys(relayPositions(st)).sort().join();
    const N = now();
    const { events } = advance(st, N.circuit, st.t + dtMs, (fixedRelays) => {
      const r = simulateBench(N.circuit, { powerOn: N.powerOn, io: N.io, ioValues: N.ioValues, fixedRelays, initialLogic: logic, initialMemory: memory });
      logic = r.logic;
      memory = r.memory;
      return r;
    });
    const after = relayPositions(st);
    // One condition starts a new moment and notifies: a relay moved (even if it is back where it was
    // by the end of the frame), or relays were added or removed. A re-solve of the same moment does not.
    if (events.length > 0 || Object.keys(after).sort().join() !== relaysBefore) newMoment(after);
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
