/** Connection comments in both languages, on small made-up circuits. */
import { afterEach, describe, expect, it } from 'vitest';
import type { IoBoard } from '../src/board/ioboard';
import type { Circuit } from '../src/circuit/circuit';
import { pinsFromClicks, type ComponentType, type Part } from '../src/components/catalog';
import { explainChange, snapshot, type Commentary } from '../src/explain/commentary';
import { commentMsg, render, setLang } from '../src/i18n';
import { clickHole } from '../src/ui/editor';
import { addRelay, addWire, freeHoleBeside, freeRailHole, freshCircuit, ioBench } from './helpers';

afterEach(() => setLang('en'));

/** Make a change and return its comment as data and as text in both languages. */
function change(c: Circuit, act: () => unknown, io?: IoBoard) {
  const before = snapshot(c.getParts());
  act();
  const data = explainChange(c.breadboard, before, c.getParts(), io);
  const m = data && commentMsg(data);
  return { data, en: m ? render(m, 'en') : null, el: m ? render(m, 'el') : null };
}

const chipAt = (c: Circuit, type: ComponentType, at: string) => {
  const r = pinsFromClicks(type, [at], c.breadboard);
  if (r.status !== 'ok') throw new Error(`cannot place ${type} at ${at}`);
  return c.addPart(type, r.pins);
};
/** A free hole in the group of one I/O board signal. */
const ioHole = (c: Circuit, io: IoBoard, signal: string) => {
  const node = io.signals.find((s) => s.name === signal)?.node as string;
  const hole = c.breadboard.getNode(node)?.holeIds.find((h) => c.occupantOf(h) === null);
  if (!hole) throw new Error(`no free hole for ${signal}`);
  return hole;
};
const beside = (c: Circuit, part: Part, pin: string) => freeHoleBeside(c, part.pins[pin]);

/** Words a comment never uses: it describes, it does not advise. */
const ADVICE = /\b(should|must|try|next|connect it)\b|(\u03C0\u03C1\u03AD\u03C0\u03B5\u03B9|\u03B4\u03BF\u03BA\u03AF\u03BC\u03B1\u03C3\u03B5|\u03C3\u03CD\u03BD\u03B4\u03B5\u03C3\u03B5|\u03BC\u03B5\u03C4\u03AC)/i;
const all: string[] = [];
const keep = <T extends { en: string | null; el: string | null }>(r: T) => {
  all.push(r.en ?? '', r.el ?? '');
  return r;
};

describe('power and ground', () => {
  it('says a chip now has + on its power pin, and its ground pin is on ground', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7408', 'M3.E20');
    const plus = keep(change(c, () => addWire(c, beside(c, u1, '14'), freeRailHole(c, '+'))));
    expect(plus.en).toBe('Wire 1 placed. One end touches: U1 pin 14 (power +, 74HC08). The other end touches: the red (+) line, +5 V. U1 now has + on its power pin 14.');
    expect(plus.el).toBe(
      '\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 14 \u03C4\u03BF\u03C5 U1 (\u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 +, 74HC08). \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V. \u03A4\u03BF U1 \u03AD\u03C7\u03B5\u03B9 \u03C4\u03CE\u03C1\u03B1 + \u03C3\u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1\u03C2 14.',
    );
    const ground = keep(change(c, () => addWire(c, freeRailHole(c, '-'), beside(c, u1, '7'))));
    expect(ground.en).toBe('Wire 2 placed. One end touches: the blue (−) line, ground. The other end touches: U1 pin 7 (ground, 74HC08). U1’s ground pin 7 is now on ground.');
    expect(ground.el).toBe(
      '\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 2: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BC\u03C0\u03BB\u03B5 (−) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7. \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 7 \u03C4\u03BF\u03C5 U1 (\u03B3\u03B5\u03AF\u03C9\u03C3\u03B7, 74HC08). \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7\u03C2 7 \u03C4\u03BF\u03C5 U1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C4\u03CE\u03C1\u03B1 \u03C3\u03C4\u03B7 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7.',
    );
  });

  it('a chip placed on strips that are already wired gives one short summary of its pins', () => {
    const c = freshCircuit();
    addWire(c, 'M3.A20', freeRailHole(c, '+'));
    addWire(c, 'M3.J26', freeRailHole(c, '-'));
    const r = keep(change(c, () => chipAt(c, 'ic7404', 'M3.E20')));
    expect(r.data?.form).toBe('chip');
    expect(r.data?.ends.map((e) => e.pin)).toEqual(['7', '14']);
    expect(r.en).toBe(
      'U1 placed. Pin 7 (ground) touches: the blue (−) line, ground. Pin 14 (power +) touches: the red (+) line, +5 V. U1 now has + on its power pin 14. U1’s ground pin 7 is now on ground.',
    );
    expect(r.el).toBe(
      'U1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 7 (\u03B3\u03B5\u03AF\u03C9\u03C3\u03B7) \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BC\u03C0\u03BB\u03B5 (−) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7. \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 14 (\u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 +) \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V. \u03A4\u03BF U1 \u03AD\u03C7\u03B5\u03B9 \u03C4\u03CE\u03C1\u03B1 + \u03C3\u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1\u03C2 14. \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7\u03C2 7 \u03C4\u03BF\u03C5 U1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C4\u03CE\u03C1\u03B1 \u03C3\u03C4\u03B7 \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7.',
    );
  });

  it('a chip on strips with nothing in them says so', () => {
    const c = freshCircuit();
    const r = keep(change(c, () => chipAt(c, 'ic7432', 'M2.E30')));
    expect(r.en).toBe('U1 placed. None of its pins touches anything yet.');
    expect(r.el).toBe('U1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u039A\u03B1\u03BD\u03AD\u03BD\u03B1\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.');
  });
});

