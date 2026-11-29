/**
 * Regression tests for the 74HC4511 (BCD to 7-segment latch, decoder and driver), against the Texas
 * Instruments CD74HC4511 datasheet, SCHS279E (revised August 2022). Page numbers count the file's pages:
 *   - p. 3: Pin Configuration and Functions (16-pin package, top view);
 *   - p. 6: timing (LE pulse duration, setup and hold of the BCD inputs before LE rises): not modelled;
 *   - p. 10: Overview (LE high stores the BCD inputs; LE low makes the outputs follow them), Figure 7-1
 *     (latch, then decoder, then driver; LT and BL act after the latch) and Table 7-1, the Function Table;
 *   - p. 11: Layout Guidelines: inputs must never be left floating (undefined operational states).
 * The segment table below is written out by hand from Table 7-1; it does not use the model's own table.
 * Where the datasheet says nothing (the state at power-up), the test says which WireUp rule it checks.
 */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import { getType, type Part } from '../src/components/catalog';
import { findings } from '../src/explain/warnings';
import { simulateBench, type BenchResult } from '../src/sim/bench';
import { freeHoleBeside, freeRailHole, freshCircuit, poweredChip, tie } from './helpers';

type Bit = 0 | 1;
// From the drawing on p. 3, written out by hand.
const LT = '3';
const BL = '4';
const LE = '5';
const D = ['7', '1', '2', '6']; // D0 ... D3
const SEG = ['13', '12', '11', '10', '9', '15', '14']; // a, b, c, d, e, f, g

/** Table 7-1, rows with LE L, BL H, LT H: segments a-g as H (1) or L (0), by BCD code; codes 10-15 blank. */
const TABLE_7_1: Record<number, string> = {
  0: '1111110',
  1: '0110000',
  2: '1101101',
  3: '1111001',
  4: '0110011',
  5: '1011011',
  6: '0011111',
  7: '1110000',
  8: '1111111',
  9: '1110011',
  10: '0000000',
  11: '0000000',
  12: '0000000',
  13: '0000000',
  14: '0000000',
  15: '0000000',
};
const ALL_ON = '1111111';
const BLANK = '0000000';

/** A powered 4511 whose pins can be tied to + or ground, or left open, between moments; power can be switched. */
function decoder(c: Circuit = freshCircuit(), at = 'M3.E20') {
  const b = poweredChip('ic4511', at, c);
  const wires = new Map<string, Part>();
  const set = (pin: string, level: Bit | null) => {
    const old = wires.get(pin);
    if (old) b.c.removePart(old.id);
    wires.delete(pin);
    if (level !== null) wires.set(pin, tie(b.c, b.hole(pin), level));
  };
  let last: BenchResult | null = null;
  let powerOn = true;
  const step = () => (last = simulateBench(b.c, { powerOn, random: () => 0.25, initialLogic: last?.logic, initialMemory: last?.memory }));
  return {
    ...b,
    set,
    step,
    code: (n: number) => D.forEach((p, k) => set(p, ((n >> k) & 1) as Bit)),
    power: (on: boolean) => {
      powerOn = on;
    },
    /** A resistor from segment a to ground, so the outputs are in use (as with a display on them). */
    load: () => b.c.addPart('resistor', { lead1: freeHoleBeside(b.c, b.hole(SEG[0])), lead2: freeRailHole(b.c, '-') }),
  };
}
/** Segments a-g as a string of 0 and 1; anything else as '?'. */
const segs = (r: BenchResult, chip: Part) => SEG.map((p) => ({ '0': '0', '1': '1' })[r.chips[chip.id].outputs[p] as '0' | '1'] ?? '?').join('');
const warnedOn = (c: Circuit, res: BenchResult, chip: Part, pin: string) => findings(c.breadboard, c.getParts(), res, true).some((f) => f.pins.some((p) => p.partId === chip.id && p.pin === pin));
/** A decoder with LT and BL high, LE low (following), showing `code`. */
function showing(code: number) {
  const d = decoder();
  d.set(LT, 1);
  d.set(BL, 1);
  d.set(LE, 0);
  d.code(code);
  d.step();
  return d;
}

describe('pinout (p. 3)', () => {
  it('every pin has the datasheet name', () => {
    expect(getType('ic4511').chip?.pinNames).toEqual({
      '1': 'D1', '2': 'D2', '3': 'LT\u2032', '4': 'BL\u2032', '5': 'LE\u2032', '6': 'D3', '7': 'D0', '8': 'GND',
      '9': 'e', '10': 'd', '11': 'c', '12': 'b', '13': 'a', '14': 'g', '15': 'f', '16': 'VCC',
    });
    expect(getType('ic4511').chip?.power).toEqual({ vcc: '16', gnd: '8' });
  });
});

