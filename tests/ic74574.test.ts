/**
 * Regression tests for the 74HC574 (eight edge-triggered D flip-flops, 3-state outputs), against the
 * Texas Instruments SN74HC574 datasheet, SCLS148H (revised May 2022). Page numbers count the file's pages:
 *   - p. 3: Pin Configuration and Functions (20-pin package, top view);
 *   - p. 5: timing (clock frequency, pulse duration, setup and hold times): not modelled;
 *   - p. 8: Overview (data enters on the low-to-high transition of CLK; OE does not affect the internal
 *     operation of the flip-flops: old data can be kept, or new data entered, while the outputs are off)
 *     and the Function Table (each flip-flop).
 * Expected values are written by hand from those pages. Where the datasheet says nothing (an open input,
 * the state at power-up), the test says which WireUp rule it checks instead.
 */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import { getType, type OutputDrive, type Part } from '../src/components/catalog';
import { findings } from '../src/explain/warnings';
import { simulateBench, type BenchResult } from '../src/sim/bench';
import { freeHoleBeside, freeRailHole, freshCircuit, poweredChip, tie } from './helpers';

type Bit = 0 | 1;
const bitsOf = (n: number, width: number): Bit[] => Array.from({ length: width }, (_, k) => ((n >> k) & 1) as Bit);

// From the drawing on p. 3, written out by hand.
const OE = '1';
const CLK = '11';
const D = ['2', '3', '4', '5', '6', '7', '8', '9']; // 1D ... 8D
const Q = ['19', '18', '17', '16', '15', '14', '13', '12']; // 1Q ... 8Q

/** A powered 74HC574 whose pins can be tied to + or ground, or left open, between moments; power can be switched. */
function register(c: Circuit = freshCircuit(), at = 'M3.E20') {
  const b = poweredChip('ic74574', at, c);
  const wires = new Map<string, Part>();
  const set = (pin: string, level: Bit | null) => {
    const old = wires.get(pin);
    if (old) b.c.removePart(old.id);
    wires.delete(pin);
    if (level !== null) wires.set(pin, tie(b.c, b.hole(pin), level));
  };
  return {
    ...b,
    set,
    data: (n: number) => D.forEach((p, k) => set(p, bitsOf(n, 8)[k])),
    /** A resistor from Q number k+1 to ground, so that output is in use (as with an LED on it). */
    load: (k: number) => b.c.addPart('resistor', { lead1: freeHoleBeside(b.c, b.hole(Q[k])), lead2: freeRailHole(b.c, '-') }),
  };
}
/** Moments one after another, with the power on or off. */
function moments(c: Circuit) {
  let last: BenchResult | null = null;
  let powerOn = true;
  return {
    step: () => (last = simulateBench(c, { powerOn, random: () => 0.25, initialLogic: last?.logic, initialMemory: last?.memory })),
    power: (on: boolean) => {
      powerOn = on;
    },
  };
}
const qOf = (r: BenchResult, chip: Part): OutputDrive[] => Q.map((p) => r.chips[chip.id].outputs[p]);
const word = (n: number): OutputDrive[] => bitsOf(n, 8).map((v) => String(v) as OutputDrive);
const Z: OutputDrive[] = Q.map(() => 'Z');
const warnedOn = (c: Circuit, res: BenchResult, chip: Part, pin: string) => findings(c.breadboard, c.getParts(), res, true).some((f) => f.pins.some((p) => p.partId === chip.id && p.pin === pin));

/** A register with OE low and CLK low, data `start` clocked in. */
function loaded(start: number) {
  const r = register();
  const m = moments(r.c);
  r.set(OE, 0);
  r.set(CLK, 0);
  r.data(start);
  m.step();
  r.set(CLK, 1);
  m.step();
  return { ...r, ...m };
}

describe('pinout (p. 3)', () => {
  it('every pin has the datasheet name', () => {
    expect(getType('ic74574').chip?.pinNames).toEqual({
      '1': 'OE\u2032', '2': '1D', '3': '2D', '4': '3D', '5': '4D', '6': '5D', '7': '6D', '8': '7D', '9': '8D', '10': 'GND',
      '11': 'CLK', '12': '8Q', '13': '7Q', '14': '6Q', '15': '5Q', '16': '4Q', '17': '3Q', '18': '2Q', '19': '1Q', '20': 'VCC',
    });
    expect(getType('ic74574').chip?.power).toEqual({ vcc: '20', gnd: '10' });
  });
});

