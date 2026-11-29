/**
 * Regression tests for the 74HC257 (four 2-to-1 multiplexers, 3-state outputs), against the Texas
 * Instruments SN74HC257 datasheet, SCLS224C (revised March 2022). Page numbers count the file's pages:
 *   - p. 3: Pin Configuration and Functions (16-pin package, top view);
 *   - p. 9: Overview (G high: outputs off; G tied to VCC through a pull-up keeps them off) and
 *     Figure 7-1, the SN74HC257 block diagram (one shared select and one shared G for all four);
 *   - p. 10: Table 7-1, the Function Table (the 'HC257 column; the 'HC258 inverts and is not modelled);
 *   - p. 11: Layout Guidelines: inputs must never be left floating.
 * Expected values are written by hand from those pages. Where the datasheet says nothing (what an
 * undefined select does), the test says which WireUp rule it checks instead.
 */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import { getType, type OutputDrive, type Part } from '../src/components/catalog';
import { findings } from '../src/explain/warnings';
import { simulateBench, type BenchResult } from '../src/sim/bench';
import { freeHoleBeside, freeRailHole, freshCircuit, poweredChip, tie } from './helpers';

type Bit = 0 | 1;
// From the drawing on p. 3, written out by hand.
const SEL = '1';
const G = '15';
const MUX = [
  { a: '2', b: '3', y: '4' },
  { a: '5', b: '6', y: '7' },
  { a: '11', b: '10', y: '9' },
  { a: '14', b: '13', y: '12' },
];

/** A powered 74HC257 whose pins can be tied to + or ground, or left open, between moments. */
function mux(c: Circuit = freshCircuit(), at = 'M3.E20') {
  const b = poweredChip('ic74257', at, c);
  const wires = new Map<string, Part>();
  const set = (pin: string, level: Bit | null) => {
    const old = wires.get(pin);
    if (old) b.c.removePart(old.id);
    wires.delete(pin);
    if (level !== null) wires.set(pin, tie(b.c, b.hole(pin), level));
  };
  let last: BenchResult | null = null;
  let powerOn = true;
  return {
    ...b,
    set,
    step: () => (last = simulateBench(b.c, { powerOn, random: () => 0.25, initialLogic: last?.logic, initialMemory: last?.memory })),
    power: (on: boolean) => {
      powerOn = on;
    },
    load: (k: number) => b.c.addPart('resistor', { lead1: freeHoleBeside(b.c, b.hole(MUX[k].y)), lead2: freeRailHole(b.c, '-') }),
  };
}
const ys = (r: BenchResult, chip: Part): OutputDrive[] => MUX.map((m) => r.chips[chip.id].outputs[m.y]);
const undecided = (r: BenchResult, chip: Part, pin: string) => r.chips[chip.id].outputs[pin] === 'Z' && !r.chips[chip.id].released[pin];
const warnedOn = (c: Circuit, res: BenchResult, chip: Part, pin: string) => findings(c.breadboard, c.getParts(), res, true).some((f) => f.pins.some((p) => p.partId === chip.id && p.pin === pin));

describe('pinout (p. 3)', () => {
  it('every pin has the datasheet name', () => {
    expect(getType('ic74257').chip?.pinNames).toEqual({
      '1': 'A\u0305/B', '2': '1A', '3': '1B', '4': '1Y', '5': '2A', '6': '2B', '7': '2Y', '8': 'GND',
      '9': '3Y', '10': '3B', '11': '3A', '12': '4Y', '13': '4B', '14': '4A', '15': 'G\u2032', '16': 'VCC',
    });
    expect(getType('ic74257').chip?.power).toEqual({ vcc: '16', gnd: '8' });
  });
});

describe('Table 7-1 (p. 10), the HC257 column', () => {
  // Rows with G L: select L gives Y = A; select H gives Y = B. Written out for every A and B.
  const ROWS: { sel: Bit; a: Bit; b: Bit; y: OutputDrive }[] = [
    { sel: 0, a: 0, b: 0, y: '0' },
    { sel: 0, a: 0, b: 1, y: '0' },
    { sel: 0, a: 1, b: 0, y: '1' },
    { sel: 0, a: 1, b: 1, y: '1' },
    { sel: 1, a: 0, b: 0, y: '0' },
    { sel: 1, a: 0, b: 1, y: '1' },
    { sel: 1, a: 1, b: 0, y: '0' },
    { sel: 1, a: 1, b: 1, y: '1' },
  ];

  it.each(MUX.map((_, k) => k))('multiplexer %i alone takes each row; the other three, fed the opposite, give the opposite', (k) => {
    for (const row of ROWS) {
      const m = mux();
      m.set(G, 0);
      m.set(SEL, row.sel);
      MUX.forEach((x, j) => {
        m.set(x.a, (j === k ? row.a : 1 - row.a) as Bit);
        m.set(x.b, (j === k ? row.b : 1 - row.b) as Bit);
      });
      const other: OutputDrive = row.y === '1' ? '0' : '1';
      expect(ys(m.step(), m.chip), JSON.stringify(row)).toEqual(MUX.map((_, j) => (j === k ? row.y : other)));
    }
  });

  it('G H: every Y is high impedance (turned off on purpose), with either select', () => {
    for (const sel of [0, 1] as Bit[]) {
      const m = mux();
      m.set(G, 1);
      m.set(SEL, sel);
      MUX.forEach((x) => {
        m.set(x.a, 1);
        m.set(x.b, 0);
      });
      const r = m.step();
      expect(ys(r, m.chip)).toEqual(['Z', 'Z', 'Z', 'Z']);
      expect(MUX.every((x) => r.chips[m.chip.id].released[x.y])).toBe(true);
    }
  });

  it('one select for all four (Figure 7-1, p. 9): changing only the select switches every Y from A to B', () => {
    const m = mux();
    m.set(G, 0);
    const A: Bit[] = [1, 0, 1, 0];
    const B: Bit[] = [0, 0, 1, 1];
    MUX.forEach((x, k) => {
      m.set(x.a, A[k]);
      m.set(x.b, B[k]);
    });
    m.set(SEL, 0);
    expect(ys(m.step(), m.chip)).toEqual(['1', '0', '1', '0']);
    m.set(SEL, 1);
    expect(ys(m.step(), m.chip)).toEqual(['0', '0', '1', '1']);
  });

  it('G tied to + through a pull-up resistor: the outputs are high impedance (p. 9, Overview)', () => {
    const m = mux();
    m.set(SEL, 0);
    MUX.forEach((x) => m.set(x.a, 1));
    m.c.addPart('resistor', { lead1: freeHoleBeside(m.c, m.hole(G)), lead2: freeRailHole(m.c, '+') });
    expect(ys(m.step(), m.chip)).toEqual(['Z', 'Z', 'Z', 'Z']);
  });
});

