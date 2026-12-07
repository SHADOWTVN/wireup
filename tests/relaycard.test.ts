/**
 * The relay's info card: its pins, facts and example values in both languages, its live state, which
 * parts have a card (and so the hover hint), and that no card text says what to connect.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { getType, type ComponentType } from '../src/components/catalog';
import { el } from '../src/i18n/el';
import { setLang } from '../src/i18n';
import { simulateBench } from '../src/sim/bench';
import { RELAY_TIMING } from '../src/sim/timing';
import { doubleClickAction, hasCard, typeHasCard } from '../src/ui/chipCardContent';
import { hintOffered, rowLabel } from '../src/ui/hoverHint';
import { relayCard, relayStateText, type RelayCard } from '../src/ui/relayCardContent';
import { addRelay, freshCircuit, tie } from './helpers';

afterEach(() => setLang('en'));

/** A relay at M4.E30; with `fed`, its coil has + and ground (100 mA through 50 ohms). */
function relayBench(fed: boolean) {
  const c = freshCircuit();
  const rel = addRelay(c, 'M4.E30');
  if (fed) {
    tie(c, rel.pins.coilE, 1);
    tie(c, rel.pins.coilF, 0);
  }
  return { c, rel };
}
const allText = (card: RelayCard) => [card.title, card.does, ...card.pins.flatMap((p) => [p.pin, p.role]), ...card.facts, ...card.values.flatMap((v) => [v.label, v.value]), card.valuesNote, card.now].join('\n');

describe('the card, in English', () => {
  it('pins: the coil, then each switch as rest contact, pole and active contact, with their holes', () => {
    const { c, rel } = relayBench(false);
    const card = relayCard(rel, c, simulateBench(c, { powerOn: false }));
    expect(card.title).toBe('Relay 1 \u00B7 Relay (two switches)');
    expect(card.pins).toEqual([
      { pin: 'coilE', hole: 'M4.E30', role: 'coil pin (row E)' },
      { pin: 'coilF', hole: 'M4.F30', role: 'coil pin (row F)' },
      { pin: 'restE', hole: 'M4.E36', role: 'rest contact, switch in row E' },
      { pin: 'poleE', hole: 'M4.E38', role: 'pole, switch in row E' },
      { pin: 'activeE', hole: 'M4.E40', role: 'active contact, switch in row E' },
      { pin: 'restF', hole: 'M4.F36', role: 'rest contact, switch in row F' },
      { pin: 'poleF', hole: 'M4.F38', role: 'pole, switch in row F' },
      { pin: 'activeF', hole: 'M4.F40', role: 'active contact, switch in row F' },
    ]);
  });

  it('facts: either direction, the two thresholds, which contact the pole touches, separation, the delays', () => {
    const { c, rel } = relayBench(false);
    const card = relayCard(rel, c, simulateBench(c, { powerOn: false }));
    expect(card.facts).toEqual([
      'Current through the coil, in either direction, pulls the relay in once it reaches 75 mA. Below 10 mA it drops out; in between, it stays as it was.',
      'Released, each pole touches its rest contact; pulled in, it touches its active contact. Both switches move together.',
      'The coil and the two switches are electrically separate: no current flows from one to the other.',
      'The relay takes 5 ms to pull in once the coil current is high enough, and 3 ms to drop out once it is low enough. If the current changes back sooner, it does not move.',
    ]);
  });

  it('example values, from the model, marked as illustrative', () => {
    const { c, rel } = relayBench(false);
    const card = relayCard(rel, c, simulateBench(c, { powerOn: false }));
    expect(card.values).toEqual([
      { label: 'Coil resistance', value: '50 \u03A9' },
      { label: 'Pull-in current', value: '75 mA' },
      { label: 'Drop-out current', value: '10 mA' },
      { label: 'Pull-in delay', value: '5 ms' },
      { label: 'Drop-out delay', value: '3 ms' },
    ]);
    // The same numbers the simulator uses.
    expect(getType('relay').relay).toEqual({ coilOhms: 50, operateA: 0.075, releaseA: 0.01 });
    expect(RELAY_TIMING).toEqual({ pullInMs: 5, dropOutMs: 3 });
    expect(card.valuesNote).toBe('Illustrative values, not from a datasheet: a real relay\u2019s values differ.');
  });

  it('now: the power off; released; pulled in with its coil current', () => {
    const off = relayBench(true);
    expect(relayCard(off.rel, off.c, simulateBench(off.c, { powerOn: false })).now).toBe('The power supply is off, so the relay is released.');
    const idle = relayBench(false);
    expect(relayCard(idle.rel, idle.c, simulateBench(idle.c, { powerOn: true })).now).toBe('Released: both poles touch their rest contacts.');
    const on = relayBench(true);
    const r = simulateBench(on.c, { powerOn: true });
    expect(relayCard(on.rel, on.c, r).now).toBe('Energized: the coil carries 100.0 mA, so both poles touch their active contacts.');
    expect(relayStateText(on.rel, r)).toBe(relayCard(on.rel, on.c, r).now); // the Parts panel says the same
  });
});

