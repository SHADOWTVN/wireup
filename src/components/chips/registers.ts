/**
 * Tri-state chips: 74HC573 latches, 74HC574 flip-flops, 74HC257 multiplexers. Sources (Texas Instruments),
 * checked pin by pin: SN74HC573A SCLS147G (April 2022), SN74HC574 SCLS148H (May 2022), SN74HC257
 * SCLS224C (March 2022), pin tables and function tables. Each latch or flip-flop is its own block.
 */
import type { BlockMemory, BlockOutput, ChipBlock, ChipInfo, ComponentDef, Level, PinRole } from '../types';
import { chipElements, chipPinRoles, EXAMPLE_OUTPUT_OHMS } from './common';

const coin = (random: () => number): Level => (random() < 0.5 ? 0 : 1);

/** An output enable, active low: 1 turns the output off ('Z'); undefined leaves it undecided. */
const enabled = (oe: Level, value: Level): BlockOutput => (oe === 1 ? 'Z' : oe === 0 ? value : 'X');

const twentyPins = Array.from({ length: 20 }, (_, i) => String(i + 1));

/**
 * The SN74HC573A and SN74HC574 share one pinout (both datasheets): pin 1 OE′,
 * 1D-8D on pins 2-9, pin 10 GND, pin 11 LE (573) or CLK (574), 8Q-1Q on
 * pins 12-19 (1Q on pin 19), pin 20 VCC.
 */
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

/**
 * One latch of the 74HC573. While LE = 1 the output follows D (the latch is
 * "transparent"); when LE goes to 0 it keeps the last value of D. OE′ = 1
 * turns the output off (high impedance); the latch still works and keeps its
 * value inside. Wakes up holding a random value.
 */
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

/**
 * One flip-flop of the 74HC574: it takes the value D had just before the
 * clock (pin 11) rises from 0 to 1, and keeps it until the next rising edge.
 * Nothing happens when the clock falls. OE′ = 1 turns the output off; the
 * flip-flop still works.
 *
 * "Just before" is the moment before: D as it was when the last moment ended,
 * so D = f(Q) is safe: the new Q cannot reach back into the same edge. Wakes
 * up holding a random value.
 */
function flipFlopBlock(d: string, q: string): ChipBlock {
  const next = ([, clk]: Level[], m: BlockMemory): Level => {
    const held = m.q as Level;
    // The clock the moment before: null just after power-up, when no edge can have happened yet.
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

/**
 * 74HC257: four 2-to-1 multiplexers sharing one select input A̅/B and one
 * output enable G′ (active low). From the function table: G′ = 1 turns every
 * output off; select = 0 passes the A inputs, select = 1 the B inputs.
 * Pins (SCLS224C, section 4): A̅/B 1; 1A 2, 1B 3, 1Y 4; 2A 5, 2B 6, 2Y 7;
 * GND 8; 3Y 9, 3B 10, 3A 11; 4Y 12, 4B 13, 4A 14; G′ 15; VCC 16.
 */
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