describe('function table (p. 8), all eight flip-flops', () => {
  it('OE L, CLK rising, D H or L: Q takes D (a pattern, then its complement, so every D reaches its own Q)', () => {
    const r = loaded(0x6b);
    expect(qOf(r.step(), r.chip)).toEqual(word(0x6b));
    r.set(CLK, 0);
    r.data(0x94);
    r.step();
    r.set(CLK, 1);
    expect(qOf(r.step(), r.chip)).toEqual(word(0x94));
  });

  it('OE L, CLK held H or held L: Q keeps Q0 whatever D does', () => {
    const r = loaded(0x3c);
    r.data(0xc3); // CLK held H
    expect(qOf(r.step(), r.chip)).toEqual(word(0x3c));
    r.set(CLK, 0); // a falling edge is not a rising edge
    expect(qOf(r.step(), r.chip)).toEqual(word(0x3c));
    r.data(0x5a); // CLK held L
    expect(qOf(r.step(), r.chip)).toEqual(word(0x3c));
  });

  it('OE H: every Q is high impedance (turned off on purpose)', () => {
    const r = loaded(0xff);
    r.set(OE, 1);
    const res = r.step();
    expect(qOf(res, r.chip)).toEqual(Z);
    expect(Q.every((p) => res.chips[r.chip.id].released[p])).toBe(true);
  });
});

describe('OE does not affect the flip-flops (p. 8, Overview)', () => {
  it('new data can be entered while the outputs are off', () => {
    const r = loaded(0x0f);
    r.set(OE, 1);
    r.set(CLK, 0);
    r.data(0xf0);
    r.step();
    r.set(CLK, 1);
    expect(qOf(r.step(), r.chip)).toEqual(Z);
    r.set(OE, 0);
    expect(qOf(r.step(), r.chip)).toEqual(word(0xf0));
  });

  it('old data is kept while the outputs are off', () => {
    const r = loaded(0x81);
    r.set(OE, 1);
    r.data(0x7e);
    r.step();
    r.set(OE, 0);
    expect(qOf(r.step(), r.chip)).toEqual(word(0x81));
  });
});

describe('the rising edge', () => {
  it('D changing at the same moment as the clock rises: the flip-flop takes D from before (WireUp rule for the setup time, p. 5)', () => {
    const r = loaded(0x00);
    r.set(CLK, 0);
    r.data(0x55);
    r.step();
    r.set(CLK, 1);
    r.data(0xaa); // changes together with the edge
    expect(qOf(r.step(), r.chip)).toEqual(word(0x55));
  });

  it('Q fed back to D through an inverter: each rising edge changes Q, and only a rising edge', () => {
    const c = freshCircuit();
    const r = register(c);
    const inv = poweredChip('ic7404', 'M3.E40', c);
    const m = moments(c);
    r.set(OE, 0);
    r.set(CLK, 0);
    for (const p of D.slice(1)) r.set(p, 0);
    c.addPart('wire', { end1: freeHoleBeside(c, r.hole(Q[0])), end2: freeHoleBeside(c, inv.hole(1)) }); // 1Q -> 1A
    c.addPart('wire', { end1: freeHoleBeside(c, inv.hole(2)), end2: freeHoleBeside(c, r.hole(D[0])) }); // 1Y -> 1D
    const q1 = () => m.step().chips[r.chip.id].outputs[Q[0]];
    const first = q1();
    expect(['0', '1']).toContain(first);
    const other = first === '0' ? '1' : '0';
    const seen: OutputDrive[] = [];
    for (let k = 0; k < 3; k++) {
      r.set(CLK, 1);
      seen.push(q1());
      seen.push(q1()); // clock still high: no change
      r.set(CLK, 0);
      seen.push(q1()); // falling: no change
    }
    expect(seen).toEqual([other, other, other, first, first, first, other, other, other]);
  });
});