describe('inputs', () => {
  it('an input tied to a line is fixed at 1 or 0', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7486', 'M3.E20');
    const one = keep(change(c, () => addWire(c, beside(c, u1, '1'), freeRailHole(c, '+'))));
    expect(one.data?.facts).toEqual([{ kind: 'fixed', target: expect.objectContaining({ pin: '1' }), level: 1 }]);
    expect(one.en).toMatch(/ U1 pin 1 is now fixed at 1\.$/);
    expect(one.el).toMatch(/ \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C4\u03CE\u03C1\u03B1 \u03C3\u03C4\u03B1\u03B8\u03B5\u03C1\u03AC \u03C3\u03C4\u03BF 1\.$/);
    const zero = keep(change(c, () => addWire(c, beside(c, u1, '2'), freeRailHole(c, '-'))));
    expect(zero.en).toMatch(/ U1 pin 2 is now fixed at 0\.$/);
    expect(zero.el).toMatch(/ \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C4\u03CE\u03C1\u03B1 \u03C3\u03C4\u03B1\u03B8\u03B5\u03C1\u03AC \u03C3\u03C4\u03BF 0\.$/);
  });

  it('an input joined to another chip’s output now follows it', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7404', 'M3.E20');
    const u2 = chipAt(c, 'ic7408', 'M3.E40');
    const r = keep(change(c, () => addWire(c, beside(c, u1, '2'), beside(c, u2, '1'))));
    expect(r.en).toBe(
      'Wire 1 placed. One end touches: U1 pin 2 (inverter 1 output, 74HC04). The other end touches: U2 pin 1 (gate 1 input, 74HC08). U2 pin 1 now follows U1 pin 2.',
    );
    expect(r.el).toBe(
      '\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U1 (\u03AD\u03BE\u03BF\u03B4\u03BF\u03C2 \u03B1\u03BD\u03C4\u03B9\u03C3\u03C4\u03C1\u03BF\u03C6\u03AD\u03B1 1, 74HC04). \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U2 (\u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2 \u03C0\u03CD\u03BB\u03B7\u03C2 1, 74HC08). \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U2 \u03C0\u03B1\u03AF\u03C1\u03BD\u03B5\u03B9 \u03C4\u03CE\u03C1\u03B1 \u03C4\u03B7 \u03BB\u03BF\u03B3\u03B9\u03BA\u03AE \u03C4\u03BF\u03C5 \u03C3\u03C4\u03AC\u03B8\u03BC\u03B7 \u03B1\u03C0\u03CC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U1.',
    );
  });

  it('an input joined to an I/O board switch follows the switch; an output drives an I/O board LED (on different gates)', () => {
    const { c, io } = ioBench();
    const u1 = chipAt(c, 'ic7432', 'M3.E20');
    const sw = keep(change(c, () => addWire(c, ioHole(c, io, 'M'), beside(c, u1, '1')), io));
    expect(sw.en).toBe('Wire 1 placed. One end touches: I/O board switch M. The other end touches: U1 pin 1 (gate 1 input, 74HC32). U1 pin 1 now follows I/O board switch M.');
    expect(sw.el).toBe(
      '\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 M \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395. \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U1 (\u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2 \u03C0\u03CD\u03BB\u03B7\u03C2 1, 74HC32). \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U1 \u03C0\u03B1\u03AF\u03C1\u03BD\u03B5\u03B9 \u03C4\u03CE\u03C1\u03B1 \u03C4\u03B7 \u03BB\u03BF\u03B3\u03B9\u03BA\u03AE \u03C4\u03BF\u03C5 \u03C3\u03C4\u03AC\u03B8\u03BC\u03B7 \u03B1\u03C0\u03CC: \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 M \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395.',
    );
    const inv = keep(change(c, () => addWire(c, ioHole(c, io, "N'"), beside(c, u1, '13')), io));
    expect(inv.en).toMatch(/U1 pin 13 now follows I\/O board switch N, inverted\.$/);
    const led = keep(change(c, () => addWire(c, beside(c, u1, '6'), ioHole(c, io, '2')), io));
    expect(led.en).toMatch(/ U1 pin 6 now drives I\/O board LED 2\.$/);
    expect(led.el).toMatch(/ \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 6 \u03C4\u03BF\u03C5 U1 \u03BF\u03B4\u03B7\u03B3\u03B5\u03AF \u03C4\u03CE\u03C1\u03B1: LED 2 \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395\/\u0395\.$/);
    const seg = keep(change(c, () => addWire(c, beside(c, u1, '8'), ioHole(c, io, 'a')), io));
    expect(seg.en).toMatch(/ U1 pin 8 now drives I\/O board display segment a\.$/);
    expect(seg.el).toMatch(/ \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 8 \u03C4\u03BF\u03C5 U1 \u03BF\u03B4\u03B7\u03B3\u03B5\u03AF \u03C4\u03CE\u03C1\u03B1: \u03C4\u03BC\u03AE\u03BC\u03B1 a \u03C4\u03B7\u03C2 \u03BF\u03B8\u03CC\u03BD\u03B7\u03C2 \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395\/\u0395\.$/);
  });
});

