/**
 * The gate chips. Pinouts, pin names and function tables from the Texas Instruments datasheets
 * ("Pin Functions", "Function Table"; channel n = gate n): SN74HC02 SCLS076G (December 2020),
 * SN74HC04 SCLS078H (April 2021), SN74HC08 SCLS081J (February 2025), SN74HC32 SCLS200F (April 2021),
 * SN74HC86 SCLS100F (April 2021).
 */
import type { ChipInfo, ComponentDef, FunctionTable, Gate } from '../types';
import { chipElements, chipPinRoles, EXAMPLE_OUTPUT_OHMS } from './common';

/** The quad 2-input layout shared by the 74HC08, 74HC32 and 74HC86: 1A 1, 1B 2, 1Y 3, 2A 4, 2B 5, 2Y 6, 3Y 8, 3A 9, 3B 10, 4Y 11, 4A 12, 4B 13. */
const quad = (op: Gate['op']): Gate[] => [
  { number: 1, inputs: ['1', '2'], output: '3', op },
  { number: 2, inputs: ['4', '5'], output: '6', op },
  { number: 3, inputs: ['9', '10'], output: '8', op },
  { number: 4, inputs: ['12', '13'], output: '11', op },
];
const QUAD_NAMES: Record<string, string> = {
  '1': '1A', '2': '1B', '3': '1Y', '4': '2A', '5': '2B', '6': '2Y', '7': 'GND',
  '8': '3Y', '9': '3A', '10': '3B', '11': '4Y', '12': '4A', '13': '4B', '14': 'VCC',
};
const ti = (part: string, doc: string, revised: string) => ({ maker: 'Texas Instruments', part, doc, revised });
/** A two-input function table (inputs A and B, output Y), rows as the datasheet lists them. */
const table2 = (rows: [string, string, string][]): FunctionTable => ({ scope: 'gate', inputs: ['A', 'B'], outputs: ['Y'], rows: rows.map(([a, b, y]) => ({ in: [a, b], out: [y] })) });

const IC7408: ChipInfo = {
  number: '74HC08',
  pinNames: QUAD_NAMES,
  datasheet: ti('SN74HC08', 'SCLS081J', '2025-02'),
  functionTable: table2([['H', 'H', 'H'], ['L', 'X', 'L'], ['X', 'L', 'L']]),
  power: { vcc: '14', gnd: '7' },
  gates: quad('and'),
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
};
const IC7432: ChipInfo = {
  number: '74HC32',
  pinNames: QUAD_NAMES,
  datasheet: ti('SN74HC32', 'SCLS200F', '2021-04'),
  functionTable: table2([['L', 'L', 'L'], ['H', 'X', 'H'], ['X', 'H', 'H']]),
  power: { vcc: '14', gnd: '7' },
  gates: quad('or'),
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
};
const IC7486: ChipInfo = {
  number: '74HC86',
  pinNames: QUAD_NAMES,
  datasheet: ti('SN74HC86', 'SCLS100F', '2021-04'),
  functionTable: table2([['L', 'L', 'L'], ['L', 'H', 'H'], ['H', 'L', 'H'], ['H', 'H', 'L']]),
  power: { vcc: '14', gnd: '7' },
  gates: quad('xor'),
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
};

/** 74HC04: 1A 1 -> 1Y 2, 2A 3 -> 2Y 4, 3A 5 -> 3Y 6, 4A 9 -> 4Y 8, 5A 11 -> 5Y 10, 6A 13 -> 6Y 12. */
const IC7404: ChipInfo = {
  number: '74HC04',
  pinNames: {
    '1': '1A', '2': '1Y', '3': '2A', '4': '2Y', '5': '3A', '6': '3Y', '7': 'GND',
    '8': '4Y', '9': '4A', '10': '5Y', '11': '5A', '12': '6Y', '13': '6A', '14': 'VCC',
  },
  datasheet: ti('SN74HC04', 'SCLS078H', '2021-04'),
  functionTable: { scope: 'inverter', inputs: ['A'], outputs: ['Y'], rows: [{ in: ['L'], out: ['H'] }, { in: ['H'], out: ['L'] }] },
  power: { vcc: '14', gnd: '7' },
  gates: [
    { number: 1, inputs: ['1'], output: '2', op: 'not' },
    { number: 2, inputs: ['3'], output: '4', op: 'not' },
    { number: 3, inputs: ['5'], output: '6', op: 'not' },
    { number: 4, inputs: ['9'], output: '8', op: 'not' },
    { number: 5, inputs: ['11'], output: '10', op: 'not' },
    { number: 6, inputs: ['13'], output: '12', op: 'not' },
  ],
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
};

/** 74HC02: each gate's output comes first. 1Y 1, 1A 2, 1B 3; 2Y 4, 2A 5, 2B 6; 3A 8, 3B 9, 3Y 10; 4A 11, 4B 12, 4Y 13. */
const IC7402: ChipInfo = {
  number: '74HC02',
  pinNames: {
    '1': '1Y', '2': '1A', '3': '1B', '4': '2Y', '5': '2A', '6': '2B', '7': 'GND',
    '8': '3A', '9': '3B', '10': '3Y', '11': '4A', '12': '4B', '13': '4Y', '14': 'VCC',
  },
  datasheet: ti('SN74HC02', 'SCLS076G', '2020-12'),
  functionTable: table2([['L', 'L', 'H'], ['H', 'X', 'L'], ['X', 'H', 'L']]),
  power: { vcc: '14', gnd: '7' },
  gates: [
    { number: 1, inputs: ['2', '3'], output: '1', op: 'nor' },
    { number: 2, inputs: ['5', '6'], output: '4', op: 'nor' },
    { number: 3, inputs: ['8', '9'], output: '10', op: 'nor' },
    { number: 4, inputs: ['11', '12'], output: '13', op: 'nor' },
  ],
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
};

const fourteen = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14'];

const gateChip = (type: 'ic7402' | 'ic7404' | 'ic7408' | 'ic7432' | 'ic7486', info: ChipInfo): ComponentDef => ({
  type,
  pins: fourteen,
  pinRoles: chipPinRoles(info),
  footprint: { kind: 'dip', pinsPerSide: 7 },
  defaults: {},
  chip: info,
  toElements: (part, nodeOf, ctx) => chipElements(info, part, nodeOf, ctx),
});

export const gateChips = {
  ic7402: gateChip('ic7402', IC7402),
  ic7404: gateChip('ic7404', IC7404),
  ic7408: gateChip('ic7408', IC7408),
  ic7432: gateChip('ic7432', IC7432),
  ic7486: gateChip('ic7486', IC7486),
} satisfies Record<string, ComponentDef>;
