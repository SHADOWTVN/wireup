/** Chip behaviour: each input tied straight to + or ground, outputs read from the simulator. */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import { BCD_SEGMENTS, getType, pinsFromClicks, type ComponentType, type OutputDrive, type Part } from '../src/components/catalog';
import type { BenchResult } from '../src/sim/bench';
import { freshCircuit, poweredChip, problemText, simulate, stepper, tie, warnText } from './helpers';

type Bit = 0 | 1;
const bitsOf = (n: number, width: number): Bit[] => Array.from({ length: width }, (_, k) => ((n >> k) & 1) as Bit);
const drive = (r: BenchResult, chip: Part, pin: string | number): OutputDrive => r.chips[chip.id].outputs[String(pin)];

/** A chip with every listed input pin tied to a level; the result of one simulation. */
function tied(type: ComponentType, inputs: Record<string, Bit>) {
  const b = poweredChip(type);
  for (const [pin, level] of Object.entries(inputs)) tie(b.c, b.hole(pin), level);
  return { ...b, r: simulate(b.c) };
}

/** A chip whose input ties can be changed between moments. */
function rewirable(type: ComponentType) {
  const b = poweredChip(type);
  const wires = new Map<string, Part>();
  const set = (pin: string | number, level: Bit | null) => {
    const key = String(pin);
    const old = wires.get(key);
    if (old) b.c.removePart(old.id);
    wires.delete(key);
    if (level !== null) wires.set(key, tie(b.c, b.hole(key), level));
  };
  return { ...b, set, step: stepper(b.c) };
}

describe('chip footprint', () => {
  const pinsAt = (type: ComponentType, at: string) => {
    const r = pinsFromClicks(type, [at], freshCircuit().breadboard);
    if (r.status !== 'ok') throw new Error('bad test setup');
    return r.pins;
  };

  it('maps a 14-pin chip: pins 1-7 along row F left to right, pins 8-14 along row E right to left', () => {
    const p = pinsAt('ic7408', 'M2.E30');
    expect([p['1'], p['7'], p['8'], p['14']]).toEqual(['M2.F30', 'M2.F36', 'M2.E36', 'M2.E30']);
  });

  it('keeps pin 1 and pin 14 apart: the channel separates rows E and F', () => {
    const c = freshCircuit();
    const p = pinsAt('ic7408', 'M2.E30');
    expect(c.breadboard.nodeOfHole(p['1'])).not.toBe(c.breadboard.nodeOfHole(p['14']));
  });

  it('refuses an anchor outside row E and a chip that would not fit', () => {
    const bb = freshCircuit().breadboard;
    const wrongRow = pinsFromClicks('ic7408', ['M2.F30'], bb);
    expect(wrongRow.status === 'error' && problemText(wrongRow.problem)).toMatch(/upper-left pin \(pin 14\) in row E/);
    expect(pinsFromClicks('ic7408', ['M2.E58'], bb).status).toBe('ok');
    expect(pinsFromClicks('ic7408', ['M2.E59'], bb).status).toBe('error');
  });

  it('puts a wide 28-pin chip in rows H and D, and nothing can go under its body', () => {
    const c = freshCircuit();
    const p = pinsAt('ic62256', 'M3.D10');
    expect([p['1'], p['14'], p['15'], p['28']]).toEqual(['M3.H10', 'M3.H23', 'M3.D23', 'M3.D10']);
    c.addPart('ic62256', p);
    expect(c.checkPlacement('wire', { end1: 'M3.F12', end2: 'M3.A40' }).ok).toBe(false);
  });
});

