/** Relays: placement (example footprint) and behaviour. */
import { describe, expect, it } from 'vitest';
import { createBreadboard } from '../src/board/breadboard';
import { ALL_ZERO, type IoBoard, type SwitchValues } from '../src/board/ioboard';
import { type Circuit } from '../src/circuit/circuit';
import { pinsFromClicks } from '../src/components/catalog';
import { simulateBench } from '../src/sim/bench';
import { addRelay, addWire, ioBench, problemText, warnText } from './helpers';

const run = (c: Circuit, io: IoBoard, overrides = {}, values: Partial<SwitchValues> = {}) =>
  simulateBench(c, { powerOn: true, io, overrides, ioValues: { ...ALL_ZERO, ...values } });

describe('relay placement', () => {
  it('puts the coil at column x in rows E and F, and each switch at x+6 (rest), x+8 (pole), x+10 (active)', () => {
    const bb = createBreadboard();
    const r = pinsFromClicks('relay', ['M2.E10'], bb);
    expect(r.status === 'ok' && r.pins).toEqual({
      coilE: 'M2.E10', coilF: 'M2.F10',
      restE: 'M2.E16', poleE: 'M2.E18', activeE: 'M2.E20',
      restF: 'M2.F16', poleF: 'M2.F18', activeF: 'M2.F20',
    });
    const fromF = pinsFromClicks('relay', ['M2.F10'], bb);
    expect(fromF.status === 'ok' && fromF.pins.coilE).toBe('M2.E10');
  });

  it('refuses rows away from the channel, and a relay that would not fit', () => {
    const bb = createBreadboard();
    const r = pinsFromClicks('relay', ['M2.D10'], bb);
    expect(r.status === 'error' && problemText(r.problem)).toMatch(/rows E and F, next to the central channel/);
    expect(pinsFromClicks('relay', ['M2.E54'], bb).status).toBe('ok');
    expect(pinsFromClicks('relay', ['M2.E55'], bb).status).toBe('error');
  });
});

describe('relay behaviour', () => {
  it('pulls in with about 100 mA through its coil, with current either way round', () => {
    for (const [plus, minus] of [['M2.A10', 'M2.J10'], ['M2.J10', 'M2.A10']]) {
      const { c, io } = ioBench();
      const r = addRelay(c, 'M2.E10');
      addWire(c, plus === 'M2.A10' ? 'R1.+9' : 'R2.+9', plus);
      addWire(c, minus === 'M2.J10' ? 'R2.-9' : 'R1.-9', minus);
      const res = run(c, io);
      expect(res.relays[r.id].energized).toBe(true);
      expect(res.relays[r.id].coilCurrentA).toBeCloseTo(0.1, 6);
    }
  });

  it('connects each pole to its rest contact when released and to its active contact when energized', () => {
    const { c, io } = ioBench();
    addRelay(c, 'M2.E10');
    const off = run(c, io);
    expect(off.sameGroup('M2.top.18', 'M2.top.16')).toBe(true);
    expect(off.sameGroup('M2.bot.18', 'M2.bot.16')).toBe(true);
    addWire(c, 'R1.+9', 'M2.A10');
    addWire(c, 'M2.J10', 'R2.-9');
    const on = run(c, io);
    expect(on.sameGroup('M2.top.18', 'M2.top.20')).toBe(true);
    expect(on.sameGroup('M2.bot.18', 'M2.bot.20')).toBe(true);
    expect(on.sameGroup('M2.top.18', 'M2.top.16')).toBe(false);
  });

  it('keeps the coil electrically isolated from the switches', () => {
    const { c, io } = ioBench();
    addRelay(c, 'M2.E10');
    addWire(c, 'R1.+9', 'M2.A10');
    addWire(c, 'M2.J10', 'R2.-9');
    const res = run(c, io);
    for (const contact of ['M2.top.16', 'M2.top.18', 'M2.top.20']) {
      expect(res.sameGroup(contact, 'M2.top.10')).toBe(false);
      expect(res.voltageOf(contact)).toBeNull(); // nothing connected to the switches: floating
    }
  });

  it('cannot be pulled in by an I/O board switch, and says why', () => {
    const { c, io } = ioBench();
    const r = addRelay(c, 'M2.E20');
    addWire(c, 'M1.C10', 'M2.A20'); // I/O switch A to the coil
    addWire(c, 'M2.J20', 'R2.-21');
    const res = run(c, io, {}, { A: 1 });
    expect(res.relays[r.id].energized).toBe(false);
    expect(warnText(res.allWarnings.find((w) => w.code === 'relay-weak-drive'))).toMatch(/I\/O board’s switches cannot supply/);
  });
});
