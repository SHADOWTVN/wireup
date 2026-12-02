/** The simulation clock. */
import type { IoBoard, SwitchValues } from '../board/ioboard';
import type { Circuit } from '../circuit/circuit';
import type { ChipOutputs, OutputDrive } from '../components/catalog';
import { simulateBench, type ChipMemories } from '../sim/bench';
import { advance, createTimeState, hasPending, relayPositions, resetClock, type TimeState, type TraceSample } from '../sim/timing';
import { createTimeStore, type TimeStore } from './timeStore';

export type ReadonlyLogic = Readonly<Record<string, Readonly<Record<string, OutputDrive>>>>;
export type ReadonlyMemories = Readonly<ChipMemories>;

export interface ClockNow {
  circuit: Circuit;
  io: IoBoard;
  powerOn: boolean;
  ioValues: SwitchValues;
  speed: number;
  paused: boolean;
}

export interface ClockEngine {
  time: TimeStore;
  /** Read only. */
  readonly logic: ReadonlyLogic;
  readonly memory: ReadonlyMemories;
  /** Each new moment comes with one onRelays call. */
  readonly moment: number;
  /** Refused if made before the last relay event. */
  writeBack(madeInMoment: number, logic: ChipOutputs, memory: ChipMemories): boolean;
  markDirty(): void;
  start(now: number): void;
  frame(now: number): void;
  /** 1 ms, while paused. */
  step(): void;
  showNow(): void;
  /** Relays and chips untouched. */
  resetClock(): void;
  forget(): void;
  trace(relayId: string): TraceSample[];
  relays(): Record<string, boolean>;
  /** For tests. */
  state(): TimeState;
}

/** So a background tab does not jump. */
const MAX_FRAME_MS = 100;
const SHOW_EVERY_MS = 100;

export function createClockEngine(now: () => ClockNow, onRelays: (relays: Record<string, boolean>) => void): ClockEngine {
  let st = createTimeState();
  let dirty = true;
  let last = 0;
  let lastShown = 0;
  const time = createTimeStore();
  let logic: ChipOutputs = {};
  let memory: ChipMemories = {};
  let moment = 0;

  /** Count and notify, always together. */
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
    writeBack: (madeInMoment, nextLogic, nextMemory) => {
      if (madeInMoment !== moment) return false;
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
    // A new moment when relays moved, appeared or vanished.
    if (events.length > 0 || Object.keys(after).sort().join() !== relaysBefore) newMoment(after);
  }

  return engine;
}

/** Errors stop the loop and reach `report`. */
export function runFrame(engine: Pick<ClockEngine, 'frame'>, now: number, report: (error: unknown) => void): boolean {
  try {
    engine.frame(now);
    return true;
  } catch (error) {
    report(error);
    return false;
  }
}