describe('chip power', () => {
  it('works with + and ground on the right pins', () => {
    const { c, chip } = poweredChip('ic7408');
    expect(simulate(c).chips[chip.id].power).toBe('ok');
  });

  it('reports no power, and drives nothing, when the power wires are missing', () => {
    const c: Circuit = freshCircuit();
    const r0 = pinsFromClicks('ic7408', ['M3.E20'], c.breadboard);
    if (r0.status !== 'ok') throw new Error('bad test setup');
    const chip = c.addPart('ic7408', r0.pins);
    tie(c, r0.pins['1'], 1);
    tie(c, r0.pins['3'], 0); // something on the output, so the gate is in use
    const r = simulate(c);
    expect(r.chips[chip.id].power).toBe('none');
    expect(r.chips[chip.id].outputs['3']).toBe('Z');
    expect(warnText(r.allWarnings.find((w) => w.code === 'chip-no-power'))).toMatch(/has no power: there is no voltage between its power pin 14 and its ground pin 7\./);
  });

  it('warns when the power is the wrong way round', () => {
    const c = freshCircuit();
    const r0 = pinsFromClicks('ic74283', ['M3.E20'], c.breadboard);
    if (r0.status !== 'ok') throw new Error('bad test setup');
    const chip = c.addPart('ic74283', r0.pins);
    tie(c, r0.pins['16'], 0);
    tie(c, r0.pins['8'], 1);
    const r = simulate(c);
    expect(r.chips[chip.id].power).toBe('reversed');
    expect(r.allWarnings.some((w) => w.code === 'chip-power-reversed')).toBe(true);
  });

  it('reads an unconnected input as undefined, and warns once its gate is in use', () => {
    const b = poweredChip('ic7432');
    tie(b.c, b.hole(1), 0);
    tie(b.c, b.hole(3), 0); // pin 2 left open; something on the output
    const r = simulate(b.c);
    expect(r.chips[b.chip.id].inputs['2']).toBe('X');
    expect(warnText(r.allWarnings.find((w) => w.code === 'chip-input-undefined'))).toMatch(/pin 2 is at neither a clear 0 nor a clear 1/);
  });
});

/** Gate chips: every gate, every input combination. */
const GATE_CHIPS: [ComponentType, string, (a: Bit, b: Bit) => Bit][] = [
  ['ic7408', 'AND', (a, b) => (a & b) as Bit],
  ['ic7432', 'OR', (a, b) => (a | b) as Bit],
  ['ic7486', 'XOR', (a, b) => (a ^ b) as Bit],
  ['ic7402', 'NOR', (a, b) => (1 - (a | b)) as Bit],
];

describe.each(GATE_CHIPS)('%s (%s gates)', (type, _name, fn) => {
  const gates = getType(type).chip?.gates ?? [];
  it('has four gates, numbered 1 to 4', () => {
    expect(gates.map((g) => g.number)).toEqual([1, 2, 3, 4]);
  });
  for (const g of gates) {
    it(`gate ${g.number}: pins ${g.inputs.join(', ')} -> ${g.output}, every input combination`, () => {
      for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]] as [Bit, Bit][]) {
        const { r, chip } = tied(type, { [g.inputs[0]]: a, [g.inputs[1]]: b });
        expect(drive(r, chip, g.output), `${a}, ${b}`).toBe(String(fn(a, b)));
      }
    });
  }
});

describe('ic7404 (inverters)', () => {
  const pairs: [string, string][] = [['1', '2'], ['3', '4'], ['5', '6'], ['9', '8'], ['11', '10'], ['13', '12']];
  it.each(pairs)('inverts pin %s onto pin %s', (input, output) => {
    const zero = tied('ic7404', { [input]: 0 });
    expect(drive(zero.r, zero.chip, output)).toBe('1');
    const one = tied('ic7404', { [input]: 1 });
    expect(drive(one.r, one.chip, output)).toBe('0');
  });

  it('drives its output near 5 V or near 0 V', () => {
    const { r, c, hole } = tied('ic7404', { '1': 0, '3': 1 });
    expect(r.voltageOf(c.breadboard.nodeOfHole(hole(2)) as string)).toBeGreaterThan(4.5);
    expect(r.voltageOf(c.breadboard.nodeOfHole(hole(4)) as string)).toBeLessThan(0.5);
  });
});

