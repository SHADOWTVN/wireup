/** The I/O board's two cable setups: connectors, comments, warnings, hover text, saves and undo. */
import { afterEach, describe, expect, it } from 'vitest';
import { keypadSendingAfterSwitch } from '../src/board/keypad';
import { CONNECTOR_TABLE, connectedSwitches, setupConnects, setupContents, setupHoles, type IoBoard, type IoSetup } from '../src/board/ioboard';
import type { Circuit } from '../src/circuit/circuit';
import { createTracker } from '../src/circuit/history';
import { createWorkbench } from '../src/circuit/workbench';
import { pinsFromClicks, PlacementError, type ComponentType } from '../src/components/catalog';
import { explainChange, snapshot } from '../src/explain/commentary';
import { findings, type WarningCode } from '../src/explain/warnings';
import { commentMsg, placementMsg, render, setLang, t } from '../src/i18n';
import { simulateBench } from '../src/sim/bench';
import { makeSave, parseSave } from '../src/storage/format';
import { describeHole } from '../src/ui/describe';
import { addWire, freeRailHole, freshCircuit, ioBench } from './helpers';

afterEach(() => setLang('en'));

const chipAt = (c: Circuit, type: ComponentType, at: string) => {
  const r = pinsFromClicks(type, [at], c.breadboard);
  if (r.status !== 'ok') throw new Error(`cannot place ${type} at ${at}`);
  return c.addPart(type, r.pins);
};
const comment = (c: Circuit, io: IoBoard, act: () => unknown) => {
  const before = snapshot(c.getParts());
  act();
  const m = commentMsg(explainChange(c.breadboard, before, c.getParts(), io) ?? (() => { throw new Error('no comment'); })());
  return { en: render(m, 'en'), el: render(m, 'el') };
};
const list = (c: Circuit, io: IoBoard, powerOn: boolean) => findings(c.breadboard, c.getParts(), simulateBench(c, { powerOn, io }), powerOn, io);
const of = (c: Circuit, io: IoBoard, code: WarningCode, powerOn: boolean) => list(c, io, powerOn).filter((f) => f.warning.code === code);
const text = (f: { warning: { code: string } }, lang: 'en' | 'el') => render({ key: `warning.${f.warning.code}`, params: f.warning }, lang);

/** With 3 cables, in row C of module 1 (rows A-B hold the connector): keypad bit k in column 18 - k, hex display bit k in column 62 - k, switch A in column 27. */
const KP = (bit: number) => `M1.C${18 - bit}`;
const HEX = (bit: number) => `M1.C${62 - bit}`;
const SWITCH_A3 = 'M1.C27';

describe('the connector table', () => {
  it('2 cables: switches at 3-19 and LEDs with the 7-segment display at 45-61, rows A-B', () => {
    const io = ioBench('two-cables').io;
    expect(io.connectors.map((c) => [c.id, c.firstCol, c.firstCol + c.labels.length - 1, c.rows.join('')])).toEqual([
      ['switches', 3, 19, 'AB'],
      ['leds', 45, 61, 'AB'],
    ]);
  });

  it('3 cables: keypad K15-K0 at 3-18, middle (M to D with complements, LEDs 0-7) at 23-42, hex display L15-L0 at 47-62', () => {
    const io = ioBench('three-cables').io;
    expect(io.connectors.map((c) => [c.id, c.firstCol, c.firstCol + c.labels.length - 1])).toEqual([
      ['keypad', 3, 18],
      ['middle', 23, 42],
      ['hex', 47, 62],
    ]);
    const mid = CONNECTOR_TABLE['three-cables'][1].list;
    expect(mid).toEqual(['M', "M'", 'N', "N'", 'A', "A'", 'B', "B'", 'C', "C'", 'D', "D'", '0', '1', '2', '3', '4', '5', '6', '7']);
    expect(io.signals.find((s) => s.name === 'K15')?.col).toBe(3);
    expect(io.signals.find((s) => s.name === 'L0')?.col).toBe(62);
  });

  it('with 3 cables, Q, E and the 7-segment display are not connected; with 2, the keypad and hex display are not', () => {
    expect(connectedSwitches('three-cables')).toEqual(['M', 'N', 'A', 'B', 'C', 'D']);
    expect(connectedSwitches('two-cables')).toHaveLength(8);
    expect(setupConnects('three-cables')).toEqual({ segments: false, keypad: true, hexDisplay: true, hexCircuit: true, computerBoard: false });
    expect(setupConnects('two-cables')).toEqual({ segments: true, keypad: false, hexDisplay: false, hexCircuit: false, computerBoard: false });
    const names = ioBench('three-cables').io.signals.map((s) => s.name);
    for (const gone of ['Q', "Q'", 'E', "E'", 'a', 'DP']) expect(names).not.toContain(gone);
  });

  it('rows I-J of the top module are ordinary holes in both setups', () => {
    for (const setup of ['two-cables', 'three-cables'] as IoSetup[]) {
      const { c } = ioBench(setup);
      expect(c.occupantOf('M1.I5')).toBeNull();
      expect(() => addWire(c, 'M1.I5', 'M1.J50')).not.toThrow();
    }
  });
});

