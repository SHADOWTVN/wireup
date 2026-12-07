/** Mistake checks on small made-up circuits, power off and on, in both languages, with what each warning points at. */
import { afterEach, describe, expect, it } from 'vitest';
import type { IoBoard } from '../src/board/ioboard';
import type { Circuit } from '../src/circuit/circuit';
import { pinsFromClicks, type ComponentType } from '../src/components/catalog';
import { structuralChecks } from '../src/explain/checks';
import { findings, SEVERITY, type Finding, type WarningCode } from '../src/explain/warnings';
import { render, setLang } from '../src/i18n';
import { simulateBench } from '../src/sim/bench';
import { flaggedOf } from '../src/ui/flagged';
import { addWire, freeHoleBeside, freeRailHole, freshCircuit, ioBench, poweredChip, tie } from './helpers';

afterEach(() => setLang('en'));

const all: string[] = [];
const text = (f: Finding | undefined, lang: 'en' | 'el') => {
  if (!f) throw new Error('no such warning');
  const s = render({ key: `warning.${f.warning.code}`, params: f.warning }, lang);
  all.push(s);
  return s;
};
const list = (c: Circuit, powerOn: boolean, io?: IoBoard) => findings(c.breadboard, c.getParts(), simulateBench(c, { powerOn, io, random: () => 0.25 }), powerOn, io);
const one = (c: Circuit, code: WarningCode, powerOn: boolean, io?: IoBoard) => {
  const found = list(c, powerOn, io).filter((f) => f.warning.code === code);
  expect(found, `${code} power ${powerOn ? 'on' : 'off'}`).toHaveLength(1);
  return found[0];
};
const none = (c: Circuit, code: WarningCode, powerOn: boolean, io?: IoBoard) => expect(list(c, powerOn, io).filter((f) => f.warning.code === code)).toEqual([]);
const chipAt = (c: Circuit, type: ComponentType, at: string) => {
  const r = pinsFromClicks(type, [at], c.breadboard);
  if (r.status !== 'ok') throw new Error(`cannot place ${type} at ${at}`);
  return c.addPart(type, r.pins);
};
const OFF_EN = 'With the power off: when you switch it on, ';
const OFF_EL = '\u039C\u03B5 \u03BA\u03BB\u03B5\u03B9\u03C3\u03C4\u03AE \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1: \u03CC\u03C4\u03B1\u03BD \u03C4\u03B7\u03BD \u03B1\u03BD\u03AC\u03C8\u03B5\u03B9\u03C2, ';

