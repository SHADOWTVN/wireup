/**
 * The simulation clock in React: a frame loop driving the clock engine (src/ui/clockEngine.ts).
 * The time on screen is not React state: a clock update redraws only the clock text and the open
 * time graph, which subscribe to `time`. The app re-renders when a relay moves, not as time passes.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { IoBoard, SwitchValues } from '../../board/ioboard';
import type { Circuit } from '../../circuit/circuit';
import { simulateBench, type BenchResult, type ChipMemories } from '../../sim/bench';
import type { TraceSample } from '../../sim/timing';
import { createClockEngine, runFrame, type ClockEngine, type ClockNow, type Logic } from '../clockEngine';
import type { TimeStore } from '../timeStore';

export interface ClockInputs {
  powerOn: boolean;
  ioValues: SwitchValues;
  /** Changes whenever the circuit changes. */
  version: number;
}

export interface Clock {
  /** What is on screen now. */
  result: BenchResult;
  /** The time on screen. Not React state: only the clock text and the time graph subscribe to it. */
  time: TimeStore;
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
  const [relays, setRelays] = useState<Record<string, boolean>>({});
  const [speed, setSpeed] = useState(1);
  const [paused, setPausedState] = useState(false);
  /** An error from the frame loop, thrown again during render so the error boundary sees it. */
  const [crash, setCrash] = useState<{ error: unknown } | null>(null);
  if (crash) throw crash.error;
  // The frame loop reads the latest values through this, without restarting.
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
      // An error stops the loop and is thrown again during the next render (`crash`, above), where
      // the error boundary (src/ui/Recovery.tsx) can show it.
      if (!runFrame(engine, now, (error) => setCrash({ error }))) return;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  // The screen's own solve, recorded with the moment it describes. Not pure: simulateBench draws random
  // numbers for a chip's contents at power-up and to break ties in loops of gates (sim/bench.ts), so two
  // solves of the same board can differ when either happens; otherwise the result depends only on the
  // inputs. Its outputs are written back just after the screen updates (below), not during it.
  const solved = useMemo(
    () => ({
      moment: engine.moment,
      result: simulateBench(circuit, { powerOn, io, ioValues, fixedRelays: relays, initialLogic: engine.logic, initialMemory: engine.memory }),
    }),
    [circuit, io, powerOn, ioValues, relays, version, engine],
  );
  const result = solved.result;
  // The write-back: the screen's result becomes the engine's state only if it describes the engine's
  // current moment; if a relay event started a new moment meanwhile, it is refused (and the screen
  // redraws for that moment anyway, since every new moment notifies).
  useEffect(() => {
    engine.adopt(solved.moment, solved.result.logic, solved.result.memory);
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
      engine.showNow(); // and show exactly where it stopped
    },
    step: engine.step,
    resetClock: engine.resetClock,
    forget: engine.forget,
    trace: engine.trace,
    snapshot: () => ({ relays: engine.relays(), logic: engine.logic, memory: engine.memory }),
  };
}