describe('ic4511 (BCD to 7-segment)', () => {
  const SEG_PINS: Record<string, string> = { a: '13', b: '12', c: '11', d: '10', e: '9', f: '15', g: '14' };
  const DATA = ['7', '1', '2', '6']; // D0 ... D3
  const segmentsLit = (r: BenchResult, chip: Part) => Object.keys(SEG_PINS).filter((s) => drive(r, chip, SEG_PINS[s]) === '1').join('');
  const withCode = (code: number, extra: Record<string, Bit> = {}) => {
    const ins: Record<string, Bit> = { '3': 1, '4': 1, '5': 0, ...extra };
    bitsOf(code, 4).forEach((b, k) => (ins[DATA[k]] = b));
    return tied('ic4511', ins);
  };

  it.each(Array.from({ length: 16 }, (_, n) => n))('shows code %i as the table says (10-15 blank)', (n) => {
    const { r, chip } = withCode(n);
    expect(segmentsLit(r, chip)).toBe(BCD_SEGMENTS[n] ?? '');
  });

  it('lights every segment while LT′ is 0, and blanks while BL′ is 0', () => {
    const lt = withCode(1, { '3': 0 });
    expect(segmentsLit(lt.r, lt.chip)).toBe('abcdefg');
    const bl = withCode(8, { '4': 0 });
    expect(segmentsLit(bl.r, bl.chip)).toBe('');
  });

  it('holds the last code while LE is 1, and follows again at 0', () => {
    const t = rewirable('ic4511');
    t.set(3, 1);
    t.set(4, 1);
    t.set(5, 0);
    bitsOf(4, 4).forEach((b, k) => t.set(DATA[k], b));
    expect(segmentsLit(t.step(), t.chip)).toBe(BCD_SEGMENTS[4]);
    t.set(5, 1);
    t.step();
    bitsOf(2, 4).forEach((b, k) => t.set(DATA[k], b));
    expect(segmentsLit(t.step(), t.chip)).toBe(BCD_SEGMENTS[4]);
    t.set(5, 0);
    expect(segmentsLit(t.step(), t.chip)).toBe(BCD_SEGMENTS[2]);
  });
});

describe('ic74283 (4-bit adder)', () => {
  const A = ['5', '3', '14', '12'];
  const B = ['6', '2', '15', '11'];
  const S = ['4', '1', '13', '10'];
  const CASES: [number, number, Bit][] = [[0, 0, 0], [15, 15, 1], [9, 6, 0], [12, 5, 1], [1, 14, 1], [10, 3, 0]];
  it.each(CASES)('adds %i + %i + carry %i', (a, b, cin) => {
    const ins: Record<string, Bit> = { '7': cin };
    bitsOf(a, 4).forEach((v, k) => (ins[A[k]] = v));
    bitsOf(b, 4).forEach((v, k) => (ins[B[k]] = v));
    const { r, chip } = tied('ic74283', ins);
    const sum = a + b + cin;
    expect(S.map((p) => drive(r, chip, p))).toEqual(bitsOf(sum, 4).map(String));
    expect(drive(r, chip, 9)).toBe(String((sum >> 4) & 1));
  });
});

describe('ic74573 (transparent latches)', () => {
  it('follows D while LE is 1, keeps it once LE is 0, and turns its output off while OE′ is 1', () => {
    const t = rewirable('ic74573');
    t.set(1, 0); // OE′
    t.set(11, 1); // LE
    t.set(2, 1); // 1D
    expect(drive(t.step(), t.chip, 19)).toBe('1'); // 1Q
    t.set(2, 0);
    expect(drive(t.step(), t.chip, 19)).toBe('0');
    t.set(2, 1);
    t.step();
    t.set(11, 0);
    t.step();
    t.set(2, 0);
    expect(drive(t.step(), t.chip, 19)).toBe('1');
    t.set(1, 1);
    expect(drive(t.step(), t.chip, 19)).toBe('Z');
    t.set(1, 0);
    expect(drive(t.step(), t.chip, 19)).toBe('1');
  });

  it('pairs each D pin with its Q pin: 1D 2 -> 1Q 19 ... 8D 9 -> 8Q 12', () => {
    const ins: Record<string, Bit> = { '1': 0, '11': 1 };
    const pattern = bitsOf(0b10110010, 8);
    pattern.forEach((v, k) => (ins[String(2 + k)] = v));
    const { r, chip } = tied('ic74573', ins);
    expect(pattern.map((_, k) => drive(r, chip, 19 - k))).toEqual(pattern.map(String));
  });
});