describe('the setups’ names and hover texts', () => {
  it('count what each setup brings from the connector table', () => {
    expect(setupContents('two-cables')).toEqual({ computerBoard: false, cables: 2, switches: 8, leds: 8, segmentDisplay: true, keypad: false, hexDisplay: false });
    expect(setupContents('three-cables')).toEqual({ computerBoard: false, cables: 3, switches: 6, leds: 8, segmentDisplay: false, keypad: true, hexDisplay: true });
    expect(setupContents('computer-board')).toEqual({ computerBoard: true, cables: 3, switches: 6, leds: 8, segmentDisplay: false, keypad: true, hexDisplay: false });
  });

  it('are named by what they are for, with the cable count and contents on hover, in both languages', () => {
    const text = (key: string, setup: IoSetup, lang: 'en' | 'el') => render({ key, params: { setup } } as never, lang);
    expect(text('io.setupName', 'two-cables', 'en')).toBe('Switches + LEDs');
    expect(text('io.setupName', 'three-cables', 'en')).toBe('Keypad + hex display');
    expect(text('io.setupTitle', 'two-cables', 'en')).toBe('2 ribbon cables: 8 switches, 8 LEDs and the 7-segment display');
    expect(text('io.setupTitle', 'three-cables', 'en')).toBe('3 ribbon cables: keypad, 6 switches, 8 LEDs and the hex display');
    expect(text('io.setupName', 'two-cables', 'el')).toBe('\u0394\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B5\u03C2 + LED');
    expect(text('io.setupName', 'three-cables', 'el')).toBe('\u03A0\u03BB\u03B7\u03BA\u03C4\u03C1\u03BF\u03BB\u03CC\u03B3\u03B9\u03BF + \u03B4\u03B5\u03BA\u03B1\u03B5\u03BE\u03B1\u03B4\u03B9\u03BA\u03AE \u03BF\u03B8\u03CC\u03BD\u03B7');
    expect(text('io.setupTitle', 'two-cables', 'el')).toBe('2 \u03BA\u03B1\u03BB\u03C9\u03B4\u03B9\u03BF\u03C4\u03B1\u03B9\u03BD\u03AF\u03B5\u03C2: 8 \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B5\u03C2, 8 LED \u03BA\u03B1\u03B9 \u03BF\u03B8\u03CC\u03BD\u03B7 7 \u03C4\u03BC\u03B7\u03BC\u03AC\u03C4\u03C9\u03BD');
    expect(text('io.setupTitle', 'three-cables', 'el')).toBe('3 \u03BA\u03B1\u03BB\u03C9\u03B4\u03B9\u03BF\u03C4\u03B1\u03B9\u03BD\u03AF\u03B5\u03C2: \u03C0\u03BB\u03B7\u03BA\u03C4\u03C1\u03BF\u03BB\u03CC\u03B3\u03B9\u03BF, 6 \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B5\u03C2, 8 LED \u03BA\u03B1\u03B9 \u03B4\u03B5\u03BA\u03B1\u03B5\u03BE\u03B1\u03B4\u03B9\u03BA\u03AE \u03BF\u03B8\u03CC\u03BD\u03B7');
  });

  it('the status message after a switch, and a refused switch, use the new names', () => {
    expect(t('io.setupChanged', { setup: 'three-cables' })).toBe('Setup: Keypad + hex display (3 ribbon cables: keypad, 6 switches, 8 LEDs and the hex display). Every wire and part stays where it is.');
    expect(t('io.setupBlocked', { setup: 'three-cables', holes: ['M1.A30'], more: 0 })).toMatch(/^The connectors for “Keypad \+ hex display” need holes/);
    expect(render({ key: 'io.setupChanged', params: { setup: 'two-cables' } } as never, 'el')).toMatch(/^\u03A3\u03C5\u03BD\u03B4\u03B5\u03C3\u03BC\u03BF\u03BB\u03BF\u03B3\u03AF\u03B1: \u0394\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B5\u03C2 \+ LED \(2 \u03BA\u03B1\u03BB\u03C9\u03B4\u03B9\u03BF\u03C4\u03B1\u03B9\u03BD\u03AF\u03B5\u03C2:/);
  });

  it('switching to the keypad setup says what the keypad already sends, and only then', () => {
    // Into the keypad setup, sending something: its number, as four hex digits.
    expect(keypadSendingAfterSwitch('three-cables', 0x4200)).toBe('4200');
    expect(keypadSendingAfterSwitch('three-cables', 0x2a)).toBe('002A');
    // Sending 0000, or switching away from the keypad: nothing to add.
    expect(keypadSendingAfterSwitch('three-cables', 0)).toBeNull();
    expect(keypadSendingAfterSwitch('two-cables', 0x4200)).toBeNull();
    expect(t('io.setupChanged', { setup: 'three-cables', keypad: '4200' })).toBe(
      'Setup: Keypad + hex display (3 ribbon cables: keypad, 6 switches, 8 LEDs and the hex display). Every wire and part stays where it is. The keypad is already sending 4200.',
    );
    expect(t('io.setupChanged', { setup: 'three-cables', keypad: null })).toBe(t('io.setupChanged', { setup: 'three-cables' }));
    const el = render({ key: 'io.setupChanged', params: { setup: 'three-cables', keypad: '4200' } } as never, 'el');
    expect(el).toMatch(/ \u03A4\u03BF \u03C0\u03BB\u03B7\u03BA\u03C4\u03C1\u03BF\u03BB\u03CC\u03B3\u03B9\u03BF \u03C3\u03C4\u03AD\u03BB\u03BD\u03B5\u03B9 \u03AE\u03B4\u03B7 4200\.$/);
    expect(render({ key: 'io.setupChanged', params: { setup: 'two-cables', keypad: null } } as never, 'el')).not.toMatch(/4200|\u03AE\u03B4\u03B7/);
  });

  it('the stored values do not change: saves still say two-cables or three-cables', () => {
    expect(makeSave(freshCircuit(), 'S', new Date('2026-11-01T10:00:00Z'), 'three-cables').setup).toBe('three-cables');
  });
});

describe('connection comments (3 cables)', () => {
  it('a chip input on a keypad bit follows it, the bit named', () => {
    const { c, io } = ioBench('three-cables');
    chipAt(c, 'ic7408', 'M3.E20');
    const r = comment(c, io, () => addWire(c, KP(3), 'M3.J20'));
    expect(r.en).toBe('Wire 1 placed. One end touches: keypad pin K3 (bit 3). The other end touches: U1 pin 1 (gate 1 input, 74HC08). U1 pin 1 now follows keypad pin K3 (bit 3).');
    expect(r.el).toBe(
      '\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1: \u03C4\u03BF\u03C0\u03BF\u03B8\u03B5\u03C4\u03AE\u03B8\u03B7\u03BA\u03B5. \u03A4\u03BF \u03AD\u03BD\u03B1 \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 K3 \u03C4\u03BF\u03C5 \u03C0\u03BB\u03B7\u03BA\u03C4\u03C1\u03BF\u03BB\u03BF\u03B3\u03AF\u03BF\u03C5 (bit 3). \u03A4\u03BF \u03AC\u03BB\u03BB\u03BF \u03AC\u03BA\u03C1\u03BF \u03B1\u03BA\u03BF\u03C5\u03BC\u03C0\u03AC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U1 (\u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2 \u03C0\u03CD\u03BB\u03B7\u03C2 1, 74HC08). \u039F \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 \u03C4\u03BF\u03C5 U1 \u03C0\u03B1\u03AF\u03C1\u03BD\u03B5\u03B9 \u03C4\u03CE\u03C1\u03B1 \u03C4\u03B7 \u03BB\u03BF\u03B3\u03B9\u03BA\u03AE \u03C4\u03BF\u03C5 \u03C3\u03C4\u03AC\u03B8\u03BC\u03B7 \u03B1\u03C0\u03CC: \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 K3 \u03C4\u03BF\u03C5 \u03C0\u03BB\u03B7\u03BA\u03C4\u03C1\u03BF\u03BB\u03BF\u03B3\u03AF\u03BF\u03C5 (bit 3).',
    );
  });

  it('a chip output on a hex display bit drives it', () => {
    const { c, io } = ioBench('three-cables');
    chipAt(c, 'ic7404', 'M3.E20');
    const r = comment(c, io, () => addWire(c, 'M3.J21', HEX(15)));
    expect(r.en).toBe('Wire 1 placed. One end touches: U1 pin 2 (inverter 1 output, 74HC04). The other end touches: hex display bit L15. U1 pin 2 now drives hex display bit L15.');
    expect(r.el).toContain('bit L15 \u03C4\u03B7\u03C2 \u03B4\u03B5\u03BA\u03B1\u03B5\u03BE\u03B1\u03B4\u03B9\u03BA\u03AE\u03C2 \u03BF\u03B8\u03CC\u03BD\u03B7\u03C2');
  });
});

describe('warnings (3 cables)', () => {
  it('a keypad output on a power line: power off and on', () => {
    const { c, io } = ioBench('three-cables');
    addWire(c, KP(0), freeRailHole(c, '+', 1));
    const [off] = of(c, io, 'output-to-rail', false);
    expect(text(off, 'en')).toBe(
      'With the power off: when you switch it on, keypad pin K0 (bit 0) will be an output joined straight to the red (+) line. Whenever it drives 0, a large current will flow through it, and a real output can be destroyed.',
    );
    const [on] = of(c, io, 'output-to-rail', true);
    expect(text(on, 'en')).toMatch(/^Keypad pin K0 \(bit 0\) is an output joined straight to the red \(\+\) line\./);
  });

  it('a keypad output joined to a switch on the middle connector', () => {
    const { c, io } = ioBench('three-cables');
    addWire(c, KP(5), SWITCH_A3);
    const [f] = of(c, io, 'io-switches-joined', false);
    expect(text(f, 'en')).toBe('With the power off: when you switch it on, keypad pin K5 (bit 5) and I/O board switch A will be joined together. Whenever the two differ, the I/O board’s outputs will drive against each other.');
  });

  it('a hex display input with nothing on it is never floating: it reads 0', () => {
    const { c, io } = ioBench('three-cables');
    chipAt(c, 'ic7408', 'M3.E20');
    addWire(c, 'M3.J20', HEX(0));
    expect(of(c, io, 'input-floating', false).some((f) => text(f, 'en').includes('U1 pin 1'))).toBe(false);
    expect(simulateBench(c, { powerOn: true, io }).io?.hex['0']).toBe('off');
  });
});

describe('hover text', () => {
  it('names the keypad bit and the hex display bit, in both languages', () => {
    const { c, io } = ioBench('three-cables');
    const r = simulateBench(c, { powerOn: false, io });
    setLang('en');
    expect(describeHole(KP(15), c.breadboard, c, r, io)).toContain('This group carries keypad bit 15 (bit 15 is the most significant)');
    expect(describeHole(HEX(15), c.breadboard, c, r, io)).toContain('This group goes to bit 15 of the I/O board’s hex display (bit 15 is the most significant). With nothing on it, it reads 0.');
    expect(describeHole('M1.A47', c.breadboard, c, r, io)).toContain('a pin of the hex display connector (L15, bit 15)');
    setLang('el');
    expect(describeHole(HEX(0), c.breadboard, c, r, io)).toContain('\u0391\u03C5\u03C4\u03AE \u03B7 \u03BF\u03BC\u03AC\u03B4\u03B1 \u03C0\u03B7\u03B3\u03B1\u03AF\u03BD\u03B5\u03B9 \u03C3\u03C4\u03BF bit 0 \u03C4\u03B7\u03C2 \u03B4\u03B5\u03BA\u03B1\u03B5\u03BE\u03B1\u03B4\u03B9\u03BA\u03AE\u03C2 \u03BF\u03B8\u03CC\u03BD\u03B7\u03C2 \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395');
    expect(describeHole('M1.A27', c.breadboard, c, r, io)).toContain('\u03BC\u03B5\u03C3\u03B1\u03AF\u03BF\u03C5 \u03C3\u03C5\u03BD\u03B4\u03AD\u03C3\u03BC\u03BF\u03C5 \u03C4\u03B7\u03C2 \u03C0\u03BB\u03B1\u03BA\u03AD\u03C4\u03B1\u03C2 \u0395/\u0395 (\u03C3\u03AE\u03BC\u03B1 A)');
  });
});

describe('switching the setup', () => {
  it('the holes each setup takes, and the parts that would be in the way', () => {
    expect(setupHoles('three-cables')).toContain('M1.A30');
    expect(setupHoles('two-cables')).not.toContain('M1.A30');
    const { c } = ioBench('two-cables');
    addWire(c, 'M1.A30', 'M1.J30'); // free with 2 cables, the middle connector's with 3
    expect(setupHoles('three-cables').filter((h) => c.occupantOf(h)?.kind === 'part')).toEqual(['M1.A30']);
  });

  it('keeps every part, is one undo step, and undo puts the connectors back', () => {
    const bench = createWorkbench(freshCircuit(), 'two-cables');
    const c = bench.circuit;
    const h = createTracker(bench);
    addWire(c, 'M1.C10', 'M3.A10'); // on switch A's column with 2 cables
    h.note();
    expect(bench.switchSetup('three-cables')).toEqual({ ok: true });
    expect(h.note({ kind: 'setup', setup: 'three-cables' })).toBe(true);
    expect(c.getParts()).toHaveLength(1);
    expect(c.occupantOf('M1.A30')?.kind).toBe('fixed');
    expect(t('hist.undoWhat', { what: h.nextUndo()! })).toBe('Undo: setup changed to “Keypad + hex display” (Ctrl+Z)');
    expect(render({ key: 'hist.undone', params: { what: h.nextUndo()! } } as never, 'el')).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03B1\u03BB\u03BB\u03B1\u03B3\u03AE \u03C3\u03C5\u03BD\u03B4\u03B5\u03C3\u03BC\u03BF\u03BB\u03BF\u03B3\u03AF\u03B1\u03C2 \u03C3\u03B5 «\u03A0\u03BB\u03B7\u03BA\u03C4\u03C1\u03BF\u03BB\u03CC\u03B3\u03B9\u03BF + \u03B4\u03B5\u03BA\u03B1\u03B5\u03BE\u03B1\u03B4\u03B9\u03BA\u03AE \u03BF\u03B8\u03CC\u03BD\u03B7».');
    h.undo();
    expect(bench.io.setup).toBe('two-cables');
    expect(c.occupantOf('M1.A30')).toBeNull();
    expect(c.getParts()).toHaveLength(1);
    h.redo();
    expect(bench.io.setup).toBe('three-cables');
  });
});

describe('saves', () => {
  it('keep the setup; a save without one loads as 2 cables', () => {
    const { c } = ioBench('three-cables');
    addWire(c, KP(0), 'M3.A10');
    const save = makeSave(c, 'Keys', new Date('2026-11-01T10:00:00Z'), 'three-cables');
    expect(save.setup).toBe('three-cables');
    const back = parseSave(JSON.parse(JSON.stringify(save)), c.breadboard);
    expect(back.ok && back.value.setup).toBe('three-cables');
    const old: Record<string, unknown> = { ...makeSave(freshCircuit(), 'Old', new Date('2026-11-01T10:00:00Z')) };
    delete old.setup;
    const r = parseSave(old, c.breadboard);
    expect(r.ok && r.value.setup).toBe('two-cables');
  });

  it('a save with parts on the 3-cable keypad column is checked against its own setup', () => {
    const { c } = ioBench('two-cables');
    addWire(c, 'M1.C30', 'M3.A30'); // fine with either setup: row C stays free
    addWire(c, 'M1.A30', 'M3.A31'); // fine with 2 cables, the middle connector's hole with 3
    const two = parseSave(makeSave(c, 'Two', new Date(), 'two-cables'), c.breadboard);
    expect(two.ok).toBe(true);
    const three = parseSave(makeSave(c, 'Three', new Date(), 'three-cables'), c.breadboard);
    expect(three.ok).toBe(false);
    if (!three.ok) expect(three.error.code).toBe('cannot-place');
  });

  it('an unknown setup is refused, in both languages', () => {
    const r = parseSave({ ...makeSave(freshCircuit(), 'X'), setup: 'four-cables' }, freshCircuit().breadboard);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(render({ key: `storage.${r.error.code}`, params: r.error } as never, 'en')).toBe('“X” is for an I/O board setup this version does not know (four-cables).');
      expect(render({ key: `storage.${r.error.code}`, params: r.error } as never, 'el')).toContain('\u03C3\u03C5\u03BD\u03B4\u03B5\u03C3\u03BC\u03BF\u03BB\u03BF\u03B3\u03AF\u03B1');
    }
  });

  it('parts in a connector’s holes are refused with a message that names the connector', () => {
    const { c } = ioBench('three-cables');
    let problem: unknown = null;
    try {
      c.load([{ type: 'wire', pins: { end1: 'M1.A5', end2: 'M3.A5' } }]);
    } catch (e) {
      problem = (e as PlacementError).problem;
    }
    expect(problem).not.toBeNull();
    expect(render(placementMsg(problem as PlacementError['problem']), 'en')).toMatch(/M1\.A5.*keypad connector \(K13, bit 13\)/);
  });
});
