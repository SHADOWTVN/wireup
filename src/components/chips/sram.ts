/** A 62256-type 32K × 8 static RAM. */
import type { BlockMemory, BlockOutput, ChipInfo, ComponentDef, Level, PinRole } from '../types';
import { chipElements, chipPinRoles, EXAMPLE_OUTPUT_OHMS } from './common';

const ADDRESS = ['10', '9', '8', '7', '6', '5', '4', '3', '25', '24', '21', '23', '2', '26', '1']; // A0 ... A14
const DATA = ['11', '12', '13', '15', '16', '17', '18', '19']; // D0 ... D7
const CS = '20';
const OE = '22';
const WE = '27';

const INPUTS = [CS, WE, OE, ...ADDRESS, ...DATA];

const pinRoles: Record<string, PinRole> = {
  [CS]: { role: 'control', name: 'CE′', fn: 'chip-select' },
  [OE]: { role: 'control', name: 'OE′', fn: 'output-enable' },
  [WE]: { role: 'control', name: 'WE′', fn: 'write-enable' },
};
ADDRESS.forEach((p, k) => (pinRoles[p] = { role: 'address', name: `A${k}`, ...(k === 0 ? { bit: 'lsb' as const } : {}) }));
DATA.forEach((p, k) => (pinRoles[p] = { role: 'data', name: `DQ${k}`, ...(k === 0 ? { bit: 'lsb' as const } : {}) }));

const pinNames: Record<string, string> = { [CS]: 'CE′', [OE]: 'OE′', [WE]: 'WE′', '14': 'VSS', '28': 'VCC' };
ADDRESS.forEach((p, k) => (pinNames[p] = `A${k}`));
DATA.forEach((p, k) => (pinNames[p] = `DQ${k}`));

/** Unwritten words after power-up: a fixed jumble. */
function powerUpWord(seed: number, address: number): Level[] {
  let h = (seed ^ Math.imul(address + 1, 2654435761)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  return DATA.map((_, k) => ((h >> k) & 1) as Level);
}

/** Null if any bit is undefined. */
function addressOf(levels: Level[]): number | null {
  let a = 0;
  for (let k = 0; k < levels.length; k++) {
    if (levels[k] === 'X') return null;
    a |= (levels[k] as number) << k;
  }
  return a;
}

interface SramMemory extends BlockMemory {
  seed: number;
  words: Record<number, Level[]>;
}

export function sramWord(memory: BlockMemory, address: number): Level[] {
  const m = memory as SramMemory;
  return m.words[address] ?? powerUpWord(m.seed, address);
}

const IC62256: ChipInfo = {
  number: '62256',
  pinNames,
  datasheet: { maker: 'Alliance Memory', part: 'AS6C62256', doc: 'v1.2', revised: '2016-03-23' },
  functionTable: {
    scope: 'chip',
    inputs: ['CE′', 'OE′', 'WE′'],
    outputs: ['DQ0–DQ7'],
    rows: [
      { mode: 'standby', in: ['H', 'X', 'X'], out: ['High-Z'] },
      { mode: 'output-disable', in: ['L', 'H', 'H'], out: ['High-Z'] },
      { mode: 'read', in: ['L', 'L', 'H'], out: ['DOUT'] },
      { mode: 'write', in: ['L', 'X', 'L'], out: ['DIN'] },
    ],
  },
  power: { vcc: '28', gnd: '14' },
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
  pinRoles,
  blocks: [
    {
      inputs: INPUTS,
      outputs: DATA,
      tristate: true,
      power: (random): SramMemory => ({ seed: Math.floor(random() * 2 ** 31), words: {} }),
      evaluate: (ins, _previous, memory): BlockOutput[] => {
        const [cs, we, oe] = ins;
        const all = (v: BlockOutput) => DATA.map(() => v);
        if (cs === 1) return all('Z');
        if (cs === 'X') return all('X');
        if (we === 0) return all('Z'); // writing: the data pins are inputs
        if (we === 'X') return all('X');
        if (oe === 1) return all('Z');
        if (oe === 'X' || !memory) return all('X');
        const address = addressOf(ins.slice(3, 3 + ADDRESS.length));
        return address === null ? all('X') : sramWord(memory, address);
      },
      remember: (ins, memory) => {
        const [cs, we] = ins;
        if (cs !== 0 || we !== 0) return memory;
        const address = addressOf(ins.slice(3, 3 + ADDRESS.length));
        if (address === null) return memory; // reported as undefined address pins
        const m = memory as SramMemory;
        return { ...m, words: { ...m.words, [address]: ins.slice(3 + ADDRESS.length) } };
      },
      // The data pins matter only while writing.
      listening: ([cs, we]) => INPUTS.map((pin) => (DATA.includes(pin) ? cs === 0 && we === 0 : ADDRESS.includes(pin) ? cs !== 1 : true)),
    },
  ],
};

export const sramChip = {
  ic62256: {
    type: 'ic62256',
    pins: Array.from({ length: 28 }, (_, i) => String(i + 1)),
    pinRoles: chipPinRoles(IC62256),
    footprint: { kind: 'dip', pinsPerSide: 14, wide: true },
    defaults: {},
    chip: IC62256,
    toElements: (part, nodeOf, ctx) => chipElements(IC62256, part, nodeOf, ctx),
  },
} satisfies Record<string, ComponentDef>;