describe('danger', () => {
  it('+ and ground joined directly: power off and on, pointing at the wire', () => {
    const c = freshCircuit();
    const w = addWire(c, freeRailHole(c, '+'), freeRailHole(c, '-'));
    const off = one(c, 'short-circuit', false);
    expect(off).toMatchObject({ severity: 'danger', parts: [w.id], pins: [] });
    expect(text(off, 'en')).toBe(
      `${OFF_EN}+ and ground will be joined directly, with nothing in between: a short circuit. The overload protection will cut the power, and a real supply or its wires can overheat.`,
    );
    expect(text(off, 'el')).toBe(
      `${OFF_EL}\u03C4\u03BF + \u03BA\u03B1\u03B9 \u03B7 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7 \u03B8\u03B1 \u03B5\u03BD\u03C9\u03B8\u03BF\u03CD\u03BD \u03B1\u03C0\u03B5\u03C5\u03B8\u03B5\u03AF\u03B1\u03C2, \u03C7\u03C9\u03C1\u03AF\u03C2 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1 \u03B5\u03BD\u03B4\u03B9\u03AC\u03BC\u03B5\u03C3\u03B1: \u03B2\u03C1\u03B1\u03C7\u03C5\u03BA\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1. \u0397 \u03C0\u03C1\u03BF\u03C3\u03C4\u03B1\u03C3\u03AF\u03B1 \u03C5\u03C0\u03B5\u03C1\u03C6\u03CC\u03C1\u03C4\u03C9\u03C3\u03B7\u03C2 \u03B8\u03B1 \u03BA\u03CC\u03C8\u03B5\u03B9 \u03C4\u03B7\u03BD \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1, \u03BA\u03B1\u03B9 \u03AD\u03BD\u03B1 \u03C0\u03C1\u03B1\u03B3\u03BC\u03B1\u03C4\u03B9\u03BA\u03CC \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C4\u03B9\u03BA\u03CC \u03AE \u03C4\u03B1 \u03BA\u03B1\u03BB\u03CE\u03B4\u03B9\u03AC \u03C4\u03BF\u03C5 \u03BC\u03C0\u03BF\u03C1\u03B5\u03AF \u03BD\u03B1 \u03C5\u03C0\u03B5\u03C1\u03B8\u03B5\u03C1\u03BC\u03B1\u03BD\u03B8\u03BF\u03CD\u03BD.`,
    );
    const on = one(c, 'short-circuit', true);
    expect(on.parts).toEqual([w.id]);
    expect(text(on, 'en')).toMatch(/^Short circuit: \+ and ground are joined directly/);
    expect(text(on, 'el')).toMatch(/^\u0392\u03C1\u03B1\u03C7\u03C5\u03BA\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1: \u03C4\u03BF \+ \u03BA\u03B1\u03B9 \u03B7 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7 \u03B5\u03BD\u03CE\u03BD\u03BF\u03BD\u03C4\u03B1\u03B9 \u03B1\u03C0\u03B5\u03C5\u03B8\u03B5\u03AF\u03B1\u03C2/);
  });

  it('while + and ground are joined, chips are not reported as reversed or unpowered (the short says it)', () => {
    const { c } = poweredChip('ic7408');
    addWire(c, freeRailHole(c, '+', 2), freeRailHole(c, '-', 2));
    for (const on of [false, true]) {
      expect(list(c, on).map((f) => f.warning.code).filter((code) => code.startsWith('chip-'))).toEqual([]);
      one(c, 'short-circuit', on);
    }
  });

  it('only the wire that makes the short is pointed at', () => {
    const c = freshCircuit();
    addWire(c, freeRailHole(c, '+'), 'M3.A40'); // on the + line, but not part of the short
    const a = addWire(c, freeRailHole(c, '+'), 'M3.A10');
    const b = addWire(c, 'M3.B10', freeRailHole(c, '-'));
    expect(one(c, 'short-circuit', false).parts).toEqual([a.id, b.id]);
  });

  it('a chip with its power reversed', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7408', 'M3.E20');
    tie(c, u1.pins['14'], 0);
    tie(c, u1.pins['7'], 1);
    const off = one(c, 'chip-power-reversed', false);
    expect(off).toMatchObject({ severity: 'danger', parts: [u1.id], pins: [{ partId: u1.id, pin: '14' }, { partId: u1.id, pin: '7' }] });
    expect(text(off, 'en')).toBe(
      `${OFF_EN}U1 (74HC08) will have its power the wrong way round: + on its ground pin 7 and ground on its power pin 14. A real chip can be destroyed by this.`,
    );
    expect(text(off, 'el')).toBe(
      `${OFF_EL}\u03C4\u03BF U1 (74HC08) \u03B8\u03B1 \u03AD\u03C7\u03B5\u03B9 \u03C4\u03B7\u03BD \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 \u03B1\u03BD\u03AC\u03C0\u03BF\u03B4\u03B1: + \u03C3\u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7\u03C2 7 \u03BA\u03B1\u03B9 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7 \u03C3\u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1\u03C2 14. \u0388\u03BD\u03B1 \u03C0\u03C1\u03B1\u03B3\u03BC\u03B1\u03C4\u03B9\u03BA\u03CC \u03BF\u03BB\u03BF\u03BA\u03BB\u03B7\u03C1\u03C9\u03BC\u03AD\u03BD\u03BF \u03BC\u03C0\u03BF\u03C1\u03B5\u03AF \u03BD\u03B1 \u03BA\u03B1\u03C4\u03B1\u03C3\u03C4\u03C1\u03B1\u03C6\u03B5\u03AF \u03AD\u03C4\u03C3\u03B9.`,
    );
    const on = one(c, 'chip-power-reversed', true);
    expect(on.pins.map((p) => p.pin)).toEqual(['14', '7']);
    expect(text(on, 'en')).toBe('U1 (74HC08) has its power the wrong way round: + on its ground pin 7 and ground on its power pin 14. A real chip can be destroyed by this.');
    expect(text(on, 'el')).toMatch(/^\u03A4\u03BF U1 \(74HC08\) \u03AD\u03C7\u03B5\u03B9 \u03C4\u03B7\u03BD \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 \u03B1\u03BD\u03AC\u03C0\u03BF\u03B4\u03B1/);
    none(c, 'chip-power-missing', true);
  });

  it('a chip output joined straight to a power line, and no second warning about its current', () => {
    const { c, chip, hole } = poweredChip('ic7404');
    tie(c, hole(1), 0); // the output is 1...
    tie(c, hole(2), 0); // ...wired to ground
    const off = one(c, 'output-to-rail', false);
    expect(off).toMatchObject({ severity: 'danger', pins: [{ partId: chip.id, pin: '2' }] });
    expect(text(off, 'en')).toBe(
      `${OFF_EN}U1 pin 2 will be an output joined straight to the blue (−) line. Whenever it drives 1, a large current will flow through it, and a real output can be destroyed.`,
    );
    expect(text(off, 'el')).toBe(
      `${OFF_EL}\u03BF \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U1 \u03B8\u03B1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03AD\u03BE\u03BF\u03B4\u03BF\u03C2 \u03B5\u03BD\u03C9\u03BC\u03AD\u03BD\u03B7 \u03B1\u03C0\u03B5\u03C5\u03B8\u03B5\u03AF\u03B1\u03C2 \u03BC\u03B5 \u03C4\u03B7\u03BD \u03BC\u03C0\u03BB\u03B5 (−) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE. \u039A\u03AC\u03B8\u03B5 \u03C6\u03BF\u03C1\u03AC \u03C0\u03BF\u03C5 \u03B4\u03AF\u03BD\u03B5\u03B9 1, \u03B8\u03B1 \u03C0\u03B5\u03C1\u03BD\u03AC \u03B1\u03C0\u03CC \u03B1\u03C5\u03C4\u03AE\u03BD \u03BC\u03B5\u03B3\u03AC\u03BB\u03BF \u03C1\u03B5\u03CD\u03BC\u03B1, \u03BA\u03B1\u03B9 \u03BC\u03B9\u03B1 \u03C0\u03C1\u03B1\u03B3\u03BC\u03B1\u03C4\u03B9\u03BA\u03AE \u03AD\u03BE\u03BF\u03B4\u03BF\u03C2 \u03BC\u03C0\u03BF\u03C1\u03B5\u03AF \u03BD\u03B1 \u03BA\u03B1\u03C4\u03B1\u03C3\u03C4\u03C1\u03B1\u03C6\u03B5\u03AF.`,
    );
    const on = one(c, 'output-to-rail', true);
    expect(text(on, 'en')).toBe('U1 pin 2 is an output joined straight to the blue (−) line. Whenever it drives 1, a large current flows through it, and a real output can be destroyed.');
    none(c, 'output-overloaded', true);
  });

  it('two outputs on one wire at different levels: a fight (power on); two joined outputs (power off)', () => {
    const c = freshCircuit();
    const u1 = poweredChip('ic7404', 'M3.E20', c);
    const u2 = poweredChip('ic7404', 'M3.E40', c);
    tie(c, u1.hole(1), 0); // U1 pin 2 drives 1
    tie(c, u2.hole(1), 1); // U2 pin 2 drives 0
    addWire(c, freeHoleBeside(c, u1.hole(2)), freeHoleBeside(c, u2.hole(2)));
    const on = one(c, 'outputs-fighting', true);
    expect(on).toMatchObject({ severity: 'danger' });
    expect(on.pins).toEqual([{ partId: u1.chip.id, pin: '2' }, { partId: u2.chip.id, pin: '2' }]);
    expect(text(on, 'en')).toBe('Two outputs joined together drive different levels: U1 output pin 2 and U2 output pin 2. A large current flows between them and they overheat.');
    expect(text(on, 'el')).toBe(
      '\u0394\u03CD\u03BF \u03AD\u03BE\u03BF\u03B4\u03BF\u03B9 \u03B5\u03BD\u03C9\u03BC\u03AD\u03BD\u03B5\u03C2 \u03BC\u03B1\u03B6\u03AF \u03B4\u03AF\u03BD\u03BF\u03C5\u03BD \u03B4\u03B9\u03B1\u03C6\u03BF\u03C1\u03B5\u03C4\u03B9\u03BA\u03AD\u03C2 \u03BB\u03BF\u03B3\u03B9\u03BA\u03AD\u03C2 \u03C3\u03C4\u03AC\u03B8\u03BC\u03B5\u03C2: \u03AD\u03BE\u03BF\u03B4\u03BF\u03C2 \u03C3\u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 2 \u03C4\u03BF\u03C5 U1 \u03BA\u03B1\u03B9 \u03AD\u03BE\u03BF\u03B4\u03BF\u03C2 \u03C3\u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 2 \u03C4\u03BF\u03C5 U2. \u03A0\u03B5\u03C1\u03BD\u03AC \u03BC\u03B5\u03B3\u03AC\u03BB\u03BF \u03C1\u03B5\u03CD\u03BC\u03B1 \u03B1\u03BD\u03AC\u03BC\u03B5\u03C3\u03AC \u03C4\u03BF\u03C5\u03C2 \u03BA\u03B1\u03B9 \u03C5\u03C0\u03B5\u03C1\u03B8\u03B5\u03C1\u03BC\u03B1\u03AF\u03BD\u03BF\u03BD\u03C4\u03B1\u03B9.',
    );
    none(c, 'outputs-joined', true);
    none(c, 'output-overloaded', true);
    const off = one(c, 'outputs-joined', false);
    expect(off).toMatchObject({ severity: 'warning', pins: [{ partId: u1.chip.id, pin: '2' }, { partId: u2.chip.id, pin: '2' }] });
    expect(text(off, 'en')).toBe(
      `${OFF_EN}U1 pin 2 and U2 pin 2 will be two outputs joined together. Whenever both drive and disagree, a large current will flow between them and they overheat.`,
    );
    expect(text(off, 'el')).toBe(
      `${OFF_EL}\u03BF \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U1 \u03BA\u03B1\u03B9 \u03BF \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U2 \u03B8\u03B1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03B4\u03CD\u03BF \u03AD\u03BE\u03BF\u03B4\u03BF\u03B9 \u03B5\u03BD\u03C9\u03BC\u03AD\u03BD\u03B5\u03C2 \u03BC\u03B1\u03B6\u03AF. \u038C\u03C0\u03BF\u03C4\u03B5 \u03BF\u03B4\u03B7\u03B3\u03BF\u03CD\u03BD \u03BA\u03B1\u03B9 \u03BF\u03B9 \u03B4\u03CD\u03BF \u03BA\u03B1\u03B9 \u03B4\u03B9\u03B1\u03C6\u03C9\u03BD\u03BF\u03CD\u03BD, \u03B8\u03B1 \u03C0\u03B5\u03C1\u03BD\u03AC \u03BC\u03B5\u03B3\u03AC\u03BB\u03BF \u03C1\u03B5\u03CD\u03BC\u03B1 \u03B1\u03BD\u03AC\u03BC\u03B5\u03C3\u03AC \u03C4\u03BF\u03C5\u03C2 \u03BA\u03B1\u03B9 \u03B8\u03B1 \u03C5\u03C0\u03B5\u03C1\u03B8\u03B5\u03C1\u03BC\u03B1\u03AF\u03BD\u03BF\u03BD\u03C4\u03B1\u03B9.`,
    );
  });

  it('an LED carrying too much current (power on only)', () => {
    const c = freshCircuit();
    const led = c.addPart('led', { anode: freeRailHole(c, '+'), cathode: freeRailHole(c, '-') });
    none(c, 'led-overloaded', false);
    const on = one(c, 'led-overloaded', true);
    expect(on).toMatchObject({ severity: 'danger', parts: [led.id] });
    expect(text(on, 'en')).toMatch(/^An LED is carrying about \d+ mA\. A real LED would burn out\.$/);
    expect(text(on, 'el')).toMatch(/^\u0388\u03BD\u03B1 LED \u03B4\u03B9\u03B1\u03C1\u03C1\u03AD\u03B5\u03C4\u03B1\u03B9 \u03B1\u03C0\u03CC \u03C0\u03B5\u03C1\u03AF\u03C0\u03BF\u03C5 \d+ mA\./);
  });
});

