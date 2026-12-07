/**
 * The cards of the LED, the push-button switch and the resistor: pins, facts and values in both languages,
 * the live state, which parts have a card, and that no card text says what to connect.
 */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import { getType, LED_MODEL, type ComponentType, type Part } from '../src/components/catalog';
import { setLang } from '../src/i18n';
import { simulateBench, type BenchResult } from '../src/sim/bench';
import type { LedState, ResistorState } from '../src/sim/engine';
import { doubleClickAction, hasCard, typeHasCard } from '../src/ui/chipCardContent';
import { hintOffered, rowLabel } from '../src/ui/hoverHint';
import { PartCard } from '../src/ui/PartCard';
import { partCard, type PartCard as PartCardContent } from '../src/ui/partCardContent';
import { addSwitch, addWire, freshCircuit, ledWithResistor } from './helpers';

afterEach(() => setLang('en'));

const solve = (c: Circuit, powerOn: boolean): BenchResult => simulateBench(c, { powerOn });
const partOf = (c: Circuit, type: ComponentType): Part => c.getParts().find((p) => p.type === type) as Part;
const cardOf = (c: Circuit, type: ComponentType, powerOn = true) => {
  const part = partOf(c, type);
  const result = solve(c, powerOn);
  return { part, result, card: partCard(part, c, result) };
};
const allText = (card: PartCardContent) =>
  [card.title, card.does, ...card.pins.flatMap((p) => [p.name, p.role]), ...card.facts, card.valuesTitle ?? '', ...card.values.flatMap((v) => [v.label, v.value]), card.valuesNote ?? '', card.now].join('\n');

/** A resistor from the + line to M3.C12, and a red LED from there to the - line (the shared fixture). */
const ledBench = () => ledWithResistor();
/** A push-button switch: COM at M4.B5, pin 1 at M4.B7, pin 0 at M4.B9. */
function switchBench() {
  const c = freshCircuit();
  addSwitch(c, 'M4.B5', 'M4.B7', 'M4.B9');
  return c;
}

describe('the LED card, in English', () => {
  it('pins: the anode and the cathode, with the holes they were placed in', () => {
    const { card } = cardOf(ledBench(), 'led');
    expect(card.title).toBe('LED 1 · LED (red)');
    expect(card.pins).toEqual([
      { name: 'anode (+)', hole: 'M3.D12', role: 'long leg (+)' },
      { name: 'cathode (−)', hole: 'R3.-15', role: 'short leg (−)' },
    ]);
    // Placed the other way round, the holes follow.
    const c = freshCircuit();
    c.addPart('led', { anode: 'R3.-15', cathode: 'M3.D12' });
    expect(cardOf(c, 'led').card.pins.map((p) => [p.name, p.hole])).toEqual([['anode (+)', 'R3.-15'], ['cathode (−)', 'M3.D12']]);
  });

  it('facts, and the model’s values marked as illustrative', () => {
    const { card } = cardOf(ledBench(), 'led');
    expect(card.does).toBe('A light-emitting diode: it lights when enough current flows through it, from the anode to the cathode.');
    expect(card.facts).toEqual(['Current flows through it only from the anode to the cathode. The other way round, none flows and it stays off.']);
    expect(card.valuesTitle).toBe('Example values');
    expect(card.values).toEqual([
      { label: 'Lights from', value: '1 mA' },
      { label: 'Overloaded above', value: '30 mA' },
    ]);
    // The same numbers the simulator uses.
    expect(LED_MODEL.litAboveA).toBe(0.001);
    expect(LED_MODEL.overloadAboveA).toBe(0.03);
    expect(card.valuesNote).toBe('Illustrative values, not from a datasheet: a real LED’s values differ.');
  });

  it('now: the power off; lit with its current; overloaded; the wrong way round; no current', () => {
    const lit = cardOf(ledBench(), 'led');
    const s = lit.result.element(lit.part.id) as LedState;
    expect(s.state).toBe('lit');
    expect(lit.card.now).toBe(`Lit: ${(s.currentA * 1000).toFixed(1)} mA.`);
    expect(cardOf(ledBench(), 'led', false).card.now).toBe('The power supply is off.');

    const across = freshCircuit();
    across.addPart('led', { anode: 'R2.+10', cathode: 'R3.-15' });
    expect(cardOf(across, 'led').card.now).toMatch(/^Overloaded: \d+\.\d mA\. A real LED would burn out\.$/);

    const reversed = freshCircuit();
    reversed.addPart('led', { anode: 'R3.-15', cathode: 'R2.+10' });
    expect(cardOf(reversed, 'led').card.now).toBe('Off: it is the wrong way round.');

    const alone = freshCircuit();
    alone.addPart('led', { anode: 'M2.A1', cathode: 'M2.A3' });
    expect(cardOf(alone, 'led').card.now).toBe('Off: no current flows through it.');
  });
});

