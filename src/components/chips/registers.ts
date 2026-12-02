/** Tri-state chips: 74HC573, 74HC574, 74HC257. */
import type { BlockMemory, BlockOutput, ChipBlock, ChipInfo, ComponentDef, Level, PinRole } from '../types';
import { chipElements, chipPinRoles, EXAMPLE_OUTPUT_OHMS } from './common';

const coin = (random: () => number): Level => (random() < 0.5 ? 0 : 1);

/** Active low. */
const enabled = (oe: Level, value: Level): BlockOutput => (oe === 1 ? 'Z' : oe === 0 ? value : 'X');

const twentyPins = Array.from({ length: 20 }, (_, i) => String(i + 1));

/** Pin 11 is LE on the 573, CLK on the 574. */
const D_PINS = ['2', '3', '4', '5', '6', '7', '8', '9']; // 1D ... 8D
const Q_PINS = ['19', '18', '17', '16', '15', '14', '13', '12']; // 1Q ... 8Q

function registerPinNames(load: string): Record<string, string> {
  const names: Record<string, string> = { '1': 'OE′', '10': 'GND', '11': load, '20': 'VCC' };
  D_PINS.forEach((p, k) => (names[p] = `${k + 1}D`));
  Q_PINS.forEach((p, k) => (names[p] = `${k + 1}Q`));
  return names;
}

function registerPinRoles(load: PinRole): Record<string, PinRole> {
  const roles: Record<string, PinRole> = { '1': { role: 'control', name: 'OE′', fn: 'output-enable' }, '11': load };
  D_PINS.forEach((p, k) => (roles[p] = { role: 'input', name: `${k + 1}D` }));
  Q_PINS.forEach((p, k) => (roles[p] = { role: 'output', name: `${k + 1}Q`, of: `${k + 1}D` }));
  return roles;
}

/** One 74HC573 latch, transparent while LE = 1. */
function latchBlock(d: string, q: string): ChipBlock {
  const stored = ([, le, dv]: Level[], m: BlockMemory): Level => {
    const held = m.q as Level;
    if (le === 1) return dv;
    if (le === 0) return held;
    return dv === held ? held : 'X'; // LE undefined: it may or may not take D
  };
  return {
    inputs: ['1', '11', d],
    outputs: [q],
    tristate: true,
    power: (random) => ({ q: coin(random) }),
    evaluate: (ins, _previous, memory) => [enabled(ins[0], stored(ins, memory ?? { q: 'X' }))],
    remember: (ins, memory) => ({ q: stored(ins, memory) }),
  };
}

/** One 74HC574 flip-flop, reading D from the moment before. */
function flipFlopBlock(d: string, q: string): ChipBlock {
  const next = ([, clk]: Level[], m: BlockMemory): Level => {
    const held = m.q as Level;
    // Null just after power-up.
    const before = m.clk as Level | null;
    if (before === 0 && clk === 1) return m.d as Level; // the rising edge
    if ((before === 0 && clk === 'X') || (before === 'X' && clk === 1)) return m.d === held ? held : 'X'; // an edge, maybe
    return held;
  };
  return {
    inputs: ['1', '11', d],
    outputs: [q],
    tristate: true,
    power: (random) => ({ q: coin(random), clk: null, d: 'X' }),
    evaluate: (ins, _previous, memory) => [enabled(ins[0], memory ? next(ins, memory) : 'X')],
    remember: (ins, memory) => ({ q: next(ins, memory), clk: ins[1], d: ins[2] }),
  };
}

const IC74573: ChipInfo = {
  number: '74HC573',
  pinNames: registerPinNames('LE'),
  datasheet: { maker: 'Texas Instruments', part: 'SN74HC573A', doc: 'SCLS147G', revised: '2022-04' },
  functionTable: {
    scope: 'latch',
    inputs: ['OE′', 'LE', 'D'],
    outputs: ['Q'],
    rows: [
      { in: ['L', 'H', 'H'], out: ['H'] },
      { in: ['L', 'H', 'L'], out: ['L'] },
      { in: ['L', 'L', 'X'], out: ['Q0'] },
      { in: ['H', 'X', 'X'], out: ['Hi-Z'] },
    ],
  },
  power: { vcc: '20', gnd: '10' },
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
  pinRoles: registerPinRoles({ role: 'control', name: 'LE', fn: 'latch-enable' }),
  blocks: D_PINS.map((d, k) => latchBlock(d, Q_PINS[k])),
};