describe('bits', () => {
  it('names the bit at both ends of a wire', () => {
    const c = freshCircuit();
    const adder = chipAt(c, 'ic74283', 'M3.E20');
    const ram = chipAt(c, 'ic62256', 'M2.D20');
    const r = keep(change(c, () => addWire(c, beside(c, adder, '13'), beside(c, ram, '8'))));
    expect(r.data?.ends.map((e) => e.on.things[0])).toEqual([
      expect.objectContaining({ pin: '13', bit: { group: 'sum', bus: 'S', bit: 2 } }),
      expect.objectContaining({ pin: '8', bit: { group: 'address', bus: 'A', bit: 2 } }),
    ]);
    expect(r.en).toBe(
      'Wire 1 placed. One end touches: U1 pin 13 (sum S2, bit 2 of the sum, 74HC283). The other end touches: U2 pin 8 (address A2, bit 2 of the address, 62256). U2 pin 8 (A2, bit 2 of the address) now follows U1 pin 13 (S2, bit 2 of the sum).',
    );
    expect(r.el).toBe(
      '\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 13 \u03C4\u03BF\u03C5 U1 (\u03AC\u03B8\u03C1\u03BF\u03B9\u03C3\u03BC\u03B1 S2, bit 2 \u03C4\u03BF\u03C5 \u03B1\u03B8\u03C1\u03BF\u03AF\u03C3\u03BC\u03B1\u03C4\u03BF\u03C2, 74HC283). \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 8 \u03C4\u03BF\u03C5 U2 (\u03B4\u03B9\u03B5\u03CD\u03B8\u03C5\u03BD\u03C3\u03B7 A2, bit 2 \u03C4\u03B7\u03C2 \u03B4\u03B9\u03B5\u03CD\u03B8\u03C5\u03BD\u03C3\u03B7\u03C2, 62256). \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 8 \u03C4\u03BF\u03C5 U2 (A2, bit 2 \u03C4\u03B7\u03C2 \u03B4\u03B9\u03B5\u03CD\u03B8\u03C5\u03BD\u03C3\u03B7\u03C2) \u03C0\u03B1\u03AF\u03C1\u03BD\u03B5\u03B9 \u03C4\u03CE\u03C1\u03B1 \u03C4\u03B7 \u03BB\u03BF\u03B3\u03B9\u03BA\u03AE \u03C4\u03BF\u03C5 \u03C3\u03C4\u03AC\u03B8\u03BC\u03B7 \u03B1\u03C0\u03CC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 13 \u03C4\u03BF\u03C5 U1 (S2, bit 2 \u03C4\u03BF\u03C5 \u03B1\u03B8\u03C1\u03BF\u03AF\u03C3\u03BC\u03B1\u03C4\u03BF\u03C2).',
    );
  });

  it('names bit 0 of a lettered group and data bits too', () => {
    const c = freshCircuit();
    const adder = chipAt(c, 'ic74283', 'M3.E20');
    const r = keep(change(c, () => addWire(c, beside(c, adder, '5'), freeRailHole(c, '+'))));
    expect(r.en).toContain('U1 pin 5 (input A0, bit 0 of A, 74HC283)');
    expect(r.en).toMatch(/U1 pin 5 \(A0, bit 0 of A\) is now fixed at 1\.$/);
    expect(r.el).toContain('\u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 5 \u03C4\u03BF\u03C5 U1 (\u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2 A0, bit 0 \u03C4\u03B7\u03C2 \u03BF\u03BC\u03AC\u03B4\u03B1\u03C2 A, 74HC283)');
    const ram = chipAt(c, 'ic62256', 'M2.D20');
    const d = keep(change(c, () => addWire(c, beside(c, ram, '15'), freeRailHole(c, '-', 2))));
    expect(d.en).toContain('U2 pin 15 (data DQ3, input and output, bit 3 of the data, 62256)');
    expect(d.el).toContain('bit 3 \u03C4\u03C9\u03BD \u03B4\u03B5\u03B4\u03BF\u03BC\u03AD\u03BD\u03C9\u03BD');
  });
});

