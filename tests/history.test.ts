/** Undo and redo: every kind of board change, the 100-step limit, the redo list, Clear board and Load, and the shortcuts. */
import { afterEach, describe, expect, it } from 'vitest';
import { createTracker, describeStep, emptyHistory, HISTORY_LIMIT, record, redo, undo, type StepWhat } from '../src/circuit/history';
import { setLang, t } from '../src/i18n';
import { finishBendDrag, removeCorner } from '../src/ui/editor';
import { historyShortcut, type KeyInfo } from '../src/ui/historyKeys';
import { KEYPAD_START, keypadReducer } from '../src/board/keypad';
import { addSwitch, addWire, freshCircuit, ioBench, LED_FIXTURE, simulate } from './helpers';

afterEach(() => setLang('en'));

/** The parts as built, for comparing boards. */
const board = (c: ReturnType<typeof freshCircuit>) => c.state().parts;

/** A circuit with a tracker that notes every change, as the app does. */
function tracked() {
  const c = freshCircuit();
  const h = createTracker(c);
  return { c, h };
}

describe('each kind of change can be undone and redone', () => {
  it('placing', () => {
    const { c, h } = tracked();
    addWire(c, 'M2.A10', 'M2.A20');
    expect(h.note()).toBe(true);
    expect(h.nextUndo()).toEqual({ kind: 'placed', ref: { type: 'wire', n: 1, chip: false } });
    expect(h.undo()?.kind).toBe('placed');
    expect(c.getParts()).toEqual([]);
    expect(h.nextUndo()).toBeNull();
    expect(h.redo()?.kind).toBe('placed');
    expect(c.getParts().map((p) => p.pins)).toEqual([{ end1: 'M2.A10', end2: 'M2.A20' }]);
  });

  it('moving', () => {
    const { c, h } = tracked();
    const led = c.addPart('led', LED_FIXTURE.led);
    h.note();
    expect(c.movePart(led.id, { anode: 'M3.D14', cathode: 'R3.-17' }).ok).toBe(true);
    h.note();
    expect(h.nextUndo()?.kind).toBe('moved');
    h.undo();
    expect(c.getPart(led.id)?.pins).toEqual(LED_FIXTURE.led);
    h.redo();
    expect(c.getPart(led.id)?.pins).toEqual({ anode: 'M3.D14', cathode: 'R3.-17' });
  });

  it('removing, with the part coming back under its own id and number', () => {
    const { c, h } = tracked();
    const r = c.addPart('resistor', LED_FIXTURE.resistor);
    addWire(c, 'M2.A10', 'M2.A20');
    h.note();
    c.removePart(r.id);
    h.note();
    expect(h.nextUndo()).toEqual({ kind: 'removed', ref: { type: 'resistor', n: 1, chip: false } });
    h.undo();
    expect(c.getParts().map((p) => p.id)).toEqual([r.id, expect.stringMatching(/^wire-/)]);
    h.redo();
    expect(c.getPart(r.id)).toBeUndefined();
  });

  it('bending, moving a corner, removing a corner and straightening a wire', () => {
    const { c, h } = tracked();
    const w = addWire(c, 'M2.A10', 'M2.A20');
    h.note();
    const added = finishBendDrag(c, { partId: w.id, index: 0, inserted: true, at: { x: 0, y: 0 } }, 'M2.C15');
    expect(added.changed).toBe(true);
    h.note();
    finishBendDrag(c, { partId: w.id, index: 0, inserted: false, at: { x: 0, y: 0 } }, 'M2.C16');
    h.note();
    removeCorner(c, w.id, 0);
    h.note();
    c.setProp(w.id, 'bends', ['M2.D12']);
    h.note();
    c.setProp(w.id, 'bends', []); // straighten
    h.note();
    expect(h.nextUndo()?.kind).toBe('reshaped');
    const shapes: unknown[] = [];
    for (let i = 0; i < 5; i++) {
      expect(h.undo()?.kind).toBe('reshaped');
      shapes.push(c.getPart(w.id)?.props.bends);
    }
    expect(shapes).toEqual([['M2.D12'], [], ['M2.C16'], ['M2.C15'], undefined]); // a new wire has no corners yet
    for (let i = 0; i < 5; i++) h.redo();
    expect(c.getPart(w.id)?.props.bends).toEqual([]);
    expect(h.nextRedo()).toBeNull();
  });

  it('Clear board, so an accidental clear can be undone', () => {
    const { c, h } = tracked();
    c.addPart('resistor', LED_FIXTURE.resistor);
    c.addPart('led', LED_FIXTURE.led);
    h.note();
    h.note();
    const built = board(c);
    c.clear();
    h.note({ kind: 'cleared' });
    expect(h.nextUndo()).toEqual({ kind: 'cleared' });
    expect(h.undo()).toEqual({ kind: 'cleared' });
    expect(board(c)).toEqual(built);
    h.redo();
    expect(c.getParts()).toEqual([]);
  });

  it('loading a saved circuit, so an accidental load can be undone', () => {
    const { c, h } = tracked();
    addWire(c, 'M2.A10', 'M2.A20');
    h.note();
    const built = board(c);
    c.load([{ type: 'resistor', pins: LED_FIXTURE.resistor }]);
    h.note({ kind: 'loaded', name: 'Test 1' });
    expect(h.undo()).toEqual({ kind: 'loaded', name: 'Test 1' });
    expect(board(c)).toEqual(built);
    h.redo();
    expect(c.getParts().map((p) => p.type)).toEqual(['resistor']);
  });
});

