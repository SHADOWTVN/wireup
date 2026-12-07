/** The simple computer board in React: its state, buttons and memories, clocked from the bench's readings. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { BUS_NOISE_MS, INVERT_BUTTONS, type ControlName, type DatapathOutput } from '../../components/datapath';
import { msg, type Text } from '../../i18n';
import type { BenchWarning, IoReading } from '../../sim/bench';
import { busNoise, clearMemories, datapathInputsOf, datapathSignals, datapathStep, powerOnDatapath, resetDatapath, type DatapathInputs, type DatapathSignals, type DatapathState } from '../../sim/datapath';
import type { Memories } from '../../storage/format';

/** More edges than this between two screen frames wait for the next frame, so a circuit that clocks itself cannot lock the page. */
const MAX_EDGES_PER_FRAME = 8;

export interface DatapathUi {
  state: DatapathState;
  /** Null without power or in another setup. */
  signals: DatapathSignals | null;
  powered: boolean;
  /** Invert buttons pressed now or held. */
  inverted: ControlName[];
  held: ControlName[];
  clkPressed: boolean;
  outputs: Partial<Record<DatapathOutput, 0 | 1>>;
  warning: BenchWarning | null;
  memories: Memories;
  press(name: ControlName | 'CLK'): void;
  release(): void;
  toggleHold(name: ControlName): void;
  reset(): void;
  setWord(mem: 'imem' | 'dm', addr: number, value: number): void;
  clearMemories(): void;
  loadMemories(m: Memories): void;
}

export interface DatapathOptions {
  reading: IoReading | null;
  active: boolean;
  /** The keypad's number; its 8 low bits are ExtBus. */
  keypad: number;
  initial: Memories;
  say(text: Text): void;
}

export function useDatapath({ reading, active, keypad, initial, say }: DatapathOptions): DatapathUi {
  const [state, setState] = useState<DatapathState>(() => powerOnDatapath(initial));
  const [pressed, setPressed] = useState<ControlName | 'CLK' | null>(null);
  const [held, setHeld] = useState<ControlName[]>([]);
  const [noiseSlot, setNoiseSlot] = useState(() => Math.floor(Date.now() / BUS_NOISE_MS));
  const [retry, setRetry] = useState(0);
  const edges = useRef(0);
  const powered = active && !!reading?.powered;
  const wasPowered = useRef(powered);

  const inverted = useMemo(() => INVERT_BUTTONS.filter((n) => held.includes(n) || pressed === n), [held, pressed]);
  const clkPressed = pressed === 'CLK';
  const inputs: DatapathInputs = useMemo(
    () => ({ ...datapathInputsOf(reading?.board ?? {}), inverted, clkButton: clkPressed, extBus: keypad & 0xff, noise: busNoise(noiseSlot * BUS_NOISE_MS) }),
    [reading, inverted, clkPressed, keypad, noiseSlot],
  );

  // Power on: registers and Cycle to 0, the memories kept.
  useEffect(() => {
    if (powered && !wasPowered.current) setState((s) => powerOnDatapath(s));
    wasPowered.current = powered;
  }, [powered]);

  // A rising edge of ck loads the registers; the new outputs reach the bench, which reads ck again.
  useEffect(() => {
    if (!powered) return;
    if (edges.current >= MAX_EDGES_PER_FRAME) {
      const id = requestAnimationFrame(() => {
        edges.current = 0;
        setRetry((r) => r + 1);
      });
      return () => cancelAnimationFrame(id);
    }
    setState((s) => {
      const r = datapathStep(s, inputs);
      if (r.edge) edges.current += 1;
      return r.state;
    });
    const id = requestAnimationFrame(() => {
      edges.current = 0;
    });
    return () => cancelAnimationFrame(id);
  }, [powered, inputs, retry]);

  const signals = powered ? datapathSignals(state, inputs) : null;
  const busUndefined = !!signals?.busUndefined;

  // An undefined BUS shows a new value about twice a second.
  useEffect(() => {
    if (!busUndefined) return;
    const id = window.setInterval(() => setNoiseSlot(Math.floor(Date.now() / BUS_NOISE_MS)), BUS_NOISE_MS / 2);
    return () => window.clearInterval(id);
  }, [busUndefined]);

  const opcode = powered ? state.imem[state.pc] >> 8 : 0;
  const accSign = powered ? (state.acc >> 7) & 1 : 0;
  const accZero = powered && state.acc === 0 ? 1 : 0;
  const outputs = useMemo(
    () => ({ opcode3: ((opcode >> 3) & 1) as 0 | 1, opcode2: ((opcode >> 2) & 1) as 0 | 1, opcode1: ((opcode >> 1) & 1) as 0 | 1, opcode0: (opcode & 1) as 0 | 1, accSign: accSign as 0 | 1, accZero: accZero as 0 | 1 }),
    [opcode, accSign, accZero],
  );
  const drivers = signals?.busDrivers ?? [];
  const conflict = drivers.length >= 2 ? drivers.join() : null;
  const warning = useMemo<BenchWarning | null>(() => (conflict ? { code: 'board-bus-conflict', drivers: conflict.split(',') } : null), [conflict]);
  const memories = useMemo(() => ({ imem: state.imem, dm: state.dm }), [state.imem, state.dm]);

  return {
    state,
    signals,
    powered,
    inverted,
    held,
    clkPressed,
    outputs,
    warning,
    memories,
    press: (name) => setPressed(name),
    release: () => setPressed(null),
    toggleHold: (name) => {
      const holding = held.includes(name);
      setHeld((h) => (holding ? h.filter((x) => x !== name) : [...h, name]));
      say(msg(holding ? 'cb.letGo' : 'cb.held', { name }));
    },
    reset: () => {
      setState((s) => resetDatapath(s));
      say(msg('cb.resetDone'));
    },
    setWord: (mem, addr, value) =>
      setState((s) => {
        const list = s[mem].slice();
        list[addr] = value;
        return { ...s, [mem]: list };
      }),
    clearMemories: () => setState((s) => clearMemories(s)),
    loadMemories: (m) => setState((s) => ({ ...s, imem: m.imem.slice(), dm: m.dm.slice() })),
  };
}