describe('parts with leads', () => {
  it('an LED names each leg and what it touches', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7408', 'M3.E20');
    const r = keep(change(c, () => c.addPart('led', { anode: beside(c, u1, '3'), cathode: 'M3.J40' })));
    expect(r.data?.form).toBe('part');
    expect(r.en).toBe('LED 1 placed. Long leg (+) touches: U1 pin 3 (gate 1 output, 74HC08). Short leg (−) touches nothing yet.');
    expect(r.el).toBe('LED 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03BC\u03B1\u03BA\u03C1\u03CD \u03C0\u03CC\u03B4\u03B9 (+) \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 3 \u03C4\u03BF\u03C5 U1 (\u03AD\u03BE\u03BF\u03B4\u03BF\u03C2 \u03C0\u03CD\u03BB\u03B7\u03C2 1, 74HC08). \u03A4\u03BF \u03BA\u03BF\u03BD\u03C4\u03CC \u03C0\u03CC\u03B4\u03B9 (−) \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.');
  });

  it('a resistor and a switch are listed by their label and pin', () => {
    const c = freshCircuit();
    const res = c.addPart('resistor', { lead1: 'M3.A10', lead2: 'M3.A14' });
    const sw = keep(change(c, () => c.addPart('microswitch', { COM: 'M3.B14', '1': 'M3.B16', '0': 'M3.B18' })));
    expect(sw.en).toBe('Switch 1 placed. Common pin COM touches: Resistor 1. Pin 1 (connected while pressed) touches nothing yet. Pin 0 (connected while released) touches nothing yet.');
    expect(sw.el).toContain('\u039F \u03BA\u03BF\u03B9\u03BD\u03CC\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 COM \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u0391\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7 1.');
    const w = keep(change(c, () => addWire(c, 'M3.C10', 'M3.C16')));
    expect(w.en).toBe('Wire 1 placed. One end touches: Resistor 1. The other end touches: Switch 1 pin 1.');
    expect(w.el).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u0391\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7 1. \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u0394\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 1, \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1.');
    expect(res.id).toBeTruthy();
  });

  it('a relay placed gives a summary of its pins', () => {
    const c = freshCircuit();
    addWire(c, 'M3.A20', freeRailHole(c, '+'));
    const r = keep(change(c, () => addRelay(c, 'M3.E20')));
    expect(r.data?.form).toBe('chip');
    expect(r.en).toBe('Relay 1 placed. Coil pin (row E) touches: the red (+) line, +5 V.');
    expect(r.el).toBe('\u03A1\u03B5\u03BB\u03AD 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03C0\u03B7\u03BD\u03AF\u03BF\u03C5 (\u03C3\u03B5\u03B9\u03C1\u03AC E) \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V.');
  });
});