describe('the push-button switch card, in English', () => {
  it('pins: COM, pin 1 and pin 0, with their holes and which is connected when', () => {
    const { card } = cardOf(switchBench(), 'microswitch');
    expect(card.title).toBe('Switch 1 · Push-button switch');
    expect(card.pins).toEqual([
      { name: 'COM', hole: 'M4.B5', role: 'common pin COM' },
      { name: '1', hole: 'M4.B7', role: 'pin 1 (connected while pressed)' },
      { name: '0', hole: 'M4.B9', role: 'pin 0 (connected while released)' },
    ]);
  });

  it('facts: which pins are connected, and that it is pressed only while held; no values table', () => {
    const { card } = cardOf(switchBench(), 'microswitch');
    expect(card.does).toBe('A push-button switch with three pins. It changes over when it is pressed.');
    expect(card.facts).toEqual([
      'Released, COM is connected to pin 0. Pressed, COM is connected to pin 1.',
      'It is pressed only while it is held down. Shift+click keeps it held down until it is clicked again.',
    ]);
    expect([card.valuesTitle, card.values, card.valuesNote]).toEqual([null, [], null]);
  });

  it('the facts are what the model does: COM to pin 0 released, to pin 1 pressed', () => {
    const sw = partOf(switchBench(), 'microswitch');
    const nodeOf = { COM: 'com', '1': 'one', '0': 'zero' };
    const joined = (pressed: boolean) => {
      const [el] = getType('microswitch').toElements({ ...sw, props: { ...sw.props, pressed } }, nodeOf) as { a: string; b: string }[];
      return [el.a, el.b];
    };
    expect(joined(false)).toEqual(['com', 'zero']);
    expect(joined(true)).toEqual(['com', 'one']);
  });

  it('now: released, pressed, held down (taped); the same with the power off', () => {
    const c = switchBench();
    const sw = partOf(c, 'microswitch');
    for (const powerOn of [true, false]) {
      expect(cardOf(c, 'microswitch', powerOn).card.now).toBe('Released: COM is connected to pin 0.');
    }
    c.setProp(sw.id, 'pressed', true);
    expect(cardOf(c, 'microswitch').card.now).toBe('Pressed: COM is connected to pin 1.');
    c.setProp(sw.id, 'held', true);
    expect(cardOf(c, 'microswitch').card.now).toBe('Held down (taped): COM is connected to pin 1.');
  });
});

describe('the resistor card, in English', () => {
  it('pins, the value from the model, and that it has no direction', () => {
    const { card } = cardOf(ledBench(), 'resistor');
    expect(card.title).toBe('Resistor 1 · Resistor 220 Ω');
    expect(card.pins).toEqual([
      { name: '1', hole: 'R2.+10', role: 'first lead' },
      { name: '2', hole: 'M3.C12', role: 'second lead' },
    ]);
    expect(card.does).toBe('A resistor with two leads. It limits the current that flows through it.');
    expect(card.facts).toEqual(['It has no direction: the current through it is the same whichever way it flows.', 'WireUp has one resistor value: 220 Ω.']);
    expect([card.valuesTitle, card.values, card.valuesNote]).toEqual(['Value', [{ label: 'Resistance', value: '220 Ω' }], null]);
    expect(getType('resistor').defaults.ohms).toBe(220);
  });

  it('now: the power off; the current with the power on; none when nothing flows', () => {
    const on = cardOf(ledBench(), 'resistor');
    const s = on.result.element(on.part.id) as ResistorState;
    expect(on.card.now).toBe(`Current: ${(Math.abs(s.currentA) * 1000).toFixed(1)} mA.`);
    expect(cardOf(ledBench(), 'resistor', false).card.now).toBe('The power supply is off.');
    const alone = freshCircuit();
    alone.addPart('resistor', { lead1: 'M2.A1', lead2: 'M2.A3' });
    expect(cardOf(alone, 'resistor').card.now).toBe('No current flows through it.');
  });

  it('the same current whichever way round it is placed', () => {
    const flip = (a: string, b: string) => {
      const c = freshCircuit();
      c.addPart('resistor', { lead1: a, lead2: b });
      c.addPart('led', { anode: 'M3.D12', cathode: 'R3.-15' });
      return cardOf(c, 'resistor').card.now;
    };
    expect(flip('R2.+10', 'M3.C12')).toBe(flip('M3.C12', 'R2.+10'));
  });
});

