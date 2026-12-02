/**
 * How a moment settles, on whole circuits: loops of gates, a NOR latch, long chains, and an edit made with
 * the power on. These describe current WireUp behaviour, which is a model: gates switch instantly, and a
 * moment is settled in rounds (src/sim/bench.ts). They are not rules every simulator must follow.
 *
 * Where WireUp chooses at random (which way a race falls), the random numbers are explicit constants:
 * these chips hold no storage, so nothing else draws a random number, and a constant decides each choice
 * directly. The tests check that the two constants give the two valid outcomes, never which gives which.
 */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import type { Part } from '../src/components/catalog';
import { simulateBench, type BenchResult } from '../src/sim/bench';
import { freshCircuit, join, poweredChip, tie } from './helpers';

/** The two random numbers used throughout: one below 0.5 and one above. */
const LOW = () => 0.25;
const HIGH = () => 0.75;

/** One moment with the power on, carrying what the chips held at the end of `from` (none: just powered up). */
const moment = (c: Circuit, random: () => number, from?: BenchResult): BenchResult =>
  simulateBench(c, { powerOn: true, random, initialLogic: from?.logic, initialMemory: from?.memory });

const out = (r: BenchResult, chip: Part, pin: number) => r.chips[chip.id].outputs[String(pin)];
const codes = (r: BenchResult) => r.allWarnings.map((w) => w.code);

/** Settled, with no warnings at all. */
function settledCleanly(r: BenchResult) {
  expect(r.settled).toBe(true);
  expect(codes(r)).toEqual([]);
}

/**
 * A NOR latch on one 74HC02: Q is gate 1 (output pin 1, inputs R on 2 and Q' on 3), Q' is gate 2
 * (output pin 4, inputs Q on 5 and S on 6).
 */
function norLatch(c: Circuit = freshCircuit()) {
  const { chip, hole } = poweredChip('ic7402', 'M3.E20', c);
  join(c, hole(1), hole(5));
  join(c, hole(4), hole(3));
  return { c, chip, hole, q: (r: BenchResult) => [out(r, chip, 1), out(r, chip, 4)].join('') };
}

describe('two inverters feeding each other', () => {
  it('settle with one output 0 and the other 1; the two random numbers give the two states', () => {
    const states = [LOW, HIGH].map((random) => {
      const { c, chip, hole } = poweredChip('ic7404');
      join(c, hole(2), hole(3)); // 1Y -> 2A
      join(c, hole(4), hole(1)); // 2Y -> 1A
      const r = moment(c, random);
      settledCleanly(r);
      const pair = out(r, chip, 2) + out(r, chip, 4);
      expect(['01', '10']).toContain(pair);
      return pair;
    });
    expect(states[0]).not.toBe(states[1]);
  });
});

describe('a NOR latch', () => {
  it('powers up in one of its two states', () => {
    const states = [LOW, HIGH].map((random) => {
      const l = norLatch();
      tie(l.c, l.hole(6), 0);
      tie(l.c, l.hole(2), 0);
      const r = moment(l.c, random);
      settledCleanly(r);
      expect(['01', '10']).toContain(l.q(r));
      return l.q(r);
    });
    expect(states[0]).not.toBe(states[1]);
  });

  it("sets, holds, resets and holds; S and R both 1 give Q and Q' both 0", () => {
    const l = norLatch();
    let s = tie(l.c, l.hole(6), 0);
    let rr = tie(l.c, l.hole(2), 0);
    /** Move S or R to a rail; `pin` 6 is S, 2 is R. */
    const set = (pin: 2 | 6, level: 0 | 1) => {
      const old = pin === 6 ? s : rr;
      l.c.removePart(old.id);
      const wire = tie(l.c, l.hole(pin), level);
      if (pin === 6) s = wire;
      else rr = wire;
    };
    let r = moment(l.c, LOW);
    const steps: [string, () => void, string][] = [
      ['S = 1', () => set(6, 1), '10'],
      ['S = 0: held', () => set(6, 0), '10'],
      ['R = 1', () => set(2, 1), '01'],
      ['R = 0: held', () => set(2, 0), '01'],
      ['S = R = 1', () => (set(6, 1), set(2, 1)), '00'],
    ];
    for (const [name, change, q] of steps) {
      change();
      r = moment(l.c, LOW, r);
      settledCleanly(r);
      expect(l.q(r), name).toBe(q);
    }
  });
});

describe('a ring of three inverters', () => {
  // WireUp's current, idealized model: gates switch instantly, so a loop with no stable state never settles,
  // and the moment ends after its last round with a warning. This is a limitation of the model (see the
  // README, "Logic, not timing"), not a claim about what a physical ring does.
  it('is reported as never settling', () => {
    for (const random of [LOW, HIGH]) {
      const { c, hole } = poweredChip('ic7404');
      join(c, hole(2), hole(3));
      join(c, hole(4), hole(5));
      join(c, hole(6), hole(1));
      const r = moment(c, random);
      expect(r.settled).toBe(false);
      expect(codes(r)).toContain('logic-unstable');
    }
  });
});

/** The inverters of a 74HC04 in order, as [input pin, output pin]. */
const INVERTERS = [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]] as const;

