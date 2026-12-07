/** Bodies: no part sits on another part's body, no hole holds two leads; wires have no body. */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import { pinsFromClicks, type ComponentType } from '../src/components/catalog';
import { placementMsg, render } from '../src/i18n';
import { addRelay, addWire, freshCircuit, problemText } from './helpers';

const place = (c: Circuit, type: ComponentType, clicks: string[]) => {
  const r = pinsFromClicks(type, clicks, c.breadboard);
  if (r.status !== 'ok') throw new Error(`bad position ${clicks.join(',')}`);
  return r.pins;
};
const tryAdd = (c: Circuit, type: ComponentType, pins: Record<string, string>) => c.checkPlacement(type, pins);
const refused = (c: Circuit, type: ComponentType, pins: Record<string, string>) => {
  const v = tryAdd(c, type, pins);
  return v.ok ? null : v.problem;
};

/** Holes under a relay at column x of module m, from the drawing: rows E and F, columns x to x+10. */
const relayBody = (m: number, x: number) => ['E', 'F'].flatMap((r) => Array.from({ length: 11 }, (_, k) => `M${m}.${r}${x + k}`));

describe('relays', () => {
  it('refuse a second relay at every offset that overlaps the first', () => {
    for (let dx = -10; dx <= 10; dx++) {
      const c = freshCircuit();
      addRelay(c, 'M2.E20');
      const pins = place(c, 'relay', [`M2.E${20 + dx}`]);
      expect(tryAdd(c, 'relay', pins).ok, `offset ${dx}`).toBe(dx <= -11 || dx >= 11);
    }
  });

  it('refuse a lead in any hole under the body, and take leads just outside it', () => {
    const c = freshCircuit();
    addRelay(c, 'M2.E20');
    const own = new Set(Object.values(c.getParts()[0].pins));
    for (const hole of relayBody(2, 20)) {
      const p = refused(c, 'resistor', { lead1: hole, lead2: 'M2.A3' });
      expect(p !== null, hole).toBe(true);
      if (!own.has(hole)) expect(p?.code).toBe('under-body');
    }
    expect(refused(c, 'resistor', { lead1: 'M2.D25', lead2: 'M2.D26' })).toBeNull();
    expect(refused(c, 'resistor', { lead1: 'M2.E19', lead2: 'M2.D19' })).toBeNull();
  });

  it('are refused over existing leads, and say so', () => {
    const c = freshCircuit();
    c.addPart('led', { anode: 'M2.E24', cathode: 'M2.D24' });
    const p = refused(c, 'relay', place(c, 'relay', ['M2.E20']));
    expect(p?.code).toBe('covers-taken');
    expect(problemText(p ?? undefined)).toMatch(/relay/i);
  });

  it('may be moved onto their own old holes', () => {
    const c = freshCircuit();
    const rel = addRelay(c, 'M2.E20');
    expect(c.movePart(rel.id, place(c, 'relay', ['M2.E21'])).ok).toBe(true);
  });
});

describe('push-button switches (two clicks, as before)', () => {
  it('need a second click, and hold their middle hole', () => {
    const c = freshCircuit();
    expect(pinsFromClicks('microswitch', ['M3.B10'], c.breadboard).status).toBe('need-more');
    const pins = place(c, 'microswitch', ['M3.B10', 'M3.B12']);
    c.addPart('microswitch', pins);
    expect(refused(c, 'resistor', { lead1: 'M3.B11', lead2: 'M3.A11' })?.code).toBe('under-body');
    expect(refused(c, 'microswitch', place(c, 'microswitch', ['M3.B11', 'M3.B13']))).not.toBeNull();
    expect(refused(c, 'microswitch', place(c, 'microswitch', ['M3.B8', 'M3.B10']))).not.toBeNull();
  });
});

describe('wires', () => {
  it('cross any body, but their ends obey the rules', () => {
    const c = freshCircuit();
    addRelay(c, 'M2.E20');
    expect(refused(c, 'wire', { end1: 'M2.A5', end2: 'M2.A40' })).toBeNull();
    expect(refused(c, 'wire', { end1: 'M2.A5', end2: 'M2.F25' })?.code).toBe('under-body');
    c.addPart('resistor', { lead1: 'M2.D45', lead2: 'M2.D46' });
    expect(refused(c, 'wire', { end1: 'M2.A5', end2: 'M2.D47' })).toBeNull();
  });
});

describe('a wide chip', () => {
  it('keeps refusing leads under its body', () => {
    const c = freshCircuit();
    c.addPart('ic62256', place(c, 'ic62256', ['M2.D10']));
    expect(refused(c, 'resistor', { lead1: 'M2.F12', lead2: 'M2.A1' })?.code).toBe('under-body');
  });

  it('says where the clicked hole is and what the body covers (English and Greek)', () => {
    const c = freshCircuit();
    const r = pinsFromClicks('ic62256', ['M2.E10'], c.breadboard);
    expect(r.status).toBe('error');
    if (r.status !== 'error') return;
    const en = render(placementMsg(r.problem), 'en');
    expect(en).toContain('Hole M2.E10 is in row E');
    expect(en).toContain('row D');
    expect(en).toContain('rows E to G over 14 columns');
    const el = render(placementMsg(r.problem), 'el');
    expect(el).toContain('M2.E10');
    expect(el).toContain('14');
    expect(el).not.toMatch(/\b(connect|Connect)\b/);
    expect(pinsFromClicks('ic62256', ['M2.D10'], c.breadboard).status).toBe('ok');
  });

  it('names a power strip when the click was there', () => {
    const c = freshCircuit();
    const r = pinsFromClicks('ic62256', ['R2.+10'], c.breadboard);
    expect(r.status).toBe('error');
    if (r.status === 'error') expect(render(placementMsg(r.problem), 'en')).toContain('power strip');
  });
});

describe('loading a save', () => {
  it('stays lenient about relay and switch bodies, as before', () => {
    const c = freshCircuit();
    const rel = place(c, 'relay', ['M2.E20']);
    const rel2 = place(c, 'relay', ['M2.E21']);
    expect(() => c.load([{ type: 'relay', pins: rel }, { type: 'relay', pins: rel2 }] as never)).not.toThrow();
    expect(c.getParts().length).toBe(2);
    const d = freshCircuit();
    d.addPart('relay', rel);
    expect(() => d.addPart('relay', rel2)).toThrow();
    expect(() => addWire(d, 'M2.A1', 'M2.A2')).not.toThrow();
  });
});
