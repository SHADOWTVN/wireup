/**
 * The 74283 4-bit binary adder: four full adders with a carry chain.
 *
 * Source: Texas Instruments CD74HC283 datasheet, SCHS176E (revised July
 * 2022), section 4 "Pin Configuration and Functions" (16-pin package drawing,
 * top view), checked pin by pin: pin 16 VCC, pin 8 GND; A0 5, A1 3, A2 14,
 * A3 12; B0 6, B1 2, B2 15, B3 11; carry in CIN 7; sums S0 4, S1 1, S2 13,
 * S3 10; carry out COUT 9 (bit 0 = least significant). The datasheet has no
 * short function table, so the card shows none.
 */
import type { ChipInfo, ComponentDef, Level } from '../types';
import { chipElements, chipPinRoles, EXAMPLE_OUTPUT_OHMS } from './common';

const IC74283_IN = ['5', '3', '14', '12', '6', '2', '15', '11', '7']; // A0-A3, B0-B3, CIN
const IC74283: ChipInfo = {
  number: '74HC283',
  pinNames: {
    '1': 'S1', '2': 'B1', '3': 'A1', '4': 'S0', '5': 'A0', '6': 'B0', '7': 'CIN', '8': 'GND',
    '9': 'COUT', '10': 'S3', '11': 'B3', '12': 'A3', '13': 'S2', '14': 'A2', '15': 'B2', '16': 'VCC',
  },
  datasheet: { maker: 'Texas Instruments', part: 'CD74HC283', doc: 'SCHS176E', revised: '2022-07' },
  power: { vcc: '16', gnd: '8' },
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
  pinRoles: {
    '1': { role: 'sum', name: 'S1' }, '2': { role: 'input', name: 'B1' }, '3': { role: 'input', name: 'A1' }, '4': { role: 'sum', name: 'S0', bit: 'lsb' },
    '5': { role: 'input', name: 'A0', bit: 'lsb' }, '6': { role: 'input', name: 'B0', bit: 'lsb' }, '7': { role: 'carry-in', name: 'CIN' },
    '9': { role: 'carry-out', name: 'COUT' }, '10': { role: 'sum', name: 'S3', bit: 'msb' }, '11': { role: 'input', name: 'B3', bit: 'msb' }, '12': { role: 'input', name: 'A3', bit: 'msb' },
    '13': { role: 'sum', name: 'S2' }, '14': { role: 'input', name: 'A2' }, '15': { role: 'input', name: 'B2' },
  },
  blocks: [
    {
      inputs: IC74283_IN,
      outputs: ['4', '1', '13', '10', '9'], // S0-S3, COUT
      evaluate: (ins) => {
        if (ins.includes('X')) return ['X', 'X', 'X', 'X', 'X'];
        const n = ins as number[];
        const a = n[0] + 2 * n[1] + 4 * n[2] + 8 * n[3];
        const b = n[4] + 2 * n[5] + 4 * n[6] + 8 * n[7];
        const s = a + b + n[8];
        return [0, 1, 2, 3, 4].map((k) => ((s >> k) & 1) as Level);
      },
    },
  ],
};

export const ic74283Chip = {
  ic74283: {
    type: 'ic74283',
    pins: Array.from({ length: 16 }, (_, i) => String(i + 1)),
    pinRoles: chipPinRoles(IC74283),
    footprint: { kind: 'dip', pinsPerSide: 8 },
    defaults: {},
    chip: IC74283,
    toElements: (part, nodeOf, ctx) => chipElements(IC74283, part, nodeOf, ctx),
  },
} satisfies Record<string, ComponentDef>;
