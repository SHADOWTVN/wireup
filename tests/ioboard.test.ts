/** The I/O board: connectors, switch outputs, LED inputs, warnings. */
import { describe, expect, it } from 'vitest';
import { ALL_ZERO, LED_CONNECTOR, SWITCH_CONNECTOR, type IoBoard, type SwitchValues } from '../src/board/ioboard';
import { createBreadboard } from '../src/board/breadboard';
import { createCircuit, type Circuit } from '../src/circuit/circuit';
import { findings } from '../src/explain/warnings';
import { render } from '../src/i18n';
import { simulateBench } from '../src/sim/bench';
import { makeSave, parseSave } from '../src/storage/format';
import { AUTOSAVE_KEY, keepUnrestorableAutosave, readAutosave, UNRESTORABLE_KEY, writeAutosave, type KeyValueStore } from '../src/storage/store';
import { ioBench, problemText, storageText, warnText } from './helpers';

/** A breadboard with the I/O board attached, as in the app. */
const run = (c: Circuit, io: IoBoard, values: Partial<SwitchValues> = {}, powerOn = true) =>
  simulateBench(c, { powerOn, io, ioValues: { ...ALL_ZERO, ...values } });

describe('I/O board connectors', () => {
  it('lays out the switch signals and LED inputs in order', () => {
    expect(SWITCH_CONNECTOR).toEqual([null, 'Q', "Q'", 'M', "M'", 'N', "N'", 'A', "A'", 'B', "B'", 'C', "C'", 'D', "D'", 'E', "E'"]);
    expect(LED_CONNECTOR).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', null, 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'DP']);
  });

  it('takes two holes per column and leaves three free for your wires', () => {
    const { c } = ioBench();
    expect(c.occupantOf('M1.A10')?.kind).toBe('fixed');
    expect(c.occupantOf('M1.B10')?.kind).toBe('fixed');
    for (const r of ['C', 'D', 'E']) expect(c.occupantOf(`M1.${r}10`)).toBeNull();
    const v = c.checkPlacement('wire', { end1: 'M1.A10', end2: 'M1.A30' });
    expect(!v.ok && problemText(v.problem)).toMatch(/I\/O board’s switch connector \(signal A\)/);
  });

  it('puts switch A in column 10 and LED 7 in column 52', () => {
    const { io } = ioBench();
    expect(io.signals.find((s) => s.name === 'A')?.col).toBe(10);
    expect(io.signals.find((s) => s.name === '7')?.col).toBe(52);
  });
});

describe('I/O board signals', () => {
  it('drives a switch’s column with its value and the next column with the complement', () => {
    const { c, io } = ioBench();
    const v = (col: number, values: Partial<SwitchValues>) => run(c, io, values).voltageOf(`M1.top.${col}`) ?? NaN;
    expect(v(10, { A: 1 })).toBeCloseTo(5, 6); // A
    expect(v(11, { A: 1 })).toBeCloseTo(0, 6); // A'
    expect(v(10, { A: 0 })).toBeCloseTo(0, 6);
    expect(v(11, { A: 0 })).toBeCloseTo(5, 6);
  });

  it('lights LED 2 when its column is at 1 (here, the + line); an LED with nothing on it stays off', () => {
    const { c, io } = ioBench();
    c.addPart('wire', { end1: 'R1.+40', end2: 'M1.D47' });
    expect(run(c, io).io?.leds['2']).toBe('on');
    expect(run(c, io).io?.leds['5']).toBe('off');
  });

  it('lights a display segment at 1 and not at 0', () => {
    const { c, io } = ioBench();
    c.addPart('wire', { end1: 'R1.+42', end2: 'M1.D57' }); // segment d to +
    c.addPart('wire', { end1: 'R1.-42', end2: 'M1.D58' }); // segment e to ground
    expect(run(c, io).io?.segments.d).toBe('on');
    expect(run(c, io).io?.segments.e).toBe('off');
  });

  it('is dark with the power off', () => {
    const { c, io } = ioBench();
    c.addPart('wire', { end1: 'R1.+40', end2: 'M1.D47' });
    const r = run(c, io, {}, false);
    expect(r.io?.powered).toBe(false);
    expect(r.io?.leds['2']).toBe('off');
  });

  it('warns when two switch signals are wired together, even if they agree', () => {
    const { c, io } = ioBench();
    c.addPart('wire', { end1: 'M1.C10', end2: 'M1.C12' }); // A to B
    const r = run(c, io);
    const f = findings(c.breadboard, c.getParts(), r, true, io).find((x) => x.warning.code === 'io-switches-joined');
    expect(f && render({ key: `warning.${f.warning.code}`, params: f.warning }, 'en')).toBe(
      'I/O board switch A and I/O board switch B are joined together. Whenever the two differ, the I/O board’s outputs drive against each other.',
    );
  });

  it('warns about an overloaded output when a switch signal is wired straight to ground', () => {
    const { c, io } = ioBench();
    c.addPart('wire', { end1: 'M1.C10', end2: 'R1.-9' });
    expect(warnText(run(c, io, { A: 1 }).allWarnings.find((w) => w.code === 'output-overloaded'))).toMatch(/through I\/O board signal A\./);
  });

  it('reports an LED that gets neither 0 nor 1 when two disagreeing signals fight over it', () => {
    const { c, io } = ioBench();
    c.addPart('wire', { end1: 'M1.C10', end2: 'M1.C45' }); // A to LED 0
    c.addPart('wire', { end1: 'M1.C11', end2: 'M1.D45' }); // A' to LED 0 as well
    const r = run(c, io, { A: 1 });
    expect(r.io?.leds['0']).toBe('undefined');
    expect(r.allWarnings.some((w) => w.code === 'io-input-undefined')).toBe(true);
  });
});

describe('saves and the I/O board', () => {
  it('refuses a save with a part where a connector sits, explaining why', () => {
    const plain = createCircuit(createBreadboard());
    plain.addPart('wire', { end1: 'M1.A10', end2: 'M1.A30' });
    const { c } = ioBench();
    const r = parseSave(makeSave(plain, 'Old board'), c.breadboard);
    expect(!r.ok && storageText(r.error)).toMatch(/Hole M1\.A10 holds a pin of the I\/O board’s switch connector/);
  });

  it('keeps an autosave that cannot be restored aside instead of losing it', () => {
    const data = new Map<string, string>();
    const store: KeyValueStore = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
    const plain = createCircuit(createBreadboard());
    plain.addPart('wire', { end1: 'M1.A10', end2: 'M1.A30' });
    writeAutosave(store, makeSave(plain, 'Autosave'));
    const original = data.get(AUTOSAVE_KEY);
    expect(readAutosave(store, ioBench().c.breadboard)?.ok).toBe(false);
    expect(keepUnrestorableAutosave(store).ok).toBe(true);
    expect(data.get(UNRESTORABLE_KEY)).toBe(original);
    expect(data.has(AUTOSAVE_KEY)).toBe(false);
  });
});