describe('the words for each kind of pin, with the right Greek article', () => {
  /** A part placed with its first pin in a strip already wired to the + line. */
  const placedOnPlus = (strip: string, place: (c: Circuit) => unknown) => {
    const c = freshCircuit();
    addWire(c, strip, freeRailHole(c, '+'));
    return keep(change(c, () => place(c)));
  };

  it('a resistor lead: "\u03BF \u03C0\u03C1\u03CE\u03C4\u03BF\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2"', () => {
    const r = placedOnPlus('M3.A10', (c) => c.addPart('resistor', { lead1: 'M3.B10', lead2: 'M3.B14' }));
    expect(r.en).toBe('Resistor 1 placed. First lead touches: the red (+) line, +5 V. Second lead touches nothing yet.');
    expect(r.el).toBe('\u0391\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u039F \u03C0\u03C1\u03CE\u03C4\u03BF\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V. \u039F \u03B4\u03B5\u03CD\u03C4\u03B5\u03C1\u03BF\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.');
  });

  it('an LED leg: "\u03C4\u03BF \u03BC\u03B1\u03BA\u03C1\u03CD \u03C0\u03CC\u03B4\u03B9"', () => {
    const r = placedOnPlus('M3.A10', (c) => c.addPart('led', { anode: 'M3.B10', cathode: 'M3.B14' }));
    expect(r.el).toBe('LED 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03BC\u03B1\u03BA\u03C1\u03CD \u03C0\u03CC\u03B4\u03B9 (+) \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V. \u03A4\u03BF \u03BA\u03BF\u03BD\u03C4\u03CC \u03C0\u03CC\u03B4\u03B9 (−) \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.');
  });

  it('a switch COM: "\u03BF \u03BA\u03BF\u03B9\u03BD\u03CC\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 COM"', () => {
    const r = placedOnPlus('M3.A10', (c) => c.addPart('microswitch', { COM: 'M3.B10', '1': 'M3.B12', '0': 'M3.B14' }));
    expect(r.el).toBe(
      '\u0394\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u039F \u03BA\u03BF\u03B9\u03BD\u03CC\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 COM \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V. \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 (\u03C3\u03C5\u03BD\u03B4\u03AD\u03B5\u03C4\u03B1\u03B9 \u03CC\u03C3\u03BF \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C0\u03B1\u03C4\u03B7\u03BC\u03AD\u03BD\u03BF\u03C2) \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1. \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 0 (\u03C3\u03C5\u03BD\u03B4\u03AD\u03B5\u03C4\u03B1\u03B9 \u03CC\u03C3\u03BF \u03B5\u03AF\u03BD\u03B1\u03B9 \u03B5\u03BB\u03B5\u03CD\u03B8\u03B5\u03C1\u03BF\u03C2) \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.',
    );
  });

  it('relay contacts: "\u03B7 \u03B5\u03C0\u03B1\u03C6\u03AE", with a closing comma after the words of the switch row; the coil pin: "\u03BF \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03C0\u03B7\u03BD\u03AF\u03BF\u03C5"', () => {
    const rest = placedOnPlus('M3.A26', (c) => addRelay(c, 'M3.E20'));
    expect(rest.en).toBe('Relay 1 placed. Rest contact, switch in row E, touches: the red (+) line, +5 V.');
    expect(rest.el).toBe('\u03A1\u03B5\u03BB\u03AD 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u0397 \u03B5\u03C0\u03B1\u03C6\u03AE \u03B7\u03C1\u03B5\u03BC\u03AF\u03B1\u03C2, \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 \u03C3\u03C4\u03B7 \u03C3\u03B5\u03B9\u03C1\u03AC E, \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V.');
    const pole = placedOnPlus('M3.J28', (c) => addRelay(c, 'M3.E20'));
    expect(pole.el).toBe('\u03A1\u03B5\u03BB\u03AD 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u0397 \u03BA\u03BF\u03B9\u03BD\u03AE \u03B5\u03C0\u03B1\u03C6\u03AE, \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 \u03C3\u03C4\u03B7 \u03C3\u03B5\u03B9\u03C1\u03AC F, \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V.');
    const coil = placedOnPlus('M3.A20', (c) => addRelay(c, 'M3.E20'));
    expect(coil.el).toBe('\u03A1\u03B5\u03BB\u03AD 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 \u03C0\u03B7\u03BD\u03AF\u03BF\u03C5 (\u03C3\u03B5\u03B9\u03C1\u03AC E) \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V.');
  });

  it('a chip pin: "\u03BF \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 14"', () => {
    const r = placedOnPlus('M3.A20', (c) => chipAt(c, 'ic7408', 'M3.E20'));
    expect(r.el).toBe('U1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 14 (\u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 +) \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V. \u03A4\u03BF U1 \u03AD\u03C7\u03B5\u03B9 \u03C4\u03CE\u03C1\u03B1 + \u03C3\u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1\u03C2 14.');
  });
});