describe('a chain of eight inverters', () => {
  // Limitation: this checks that a level passes through more stages than there are rounds before outputs
  // start changing one at a time (SEQUENTIAL_AFTER). A chain changes one output per round, so it does not
  // exercise picking one change out of several.
  it('passes a level through all eight stages, from power-up and after the input changes', () => {
    const c = freshCircuit();
    const a = poweredChip('ic7404', 'M3.E10', c);
    const b = poweredChip('ic7404', 'M3.E30', c);
    const stages = [...INVERTERS.map(([i, o]) => ({ u: a, i, o })), ...INVERTERS.slice(0, 2).map(([i, o]) => ({ u: b, i, o }))];
    for (let k = 0; k + 1 < stages.length; k++) join(c, stages[k].u.hole(stages[k].o), stages[k + 1].u.hole(stages[k + 1].i));
    const levels = (r: BenchResult) => stages.map((st) => out(r, st.u.chip, st.o)).join('');

    const input = tie(c, a.hole(1), 0);
    const r1 = moment(c, LOW);
    settledCleanly(r1);
    expect(levels(r1)).toBe('10101010');
    expect(out(r1, b.chip, 4)).toBe('0');

    c.removePart(input.id);
    tie(c, a.hole(1), 1);
    const r2 = moment(c, LOW, r1);
    settledCleanly(r2);
    expect(levels(r2)).toBe('01010101');
    expect(out(r2, b.chip, 4)).toBe('1');
  });

  // Limitation: two chains switched together have two outputs changing per round, so after SEQUENTIAL_AFTER
  // rounds only one of them changes at a time (seen with temporary instrumentation while writing this test).
  // But the same outputs result if every change is applied at once, so this test does not verify that
  // rule: it checks that both chains still end right. "Released together" below is the test that does.
  it('two chains of eight, switched by one input, both end right', () => {
    for (const random of [LOW, HIGH]) {
      const c = freshCircuit();
      const chips = ['M3.E5', 'M3.E25', 'M3.E45'].map((at) => poweredChip('ic7404', at, c));
      const all = chips.flatMap((u) => INVERTERS.map(([i, o]) => ({ u, i, o })));
      const chainA = all.slice(0, 8);
      const chainB = all.slice(8, 16);
      for (const chain of [chainA, chainB]) {
        for (let k = 0; k + 1 < chain.length; k++) join(c, chain[k].u.hole(chain[k].o), chain[k + 1].u.hole(chain[k + 1].i));
      }
      join(c, chainA[0].u.hole(chainA[0].i), chainB[0].u.hole(chainB[0].i));
      const ends = (r: BenchResult) => [chainA[7], chainB[7]].map((st) => out(r, st.u.chip, st.o)).join('');

      const input = tie(c, chainA[0].u.hole(chainA[0].i), 0);
      const r1 = moment(c, random);
      settledCleanly(r1);
      expect(ends(r1)).toBe('00');
      c.removePart(input.id);
      tie(c, chainA[0].u.hole(chainA[0].i), 1);
      const r2 = moment(c, random, r1);
      settledCleanly(r2);
      expect(ends(r2)).toBe('11');
    }
  });
});

describe('a NOR latch with S and R released together', () => {
  // S and R are one wire. With both at 1, Q and Q' are both 0; releasing them together makes both gates
  // want 1 at once, then both want 0, and so on. After SEQUENTIAL_AFTER rounds one output changes at a
  // time, so the race falls one way. If every change were applied at once, this would never settle.
  // Limitation: it shows that the race resolves, not which round applied which change.
  it('settles in one of the two states, and the two random numbers give the two states', () => {
    const states = [LOW, HIGH].map((random) => {
      const l = norLatch();
      join(l.c, l.hole(2), l.hole(6));
      const both = tie(l.c, l.hole(2), 1);
      const before = moment(l.c, random);
      settledCleanly(before);
      expect(l.q(before)).toBe('00');
      l.c.removePart(both.id);
      tie(l.c, l.hole(2), 0);
      const r = moment(l.c, random, before);
      settledCleanly(r);
      expect(['01', '10']).toContain(l.q(r));
      return l.q(r);
    });
    expect(states[0]).not.toBe(states[1]);
  });
});

describe('an edit with the power on: a latch input moved to a chip just placed', () => {
  // WireUp's settling rule (src/sim/bench.ts, readChips): while a chip output has not decided yet, a gate
  // whose input is joined to it keeps its last output. Here the new inverter has nothing carried from
  // before, so in the first round its output is undecided and R reads as undefined; the latch keeps Q = 1,
  // and once the inverter drives 0, R is 0 and the latch simply holds. That first round cannot be seen from
  // outside, so only the states before and after are checked. On real hardware R would float for that
  // instant, and the outcome would be unpredictable: this is WireUp's rule, not a NOR latch's.
  it('the latch keeps its value', () => {
    for (const random of [LOW, HIGH]) {
      const l = norLatch();
      const s = tie(l.c, l.hole(6), 1);
      const rToGround = tie(l.c, l.hole(2), 0);
      let r = moment(l.c, random);
      l.c.removePart(s.id);
      tie(l.c, l.hole(6), 0);
      r = moment(l.c, random, r);
      expect(l.q(r)).toBe('10');

      // The edit: R loses its wire to ground and gets the output of a new inverter whose input is at 1.
      l.c.removePart(rToGround.id);
      const inv = poweredChip('ic7404', 'M4.E20', l.c);
      tie(l.c, inv.hole(1), 1);
      join(l.c, inv.hole(2), l.hole(2));
      r = moment(l.c, random, r);
      settledCleanly(r);
      expect(out(r, inv.chip, 2)).toBe('0');
      expect(r.chips[l.chip.id].inputs['2']).toBe(0);
      expect(l.q(r)).toBe('10');
    }
  });
});
