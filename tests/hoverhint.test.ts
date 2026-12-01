/** The "Double-click for info" hover hint: offered only on chips, relays and the hex display, in both languages. */
import { afterEach, describe, expect, it } from 'vitest';
import { catalog, getType, type ComponentType } from '../src/components/catalog';
import { setLang, t } from '../src/i18n';
import { HINT_DELAY_MS, hintOffered, hintPlacement, rowLabel, withEnterHint } from '../src/ui/hoverHint';
import { freshCircuit, poweredChip } from './helpers';

afterEach(() => setLang('en'));

const IDLE = { placing: false, dragging: false, cardOpen: false };
const TYPES = Object.keys(catalog) as ComponentType[];
const CHIPS = TYPES.filter((type) => getType(type).chip);
/** The parts that have no card yet. */
const OTHERS: ComponentType[] = ['wire', 'resistor', 'led', 'microswitch'];

describe('when the hint is offered', () => {
  it('on every chip, on the relay and on the hex display', () => {
    expect(CHIPS.length).toBe(11);
    for (const type of CHIPS) expect(hintOffered({ kind: 'part', type }, IDLE), type).toBe(true);
    expect(hintOffered({ kind: 'part', type: 'relay' }, IDLE)).toBe(true);
    expect(hintOffered({ kind: 'hex' }, IDLE)).toBe(true);
  });

  it('not on wires, resistors, LEDs or switches, nor over nothing', () => {
    expect([...CHIPS, 'relay', ...OTHERS].sort()).toEqual([...TYPES].sort());
    for (const type of OTHERS) expect(hintOffered({ kind: 'part', type }, IDLE), type).toBe(false);
    expect(hintOffered(null, IDLE)).toBe(false);
  });

  it('not while placing or moving, dragging or bending, or with a card already open', () => {
    for (const state of [{ ...IDLE, placing: true }, { ...IDLE, dragging: true }, { ...IDLE, cardOpen: true }]) {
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

  it('for keyboard users: a chip row in the parts list ends with the Enter hint; other parts do not', () => {
    const { c, chip } = poweredChip('ic7408');
    const led = c.addPart('led', { anode: 'M4.A10', cathode: 'M4.A12' });
    setLang('en');
    expect(rowLabel('U1 (74HC08)', chip)).toBe('U1 (74HC08), press Enter for info');
    expect(rowLabel('LED 1 (red)', led)).toBe('LED 1 (red)');
    setLang('el');
    expect(rowLabel('U1 (74HC08)', chip)).toBe('U1 (74HC08), \u03C0\u03AC\u03C4\u03B1 Enter \u03B3\u03B9\u03B1 \u03C0\u03BB\u03B7\u03C1\u03BF\u03C6\u03BF\u03C1\u03AF\u03B5\u03C2');
    expect(rowLabel('LED 1', led)).toBe('LED 1');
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