describe('the history', () => {
  it('keeps the last 100 steps', () => {
    expect(HISTORY_LIMIT).toBe(100);
    const { c, h } = tracked();
    for (let i = 1; i <= 105; i++) {
      // Odd steps place a wire, even steps remove it again.
      if (i % 2) addWire(c, 'M2.A10', 'M2.A20');
      else c.removePart(c.getParts()[0].id);
      h.note();
    }
    let n = 0;
    while (h.undo()) n += 1;
    expect(n).toBe(100);
    expect(c.getParts().length).toBe(1); // the first five steps cannot be undone: the wire of step 5 stays
  });

  it('a new change after an undo clears what could be redone', () => {
    const { c, h } = tracked();
    addWire(c, 'M2.A10', 'M2.A20');
    h.note();
    h.undo();
    expect(h.nextRedo()?.kind).toBe('placed');
    c.addPart('resistor', LED_FIXTURE.resistor);
    h.note();
    expect(h.nextRedo()).toBeNull();
    expect(h.redo()).toBeNull();
  });

  it('as plain lists: record, undo and redo', () => {
    const s = (n: number) => ({ parts: [], counter: n });
    const step = (n: number) => ({ what: { kind: 'changed' } as StepWhat, before: s(n), after: s(n + 1) });
    let h = record(record(emptyHistory(), step(0)), step(1));
    const u = undo(h)!;
    expect(u.step.before.counter).toBe(1);
    h = u.history;
    expect(redo(h)!.step.after.counter).toBe(2);
    expect(record(h, step(5)).future).toEqual([]);
    expect(record(emptyHistory(), step(0), 1).past.length).toBe(1);
  });

  it('names a change by the one part it touched', () => {
    const c = freshCircuit();
    const before = c.state();
    addWire(c, 'M2.A10', 'M2.A20');
    addWire(c, 'M2.A11', 'M2.A21');
    expect(describeStep(before, c.state())).toEqual({ kind: 'changed' });
  });

  it('never reuses an id: a part placed after an undo is new', () => {
    const { c, h } = tracked();
    const first = addWire(c, 'M2.A10', 'M2.A20');
    h.note();
    h.undo();
    const second = addWire(c, 'M2.A10', 'M2.A20');
    expect(second.id).not.toBe(first.id);
  });
});