describe('ends that touch nothing, and long lists', () => {
  it('says when one end, or neither, touches anything', () => {
    const c = freshCircuit();
    const none = keep(change(c, () => addWire(c, 'M1.A5', 'M1.A9')));
    expect(none.en).toBe('Wire 1 placed. Neither end touches anything yet.');
    expect(none.el).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u039A\u03B1\u03BD\u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.');
    const one = keep(change(c, () => addWire(c, 'M1.J30', freeRailHole(c, '+', 1))));
    expect(one.en).toBe('Wire 2 placed. One end touches: the red (+) line, +5 V. The other end touches nothing yet.');
    expect(one.el).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 2: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V. \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.');
  });

  it('lists up to four things on a net, then "and N more"', () => {
    const c = freshCircuit();
    for (let k = 0; k < 6; k++) c.addPart('resistor', { lead1: freeRailHole(c, '+'), lead2: `M3.A${10 + 2 * k}` });
    const r = keep(change(c, () => addWire(c, freeRailHole(c, '+'), 'M3.J50')));
    expect(r.data?.ends[0].on.more).toBe(3);
    expect(r.en).toBe('Wire 1 placed. One end touches: the red (+) line, +5 V; Resistor 1; Resistor 2; Resistor 3; and 3 more. The other end touches nothing yet.');
    expect(r.el).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V· \u0391\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7 1· \u0391\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7 2· \u0391\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7 3· \u03BA\u03B1\u03B9 3 \u03B1\u03BA\u03CC\u03BC\u03B7. \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.');
  });

  it('a wire whose ends were already joined another way adds no facts', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7408', 'M3.E20');
    addWire(c, beside(c, u1, '1'), freeRailHole(c, '+'));
    const r = keep(change(c, () => addWire(c, beside(c, u1, '1'), freeRailHole(c, '+'))));
    expect(r.data?.facts).toEqual([]);
    expect(r.en).toBe('Wire 2 placed. Both ends touch: the red (+) line, +5 V; U1 pin 1 (gate 1 input, 74HC08). They were already joined.');
    expect(r.el).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 2: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u039A\u03B1\u03B9 \u03C4\u03B1 \u03B4\u03CD\u03BF \u03AC\u03BA\u03C1\u03B1 \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03BF\u03CD\u03BD: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V· \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U1 (\u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2 \u03C0\u03CD\u03BB\u03B7\u03C2 1, 74HC08). \u0389\u03C4\u03B1\u03BD \u03AE\u03B4\u03B7 \u03B5\u03BD\u03C9\u03BC\u03AD\u03BD\u03B1.');
  });
});