describe('open and undefined inputs (WireUp rules: the datasheet defines only H and L)', () => {
  it('D open at a rising edge: that Q is undecided, the others load, and the open D is reported', () => {
    const r = loaded(0x00);
    r.load(2);
    r.set(CLK, 0);
    r.data(0xff);
    r.set(D[2], null); // 3D open
    r.step();
    r.set(CLK, 1);
    const res = r.step();
    const st = res.chips[r.chip.id];
    expect(st.outputs[Q[2]]).toBe('Z');
    expect(st.released[Q[2]]).toBeUndefined();
    expect(qOf(res, r.chip).filter((_, k) => k !== 2)).toEqual(['1', '1', '1', '1', '1', '1', '1']);
    expect(warnedOn(r.c, res, r.chip, D[2])).toBe(true);
  });

  it('CLK open: a Q that may or may not change is undecided, one that would not change stays; CLK is reported', () => {
    const r = loaded(0x0f);
    r.load(0);
    r.set(CLK, 0);
    r.data(0x3c); // Q holds 0x0f: bits 0, 1, 4, 5 differ from D; bits 2, 3 (both 1) and 6, 7 (both 0) agree
    r.step();
    r.set(CLK, null);
    const res = r.step();
    const st = res.chips[r.chip.id];
    const undecided = Q.map((p) => st.outputs[p] === 'Z' && !st.released[p]);
    expect(undecided).toEqual([true, true, false, false, true, true, false, false]);
    expect([2, 3, 6, 7].map((k) => qOf(res, r.chip)[k])).toEqual(['1', '1', '0', '0']);
    expect(warnedOn(r.c, res, r.chip, CLK)).toBe(true);
  });

  it('OE open: no Q is definite, none is turned off on purpose, and OE is reported', () => {
    const r = loaded(0xa5);
    r.load(0);
    r.set(OE, null);
    const res = r.step();
    const st = res.chips[r.chip.id];
    expect(Q.every((p) => st.outputs[p] === 'Z' && !st.released[p])).toBe(true);
    expect(warnedOn(r.c, res, r.chip, OE)).toBe(true);
  });
});

describe('power', () => {
  it('with the power off nothing is driven; at power-up each Q is a definite but unknown value (WireUp rule)', () => {
    const r = loaded(0x5a);
    r.power(false);
    const off = r.step();
    expect(off.chips[r.chip.id].power).toBe('none');
    expect(qOf(off, r.chip)).toEqual(Z);
    r.power(true);
    const on = r.step();
    expect(qOf(on, r.chip).every((v) => v === '0' || v === '1')).toBe(true);
  });

  it('CLK already high at power-up is not a rising edge; the next real one loads D (WireUp rule)', () => {
    const r = loaded(0x00);
    r.power(false);
    r.step();
    r.data(0xff);
    r.power(true);
    const first = qOf(r.step(), r.chip); // CLK has been high all along
    expect(qOf(r.step(), r.chip)).toEqual(first);
    r.set(CLK, 0);
    r.step();
    r.set(CLK, 1);
    expect(qOf(r.step(), r.chip)).toEqual(word(0xff));
  });
});

describe('sharing a bus (3-state outputs, p. 8)', () => {
  it('two registers on one bus: one enabled at a time is fine; both enabled with different data is dangerous; turning one off recovers', () => {
    const c = freshCircuit();
    const a = register(c, 'M3.E20');
    const b = register(c, 'M3.E40');
    const m = moments(c);
    for (const r of [a, b]) {
      r.set(CLK, 0);
      r.set(OE, 1);
    }
    a.data(0x01);
    b.data(0x00);
    m.step();
    a.set(CLK, 1);
    b.set(CLK, 1);
    m.step();
    c.addPart('wire', { end1: freeHoleBeside(c, a.hole(Q[0])), end2: freeHoleBeside(c, b.hole(Q[0])) }); // 1Q to 1Q
    const danger = (res: BenchResult) => findings(c.breadboard, c.getParts(), res, true).some((f) => f.severity === 'danger' && f.pins.some((p) => p.pin === Q[0]));
    a.set(OE, 0);
    expect(danger(m.step())).toBe(false);
    b.set(OE, 0);
    expect(danger(m.step())).toBe(true);
    a.set(OE, 1);
    const res = m.step();
    expect(danger(res)).toBe(false);
    expect(res.chips[b.chip.id].outputs[Q[0]]).toBe('0');
  });
});