describe('what is not a board change', () => {
  it('the power, pressing and holding switches, and the keypad add no step', () => {
    const { c: circuit, io } = ioBench();
    const h = createTracker(circuit);
    const sw = addSwitch(circuit, 'M4.B5', 'M4.B7', 'M4.B9');
    h.note();
    simulate(circuit, true);
    simulate(circuit, false);
    circuit.setProp(sw.id, 'pressed', true);
    expect(h.note()).toBe(false);
    circuit.setProp(sw.id, 'held', true);
    expect(h.note()).toBe(false);
    let kp = keypadReducer(KEYPAD_START, { type: 'enter' });
    kp = keypadReducer(kp, { type: 'key', key: '7' });
    kp = keypadReducer(kp, { type: 'enter' });
    expect(kp.sent).not.toBe(KEYPAD_START.sent);
    expect(h.note()).toBe(false);
    expect(io.signals.length).toBeGreaterThan(0);
    expect(h.nextUndo()?.kind).toBe('placed');
  });

  it('undo leaves a held switch held, and power and switch states alone', () => {
    const { c, h } = tracked();
    const sw = addSwitch(c, 'M4.B5', 'M4.B7', 'M4.B9');
    h.note();
    addWire(c, 'M2.A10', 'M2.A20');
    h.note();
    c.setProp(sw.id, 'held', true);
    c.setProp(sw.id, 'pressed', true);
    h.undo();
    expect(c.getPart(sw.id)?.props).toMatchObject({ held: true, pressed: true });
    h.undo();
    h.redo();
    expect(c.getPart(sw.id)?.props.pressed).toBeFalsy();
  });
});

describe('the words', () => {
  const wire3: StepWhat = { kind: 'placed', ref: { type: 'wire', n: 3, chip: false } };
  it('in English', () => {
    expect(t('hist.undoWhat', { what: wire3 })).toBe('Undo: Wire 3 placed (Ctrl+Z)');
    expect(t('hist.undone', { what: wire3 })).toBe('Undone: Wire 3 placed.');
    expect(t('hist.redone', { what: { kind: 'cleared' } })).toBe('Redone: board cleared.');
    expect(t('hist.redoWhat', { what: { kind: 'loaded', name: 'Test 1' } })).toBe('Redo: “Test 1” loaded (Ctrl+Y)');
  });
  it('in Greek, with no article before the name', () => {
    setLang('el');
    expect(t('hist.undone', { what: wire3 })).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03C4\u03BF\u03C0\u03BF\u03B8\u03AD\u03C4\u03B7\u03C3\u03B7 \u03BA\u03B1\u03BB\u03C9\u03B4\u03AF\u03BF\u03C5 3.');
    expect(t('hist.undoWhat', { what: wire3 })).toBe('\u0391\u03BD\u03B1\u03AF\u03C1\u03B5\u03C3\u03B7: \u03C4\u03BF\u03C0\u03BF\u03B8\u03AD\u03C4\u03B7\u03C3\u03B7 \u03BA\u03B1\u03BB\u03C9\u03B4\u03AF\u03BF\u03C5 3 (Ctrl+Z)');
    expect(t('hist.redone', { what: { kind: 'cleared' } })).toBe('\u0395\u03C0\u03B1\u03BD\u03B1\u03BB\u03AE\u03C6\u03B8\u03B7\u03BA\u03B5: \u03AC\u03B4\u03B5\u03B9\u03B1\u03C3\u03BC\u03B1 \u03C4\u03BF\u03C5 breadboard.');
    expect(t('hist.redoWhat', { what: { kind: 'loaded', name: 'Test 1' } })).toBe('\u0395\u03C0\u03B1\u03BD\u03AC\u03BB\u03B7\u03C8\u03B7: \u03C6\u03CC\u03C1\u03C4\u03C9\u03C3\u03B7 «Test 1» (Ctrl+Y)');
    expect(t('hist.undo')).toBe('\u0391\u03BD\u03B1\u03AF\u03C1\u03B5\u03C3\u03B7');
    expect(t('hist.redo')).toBe('\u0395\u03C0\u03B1\u03BD\u03AC\u03BB\u03B7\u03C8\u03B7');
  });
});

