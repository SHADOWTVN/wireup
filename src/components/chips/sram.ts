/**
 * A generic 62256-type static RAM: 32K words of 8 bits, in a 28-pin,
 * 0.6-inch-wide package.
 *
 * Source: Alliance Memory AS6C62256 datasheet, v1.2 (March 23, 2016): the
 * "Pin Configuration" drawing (28-pin 600 mil PDIP, top view), the "Pin
 * Description" table and the "Truth Table", checked pin by pin: address
 * A0-A7 on pins 10-3 (pin 10 = A0), A8 25, A9 24, A10 21, A11 23, A12 2,
 * A13 26, A14 1; data DQ0-DQ2 on pins 11-13 and DQ3-DQ7 on pins 15-19;
 * CE# 20, OE# 22, WE# 27 (all active low, written CE′, OE′, WE′ here);
 * pin 14 VSS (ground), pin 28 VCC.
 */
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

/** What an unwritten word holds after power-up: unpredictable, so a fixed jumble of the power-up seed and the address. */
function powerUpWord(seed: number, address: number): Level[] {
  let h = (seed ^ Math.imul(address + 1, 2654435761)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  return DATA.map((_, k) => ((h >> k) & 1) as Level);
}

/** The address as a number, or null if any bit is undefined. */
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

/** The word stored at an address: what was written there, or its power-up jumble. */
export function sramWord(memory: BlockMemory, address: number): Level[] {
  const m = memory as SramMemory;
  return m.words[address] ?? powerUpWord(m.seed, address);
}

/**
 * The chip's behaviour (the datasheet's truth table: Standby, Output
 * Disable, Read, Write):
 *   - CE′ = 1: the chip does nothing; its data pins drive nothing;
 *   - CE′ = 0 and WE′ = 0: writing. The data pins drive nothing and are read
 *     instead; the word at the address follows them for as long as WE′ stays
 *     0, like a latch, and keeps their last value when WE′ goes back to 1;
 *   - CE′ = 0, WE′ = 1, OE′ = 0: reading. The data pins drive the word at the
 *     address onto the bus; reading is combinational: a new address, a new word;
 *   - CE′ = 0, WE′ = 1, OE′ = 1: nothing drives the data pins.
 * Switching the power off loses everything.
 */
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
      // The address matters only while the chip is selected; the data pins only while writing.
      listening: ([cs, we]) => INPUTS.map((pin) => (DATA.includes(pin) ? cs === 0 && we === 0 : ADDRESS.includes(pin) ? cs !== 1 : true)),
    },
  ],
};

export const sramChip = {
  ic62256: {
    type: 'ic62256',
    pins: Array.from({ length: 28 }, (_, i) => String(i + 1)),
    pinRoles: chipPinRoles(IC62256),
    // A 0.6-inch-wide package: drawn and placed two rows further out than a narrow chip.
    footprint: { kind: 'dip', pinsPerSide: 14, wide: true },
    defaults: {},
    chip: IC62256,
    toElements: (part, nodeOf, ctx) => chipElements(IC62256, part, nodeOf, ctx),
  },
} satisfies Record<string, ComponentDef>;