describe('warning', () => {
  it('a chip with one power pin missing says which one', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7432', 'M3.E20');
    tie(c, u1.pins['14'], 1);
    const off = one(c, 'chip-power-missing', false);
    expect(off).toMatchObject({ severity: 'warning', parts: [u1.id], pins: [{ partId: u1.id, pin: '7' }] });
    expect(text(off, 'en')).toBe(
      `${OFF_EN}U1 (74HC32) will have no proper power: its ground pin 7 is not on the blue (−) line. With only one of its power pins on its line, a real chip can be fed through its inputs and behave unpredictably.`,
    );
    expect(text(off, 'el')).toBe(
      `${OFF_EL}\u03C4\u03BF U1 (74HC32) \u03B4\u03B5\u03BD \u03B8\u03B1 \u03AD\u03C7\u03B5\u03B9 \u03C3\u03C9\u03C3\u03C4\u03AE \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1: \u03BF \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7\u03C2 7 \u03B4\u03B5\u03BD \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C3\u03C4\u03B7\u03BD \u03BC\u03C0\u03BB\u03B5 (−) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE. \u039C\u03B5 \u03BC\u03CC\u03BD\u03BF \u03C4\u03BF\u03BD \u03AD\u03BD\u03B1\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1\u03C2 \u03C3\u03C4\u03B7 \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE \u03C4\u03BF\u03C5, \u03AD\u03BD\u03B1 \u03C0\u03C1\u03B1\u03B3\u03BC\u03B1\u03C4\u03B9\u03BA\u03CC \u03BF\u03BB\u03BF\u03BA\u03BB\u03B7\u03C1\u03C9\u03BC\u03AD\u03BD\u03BF \u03BC\u03C0\u03BF\u03C1\u03B5\u03AF \u03BD\u03B1 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C4\u03B7\u03B8\u03B5\u03AF \u03BC\u03AD\u03C3\u03B1 \u03B1\u03C0\u03CC \u03C4\u03B9\u03C2 \u03B5\u03B9\u03C3\u03CC\u03B4\u03BF\u03C5\u03C2 \u03C4\u03BF\u03C5 \u03BA\u03B1\u03B9 \u03BD\u03B1 \u03C3\u03C5\u03BC\u03C0\u03B5\u03C1\u03B9\u03C6\u03AD\u03C1\u03B5\u03C4\u03B1\u03B9 \u03B1\u03C0\u03C1\u03CC\u03B2\u03BB\u03B5\u03C0\u03C4\u03B1.`,
    );
    const on = one(c, 'chip-power-missing', true);
    expect(text(on, 'en')).toMatch(/^U1 \(74HC32\) has no proper power: its ground pin 7 is not on the blue \(−\) line\./);
    none(c, 'chip-no-power', true);
  });

  it('a power pin off its line stays a warning with the power on, even with ground reached through a resistor', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7408', 'M3.E20');
    tie(c, u1.pins['14'], 1);
    c.addPart('resistor', { lead1: freeHoleBeside(c, u1.pins['7']), lead2: freeRailHole(c, '-') });
    const r = simulateBench(c, { powerOn: true });
    expect(r.chips[u1.id].power).toBe('ok'); // enough voltage reaches the chip...
    const on = one(c, 'chip-power-missing', true); // ...but its ground pin is still not on the line
    expect(on.pins).toEqual([{ partId: u1.id, pin: '7' }]);
    expect(text(on, 'en')).toMatch(/^U1 \(74HC08\) has no proper power: its ground pin 7 is not on the blue \(−\) line\./);
    none(c, 'chip-no-power', true);
  });

  it('a thing ending in a comma phrase gets a closing comma before the verb', () => {
    const { c, io } = ioBench();
    addWire(c, 'M1.C10', 'M1.C13'); // A and B̅
    const f = one(c, 'io-switches-joined', true, io);
    expect(text(f, 'en')).toBe('I/O board switch A and I/O board switch B, inverted, are joined together. Whenever the two differ, the I/O board’s outputs drive against each other.');
    expect(text(f, 'el')).toBe(
      '\u039F \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 A \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395 \u03BA\u03B1\u03B9 \u03BF \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 B \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395, \u03B1\u03BD\u03C4\u03B5\u03C3\u03C4\u03C1\u03B1\u03BC\u03BC\u03AD\u03BD\u03BF\u03C2, \u03B5\u03AF\u03BD\u03B1\u03B9 \u03B5\u03BD\u03C9\u03BC\u03AD\u03BD\u03BF\u03B9 \u03BC\u03B1\u03B6\u03AF. \u038C\u03C0\u03BF\u03C4\u03B5 \u03B4\u03B9\u03B1\u03C6\u03AD\u03C1\u03BF\u03C5\u03BD, \u03BF\u03B9 \u03AD\u03BE\u03BF\u03B4\u03BF\u03B9 \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395 \u03BF\u03B4\u03B7\u03B3\u03BF\u03CD\u03BD \u03B7 \u03BC\u03AF\u03B1 \u03B5\u03BD\u03AC\u03BD\u03C4\u03B9\u03B1 \u03C3\u03C4\u03B7\u03BD \u03AC\u03BB\u03BB\u03B7.',
    );
    const other = ioBench();
    addWire(other.c, 'M1.C13', freeRailHole(other.c, '-', 1)); // B̅ to the − line
    const rail = one(other.c, 'output-to-rail', false, other.io);
    expect(text(rail, 'en')).toMatch(/I\/O board switch B, inverted, will be an output joined straight to the blue \(−\) line\./);
    expect(text(rail, 'el')).toMatch(/\u03BF \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 B \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395\/\u0395, \u03B1\u03BD\u03C4\u03B5\u03C3\u03C4\u03C1\u03B1\u03BC\u03BC\u03AD\u03BD\u03BF\u03C2, \u03B8\u03B1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03AD\u03BE\u03BF\u03B4\u03BF\u03C2/);
  });

  it('a chip with no power at all, and none for a chip with nothing wired to it', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7486', 'M3.E20');
    chipAt(c, 'ic7486', 'M3.E40');
    tie(c, u1.pins['1'], 1);
    const off = list(c, false).filter((f) => f.warning.code === 'chip-power-missing');
    expect(off).toHaveLength(1);
    expect(off[0].pins.map((p) => p.pin)).toEqual(['14', '7']);
    expect(text(off[0], 'en')).toBe(
      `${OFF_EN}U1 (74HC86) will have no proper power: its power pin 14 is not on the red (+) line and its ground pin 7 is not on the blue (−) line. A chip without power does nothing, and its outputs give no clear 0 or 1.`,
    );
    expect(text(one(c, 'chip-power-missing', true), 'el')).toBe(
      '\u03A4\u03BF U1 (74HC86) \u03B4\u03B5\u03BD \u03AD\u03C7\u03B5\u03B9 \u03C3\u03C9\u03C3\u03C4\u03AE \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1: \u03BF \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1\u03C2 14 \u03B4\u03B5\u03BD \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C3\u03C4\u03B7\u03BD \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE \u03BA\u03B1\u03B9 \u03BF \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7\u03C2 7 \u03B4\u03B5\u03BD \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C3\u03C4\u03B7\u03BD \u03BC\u03C0\u03BB\u03B5 (−) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE. \u0388\u03BD\u03B1 \u03BF\u03BB\u03BF\u03BA\u03BB\u03B7\u03C1\u03C9\u03BC\u03AD\u03BD\u03BF \u03C7\u03C9\u03C1\u03AF\u03C2 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 \u03B4\u03B5\u03BD \u03BA\u03AC\u03BD\u03B5\u03B9 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1, \u03BA\u03B1\u03B9 \u03BF\u03B9 \u03AD\u03BE\u03BF\u03B4\u03BF\u03AF \u03C4\u03BF\u03C5 \u03B4\u03B5\u03BD \u03B4\u03AF\u03BD\u03BF\u03C5\u03BD \u03BA\u03B1\u03B8\u03B1\u03C1\u03CC 0 \u03AE 1.',
    );
  });

  it('a floating input: touching nothing, or only other inputs', () => {
    const { c, chip, hole } = poweredChip('ic7408');
    tie(c, hole(1), 1);
    c.addPart('resistor', { lead1: freeHoleBeside(c, hole(3)), lead2: 'M3.J50' }); // something on gate 1's output
    const alone = one(c, 'input-floating', false);
    expect(alone).toMatchObject({ severity: 'warning', pins: [{ partId: chip.id, pin: '2' }] });
    expect(text(alone, 'en')).toBe(`${OFF_EN}U1 pin 2 will be floating: it touches nothing. A floating CMOS input can read as 0 or 1 at random.`);
    expect(text(alone, 'el')).toBe(`${OFF_EL}\u03BF \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U1 \u03B8\u03B1 \u03B1\u03B9\u03C9\u03C1\u03B5\u03AF\u03C4\u03B1\u03B9: \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1. \u039C\u03B9\u03B1 \u03B1\u03B9\u03C9\u03C1\u03BF\u03CD\u03BC\u03B5\u03BD\u03B7 \u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2 CMOS \u03BC\u03C0\u03BF\u03C1\u03B5\u03AF \u03BD\u03B1 \u03B4\u03B9\u03B1\u03B2\u03AC\u03B6\u03B5\u03C4\u03B1\u03B9 \u03C4\u03C5\u03C7\u03B1\u03AF\u03B1 \u03C9\u03C2 0 \u03AE \u03C9\u03C2 1.`);
    const on = one(c, 'input-floating', true);
    expect(text(on, 'en')).toBe('U1 pin 2 is floating: it touches nothing. A floating CMOS input can read as 0 or 1 at random.');
    expect(text(on, 'el')).toBe('\u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U1 \u03B1\u03B9\u03C9\u03C1\u03B5\u03AF\u03C4\u03B1\u03B9: \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1. \u039C\u03B9\u03B1 \u03B1\u03B9\u03C9\u03C1\u03BF\u03CD\u03BC\u03B5\u03BD\u03B7 \u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2 CMOS \u03BC\u03C0\u03BF\u03C1\u03B5\u03AF \u03BD\u03B1 \u03B4\u03B9\u03B1\u03B2\u03AC\u03B6\u03B5\u03C4\u03B1\u03B9 \u03C4\u03C5\u03C7\u03B1\u03AF\u03B1 \u03C9\u03C2 0 \u03AE \u03C9\u03C2 1.');
    none(c, 'chip-input-undefined', true); // the floating warning already says it

    addWire(c, freeHoleBeside(c, hole(2)), freeHoleBeside(c, hole(4))); // pin 2 to another input
    const withInput = one(c, 'input-floating', true);
    expect(withInput.warning).toMatchObject({ alone: false });
    expect(text(withInput, 'en')).toBe('U1 pin 2 is floating: it touches nothing but other inputs. A floating CMOS input can read as 0 or 1 at random.');
    expect(text(withInput, 'el')).toMatch(/\u03B1\u03B9\u03C9\u03C1\u03B5\u03AF\u03C4\u03B1\u03B9: \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1 \u03B5\u03BA\u03C4\u03CC\u03C2 \u03B1\u03C0\u03CC \u03AC\u03BB\u03BB\u03B5\u03C2 \u03B5\u03B9\u03C3\u03CC\u03B4\u03BF\u03C5\u03C2\./);
  });

  it('two I/O board switches joined, pointing at the wire', () => {
    const { c, io } = ioBench();
    const w = addWire(c, 'M1.C10', 'M1.C12'); // A and B
    const off = one(c, 'io-switches-joined', false, io);
    expect(off).toMatchObject({ severity: 'warning', parts: [w.id] });
    expect(text(off, 'en')).toBe(
      `${OFF_EN}I/O board switch A and I/O board switch B will be joined together. Whenever the two differ, the I/O board’s outputs will drive against each other.`,
    );
    expect(text(off, 'el')).toBe(
      `${OFF_EL}\u03BF \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 A \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395 \u03BA\u03B1\u03B9 \u03BF \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 B \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395 \u03B8\u03B1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03B5\u03BD\u03C9\u03BC\u03AD\u03BD\u03BF\u03B9 \u03BC\u03B1\u03B6\u03AF. \u038C\u03C0\u03BF\u03C4\u03B5 \u03B4\u03B9\u03B1\u03C6\u03AD\u03C1\u03BF\u03C5\u03BD, \u03BF\u03B9 \u03AD\u03BE\u03BF\u03B4\u03BF\u03B9 \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395 \u03B8\u03B1 \u03BF\u03B4\u03B7\u03B3\u03BF\u03CD\u03BD \u03B7 \u03BC\u03AF\u03B1 \u03B5\u03BD\u03AC\u03BD\u03C4\u03B9\u03B1 \u03C3\u03C4\u03B7\u03BD \u03AC\u03BB\u03BB\u03B7.`,
    );
    expect(text(one(c, 'io-switches-joined', true, io), 'el')).toMatch(/^\u039F \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 A \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395\/\u0395 \u03BA\u03B1\u03B9 \u03BF \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 B \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395\/\u0395 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03B5\u03BD\u03C9\u03BC\u03AD\u03BD\u03BF\u03B9 \u03BC\u03B1\u03B6\u03AF\./);
    none(c, 'outputs-fighting', true, io);
  });

  it('two outputs on one wire at the same level: still a warning', () => {
    const c = freshCircuit();
    const u1 = poweredChip('ic7404', 'M3.E20', c);
    const u2 = poweredChip('ic7404', 'M3.E40', c);
    tie(c, u1.hole(1), 0);
    tie(c, u2.hole(1), 0); // both outputs 1
    addWire(c, freeHoleBeside(c, u1.hole(2)), freeHoleBeside(c, u2.hole(2)));
    const on = one(c, 'outputs-agree', true);
    expect(on.severity).toBe('warning');
    expect(text(on, 'en')).toBe(
      'Two outputs joined together both drive the same level for now: U1 output pin 2 and U2 output pin 2. As soon as they disagree, a large current flows between them.',
    );
    expect(text(on, 'el')).toMatch(/^\u0394\u03CD\u03BF \u03AD\u03BE\u03BF\u03B4\u03BF\u03B9 \u03B5\u03BD\u03C9\u03BC\u03AD\u03BD\u03B5\u03C2 \u03BC\u03B1\u03B6\u03AF \u03B4\u03AF\u03BD\u03BF\u03C5\u03BD \u03C0\u03C1\u03BF\u03C2 \u03C4\u03BF \u03C0\u03B1\u03C1\u03CC\u03BD \u03C4\u03B7\u03BD \u03AF\u03B4\u03B9\u03B1 \u03BB\u03BF\u03B3\u03B9\u03BA\u03AE \u03C3\u03C4\u03AC\u03B8\u03BC\u03B7:/);
    none(c, 'outputs-fighting', true);
  });
});