describe('Greek step names: the action first, then the part in the genitive', () => {
  const ref = (type: string, n: number, chip = false) => ({ type, n, chip }) as never;
  it('every part, every kind of step', () => {
    setLang('el');
    const step = (kind: string, r: never) => t('hist.undone', { what: { kind, ref: r } as StepWhat });
    expect(step('placed', ref('wire', 6))).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03C4\u03BF\u03C0\u03BF\u03B8\u03AD\u03C4\u03B7\u03C3\u03B7 \u03BA\u03B1\u03BB\u03C9\u03B4\u03AF\u03BF\u03C5 6.');
    expect(step('moved', ref('resistor', 2))).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03BC\u03B5\u03C4\u03B1\u03BA\u03AF\u03BD\u03B7\u03C3\u03B7 \u03B1\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7\u03C2 2.');
    expect(step('removed', ref('microswitch', 1))).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03B1\u03C6\u03B1\u03AF\u03C1\u03B5\u03C3\u03B7 \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7 1.');
    expect(step('reshaped', ref('wire', 3))).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03B1\u03BB\u03BB\u03B1\u03B3\u03AE \u03C3\u03C7\u03AE\u03BC\u03B1\u03C4\u03BF\u03C2 \u03BA\u03B1\u03BB\u03C9\u03B4\u03AF\u03BF\u03C5 3.');
    expect(step('placed', ref('led', 4))).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03C4\u03BF\u03C0\u03BF\u03B8\u03AD\u03C4\u03B7\u03C3\u03B7 LED 4.');
    expect(step('moved', ref('relay', 1))).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03BC\u03B5\u03C4\u03B1\u03BA\u03AF\u03BD\u03B7\u03C3\u03B7 \u03C1\u03B5\u03BB\u03AD 1.');
    expect(step('removed', ref('ic7408', 2, true))).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03B1\u03C6\u03B1\u03AF\u03C1\u03B5\u03C3\u03B7 \u03BF\u03BB\u03BF\u03BA\u03BB\u03B7\u03C1\u03C9\u03BC\u03AD\u03BD\u03BF\u03C5 U2.');
    expect(step('placed', ref('ic74573', 1, true))).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03C4\u03BF\u03C0\u03BF\u03B8\u03AD\u03C4\u03B7\u03C3\u03B7 \u03BF\u03BB\u03BF\u03BA\u03BB\u03B7\u03C1\u03C9\u03BC\u03AD\u03BD\u03BF\u03C5 U1.');
    expect(step('moved', ref('ic62256', 3, true))).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03BC\u03B5\u03C4\u03B1\u03BA\u03AF\u03BD\u03B7\u03C3\u03B7 \u03BF\u03BB\u03BF\u03BA\u03BB\u03B7\u03C1\u03C9\u03BC\u03AD\u03BD\u03BF\u03C5 U3.');
    expect(t('hist.undone', { what: { kind: 'changed' } })).toBe('\u0391\u03BD\u03B1\u03B9\u03C1\u03AD\u03B8\u03B7\u03BA\u03B5: \u03B1\u03BB\u03BB\u03B1\u03B3\u03AE \u03C3\u03C4\u03BF breadboard.');
  });
});

describe('the keyboard shortcuts', () => {
  const key = (k: Partial<KeyInfo>): KeyInfo => ({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: false, ...k });
  it('Ctrl+Z undoes; Ctrl+Y and Ctrl+Shift+Z redo; Cmd works on a Mac', () => {
    expect(historyShortcut(key({}))).toBe('undo');
    expect(historyShortcut(key({ key: 'y' }))).toBe('redo');
    expect(historyShortcut(key({ key: 'Z', shiftKey: true }))).toBe('redo');
    expect(historyShortcut(key({ ctrlKey: false, metaKey: true }))).toBe('undo');
  });
  it('with a Greek keyboard layout too', () => {
    expect(historyShortcut(key({ key: '\u03B6', code: 'KeyZ' }))).toBe('undo');
  });
  it('not without Ctrl, not with Alt, and never while typing in a field', () => {
    expect(historyShortcut(key({ ctrlKey: false }))).toBeNull();
    expect(historyShortcut(key({ altKey: true }))).toBeNull();
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) expect(historyShortcut(key({ target: { tagName } })), tagName).toBeNull();
    expect(historyShortcut(key({ target: { tagName: 'DIV', isContentEditable: true } }))).toBeNull();
    expect(historyShortcut(key({ target: { tagName: 'BUTTON' } }))).toBe('undo');
  });
});
