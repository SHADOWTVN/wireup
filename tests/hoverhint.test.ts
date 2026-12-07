/** The "Double-click for info" hover hint: offered on the parts that have a card and on the hex display, in both languages. */
import { afterEach, describe, expect, it } from 'vitest';
import { catalog, getType, type ComponentType } from '../src/components/catalog';
import { setLang, t } from '../src/i18n';
import { HINT_DELAY_MS, hintOffered, hintPlacement, rowLabel, withEnterHint } from '../src/ui/hoverHint';
import { freshCircuit, poweredChip } from './helpers';

afterEach(() => setLang('en'));

const IDLE = { midPlacement: false, dragging: false, cardOpen: false };
const TYPES = Object.keys(catalog) as ComponentType[];
const CHIPS = TYPES.filter((type) => getType(type).chip);
/** The simple parts with a card, besides the relay, and the one part without. */
const SIMPLE: ComponentType[] = ['resistor', 'led', 'microswitch'];
const OTHERS: ComponentType[] = ['wire'];

describe('when the hint is offered', () => {
  it('on every chip, on the relay, on the LED, switch and resistor, and on the hex display', () => {
    expect(CHIPS.length).toBe(11);
    for (const type of CHIPS) expect(hintOffered({ kind: 'part', type }, IDLE), type).toBe(true);
    expect(hintOffered({ kind: 'part', type: 'relay' }, IDLE)).toBe(true);
    for (const type of SIMPLE) expect(hintOffered({ kind: 'part', type }, IDLE), type).toBe(true);
    expect(hintOffered({ kind: 'hex' }, IDLE)).toBe(true);
  });

  it('not on wires, nor over nothing', () => {
    expect([...CHIPS, 'relay', ...SIMPLE, ...OTHERS].sort()).toEqual([...TYPES].sort());
    for (const type of OTHERS) expect(hintOffered({ kind: 'part', type }, IDLE), type).toBe(false);
    expect(hintOffered(null, IDLE)).toBe(false);
  });

  // A part tool being chosen is not enough to turn the hint off; only a first click or a move under way is.
  it('not while a placement or move is under way, dragging or bending, or with a card already open', () => {
    for (const state of [{ ...IDLE, midPlacement: true }, { ...IDLE, dragging: true }, { ...IDLE, cardOpen: true }]) {
      expect(hintOffered({ kind: 'part', type: 'ic7408' }, state), JSON.stringify(state)).toBe(false);
      expect(hintOffered({ kind: 'hex' }, state), JSON.stringify(state)).toBe(false);
    }
  });

  it('after the pointer rests about half a second', () => {
    expect(HINT_DELAY_MS).toBe(500);
  });
});

describe('the words, in both languages', () => {
  it('the hint itself', () => {
    setLang('en');
    expect(t('hint.cardInfo')).toBe('Double-click for info');
    setLang('el');
    expect(t('hint.cardInfo')).toBe('\u0394\u03B9\u03C0\u03BB\u03CC \u03BA\u03BB\u03B9\u03BA \u03B3\u03B9\u03B1 \u03C0\u03BB\u03B7\u03C1\u03BF\u03C6\u03BF\u03C1\u03AF\u03B5\u03C2');
  });

  it('for keyboard users: a row in the parts list for a part with a card ends with the Enter hint; a wire does not', () => {
    const { c, chip } = poweredChip('ic7408');
    const led = c.addPart('led', { anode: 'M4.A10', cathode: 'M4.A12' });
    const wire = c.addPart('wire', { end1: 'M4.B1', end2: 'M4.B5' });
    setLang('en');
    expect(rowLabel('U1 (74HC08)', chip)).toBe('U1 (74HC08), press Enter for info');
    expect(rowLabel('LED 1 (red)', led)).toBe('LED 1 (red), press Enter for info');
    expect(rowLabel('Wire 1', wire)).toBe('Wire 1');
    setLang('el');
    expect(rowLabel('U1 (74HC08)', chip)).toBe('U1 (74HC08), \u03C0\u03AC\u03C4\u03B1 Enter \u03B3\u03B9\u03B1 \u03C0\u03BB\u03B7\u03C1\u03BF\u03C6\u03BF\u03C1\u03AF\u03B5\u03C2');
    expect(rowLabel('LED 1', led)).toBe('LED 1, \u03C0\u03AC\u03C4\u03B1 Enter \u03B3\u03B9\u03B1 \u03C0\u03BB\u03B7\u03C1\u03BF\u03C6\u03BF\u03C1\u03AF\u03B5\u03C2');
    expect(rowLabel('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1', wire)).toBe('\u039A\u03B1\u03BB\u03CE\u03B4\u03B9\u03BF 1');
    expect(freshCircuit().getParts()).toEqual([]);
  });

  it('drops a final full stop before the Enter hint, so the name never reads "., press"', () => {
    setLang('en');
    expect(withEnterHint('U1 (74HC08): pin 1 in M3.F20, notch on the left.')).toBe('U1 (74HC08): pin 1 in M3.F20, notch on the left, press Enter for info');
    expect(withEnterHint('Hex display. Circuit: 1B2C. Keypad: 0D7E.')).toBe('Hex display. Circuit: 1B2C. Keypad: 0D7E, press Enter for info');
    expect(withEnterHint('Hex display: dark (no power)')).toBe('Hex display: dark (no power), press Enter for info');
  });
});

describe('where it goes', () => {
  const view = { width: 1200, height: 800 };
  it('above and to the right of the pointer, flipped near the right and top edges', () => {
    expect(hintPlacement(400, 400, view)).toEqual({ left: 400, top: 400, flipX: false, flipY: false });
    expect(hintPlacement(1150, 400, view).flipX).toBe(true);
    expect(hintPlacement(400, 20, view).flipY).toBe(true);
  });
});