describe('the cards, in Greek', () => {
  it('use the agreed terms', () => {
    setLang('el');
    const led = cardOf(ledBench(), 'led').card;
    expect(led.pins.map((p) => p.name)).toEqual(['\u03AC\u03BD\u03BF\u03B4\u03BF\u03C2 (+)', '\u03BA\u03AC\u03B8\u03BF\u03B4\u03BF\u03C2 (−)']);
    expect(led.pins.map((p) => p.role)).toEqual(['μ\u03B1\u03BA\u03C1\u03CD \u03C0\u03CC\u03B4\u03B9 (+)', '\u03BA\u03BF\u03BD\u03C4\u03CC \u03C0\u03CC\u03B4\u03B9 (−)']);
    expect(led.valuesTitle).toBe('\u0395\u03BD\u03B4\u03B5\u03B9\u03BA\u03C4\u03B9\u03BA\u03AD\u03C2 \u03C4\u03B9μ\u03AD\u03C2');
    expect(led.values.map((v) => v.label)).toEqual(['\u0391\u03BD\u03AC\u03B2\u03B5\u03B9 \u03B1\u03C0\u03CC', '\u03A5\u03C0\u03B5\u03C1\u03C6\u03BF\u03C1\u03C4\u03C9μ\u03AD\u03BD\u03BF \u03C0\u03AC\u03BD\u03C9 \u03B1\u03C0\u03CC']);
    expect(led.values.map((v) => v.value)).toEqual(['1 mA', '30 mA']);
    expect(led.valuesNote).toMatch(/^\u0395\u03BD\u03B4\u03B5\u03B9\u03BA\u03C4\u03B9\u03BA\u03AD\u03C2 \u03C4\u03B9μ\u03AD\u03C2, \u03CC\u03C7\u03B9 \u03B1\u03C0\u03CC datasheet/);
    expect(led.now).toMatch(/^\u0391\u03BD\u03B1μμ\u03AD\u03BD\u03BF: 1\d,\d mA\.$/);
    expect(cardOf(ledBench(), 'led', false).card.now).toBe('\u0397 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03BA\u03BB\u03B5\u03B9\u03C3\u03C4\u03AE.');

    const sw = cardOf(switchBench(), 'microswitch').card;
    expect(sw.title).toBe('\u0394\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2 1 · \u0394\u03B9\u03B1\u03BA\u03CC\u03C0\u03C4\u03B7\u03C2');
    expect(sw.pins.map((p) => p.role)).toEqual(['\u03BA\u03BF\u03B9\u03BD\u03CC\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 COM', '\u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 1 (\u03C3\u03C5\u03BD\u03B4\u03AD\u03B5\u03C4\u03B1\u03B9 \u03CC\u03C3\u03BF \u03B5\u03AF\u03BD\u03B1\u03B9 \u03C0\u03B1\u03C4\u03B7μ\u03AD\u03BD\u03BF\u03C2)', '\u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 0 (\u03C3\u03C5\u03BD\u03B4\u03AD\u03B5\u03C4\u03B1\u03B9 \u03CC\u03C3\u03BF \u03B5\u03AF\u03BD\u03B1\u03B9 \u03B5\u03BB\u03B5\u03CD\u03B8\u03B5\u03C1\u03BF\u03C2)']);
    expect(sw.facts[0]).toBe('\u0395\u03BB\u03B5\u03CD\u03B8\u03B5\u03C1\u03BF\u03C2, \u03BF COM \u03C3\u03C5\u03BD\u03B4\u03AD\u03B5\u03C4\u03B1\u03B9 μ\u03B5 \u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 0. \u03A0\u03B1\u03C4\u03B7μ\u03AD\u03BD\u03BF\u03C2, \u03BF COM \u03C3\u03C5\u03BD\u03B4\u03AD\u03B5\u03C4\u03B1\u03B9 μ\u03B5 \u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 1.');
    expect(sw.facts[1]).toContain('Shift+\u03BA\u03BB\u03B9\u03BA');
    expect(sw.now).toBe('\u0395\u03BB\u03B5\u03CD\u03B8\u03B5\u03C1\u03BF\u03C2: \u03BF COM \u03C3\u03C5\u03BD\u03B4\u03AD\u03B5\u03C4\u03B1\u03B9 μ\u03B5 \u03C4\u03BF\u03BD \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7 0.');

    const res = cardOf(ledBench(), 'resistor').card;
    expect(res.pins.map((p) => p.role)).toEqual(['\u03C0\u03C1\u03CE\u03C4\u03BF\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2', '\u03B4\u03B5\u03CD\u03C4\u03B5\u03C1\u03BF\u03C2 \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2']);
    expect(res.facts).toEqual(['\u0397 \u03B1\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7 \u03B4\u03B5\u03BD \u03AD\u03C7\u03B5\u03B9 \u03C6\u03BF\u03C1\u03AC: \u03C4\u03BF \u03C1\u03B5\u03CDμ\u03B1 \u03C0\u03B5\u03C1\u03BD\u03AC \u03C4\u03BF \u03AF\u03B4\u03B9\u03BF \u03C0\u03C1\u03BF\u03C2 \u03CC\u03C0\u03BF\u03B9\u03B1 \u03BA\u03B1\u03C4\u03B5\u03CD\u03B8\u03C5\u03BD\u03C3\u03B7 \u03BA\u03B9 \u03B1\u03BD \u03C1\u03AD\u03B5\u03B9.', '\u03A4\u03BF WireUp \u03AD\u03C7\u03B5\u03B9 μ\u03AF\u03B1 \u03C4\u03B9μ\u03AE \u03B1\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7\u03C2: 220 Ω.']);
    expect([res.valuesTitle, res.values]).toEqual(['\u03A4\u03B9μ\u03AE', [{ label: '\u0391\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7', value: '220 Ω' }]]);
    expect(res.now).toMatch(/^\u03A1\u03B5\u03CDμ\u03B1: \d+,\d mA\.$/);
  });
});

