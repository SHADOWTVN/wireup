/** The simple computer board's logic: combinational signals and the clock edge. */
import { BUS_DRIVERS, BUS_NOISE_MS, CONTROL_INPUTS, DM_WORDS, IMEM_WORDS, type BusDriver, type ControlName } from '../components/datapath';
import type { Level } from '../components/types';

export interface DatapathState {
  pc: number;
  acc: number;
  tmp: number;
  /** Edges counted, mod 256. */
  cycle: number;
  /** 256 words of 12 bits. */
  imem: number[];
  /** 256 bytes. */
  dm: number[];
  /** The last ck level, for edge detection. */
  ck: 0 | 1;
}

export interface DatapathInputs {
  /** Levels at the board's control inputs; absent reads 0 (pull-down). Undefined also counts as 0. */
  controls?: Partial<Record<ControlName, Level>>;
  /** Invert buttons held. */
  inverted?: readonly ControlName[];
  clkButton?: boolean;
  /** The ribbon's clock input; absent reads 0. */
  clock2P?: Level;
  /** The keypad's 8 low bits. */
  extBus?: number;
  /** What an undefined BUS reads at this moment. */
  noise?: number;
}

export interface DatapathSignals {
  /** After the invert buttons. */
  controls: Record<ControlName, 0 | 1>;
  aluMd: number;
  instr: number;
  opcode: number;
  iaddr: number;
  addr: number;
  bus: number;
  /** 0 drivers or 2 or more. */
  busUndefined: boolean;
  busDrivers: BusDriver[];
  alu: number;
  nxtPC: number;
  accSign: 0 | 1;
  accZero: 0 | 1;
  ck: 0 | 1;
}

const byte = (n: number) => ((n % 256) + 256) % 256;

export const emptyMemories = () => ({ imem: new Array<number>(IMEM_WORDS).fill(0), dm: new Array<number>(DM_WORDS).fill(0) });

/** Power on: registers and Cycle at 0; the memories are kept (a new board starts with all 00). */
export function powerOnDatapath(memories: Pick<DatapathState, 'imem' | 'dm'> = emptyMemories()): DatapathState {
  return { pc: 0, acc: 0, tmp: 0, cycle: 0, imem: memories.imem.slice(), dm: memories.dm.slice(), ck: 0 };
}

/** The Reset button: PC and Cycle at 0. */
export function resetDatapath(state: DatapathState): DatapathState {
  return { ...state, pc: 0, cycle: 0 };
}

export function clearMemories(state: DatapathState): DatapathState {
  return { ...state, ...emptyMemories() };
}

/** A pseudo-random byte that changes every BUS_NOISE_MS. */
export function busNoise(timeMs: number): number {
  let x = Math.floor(timeMs / BUS_NOISE_MS) + 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) & 0xff;
}

export function aluResult(aluMd: number, a: number, b: number): number {
  if (aluMd & 4) return byte(b);
  switch (aluMd & 3) {
    case 0:
      return byte(a + b);
    case 1:
      return byte(a - b);
    case 2:
      return a & b & 0xff;
    default:
      return ~(a | b) & 0xff;
  }
}

export function effectiveControls(inputs: DatapathInputs): Record<ControlName, 0 | 1> {
  const inverted = inputs.inverted ?? [];
  const read = (n: ControlName): 0 | 1 => {
    const level = inputs.controls?.[n] === 1 ? 1 : 0;
    return (inverted.includes(n) && !n.startsWith('aluMd') ? 1 - level : level) as 0 | 1;
  };
  return {
    pcMd: read('pcMd'),
    pcLd: read('pcLd'),
    im2bus: read('im2bus'),
    addrMd: read('addrMd'),
    dmWr: read('dmWr'),
    dmRd: read('dmRd'),
    aluMd2: read('aluMd2'),
    aluMd1: read('aluMd1'),
    aluMd0: read('aluMd0'),
    accLd: read('accLd'),
    acc2bus: read('acc2bus'),
    ext2bus: read('ext2bus'),
  };
}

/** The control ribbon as the bench reads it (by board signal name) into board inputs. */
export function datapathInputsOf(board: Readonly<Record<string, 'on' | 'off' | 'undefined'>>): Pick<DatapathInputs, 'controls' | 'clock2P'> {
  const level = (s: string): Level => (board[s] === 'on' ? 1 : board[s] === 'undefined' ? 'X' : 0);
  const controls: Partial<Record<ControlName, Level>> = {};
  for (const n of CONTROL_INPUTS) controls[n] = level(n);
  return { controls, clock2P: level('clock2P') };
}

export function datapathSignals(state: DatapathState, inputs: DatapathInputs = {}): DatapathSignals {
  const c = effectiveControls(inputs);
  const instr = (state.imem[state.pc] ?? 0) & 0xfff;
  const opcode = instr >> 8;
  const iaddr = instr & 0xff;
  const addr = c.addrMd ? state.tmp : iaddr;
  const sources: Record<BusDriver, number> = { dmRd: state.dm[addr] ?? 0, acc2bus: state.acc, ext2bus: byte(inputs.extBus ?? 0), im2bus: iaddr };
  const busDrivers = BUS_DRIVERS.filter((d) => c[d] === 1);
  const busUndefined = busDrivers.length !== 1;
  const bus = busUndefined ? byte(inputs.noise ?? 0) : sources[busDrivers[0]];
  const aluMd = (c.aluMd2 << 2) | (c.aluMd1 << 1) | c.aluMd0;
  const ck = inputs.clkButton || inputs.clock2P === 1 ? 1 : 0;
  return {
    controls: c,
    aluMd,
    instr,
    opcode,
    iaddr,
    addr,
    bus,
    busUndefined,
    busDrivers,
    alu: aluResult(aluMd, state.acc, bus),
    nxtPC: c.pcMd ? bus : byte(state.pc + 1),
    accSign: ((state.acc >> 7) & 1) as 0 | 1,
    accZero: state.acc === 0 ? 1 : 0,
    ck,
  };
}

/** Registers load on the rising edge of ck, from the values just before it. */
export function datapathStep(state: DatapathState, inputs: DatapathInputs = {}): { state: DatapathState; edge: boolean } {
  const s = datapathSignals(state, inputs);
  if (!(s.ck === 1 && state.ck === 0)) return { state: s.ck === state.ck ? state : { ...state, ck: s.ck }, edge: false };
  const dm = s.controls.dmWr ? state.dm.map((v, i) => (i === s.addr ? s.bus : v)) : state.dm;
  return {
    edge: true,
    state: {
      ...state,
      pc: s.controls.pcLd ? s.nxtPC : state.pc,
      acc: s.controls.accLd ? s.alu : state.acc,
      tmp: s.bus,
      cycle: byte(state.cycle + 1),
      dm,
      ck: 1,
    },
  };
}
