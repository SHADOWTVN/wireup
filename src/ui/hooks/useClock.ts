/** The simulation clock: relays move after a delay, chips remember outputs; runs at real time × speed per frame. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { IoBoard, SwitchValues } from '../../board/ioboard';
import type { Circuit } from '../../circuit/circuit';
import type { OutputDrive } from '../../components/catalog';
import { simulateBench, type BenchResult, type ChipMemories } from '../../sim/bench';
import { advance, createTimeState, hasPending, relayPositions, resetClock, type TraceSample } from '../../sim/timing';

type Logic = Record<string, Record<string, OutputDrive>>;

export interface ClockInputs {
  powerOn: boolean;
  ioValues: SwitchValues;
  /** Changes whenever the circuit changes. */
  version: number;
}

export interface Clock {
  /** What is on screen now. */
  result: BenchResult;
  timeMs: number;
  speed: number;
  setSpeed(speed: number): void;
  paused: boolean;
  setPaused(paused: boolean): void;
  /** Move the clock on by 1 ms (used while paused). */
  step(): void;
  /** Set the clock to 0 without changing anything physical. */
  resetClock(): void;
  /** Forget all time and memory: every relay released, every chip fresh (after loading a board). */
  forget(): void;
  /** Recent coil current of a relay, for the time graph. */
  trace(relayId: string): TraceSample[];
  /** Where relays and chip outputs are now, for "what if" checks. */
  snapshot(): { relays: Record<string, boolean>; logic: Logic; memory: ChipMemories };
}

export function useClock(circuit: Circuit, io: IoBoard, inputs: ClockInputs): Clock {
  const { powerOn, ioValues, version } = inputs;
  const timeRef = useRef(createTimeState());
  const logicRef = useRef<Logic>({});
  const memoryRef = useRef<ChipMemories>({});
  /** Set when something changed that the clock must react to. */
  const dirtyRef = useRef(true);
  const [relays, setRelays] = useState<Record<string, boolean>>({});
  const [timeMs, setTimeMs] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [paused, setPausedState] = useState(false);
  // The frame loop reads the latest values through this, without restarting.
  const live = useRef({ powerOn, ioValues, speed, paused });
  useEffect(() => {
    live.current = { powerOn, ioValues, speed, paused };
  });

  /** Run the clock forward by dtMs of simulated time. */
  const run = (dtMs: number) => {
    const st = timeRef.current;
    if (!dirtyRef.current && !hasPending(st)) {
      st.t += dtMs; // nothing can move: just let time pass
      return;
    }
    dirtyRef.current = false;
    const before = JSON.stringify(relayPositions(st));
    const L = live.current;
    advance(st, circuit, st.t + dtMs, (fixedRelays) => {
      const r = simulateBench(circuit, { powerOn: L.powerOn, io, ioValues: L.ioValues, fixedRelays, initialLogic: logicRef.current, initialMemory: memoryRef.current });
      logicRef.current = r.logic;
      memoryRef.current = r.memory;
      return r;
    });
    const after = relayPositions(st);
    if (JSON.stringify(after) !== before) setRelays(after);
  };
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });

  useEffect(() => {
    dirtyRef.current = true;
  }, [version, powerOn, ioValues]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastShown = 0;
    const frame = (now: number) => {
      const L = live.current;
      // Simulated time = real time × speed (at most 100 ms of real time per frame).
      const dt = L.paused ? 0 : Math.min(now - last, 100) * L.speed;
      last = now;
      if (dt > 0 || dirtyRef.current) runRef.current(dt);
      if (now - lastShown > 100) {
        lastShown = now;
        setTimeMs(timeRef.current.t);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Pure: the new outputs are remembered just after the screen updates (below), not during it.
  const result = useMemo(
    () => simulateBench(circuit, { powerOn, io, ioValues, fixedRelays: relays, initialLogic: logicRef.current, initialMemory: memoryRef.current }),
    [circuit, io, powerOn, ioValues, relays, version],
  );
  useEffect(() => {
    logicRef.current = result.logic;
    memoryRef.current = result.memory;
  }, [result]);

  return {
    result,
    timeMs,
    speed,
    setSpeed,
    paused,
    setPaused: (p) => {
      setPausedState(p);
      live.current.paused = p; // stop the clock from the very next frame
      setTimeMs(timeRef.current.t); // and show exactly where it stopped
    },
    step: () => {
      run(1);
      setTimeMs(timeRef.current.t);
    },
    resetClock: () => {
      resetClock(timeRef.current);
      setTimeMs(0);
    },
    forget: () => {
      timeRef.current = createTimeState();
      logicRef.current = {};
      memoryRef.current = {};
      dirtyRef.current = true;
      setRelays({});
      setTimeMs(0);
    },
    trace: (id) => timeRef.current.trace[id] ?? [],
    snapshot: () => ({ relays: relayPositions(timeRef.current), logic: logicRef.current, memory: memoryRef.current }),
  };
}