describe('the cards render, in both languages', () => {
  it('the headings, the pin table, and a values table only where there is one', () => {
    const html = (c: Circuit, type: ComponentType) => {
      const part = partOf(c, type);
      return renderToString(createElement(PartCard, { part, circuit: c, result: solve(c, true), onClose: () => {} })).replace(/<!-- -->/g, '');
    };
    const led = html(ledBench(), 'led');
    expect(led).toContain('data-part-card=');
    expect(led).toContain('<h2 id="part-card-title">LED 1 · LED (red)</h2>');
    for (const heading of ['What it does', 'Pins', 'How it works', 'Example values', 'Now']) expect(led, heading).toContain(`>${heading}</h3>`);
    expect(led).toContain('data-part-pin="anode (+)"');
    expect(html(switchBench(), 'microswitch')).not.toContain('Example values');
    expect(html(switchBench(), 'microswitch')).not.toContain('>Value</h3>');
    expect(html(ledBench(), 'resistor')).toContain('>Value</h3>');
    setLang('el');
    const el = html(switchBench(), 'microswitch');
    for (const heading of ['\u03A4\u03B9 \u03BA\u03AC\u03BD\u03B5\u03B9', '\u0391\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B5\u03C2', '\u03A0\u03CE\u03C2 \u03BB\u03B5\u03B9\u03C4\u03BF\u03C5\u03C1\u03B3\u03B5\u03AF', '\u03A4\u03CE\u03C1\u03B1']) expect(el, heading).toContain(`>${heading}</h3>`);
  });
});

