/** Placing parts, an LED with its resistor, and the board layout. */
import { describe, expect, it } from 'vitest';
import { createBreadboard } from '../src/board/breadboard';
import { computeLayout } from '../src/ui/layout';
import { freshCircuit, ledState, ledWithResistor, problemText, simulate } from './helpers';

describe('circuit', () => {
  it('allows one lead per hole', () => {
    const c = freshCircuit();
    c.addPart('wire', { end1: 'M1.A1', end2: 'M1.A5' });
    expect(c.checkPlacement('resistor', { lead1: 'M1.A1', lead2: 'M1.A9' }).ok).toBe(false);
    expect(() => c.addPart('resistor', { lead1: 'M1.A1', lead2: 'M1.A9' })).toThrow();
  });

  it('rejects both ends in the same hole, or a made-up hole', () => {
    const c = freshCircuit();
    expect(c.checkPlacement('wire', { end1: 'M1.A1', end2: 'M1.A1' }).ok).toBe(false);
    expect(c.checkPlacement('wire', { end1: 'M1.A1', end2: 'M7.Z99' }).ok).toBe(false);
  });

  it('frees the holes of a removed part', () => {
    const c = freshCircuit();
    const p = c.addPart('wire', { end1: 'M1.A1', end2: 'M1.A5' });
    expect(c.removePart(p.id)).toBe(true);
    expect(c.occupantOf('M1.A1')).toBeNull();
  });

  it('always includes the pre-installed wiring in the netlist (8 bridges, 2 supply wires, 6 strip links)', () => {
    const n = freshCircuit().toNetlist({ powerOn: true });
    expect(n.elements.filter((e) => e.kind === 'conductor' && e.fixed)).toHaveLength(16);
  });

  it('refuses parts in holes used by a bridge wire', () => {
    const v = freshCircuit().checkPlacement('wire', { end1: 'R1.+31', end2: 'M1.J31' });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(problemText(v.problem)).toMatch(/bridge wire/);
  });
});

describe('an LED with its resistor', () => {
  it('lights with the power on and stays dark with it off', () => {
    const c = ledWithResistor();
    expect(ledState(simulate(c, true), 'led-2')).toBe('lit');
    expect(ledState(simulate(c, false), 'led-2')).toBe('off');
  });

  it('keeps an LED placed the wrong way round dark', () => {
    const c = freshCircuit();
    c.addPart('resistor', { lead1: 'R3.+22', lead2: 'M4.B23' });
    c.addPart('led', { anode: 'R4.-28', cathode: 'M4.D23' });
    expect(ledState(simulate(c), 'led-2')).toBe('off');
  });

  it('flags an LED without its resistor as overloaded', () => {
    const c = freshCircuit();
    c.addPart('led', { anode: 'R3.+44', cathode: 'R3.-44' });
    const r = simulate(c);
    expect(ledState(r, 'led-1')).toBe('overloaded');
    expect(r.allWarnings.some((w) => w.code === 'led-overloaded')).toBe(true);
  });

  it('keeps the LED off when resistor and LED are in different columns', () => {
    const c = freshCircuit();
    c.addPart('resistor', { lead1: 'R2.+10', lead2: 'M3.C12' });
    c.addPart('led', { anode: 'M3.C13', cathode: 'R3.-15' });
    expect(ledState(simulate(c), 'led-2')).toBe('off');
  });

  it('lights the LED when a wire bridges the two columns', () => {
    const c = freshCircuit();
    c.addPart('resistor', { lead1: 'R2.+10', lead2: 'M3.C12' });
    c.addPart('led', { anode: 'M3.C50', cathode: 'R3.-52' });
    c.addPart('wire', { end1: 'M3.E12', end2: 'M3.E50' });
    expect(ledState(simulate(c), 'led-2')).toBe('lit');
  });

  it('works with any + line and any - line, because all rails are tied together', () => {
    const c = freshCircuit();
    c.addPart('resistor', { lead1: 'R4.+46', lead2: 'M1.H46' });
    c.addPart('led', { anode: 'M1.J46', cathode: 'R2.-58' });
    expect(ledState(simulate(c), 'led-2')).toBe('lit');
  });

  it('works from the left half of a + line to the right half of a - line, thanks to the bridges', () => {
    const c = freshCircuit();
    c.addPart('resistor', { lead1: 'R4.+16', lead2: 'M4.H16' });
    c.addPart('led', { anode: 'M4.J16', cathode: 'R4.-55' });
    expect(ledState(simulate(c), 'led-2')).toBe('lit');
  });
});

describe('layout', () => {
  it('gives every hole a unique drawing position', () => {
    const bb = createBreadboard();
    const layout = computeLayout(bb);
    expect(layout.hole.size).toBe(bb.holes.size);
    const seen = new Set<string>();
    layout.hole.forEach((p, id) => {
      const key = `${p.x},${p.y}`;
      expect(seen.has(key), `duplicate position for ${id}`).toBe(false);
      seen.add(key);
    });
  });

  it('draws rows E and F three pitches apart across the channel', () => {
    const layout = computeLayout(createBreadboard());
    const e = layout.hole.get('M1.E1');
    const f = layout.hole.get('M1.F1');
    expect((f?.y ?? 0) - (e?.y ?? 0)).toBeCloseTo(3 * layout.pitch, 9);
  });

  it('draws row A above row J, and the red (+) line above the blue (-) line', () => {
    const h = computeLayout(createBreadboard()).hole;
    const y = (id: string) => h.get(id)?.y ?? NaN;
    expect(y('M1.A1')).toBeLessThan(y('M1.J1'));
    expect(y('M1.J1')).toBeLessThan(y('R1.+3'));
    expect(y('R1.+3')).toBeLessThan(y('R1.-3'));
    expect(y('R1.-3')).toBeLessThan(y('M2.A1'));
  });
});
