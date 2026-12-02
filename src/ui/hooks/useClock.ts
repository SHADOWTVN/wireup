/** The clock in React. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { IoBoard, SwitchValues } from '../../board/ioboard';
import type { Circuit } from '../../circuit/circuit';
import { simulateBench, type BenchResult } from '../../sim/bench';
import type { TraceSample } from '../../sim/timing';
import { createClockEngine, runFrame, type ClockEngine, type ClockNow } from '../clockEngine';
import type { TimeStore } from '../timeStore';

export interface ClockInputs {
  powerOn: boolean;
  ioValues: SwitchValues;
  version: number;
}

export interface Clock {
  result: BenchResult;
  /** Not React state. */
  time: TimeStore;
  speed: number;
  setSpeed(speed: number): void;
  paused: boolean;
  setPaused(paused: boolean): void;
  step(): void;
  resetClock(): void;
  forget(): void;
  trace(relayId: string): TraceSample[];
}

export function useClock(circuit: Circuit, io: IoBoard, inputs: ClockInputs): Clock {
  const { powerOn, ioValues, version } = inputs;
  const [relays, setRelays] = useState<Record<string, boolean>>({});
  const [speed, setSpeed] = useState(1);
  const [paused, setPausedState] = useState(false);
  /** Thrown again during render so the error boundary sees it. */
  const [crash, setCrash] = useState<{ error: unknown } | null>(null);
  if (crash) throw crash.error;
  // Read by the frame loop without restarting it.
  const live = useRef<ClockNow>({ circuit, io, powerOn, ioValues, speed, paused });
  useEffect(() => {
    live.current = { circuit, io, powerOn, ioValues, speed, paused };
  });
  const engineRef = useRef<ClockEngine | null>(null);
  engineRef.current ??= createClockEngine(() => live.current, setRelays);
  const engine = engineRef.current;

  useEffect(() => {
    engine.markDirty();
  }, [engine, version, powerOn, ioValues]);

  useEffect(() => {
    let raf = 0;
    engine.start(performance.now());
    const frame = (now: number) => {
      if (!runFrame(engine, now, (error) => setCrash({ error }))) return;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  // The screen's own solve, with its moment.
  const solved = useMemo(
    () => ({
      moment: engine.moment,
      result: simulateBench(circuit, { powerOn, io, ioValues, fixedRelays: relays, initialLogic: engine.logic, initialMemory: engine.memory }),
    }),
    [circuit, io, powerOn, ioValues, relays, version, engine],
  );
  const result = solved.result;
  // Refused if a relay event started a new moment meanwhile.
  useEffect(() => {
    engine.writeBack(solved.moment, solved.result.logic, solved.result.memory);
  }, [engine, solved]);

  return {
    result,
    time: engine.time,
    speed,
    setSpeed,
    paused,
    setPaused: (p) => {
      setPausedState(p);
      live.current.paused = p; // stop the clock from the very next frame
      engine.showNow();
    },
    step: engine.step,
    resetClock: engine.resetClock,
    forget: engine.forget,
    trace: engine.trace,
  };
}