describe('open inputs (p. 11: inputs must never be left floating)', () => {
  it('1A open while A is selected: 1Y is undecided and 1A is reported; the others still work', () => {
    const m = mux();
    m.load(0);
    m.set(G, 0);
    m.set(SEL, 0);
    MUX.forEach((x, k) => {
      if (k > 0) m.set(x.a, 1);
      m.set(x.b, 0);
    });
    const r = m.step();
    expect(undecided(r, m.chip, MUX[0].y)).toBe(true);
    expect(ys(r, m.chip).slice(1)).toEqual(['1', '1', '1']);
    expect(warnedOn(m.c, r, m.chip, MUX[0].a)).toBe(true);
  });

  it('1A open while B is selected: 1Y follows 1B, and the open 1A is still reported', () => {
    const m = mux();
    m.load(0);
    m.set(G, 0);
    m.set(SEL, 1);
    m.set(MUX[0].b, 1);
    const r = m.step();
    expect(r.chips[m.chip.id].outputs[MUX[0].y]).toBe('1');
    expect(warnedOn(m.c, r, m.chip, MUX[0].a)).toBe(true);
  });

  it('select open: a Y whose A and B agree is still certain, one whose A and B differ is not (WireUp rule); select is reported', () => {
    const m = mux();
    m.load(0);
    m.set(G, 0);
    const A: Bit[] = [1, 0, 1, 0];
    const B: Bit[] = [1, 0, 0, 1];
    MUX.forEach((x, k) => {
      m.set(x.a, A[k]);
      m.set(x.b, B[k]);
    });
    const r = m.step();
    expect(ys(r, m.chip).slice(0, 2)).toEqual(['1', '0']);
    expect(undecided(r, m.chip, MUX[2].y)).toBe(true);
    expect(undecided(r, m.chip, MUX[3].y)).toBe(true);
    expect(warnedOn(m.c, r, m.chip, SEL)).toBe(true);
  });

  it('G open: no Y is definite, none is turned off on purpose, and G is reported', () => {
    const m = mux();
    m.load(0);
    m.set(SEL, 0);
    MUX.forEach((x) => m.set(x.a, 1));
    const r = m.step();
    expect(MUX.every((x) => undecided(r, m.chip, x.y))).toBe(true);
    expect(warnedOn(m.c, r, m.chip, G)).toBe(true);
  });
});

describe('power', () => {
  it('with the power off nothing is driven; after power-on it passes A again', () => {
    const m = mux();
    m.set(G, 0);
    m.set(SEL, 0);
    MUX.forEach((x) => m.set(x.a, 1));
    m.power(false);
    const off = m.step();
    expect(off.chips[m.chip.id].power).toBe('none');
    expect(ys(off, m.chip)).toEqual(['Z', 'Z', 'Z', 'Z']);
    m.power(true);
    expect(ys(m.step(), m.chip)).toEqual(['1', '1', '1', '1']);
  });
});

describe('sharing a bus (3-state outputs, p. 9)', () => {
  it('two multiplexers with 1Y joined: one enabled at a time is fine; both with different values is dangerous; turning one off recovers', () => {
    const c = freshCircuit();
    const p = mux(c, 'M3.E20');
    const q = mux(c, 'M3.E40');
    for (const m of [p, q]) {
      m.set(SEL, 0);
      m.set(G, 1);
    }
    p.set(MUX[0].a, 1);
    q.set(MUX[0].a, 0);
    c.addPart('wire', { end1: freeHoleBeside(c, p.hole(MUX[0].y)), end2: freeHoleBeside(c, q.hole(MUX[0].y)) });
    const danger = (r: BenchResult) => findings(c.breadboard, c.getParts(), r, true).some((f) => f.severity === 'danger' && f.pins.some((x) => x.pin === MUX[0].y));
    p.set(G, 0);
    expect(danger(p.step())).toBe(false);
    q.set(G, 0);
    expect(danger(p.step())).toBe(true);
    p.set(G, 1);
    const r = p.step();
    expect(danger(r)).toBe(false);
    expect(r.chips[q.chip.id].outputs[MUX[0].y]).toBe('0');
  });
});