describe('note', () => {
  it('74HC573 with OE′ at 1: its outputs are off', () => {
    const { c, chip, hole } = poweredChip('ic74573');
    tie(c, hole(1), 1);
    c.addPart('resistor', { lead1: freeHoleBeside(c, hole(19)), lead2: 'M3.A50' });
    none(c, 'outputs-off', false);
    const on = one(c, 'outputs-off', true);
    expect(on).toMatchObject({ severity: 'note', pins: [{ partId: chip.id, pin: '1' }] });
    expect(text(on, 'en')).toBe('U1 (74HC573): pin 1 (OE′) is at 1, so its outputs are turned off: they drive nothing.');
    expect(text(on, 'el')).toBe('U1 (74HC573): \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 (OE′) \u03C3\u03C4\u03BF 1, \u03AC\u03C1\u03B1 \u03BF\u03B9 \u03AD\u03BE\u03BF\u03B4\u03BF\u03AF \u03C4\u03BF\u03C5 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03B1\u03C0\u03B5\u03BD\u03B5\u03C1\u03B3\u03BF\u03C0\u03BF\u03B9\u03B7\u03BC\u03AD\u03BD\u03B5\u03C2: \u03B4\u03B5\u03BD \u03BF\u03B4\u03B7\u03B3\u03BF\u03CD\u03BD \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.');
  });

  it('74HC257 with G′ at 1', () => {
    const { c, hole } = poweredChip('ic74257');
    tie(c, hole(15), 1);
    c.addPart('resistor', { lead1: freeHoleBeside(c, hole(4)), lead2: 'M3.J50' });
    expect(text(one(c, 'outputs-off', true), 'en')).toBe('U1 (74HC257): pin 15 (G′) is at 1, so its outputs are turned off: they drive nothing.');
  });

  it('62256 with CE′ at 1 (not selected), or OE′ at 1 (no data out)', () => {
    const { c, hole } = poweredChip('ic62256', 'M3.D20');
    c.addPart('resistor', { lead1: freeHoleBeside(c, hole(11)), lead2: 'M3.J50' });
    const ce = tie(c, hole(20), 1);
    expect(text(one(c, 'outputs-off', true), 'en')).toBe('U1 (62256): pin 20 (CE′) is at 1, so the chip is not selected and gives no data out.');
    expect(text(one(c, 'outputs-off', true), 'el')).toBe('U1 (62256): \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 20 (CE′) \u03C3\u03C4\u03BF 1, \u03AC\u03C1\u03B1 \u03C4\u03BF \u03BF\u03BB\u03BF\u03BA\u03BB\u03B7\u03C1\u03C9\u03BC\u03AD\u03BD\u03BF \u03B4\u03B5\u03BD \u03B5\u03AF\u03BD\u03B1\u03B9 \u03B5\u03C0\u03B9\u03BB\u03B5\u03B3\u03BC\u03AD\u03BD\u03BF \u03BA\u03B1\u03B9 \u03B4\u03B5\u03BD \u03B2\u03B3\u03AC\u03B6\u03B5\u03B9 \u03B4\u03B5\u03B4\u03BF\u03BC\u03AD\u03BD\u03B1.');
    c.removePart(ce.id);
    tie(c, hole(20), 0);
    tie(c, hole(27), 1);
    tie(c, hole(22), 1);
    expect(text(one(c, 'outputs-off', true), 'en')).toBe('U1 (62256): pin 22 (OE′) is at 1, so its data pins give no data out.');
  });

  it('74HC4511 with LT′ at 0, and with BL′ at 0', () => {
    const { c, chip, hole } = poweredChip('ic4511', 'M3.E20');
    c.addPart('resistor', { lead1: freeHoleBeside(c, hole(13)), lead2: 'M3.A50' });
    const lt = tie(c, hole(3), 0);
    const test = one(c, 'display-test', true);
    expect(test).toMatchObject({ severity: 'note', pins: [{ partId: chip.id, pin: '3' }] });
    expect(text(test, 'en')).toBe('U1 (74HC4511): pin 3 (LT′) is at 0, so every segment output is on, whatever the code.');
    expect(text(test, 'el')).toBe('U1 (74HC4511): \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 3 (LT′) \u03C3\u03C4\u03BF 0, \u03AC\u03C1\u03B1 \u03CC\u03BB\u03B5\u03C2 \u03BF\u03B9 \u03AD\u03BE\u03BF\u03B4\u03BF\u03B9 \u03C4\u03BC\u03B7\u03BC\u03AC\u03C4\u03C9\u03BD \u03B5\u03AF\u03BD\u03B1\u03B9 \u03B1\u03BD\u03B1\u03BC\u03BC\u03AD\u03BD\u03B5\u03C2, \u03CC\u03C0\u03BF\u03B9\u03BF\u03C2 \u03BA\u03B9 \u03B1\u03BD \u03B5\u03AF\u03BD\u03B1\u03B9 \u03BF \u03BA\u03C9\u03B4\u03B9\u03BA\u03CC\u03C2.');
    c.removePart(lt.id);
    tie(c, hole(3), 1);
    tie(c, hole(4), 0);
    const blank = one(c, 'display-blank', true);
    expect(text(blank, 'en')).toBe('U1 (74HC4511): pin 4 (BL′) is at 0, so every segment output is off: the display is blank.');
    expect(text(blank, 'el')).toBe('U1 (74HC4511): \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 4 (BL′) \u03C3\u03C4\u03BF 0, \u03AC\u03C1\u03B1 \u03CC\u03BB\u03B5\u03C2 \u03BF\u03B9 \u03AD\u03BE\u03BF\u03B4\u03BF\u03B9 \u03C4\u03BC\u03B7\u03BC\u03AC\u03C4\u03C9\u03BD \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C3\u03B2\u03B7\u03C3\u03C4\u03AD\u03C2: \u03B7 \u03BF\u03B8\u03CC\u03BD\u03B7 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03BA\u03B5\u03BD\u03AE.');
  });
});