describe('removing and moving', () => {
  it('removing a wire says what is no longer connected', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7408', 'M3.E20');
    const led = c.addPart('led', { anode: 'M3.A50', cathode: 'M3.J50' });
    const w = addWire(c, beside(c, u1, '3'), freeHoleBeside(c, led.pins.anode));
    const r = keep(change(c, () => c.removePart(w.id)));
    expect(r.data?.facts).toEqual([{ kind: 'disconnected', a: expect.objectContaining({ pin: '3' }), b: expect.objectContaining({ pin: 'anode' }) }]);
    expect(r.en).toBe('Wire 1 removed. U1 pin 3 and LED 1 long leg (+) are no longer connected.');
    expect(r.el).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03B1\u03C6\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5. \u0394\u03B5\u03BD \u03C3\u03C5\u03BD\u03B4\u03AD\u03BF\u03BD\u03C4\u03B1\u03B9 \u03C0\u03B9\u03B1: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 3 \u03C4\u03BF\u03C5 U1 \u03BA\u03B1\u03B9 LED 1, \u03BC\u03B1\u03BA\u03C1\u03CD \u03C0\u03CC\u03B4\u03B9 (+).');
  });

  it('removing a wire that joined bits names both bits', () => {
    const c = freshCircuit();
    const adder = chipAt(c, 'ic74283', 'M3.E20');
    const ram = chipAt(c, 'ic62256', 'M2.D20');
    const w = addWire(c, beside(c, adder, '4'), beside(c, ram, '10'));
    const r = keep(change(c, () => c.removePart(w.id)));
    expect(r.en).toBe('Wire 1 removed. U1 pin 4 (S0, bit 0 of the sum) and U2 pin 10 (A0, bit 0 of the address) are no longer connected.');
    expect(r.el).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03B1\u03C6\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5. \u0394\u03B5\u03BD \u03C3\u03C5\u03BD\u03B4\u03AD\u03BF\u03BD\u03C4\u03B1\u03B9 \u03C0\u03B9\u03B1: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 4 \u03C4\u03BF\u03C5 U1 (S0, bit 0 \u03C4\u03BF\u03C5 \u03B1\u03B8\u03C1\u03BF\u03AF\u03C3\u03BC\u03B1\u03C4\u03BF\u03C2) \u03BA\u03B1\u03B9 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 10 \u03C4\u03BF\u03C5 U2 (A0, bit 0 \u03C4\u03B7\u03C2 \u03B4\u03B9\u03B5\u03CD\u03B8\u03C5\u03BD\u03C3\u03B7\u03C2).');
  });

  it('removing a wire whose ends stay joined another way lists what the ends touched', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7408', 'M3.E20');
    addWire(c, beside(c, u1, '1'), freeRailHole(c, '+'));
    const extra = addWire(c, beside(c, u1, '1'), freeRailHole(c, '+'));
    const r = keep(change(c, () => c.removePart(extra.id)));
    expect(r.data?.sameNet).toBe(true);
    expect(r.en).toBe('Wire 2 removed. Both ends touched: the red (+) line, +5 V; U1 pin 1 (gate 1 input, 74HC08). They are still joined another way.');
    expect(r.el).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 2: \u03B1\u03C6\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5. \u039A\u03B1\u03B9 \u03C4\u03B1 \u03B4\u03CD\u03BF \u03AC\u03BA\u03C1\u03B1 \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03BF\u03CD\u03C3\u03B1\u03BD: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V· \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U1 (\u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2 \u03C0\u03CD\u03BB\u03B7\u03C2 1, 74HC08). \u039C\u03AD\u03BD\u03BF\u03C5\u03BD \u03B5\u03BD\u03C9\u03BC\u03AD\u03BD\u03B1 \u03BC\u03B5 \u03AC\u03BB\u03BB\u03BF\u03BD \u03C4\u03C1\u03CC\u03C0\u03BF.');
  });

  it('removing a part uses its label from before, and the others’ labels from now', () => {
    const c = freshCircuit();
    const first = c.addPart('led', { anode: 'M3.A10', cathode: 'M3.A12' });
    c.addPart('led', { anode: 'M3.A30', cathode: 'M3.A32' });
    const u1 = chipAt(c, 'ic7408', 'M3.E40');
    const second = c.addPart('led', { anode: freeHoleBeside(c, u1.pins['3']), cathode: 'M3.J60' });
    c.removePart(first.id);
    const r = keep(change(c, () => c.removePart(second.id)));
    expect(r.en).toBe('LED 2 removed. LED 2 long leg (+) and U1 pin 3 are no longer connected.');
    expect(r.el).toBe('LED 2: \u03B1\u03C6\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5. \u0394\u03B5\u03BD \u03C3\u03C5\u03BD\u03B4\u03AD\u03BF\u03BD\u03C4\u03B1\u03B9 \u03C0\u03B9\u03B1: LED 2, \u03BC\u03B1\u03BA\u03C1\u03CD \u03C0\u03CC\u03B4\u03B9 (+) \u03BA\u03B1\u03B9 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 3 \u03C4\u03BF\u03C5 U1.');
    const lone = keep(change(c, () => c.removePart(c.getParts().find((p) => p.type === 'led')?.id as string)));
    expect(lone.en).toBe('LED 1 removed. It touched nothing.');
  });

  it('moving a wire says what it now joins and what it no longer joins', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7408', 'M3.E20');
    const w = addWire(c, beside(c, u1, '1'), freeRailHole(c, '+'));
    const r = keep(change(c, () => c.movePart(w.id, { end1: beside(c, u1, '2'), end2: w.pins.end2 })));
    expect(r.data?.action).toBe('moved');
    expect(r.en).toBe(
      'Wire 1 moved. One end touches: U1 pin 2 (gate 1 input, 74HC08). The other end touches: the red (+) line, +5 V. U1 pin 2 is now fixed at 1. U1 pin 1 and the red (+) line, +5 V, are no longer connected.',
    );
    expect(r.el).toBe(
      '\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03BC\u03B5\u03C4\u03B1\u03BA\u03B9\u03BD\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U1 (\u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2 \u03C0\u03CD\u03BB\u03B7\u03C2 1, 74HC08). \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V. \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 2 \u03C4\u03BF\u03C5 U1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C4\u03CE\u03C1\u03B1 \u03C3\u03C4\u03B1\u03B8\u03B5\u03C1\u03AC \u03C3\u03C4\u03BF 1. \u0394\u03B5\u03BD \u03C3\u03C5\u03BD\u03B4\u03AD\u03BF\u03BD\u03C4\u03B1\u03B9 \u03C0\u03B9\u03B1: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U1 \u03BA\u03B1\u03B9 \u03B7 \u03BA\u03CC\u03BA\u03BA\u03B9\u03BD\u03B7 (+) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, +5 V.',
    );
  });

  it('moving a chip states only what changed', () => {
    const c = freshCircuit();
    addWire(c, 'M3.A20', freeRailHole(c, '+'));
    const u1 = chipAt(c, 'ic7404', 'M3.E20');
    const r = keep(change(c, () => {
      const p = pinsFromClicks('ic7404', ['M3.E30'], c.breadboard);
      if (p.status === 'ok') c.movePart(u1.id, p.pins);
    }));
    expect(r.en).toBe('U1 moved. None of its pins touches anything yet. U1 pin 14 and the red (+) line, +5 V, are no longer connected.');
  });
});