const IC74574: ChipInfo = {
  number: '74HC574',
  pinNames: registerPinNames('CLK'),
  datasheet: { maker: 'Texas Instruments', part: 'SN74HC574', doc: 'SCLS148H', revised: '2022-05' },
  functionTable: {
    scope: 'flip-flop',
    inputs: ['OE′', 'CLK', 'D'],
    outputs: ['Q'],
    rows: [
      { in: ['L', '↑', 'H'], out: ['H'] },
      { in: ['L', '↑', 'L'], out: ['L'] },
      { in: ['L', 'H or L', 'X'], out: ['Q0'] },
      { in: ['H', 'X', 'X'], out: ['Z'] },
    ],
  },
  power: { vcc: '20', gnd: '10' },
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
  pinRoles: registerPinRoles({ role: 'control', name: 'CLK', fn: 'clock' }),
  blocks: D_PINS.map((d, k) => flipFlopBlock(d, Q_PINS[k])),
};

/** 74HC257: four 2-to-1 multiplexers. */
const MUXES: { a: string; b: string; y: string }[] = [
  { a: '2', b: '3', y: '4' },
  { a: '5', b: '6', y: '7' },
  { a: '11', b: '10', y: '9' },
  { a: '14', b: '13', y: '12' },
];
const IC74257: ChipInfo = {
  number: '74HC257',
  pinNames: {
    '1': 'A̅/B', '2': '1A', '3': '1B', '4': '1Y', '5': '2A', '6': '2B', '7': '2Y', '8': 'GND',
    '9': '3Y', '10': '3B', '11': '3A', '12': '4Y', '13': '4B', '14': '4A', '15': 'G′', '16': 'VCC',
  },
  datasheet: { maker: 'Texas Instruments', part: 'SN74HC257', doc: 'SCLS224C', revised: '2022-03' },
  functionTable: {
    scope: 'multiplexer',
    inputs: ['G′', 'A̅/B', 'A', 'B'],
    outputs: ['Y'],
    rows: [
      { in: ['H', 'X', 'X', 'X'], out: ['Z'] },
      { in: ['L', 'L', 'L', 'X'], out: ['L'] },
      { in: ['L', 'L', 'H', 'X'], out: ['H'] },
      { in: ['L', 'H', 'X', 'L'], out: ['L'] },
      { in: ['L', 'H', 'X', 'H'], out: ['H'] },
    ],
  },
  power: { vcc: '16', gnd: '8' },
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
  pinRoles: {
    '1': { role: 'control', name: 'A̅/B', fn: 'select' },
    '15': { role: 'control', name: 'G′', fn: 'output-enable' },
    ...Object.fromEntries(
      MUXES.flatMap(({ a, b, y }, k): [string, PinRole][] => [
        [a, { role: 'mux-in', mux: k + 1, input: 'A' }],
        [b, { role: 'mux-in', mux: k + 1, input: 'B' }],
        [y, { role: 'mux-out', mux: k + 1 }],
      ]),
    ),
  },
  blocks: MUXES.map(({ a, b, y }) => ({
    inputs: ['1', '15', a, b],
    outputs: [y],
    tristate: true,
    evaluate: ([sel, oe, av, bv]: Level[]): BlockOutput[] => [enabled(oe, sel === 0 ? av : sel === 1 ? bv : av === bv ? av : 'X')],
  })),
};

export const registerChips = {
  ic74573: {
    type: 'ic74573',
    pins: twentyPins,
    pinRoles: chipPinRoles(IC74573),
    footprint: { kind: 'dip', pinsPerSide: 10 },
    defaults: {},
    chip: IC74573,
    toElements: (part, nodeOf, ctx) => chipElements(IC74573, part, nodeOf, ctx),
  },
  ic74574: {
    type: 'ic74574',
    pins: twentyPins,
    pinRoles: chipPinRoles(IC74574),
    footprint: { kind: 'dip', pinsPerSide: 10 },
    defaults: {},
    chip: IC74574,
    toElements: (part, nodeOf, ctx) => chipElements(IC74574, part, nodeOf, ctx),
  },
  ic74257: {
    type: 'ic74257',
    pins: Array.from({ length: 16 }, (_, i) => String(i + 1)),
    pinRoles: chipPinRoles(IC74257),
    footprint: { kind: 'dip', pinsPerSide: 8 },
    defaults: {},
    chip: IC74257,
    toElements: (part, nodeOf, ctx) => chipElements(IC74257, part, nodeOf, ctx),
  },
} satisfies Record<string, ComponentDef>;