describe('the list', () => {
  it('puts danger first, then warning, then note', () => {
    const c = freshCircuit();
    const u1 = poweredChip('ic74573', 'M3.E20', c);
    tie(c, u1.hole(1), 1); // note: outputs off
    c.addPart('resistor', { lead1: freeHoleBeside(c, u1.hole(19)), lead2: 'M3.A50' });
    addWire(c, freeRailHole(c, '+', 4), 'M4.A10'); // nothing wrong
    c.addPart('led', { anode: freeRailHole(c, '+', 4), cathode: freeRailHole(c, '-', 4) }); // danger
    const order = list(c, true).map((f) => f.severity);
    expect(order.length).toBeGreaterThan(2);
    expect([...order].sort((a, b) => ['danger', 'warning', 'note'].indexOf(a) - ['danger', 'warning', 'note'].indexOf(b))).toEqual(order);
    expect(order[0]).toBe('danger');
    expect(order.at(-1)).toBe('note');
  });

  it('says nothing about a correct small circuit', () => {
    const { c, hole } = poweredChip('ic7408');
    tie(c, hole(1), 1);
    tie(c, hole(2), 0);
    c.addPart('resistor', { lead1: freeHoleBeside(c, hole(3)), lead2: 'M3.A50' });
    expect(list(c, false)).toEqual([]);
    expect(list(c, true)).toEqual([]);
  });

  it('every structural check is marked as "power off" only while the power is off', () => {
    const c = freshCircuit();
    addWire(c, freeRailHole(c, '+'), freeRailHole(c, '-'));
    expect(list(c, false).every((f) => f.warning.off === true)).toBe(true);
    expect(list(c, true).some((f) => f.warning.off)).toBe(false);
  });

  it('every code has a severity', () => {
    expect(Object.values(SEVERITY).every((s) => ['danger', 'warning', 'note'].includes(s))).toBe(true);
  });
});