describe('outputs and inputs on a power line', () => {
  it('no "follows" across a + or − line: each input is already "fixed" there', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7404', 'M3.E20');
    const u2 = chipAt(c, 'ic7408', 'M3.E40');
    addWire(c, beside(c, u1, '1'), freeRailHole(c, '-')); // an input on the − line
    const r = keep(change(c, () => addWire(c, beside(c, u2, '3'), freeRailHole(c, '-')))); // an output joins it
    expect(r.data?.facts.map((f) => f.kind)).not.toContain('follows');
    expect(r.en).not.toMatch(/follows/);
    const tied = keep(change(c, () => addWire(c, beside(c, u2, '1'), freeRailHole(c, '-')))); // another input joins the line
    expect(tied.data?.facts.map((f) => f.kind)).toEqual(['fixed']);
    expect(tied.en).toMatch(/U2 pin 1 is now fixed at 0\.$/);
  });
});

describe('when there is nothing to say', () => {
  it('says nothing while a placement is unfinished (before the second end is clicked)', () => {
    const c = freshCircuit();
    const before = snapshot(c.getParts());
    const o = clickHole(c, null, 'wire', 'M3.A10');
    expect(o.kind).toBe('pending');
    expect(explainChange(c.breadboard, before, c.getParts())).toBeNull();
    const chip = clickHole(c, null, 'relay', 'M3.A10');
    expect(chip.kind).not.toBe('placed');
    expect(explainChange(c.breadboard, before, c.getParts())).toBeNull();
  });

  it('says nothing when a part goes back into the same holes or only changes shape', () => {
    const c = freshCircuit();
    const w = addWire(c, 'M3.A10', 'M3.A20');
    const before = snapshot(c.getParts());
    c.movePart(w.id, { ...w.pins }, { bends: ['M3.C15'] });
    expect(explainChange(c.breadboard, before, c.getParts())).toBeNull();
  });

  it('says nothing when the board is cleared or loaded (many parts change at once)', () => {
    const c = freshCircuit();
    addWire(c, 'M3.A10', 'M3.A20');
    addWire(c, 'M3.B30', 'M3.B40');
    const before = snapshot(c.getParts());
    c.clear();
    expect(explainChange(c.breadboard, before, c.getParts())).toBeNull();
  });
});

describe('the words', () => {
  it('follow the language switch, for comments already made', () => {
    const c = freshCircuit();
    const before = snapshot(c.getParts());
    addWire(c, 'M1.A5', freeRailHole(c, '-', 1));
    const m = commentMsg(explainChange(c.breadboard, before, c.getParts()) as Commentary);
    setLang('en');
    const en = render(m);
    setLang('el');
    expect(render(m)).not.toBe(en);
    expect(render(m)).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B7 \u03BC\u03C0\u03BB\u03B5 (−) \u03B3\u03C1\u03B1\u03BC\u03BC\u03AE, \u03B3\u03B5\u03AF\u03C9\u03C3\u03B7. \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B4\u03B5\u03BD \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC \u03B1\u03BA\u03CC\u03BC\u03B7 \u03C4\u03AF\u03C0\u03BF\u03C4\u03B1.');
  });

  it('never advise: no "should", "must", "try", "next" or "connect it", in either language', () => {
    expect(all.length).toBeGreaterThan(40);
    for (const text of all) expect(text, text).not.toMatch(ADVICE);
  });

  it('the analysis has no words: src/explain does not import src/i18n', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join(__dirname, '..', 'src', 'explain');
    const files = readdirSync(dir);
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(/from\s+['"][^'"]*i18n[^'"]*['"]/);
      expect(src, f).not.toMatch(/import\(\s*['"][^'"]*i18n/);
    }
  });
});

describe('the Connections panel state', () => {
  it('keeps the last ten comments, newest first', async () => {
    const { pushComment, COMMENT_LIMIT } = await import('../src/ui/commentary');
    let list: { id: number; msg: { key: string } }[] = [];
    for (let id = 1; id <= 12; id++) list = pushComment(list, { id, msg: { key: 'cm.title' } });
    expect(COMMENT_LIMIT).toBe(10);
    expect(list.map((e) => e.id)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  });

  it('is on by default and remembers being turned off', async () => {
    const { loadCommentary, saveCommentary, COMMENTARY_KEY } = await import('../src/ui/commentary');
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(COMMENTARY_KEY).toBe('wireup.commentary');
    expect(loadCommentary(store)).toBe(true);
    expect(loadCommentary(null)).toBe(true);
    expect(saveCommentary(store, false)).toBe(true);
    expect(loadCommentary(store)).toBe(false);
    saveCommentary(store, true);
    expect(loadCommentary(store)).toBe(true);
    const broken = { getItem: () => { throw new Error('blocked'); } };
    expect(loadCommentary(broken)).toBe(true);
  });
});