describe('ic74574 (edge-triggered flip-flops)', () => {
  it('loads D only on a rising clock edge', () => {
    const t = rewirable('ic74574');
    t.set(1, 0); // OE′
    t.set(11, 0); // CLK
    t.set(5, 1); // 4D
    t.step();
    t.set(11, 1);
    expect(drive(t.step(), t.chip, 16)).toBe('1'); // 4Q
    t.set(5, 0);
    expect(drive(t.step(), t.chip, 16)).toBe('1'); // clock still high: no change
    t.set(11, 0);
    expect(drive(t.step(), t.chip, 16)).toBe('1'); // falling edge: no change
    t.set(11, 1);
    expect(drive(t.step(), t.chip, 16)).toBe('0');
    t.set(1, 1);
    expect(drive(t.step(), t.chip, 16)).toBe('Z');
  });
});

describe('ic74257 (2-to-1 multiplexers)', () => {
  const MUX = [
    { a: '2', b: '3', y: '4' },
    { a: '5', b: '6', y: '7' },
    { a: '11', b: '10', y: '9' },
    { a: '14', b: '13', y: '12' },
  ];
  const A_BITS: Bit[] = [1, 0, 0, 1];
  const B_BITS: Bit[] = [0, 0, 1, 1];
  const build = (select: Bit, oe: Bit) => {
    const ins: Record<string, Bit> = { '1': select, '15': oe };
    MUX.forEach((m, k) => {
      ins[m.a] = A_BITS[k];
      ins[m.b] = B_BITS[k];
    });
    return tied('ic74257', ins);
  };

  it('passes the A inputs when select is 0 and the B inputs when select is 1', () => {
    const s0 = build(0, 0);
    expect(MUX.map((m) => drive(s0.r, s0.chip, m.y))).toEqual(A_BITS.map(String));
    const s1 = build(1, 0);
    expect(MUX.map((m) => drive(s1.r, s1.chip, m.y))).toEqual(B_BITS.map(String));
  });

  it('turns every output off while G′ is 1', () => {
    const off = build(0, 1);
    expect(MUX.map((m) => drive(off.r, off.chip, m.y))).toEqual(['Z', 'Z', 'Z', 'Z']);
  });
});

describe('ic62256 (32K × 8 static RAM)', () => {
  const ADDRESS = ['10', '9', '8', '7', '6', '5', '4', '3', '25', '24', '21', '23', '2', '26', '1'];
  const DATA = ['11', '12', '13', '15', '16', '17', '18', '19'];

  it('writes a word while WE′ is 0, reads it back while OE′ is 0, and drives nothing when not selected', () => {
    const b = poweredChip('ic62256', 'M3.D20'); // a wide chip: pin 28 in row D, pin 1 in row H
    const wires = new Map<string, Part>();
    const set = (pin: string, level: Bit | null) => {
      const old = wires.get(pin);
      if (old) b.c.removePart(old.id);
      wires.delete(pin);
      if (level !== null) wires.set(pin, tie(b.c, b.hole(pin), level));
    };
    const step = stepper(b.c);
    const word = bitsOf(0b01101001, 8);
    set('20', 0); // CS′
    set('22', 1); // OE′
    set('27', 1); // WE′
    bitsOf(1234, 15).forEach((v, k) => set(ADDRESS[k], v));
    DATA.forEach((p, k) => set(p, word[k]));
    step();
    set('27', 0); // write
    step();
    set('27', 1);
    step();
    DATA.forEach((p) => set(p, null)); // let go of the data pins
    set('22', 0); // read
    const r = step();
    expect(DATA.map((p) => drive(r, b.chip, p))).toEqual(word.map(String));
    set('20', 1); // not selected
    const off = step();
    expect(DATA.map((p) => drive(off, b.chip, p))).toEqual(DATA.map(() => 'Z'));
  });
});