describe('the outline on the board', () => {
  it('outlines the parts and the holes of the pins a warning is about', () => {
    const { c, chip, hole } = poweredChip('ic7404');
    tie(c, hole(1), 0);
    tie(c, hole(2), 1);
    const f = one(c, 'output-to-rail', true);
    expect(flaggedOf([f], f.key, c.getParts())).toEqual({ parts: [], holes: [chip.pins['2']] });
    const w = addWire(c, freeRailHole(c, '+'), freeRailHole(c, '-'));
    const short = one(c, 'short-circuit', false);
    expect(flaggedOf([short], short.key, c.getParts())).toEqual({ parts: [w.id], holes: [] });
    expect(flaggedOf([short], 'something else', c.getParts())).toBeNull();
    expect(flaggedOf([short], null, c.getParts())).toBeNull();
  });
});

describe('the words', () => {
  it('never advise: no "should", "must", "try", "next", "connect", "remove", in either language', () => {
    // Every warning in both languages, with the power on and off.
    for (const code of Object.keys(SEVERITY)) for (const off of [true, false]) for (const lang of ['en', 'el'] as const) all.push(render({ key: `warning.${code}`, params: SAMPLE[code as WarningCode] && { ...SAMPLE[code as WarningCode], off } }, lang));
    expect(all.length).toBeGreaterThan(100);
    const advice = /should|must|\btry\b|\bnext\b|connect|remove|(\u03C0\u03C1\u03AD\u03C0\u03B5\u03B9|\u03B4\u03BF\u03BA\u03AF\u03BC\u03B1\u03C3\u03B5|\u03C3\u03CD\u03BD\u03B4\u03B5\u03C3\u03B5|\u03B1\u03C6\u03B1\u03AF\u03C1\u03B5\u03C3\u03B5|\u03BC\u03B5\u03C4\u03AC)/i;
    for (const s of all) expect(s, s).not.toMatch(advice);
  });

  it('structural checks run on the parts alone (no simulator)', () => {
    const c = freshCircuit();
    addWire(c, freeRailHole(c, '+'), freeRailHole(c, '-'));
    expect(structuralChecks(c.breadboard, c.getParts()).map((f) => f.warning.code)).toEqual(['short-circuit']);
  });
});