describe('the card, in Greek', () => {
  it('uses the agreed terms, and the old ones nowhere', () => {
    setLang('el');
    const on = relayBench(true);
    const card = relayCard(on.rel, on.c, simulateBench(on.c, { powerOn: true }));
    expect(card.pins.find((p) => p.pin === 'activeE')?.role).toBe('\u03B5\u03C0\u03B1\u03C6\u03AE \u03B5\u03BD\u03B5\u03C1\u03B3\u03BF\u03C0\u03BF\u03AF\u03B7\u03C3\u03B7\u03C2, \u03B4\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 \u03C3\u03C4\u03B7 \u03C3\u03B5\u03B9\u03C1\u03AC E');
    expect(card.values.map((v) => v.label)).toEqual([
      '\u0391\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7 \u03C0\u03B7\u03BD\u03AF\u03BF\u03C5',
      '\u03A1\u03B5\u03CD\u03BC\u03B1 \u03B5\u03BD\u03B5\u03C1\u03B3\u03BF\u03C0\u03BF\u03AF\u03B7\u03C3\u03B7\u03C2',
      '\u03A1\u03B5\u03CD\u03BC\u03B1 \u03B1\u03B4\u03C1\u03B1\u03BD\u03BF\u03C0\u03BF\u03AF\u03B7\u03C3\u03B7\u03C2',
      '\u039A\u03B1\u03B8\u03C5\u03C3\u03C4\u03AD\u03C1\u03B7\u03C3\u03B7 \u03B5\u03BD\u03B5\u03C1\u03B3\u03BF\u03C0\u03BF\u03AF\u03B7\u03C3\u03B7\u03C2',
      '\u039A\u03B1\u03B8\u03C5\u03C3\u03C4\u03AD\u03C1\u03B7\u03C3\u03B7 \u03B1\u03B4\u03C1\u03B1\u03BD\u03BF\u03C0\u03BF\u03AF\u03B7\u03C3\u03B7\u03C2',
    ]);
    expect(card.facts[2]).toContain('\u03B7\u03BB\u03B5\u03BA\u03C4\u03C1\u03B9\u03BA\u03AC \u03BC\u03BF\u03BD\u03C9\u03BC\u03AD\u03BD\u03B1');
    expect(card.facts[0]).toContain('75 mA');
    expect(card.now).toMatch(/^\u0395\u03BD\u03B5\u03C1\u03B3\u03CC: /);
    expect(card.valuesNote).toMatch(/^\u0395\u03BD\u03B4\u03B5\u03B9\u03BA\u03C4\u03B9\u03BA\u03AD\u03C2 \u03C4\u03B9\u03BC\u03AD\u03C2/);
    // No Greek text in the app uses the old relay words (equipment, "\u03B5\u03BE\u03BF\u03C0\u03BB\u03B9\u03C3\u03BC\u03CC\u03C2", is not one of them).
    const texts = Object.values(el).filter((v) => typeof v === 'string').join('\n') + allText(card);
    expect(texts).not.toMatch(/(^|[^\u03B5\u03BE])\u03BF\u03C0\u03BB|\u039F\u03C0\u03BB|\u03B1\u03C6\u03BF\u03C0\u03BB|\u0391\u03C6\u03BF\u03C0\u03BB|\u03B5\u03C0\u03B1\u03C6[\u03AE\u03AD]\u03C2? \u03BB\u03B5\u03B9\u03C4\u03BF\u03C5\u03C1\u03B3\u03AF\u03B1\u03C2/);
  });
});

describe('it never says what to connect', () => {
  it('in either language, power on or off, released or pulled in', () => {
    const NEVER = /\b(connect|wire (it|the|a)|tie|attach|plug|join|should|must|try)\b|\u03C3\u03CD\u03BD\u03B4\u03B5\u03C3\u03B5|\u03C3\u03C5\u03BD\u03B4\u03AD\u03C3\u03C4\u03B5|\u03C0\u03C1\u03AD\u03C0\u03B5\u03B9|\u03B2\u03AC\u03BB\u03B5|\u03B4\u03BF\u03BA\u03AF\u03BC\u03B1\u03C3\u03B5/i;
    for (const lang of ['en', 'el'] as const) {
      setLang(lang);
      for (const fed of [false, true]) {
        for (const powerOn of [false, true]) {
          const b = relayBench(fed);
          const text = allText(relayCard(b.rel, b.c, simulateBench(b.c, { powerOn })));
          expect(text, `${lang} fed=${fed} power=${powerOn}`).not.toMatch(NEVER);
        }
      }
    }
  });
});

describe('which parts have a card', () => {
  const IDLE = { midPlacement: false, dragging: false, cardOpen: false };
  it('chips and the relay, and (see partcards.test.ts) the LED, push-button switch and resistor; not wires', () => {
    for (const type of ['relay', 'ic7408', 'ic62256'] as ComponentType[]) {
      expect(typeHasCard(type), type).toBe(true);
      expect(hintOffered({ kind: 'part', type }, IDLE), type).toBe(true);
      expect(doubleClickAction({ onCorner: false, partType: type, midPlacement: false }), type).toBe('open-card');
    }
    for (const type of ['wire'] as ComponentType[]) {
      expect(typeHasCard(type), type).toBe(false);
      expect(hintOffered({ kind: 'part', type }, IDLE), type).toBe(false);
      expect(doubleClickAction({ onCorner: false, partType: type, midPlacement: false }), type).toBeNull();
    }
  });

  it('a selected relay opens its card with Enter, and its parts-list row mentions it', () => {
    const { rel } = relayBench(false);
    expect(hasCard(rel)).toBe(true);
    expect(rowLabel('Relay 1.', rel)).toBe('Relay 1, press Enter for info');
  });
});