describe('no card says what to connect', () => {
  it('in either language, power on or off, in every state', () => {
    const NEVER = /\b(connect|wire (it|the|a|up)|tie|attach|plug|join|should|must|try|build|place|put)\b|\u03C3\u03CD\u03BD\u03B4\u03B5\u03C3\u03B5|\u03C3\u03C5\u03BD\u03B4\u03AD\u03C3\u03C4\u03B5|\u03C0\u03C1\u03AD\u03C0\u03B5\u03B9|\u03B2\u03AC\u03BB\u03B5|\u03B4\u03BF\u03BA\u03AFμ\u03B1\u03C3\u03B5|\u03C4\u03BF\u03C0\u03BF\u03B8\u03AD\u03C4\u03B7\u03C3\u03B5|\u03C6\u03C4\u03B9\u03AC\u03BE\u03B5/i;
    const states: Circuit[] = [];
    states.push(ledBench());
    const across = freshCircuit();
    across.addPart('led', { anode: 'R2.+10', cathode: 'R3.-15' });
    states.push(across);
    const reversed = freshCircuit();
    reversed.addPart('led', { anode: 'R3.-15', cathode: 'R2.+10' });
    states.push(reversed);
    const pressed = switchBench();
    pressed.setProp(partOf(pressed, 'microswitch').id, 'pressed', true);
    const held = switchBench();
    held.setProp(partOf(held, 'microswitch').id, 'pressed', true);
    held.setProp(partOf(held, 'microswitch').id, 'held', true);
    states.push(switchBench(), pressed, held);
    const lone = freshCircuit();
    lone.addPart('resistor', { lead1: 'M2.A1', lead2: 'M2.A3' });
    states.push(lone);

    let checked = 0;
    for (const lang of ['en', 'el'] as const) {
      setLang(lang);
      for (const c of states) {
        for (const type of ['led', 'microswitch', 'resistor'] as ComponentType[]) {
          if (!c.getParts().some((p) => p.type === type)) continue;
          for (const powerOn of [false, true]) {
            const text = allText(cardOf(c, type, powerOn).card);
            expect(text, `${lang} ${type} power=${powerOn}`).not.toMatch(NEVER);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe('which parts have a card', () => {
  const IDLE = { midPlacement: false, dragging: false, cardOpen: false };
  it('the LED, the push-button switch and the resistor now do, so the hover hint and the double-click apply; the wire does not', () => {
    for (const type of ['led', 'microswitch', 'resistor', 'relay', 'ic7408'] as ComponentType[]) {
      expect(typeHasCard(type), type).toBe(true);
      expect(hintOffered({ kind: 'part', type }, IDLE), type).toBe(true);
      expect(doubleClickAction({ onCorner: false, partType: type, midPlacement: false }), type).toBe('open-card');
    }
    expect(typeHasCard('wire')).toBe(false);
    expect(hintOffered({ kind: 'part', type: 'wire' }, IDLE)).toBe(false);
    expect(doubleClickAction({ onCorner: false, partType: 'wire', midPlacement: false })).toBeNull();
    // Only a placement or move under way turns it off; having a tool chosen does not.
    expect(doubleClickAction({ onCorner: false, partType: 'led', midPlacement: true })).toBeNull();
  });

  it('a selected one opens with Enter, and its parts-list row mentions the card', () => {
    const c = ledBench();
    for (const type of ['led', 'resistor'] as ComponentType[]) expect(hasCard(partOf(c, type)), type).toBe(true);
    expect(hasCard(partOf(switchBench(), 'microswitch'))).toBe(true);
    expect(rowLabel('LED 1.', partOf(c, 'led'))).toBe('LED 1, press Enter for info');
    const wireCircuit = freshCircuit();
    const wire = addWire(wireCircuit, 'M2.A1', 'M2.A5');
    expect(hasCard(wire)).toBe(false);
    expect(rowLabel('Wire 1.', wire)).toBe('Wire 1.');
  });
});