const pinOf = (n: number, pin: string) => ({ kind: 'pin' as const, ref: { chip: true, n, type: 'ic7408' as const }, type: 'ic7408' as const, pin, bit: null });
const SAMPLE: Record<WarningCode, object> = {
  'short-circuit': { code: 'short-circuit' },
  'led-overloaded': { mA: 157 },
  'supply-overcurrent': { limitA: 3 },
  'not-converged': {},
  'logic-unstable': {},
  'relay-weak-drive': { mA: 40, needMA: 75, signal: 'A' },
  'chip-power-reversed': { chip: 'U1', number: '74HC04', vcc: '14', gnd: '7' },
  'chip-power-missing': { chip: 'U1', number: '74HC04', missing: 'vcc', vcc: '14', gnd: '7' },
  'chip-no-power': { chip: 'U1', number: '74HC04', vcc: '14', gnd: '7' },
  'chip-input-undefined': { chip: 'U1', number: '74HC04', pin: '3' },
  'input-floating': { target: pinOf(1, '2'), alone: false },
  'output-to-rail': { source: pinOf(1, '3'), polarity: '-' },
  'output-overloaded': { mA: 27, driver: { kind: 'chip', chip: 'U1', pin: '2', partId: 'x' } },
  'outputs-joined': { a: pinOf(1, '3'), b: { kind: 'io', signal: "M'", dir: 'out' } },
  'outputs-fighting': { a: { kind: 'io', signal: 'A' }, b: { kind: 'chip', chip: 'U2', pin: '8', partId: 'x' }, more: 3 },
  'outputs-agree': { a: { kind: 'io', signal: 'A' }, b: { kind: 'chip', chip: 'U2', pin: '8', partId: 'x' }, more: 1 },
  'io-switches-joined': { a: 'A', b: "B'" },
  'io-input-undefined': { target: 'led', name: '3' },
  'outputs-off': { chip: 'U1', number: '74HC574', pin: '1', name: 'OE′', fn: 'output-enable' },
  'display-test': { chip: 'U1', pin: '3' },
  'display-blank': { chip: 'U1', pin: '4' },
  'board-bus-conflict': { drivers: ['dmRd', 'acc2bus'] },
};