describe('Table 7-1 (p. 10)', () => {
  it.each(Object.keys(TABLE_7_1).map(Number))('LE L, BL H, LT H, code %i: the segments of the table', (n) => {
    const d = showing(n);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[n]);
  });

  it('LT L: every segment on, whatever LE, BL and the code are (row 1)', () => {
    for (const [le, bl, code] of [[0, 1, 1], [0, 0, 1], [1, 1, 12], [1, 0, 0]] as [Bit, Bit, number][]) {
      const d = showing(code);
      d.set(LE, le);
      d.set(BL, bl);
      d.set(LT, 0);
      expect(segs(d.step(), d.chip), `LE ${le}, BL ${bl}, code ${code}`).toBe(ALL_ON);
    }
  });

  it('BL L with LT H: blank, whatever LE and the code are (row 2)', () => {
    for (const le of [0, 1] as Bit[]) {
      const d = showing(8);
      d.set(LE, le);
      d.set(BL, 0);
      expect(segs(d.step(), d.chip), `LE ${le}`).toBe(BLANK);
    }
  });

  it('LE H: the display keeps the code applied while LE was L, whatever the inputs do now (last row)', () => {
    const d = showing(3);
    d.set(LE, 1);
    d.step();
    d.code(5);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[3]);
    d.code(9);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[3]);
    d.set(LE, 0);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[9]);
  });

  it('LE rising while the code changes at the same moment: it keeps the code from before (WireUp rule for the setup time, p. 6)', () => {
    const d = showing(2);
    d.set(LE, 1);
    d.code(7);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[2]);
  });
});

describe('LT and BL act after the latch (Figure 7-1 and the last row of Table 7-1, p. 10)', () => {
  // These two found a defect (fixed): the model used to repeat its previous outputs while LE was high.
  it('blanking while latched, then BL back to H: the held digit returns', () => {
    const d = showing(4);
    d.set(LE, 1);
    d.step();
    d.set(BL, 0);
    expect(segs(d.step(), d.chip)).toBe(BLANK);
    d.set(BL, 1);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[4]);
  });

  it('a lamp test while latched, then LT back to H: the held digit returns', () => {
    const d = showing(7);
    d.set(LE, 1);
    d.step();
    d.set(LT, 0);
    expect(segs(d.step(), d.chip)).toBe(ALL_ON);
    d.set(LT, 1);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[7]);
  });

  it('while LE is L, blanking and lamp test release back to the current code (no latch involved)', () => {
    const d = showing(4);
    d.set(BL, 0);
    d.step();
    d.set(BL, 1);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[4]);
    d.set(LT, 0);
    d.step();
    d.set(LT, 1);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[4]);
  });
});

describe('open inputs (p. 11: inputs must never be left floating)', () => {
  it('a D input open while following: no segment is definite, and the open D is reported', () => {
    const d = showing(5);
    d.load();
    d.set(D[0], null);
    const res = d.step();
    expect(segs(res, d.chip)).toBe('???????');
    expect(warnedOn(d.c, res, d.chip, D[0])).toBe(true);
  });

  it('LT or BL open: no segment is definite, and that pin is reported', () => {
    for (const pin of [LT, BL]) {
      const d = showing(5);
      d.load();
      d.set(pin, null);
      const res = d.step();
      expect(segs(res, d.chip), pin).toBe('???????');
      expect(warnedOn(d.c, res, d.chip, pin), pin).toBe(true);
    }
  });
  it('LE open: the latch may or may not take the inputs, so only bits where they agree with the held code are certain (WireUp rule, as for the 74HC573); LE is reported', () => {
    // Inputs equal to the held code: whichever happens, the code is the same.
    const same = showing(5);
    same.load();
    same.set(LE, null);
    const res1 = same.step();
    expect(segs(res1, same.chip)).toBe(TABLE_7_1[5]);
    expect(warnedOn(same.c, res1, same.chip, LE)).toBe(true);
    // Different inputs (5 is 0101, 4 is 0100: D0 differs): the code is not certain, so no segment is.
    const diff = showing(5);
    diff.load();
    diff.set(LE, null);
    diff.code(4);
    const res2 = diff.step();
    expect(segs(res2, diff.chip)).toBe('???????');
    expect(warnedOn(diff.c, res2, diff.chip, LE)).toBe(true);
  });
});

describe('power', () => {
  it('with the power off nothing is driven; after power-on, a following decoder shows its code again', () => {
    const d = showing(6);
    d.power(false);
    const off = d.step();
    expect(off.chips[d.chip.id].power).toBe('none');
    expect(SEG.every((p) => off.chips[d.chip.id].outputs[p] === 'Z')).toBe(true);
    d.power(true);
    expect(segs(d.step(), d.chip)).toBe(TABLE_7_1[6]);
  });
});

describe('contention', () => {
  it('two decoders with segment a joined, one lighting it and one not: dangerous; showing the same: no danger', () => {
    const c = freshCircuit();
    const a = decoder(c, 'M3.E20');
    const b = decoder(c, 'M3.E40');
    for (const d of [a, b]) {
      d.set(LT, 1);
      d.set(BL, 1);
      d.set(LE, 0);
    }
    a.code(0); // a lit
    b.code(1); // a dark
    c.addPart('wire', { end1: freeHoleBeside(c, a.hole(SEG[0])), end2: freeHoleBeside(c, b.hole(SEG[0])) });
    const danger = (res: BenchResult) => findings(c.breadboard, c.getParts(), res, true).some((f) => f.severity === 'danger');
    expect(danger(a.step())).toBe(true);
    b.code(0);
    expect(danger(a.step())).toBe(false);
  });
});
