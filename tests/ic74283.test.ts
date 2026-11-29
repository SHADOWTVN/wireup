/**
 * Regression tests for the 74HC283 (4-bit binary full adder with fast carry), against the Texas
 * Instruments CD74HC283 datasheet, SCHS176E (revised July 2022). Page numbers count the file's pages:
 *   - p. 3: Pin Configuration and Functions (16-pin package, top view);
 *   - p. 9: Overview: it adds two 4-bit binary numbers and gives a carry-out if the sum exceeds 15; it
 *     works the same with all operands active-low; with no carry-in, the carry-in must be tied low;
 *   - p. 10: Layout Guidelines: inputs must never be left floating.
 * The full sweep computes A + B + carry-in inside the test: that is the datasheet's own rule (p. 9), not
 * the simulator's output. The edge rows below are written out by hand.
 */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import { getType, type OutputDrive, type Part } from '../src/components/catalog';
import { findings } from '../src/explain/warnings';
import { simulateBench, type BenchResult } from '../src/sim/bench';
import { freeHoleBeside, freeRailHole, freshCircuit, poweredChip, tie } from './helpers';

type Bit = 0 | 1;
// From the drawing on p. 3, written out by hand.
const A = ['5', '3', '14', '12']; // A0 ... A3
const B = ['6', '2', '15', '11']; // B0 ... B3
const CIN = '7';
const S = ['4', '1', '13', '10']; // S0 ... S3
const COUT = '9';
const bitsOf = (n: number, width: number): Bit[] => Array.from({ length: width }, (_, k) => ((n >> k) & 1) as Bit);

/** A powered 74HC283 whose inputs can be tied to + or ground, or left open, between moments. */
function adder(c: Circuit = freshCircuit(), at = 'M3.E20') {
  const b = poweredChip('ic74283', at, c);
  const wires = new Map<string, Part>();
  const set = (pin: string, level: Bit | null) => {
    const old = wires.get(pin);
    if (old) b.c.removePart(old.id);
    wires.delete(pin);
    if (level !== null) wires.set(pin, tie(b.c, b.hole(pin), level));
  };
  let powerOn = true;
  return {
    ...b,
    set,
    /** Tie A, B and carry-in to these values. */
    inputs: (a: number, bv: number, cin: Bit) => {
      bitsOf(a, 4).forEach((v, k) => set(A[k], v));
      bitsOf(bv, 4).forEach((v, k) => set(B[k], v));
      set(CIN, cin);
    },
    step: () => simulateBench(b.c, { powerOn, random: () => 0.25 }),
    power: (on: boolean) => {
      powerOn = on;
    },
    load: () => b.c.addPart('resistor', { lead1: freeHoleBeside(b.c, b.hole(S[0])), lead2: freeRailHole(b.c, '-') }),
  };
}
/** The outputs as S3 S2 S1 S0 and COUT, e.g. { s: '1000', cout: '0' }. */
const out = (r: BenchResult, chip: Part) => ({
  s: [...S].reverse().map((p) => r.chips[chip.id].outputs[p]).join(''),
  cout: r.chips[chip.id].outputs[COUT],
});
const undecided = (r: BenchResult, chip: Part) => [...S, COUT].every((p) => r.chips[chip.id].outputs[p] === 'Z' && !r.chips[chip.id].released[p]);
const warnedOn = (c: Circuit, res: BenchResult, chip: Part, pin: string) => findings(c.breadboard, c.getParts(), res, true).some((f) => f.pins.some((p) => p.partId === chip.id && p.pin === pin));

describe('pinout (p. 3)', () => {
  it('every pin has the datasheet name', () => {
    expect(getType('ic74283').chip?.pinNames).toEqual({
      '1': 'S1', '2': 'B1', '3': 'A1', '4': 'S0', '5': 'A0', '6': 'B0', '7': 'CIN', '8': 'GND',
      '9': 'COUT', '10': 'S3', '11': 'B3', '12': 'A3', '13': 'S2', '14': 'A2', '15': 'B2', '16': 'VCC',
    });
    expect(getType('ic74283').chip?.power).toEqual({ vcc: '16', gnd: '8' });
  });
});

describe('edge rows, written out by hand', () => {
  // [A, B, carry-in, S3 S2 S1 S0, COUT]
  const ROWS: [number, number, Bit, string, OutputDrive][] = [
    [0x0, 0x0, 0, '0000', '0'], // 0 + 0
    [0xf, 0xf, 1, '1111', '1'], // F + F + 1 = 1F
    [0xf, 0x0, 1, '0000', '1'], // a carry rippling through all four bits: F + 0 + 1 = 10
    [0x0, 0xf, 1, '0000', '1'], // the same from the B side
    [0x7, 0x1, 0, '1000', '0'], // a carry through bits 0-2, none out
    [0x8, 0x8, 0, '0000', '1'], // only the top bits carry out
    [0xf, 0x0, 0, '1111', '0'], // 15: the largest sum without a carry-out
  ];
  it.each(ROWS)('%i + %i + carry %i', (a, b, cin, s, cout) => {
    const x = adder();
    x.inputs(a, b, cin);
    expect(out(x.step(), x.chip)).toEqual({ s, cout });
  });
});

describe('every input pin on its own (catches swapped pins)', () => {
  const cases: [string, string, string][] = [
    ...A.map((p, k): [string, string, string] => [`A${k}`, p, '0000'.slice(0, 3 - k) + '1' + '0'.repeat(k)]),
    ...B.map((p, k): [string, string, string] => [`B${k}`, p, '0000'.slice(0, 3 - k) + '1' + '0'.repeat(k)]),
    ['CIN', CIN, '0001'],
  ];
  it.each(cases)('%s (pin %s) alone high gives S = %s', (_name, pin, s) => {
    const x = adder();
    x.inputs(0, 0, 0);
    x.set(pin, 1);
    expect(out(x.step(), x.chip)).toEqual({ s, cout: '0' });
  });
});

describe('all 512 combinations: S and COUT are A + B + carry-in (p. 9)', () => {
  it('every A, B and carry-in', () => {
    const x = adder();
    const wrong: string[] = [];
    for (let a = 0; a < 16; a++) {
      for (let b = 0; b < 16; b++) {
        for (const cin of [0, 1] as Bit[]) {
          x.inputs(a, b, cin);
          const sum = a + b + cin;
          const want = { s: [...bitsOf(sum, 4)].reverse().join(''), cout: String(sum > 15 ? 1 : 0) };
          const got = out(x.step(), x.chip);
          if (got.s !== want.s || got.cout !== want.cout) wrong.push(`${a}+${b}+${cin}: ${JSON.stringify(got)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('active-low operands (p. 9: the same adder with every input and output inverted)', () => {
  it('3 + 5 = 8; with every input inverted (C + A + 1 = 17), every output is the inverse', () => {
    const x = adder();
    x.inputs(0x3, 0x5, 0);
    expect(out(x.step(), x.chip)).toEqual({ s: '1000', cout: '0' });
    x.inputs(0xc, 0xa, 1);
    expect(out(x.step(), x.chip)).toEqual({ s: '0111', cout: '1' });
  });
});

describe('open inputs (p. 9: tie the carry-in low if unused; p. 10: inputs must never be left floating)', () => {
  it('carry-in open: no output is definite, and the carry-in is reported', () => {
    const x = adder();
    x.load();
    x.inputs(0x2, 0x3, 0);
    x.set(CIN, null);
    const r = x.step();
    expect(undecided(r, x.chip)).toBe(true);
    expect(warnedOn(x.c, r, x.chip, CIN)).toBe(true);
  });

  it('an A input open: no output is definite (WireUp rule: any undefined input), and that A is reported', () => {
    const x = adder();
    x.load();
    x.inputs(0x0, 0x0, 0);
    x.set(A[3], null);
    const r = x.step();
    expect(undecided(r, x.chip)).toBe(true);
    expect(warnedOn(x.c, r, x.chip, A[3])).toBe(true);
  });
});

describe('power', () => {
  it('with the power off nothing is driven; after power-on it adds again', () => {
    const x = adder();
    x.inputs(0x9, 0x4, 1);
    x.power(false);
    const off = x.step();
    expect(off.chips[x.chip.id].power).toBe('none');
    expect([...S, COUT].every((p) => off.chips[x.chip.id].outputs[p] === 'Z')).toBe(true);
    x.power(true);
    expect(out(x.step(), x.chip)).toEqual({ s: '1110', cout: '0' });
  });
});

describe('contention', () => {
  it('S0 of two adders joined, one 1 and one 0: dangerous; both the same: no danger', () => {
    const c = freshCircuit();
    const p = adder(c, 'M3.E20');
    const q = adder(c, 'M3.E40');
    p.inputs(0x1, 0x0, 0); // S0 = 1
    q.inputs(0x0, 0x0, 0); // S0 = 0
    c.addPart('wire', { end1: freeHoleBeside(c, p.hole(S[0])), end2: freeHoleBeside(c, q.hole(S[0])) });
    const danger = (r: BenchResult) => findings(c.breadboard, c.getParts(), r, true).some((f) => f.severity === 'danger');
    expect(danger(p.step())).toBe(true);
    q.inputs(0x1, 0x0, 0);
    expect(danger(p.step())).toBe(false);
  });
});
