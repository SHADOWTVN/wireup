/** Editing: placing and moving parts by clicking holes (src/ui/editor.ts). */
import { describe, expect, it } from 'vitest';
import { clickHole, firstInstruction, pendingAfterRemove, startMove, type ClickOutcome, type Pending } from '../src/ui/editor';
import { render } from '../src/i18n';
import { addRelay, freshCircuit, ledState, ledWithResistor, say, shown, simulate } from './helpers';

/** Click a sequence of holes with one tool; return every outcome. */
function clicks(c: ReturnType<typeof freshCircuit>, tool: Parameters<typeof clickHole>[2], holes: string[], start: Pending | null = null, props = {}) {
  let pending = start;
  const outcomes: ClickOutcome[] = [];
  for (const h of holes) {
    const o = clickHole(c, pending, tool, h, props);
    outcomes.push(o);
    pending = o.kind === 'pending' || o.kind === 'refused' ? o.pending : null;
  }
  return outcomes;
}

describe('placing parts', () => {
  it('places a wire with two clicks, in the wire colour chosen', () => {
    const c = freshCircuit();
    const [first, second] = clicks(c, 'wire', ['M2.A10', 'M2.A20'], null, { color: 'yellow' });
    expect(first.kind).toBe('pending');
    expect(shown(second)).toMatchObject({ kind: 'placed', message: 'Wire 1 placed.' });
    expect(c.getParts()[0]).toMatchObject({ type: 'wire', pins: { end1: 'M2.A10', end2: 'M2.A20' }, props: { color: 'yellow' } });
  });

  it('asks for the long leg first when placing an LED, then the short leg', () => {
    const c = freshCircuit();
    const [first] = clicks(c, 'led', ['M4.B44', 'R4.-47']);
    expect(say(first.message)).toBe('Long leg (+) goes in M4.B44. Now click a hole for the short leg (−).');
    expect(c.getParts()[0].pins).toEqual({ anode: 'M4.B44', cathode: 'R4.-47' });
  });

  it('places a switch from COM and 1, works out 0, and refuses a wrong second click with a reason', () => {
    const c = freshCircuit();
    const [first, wrong, right] = clicks(c, 'microswitch', ['M4.B30', 'M4.B31', 'M4.B32']);
    expect(say(first.message)).toMatch(/2 holes away in a straight line/);
    expect(wrong.kind).toBe('refused');
    expect(say(wrong.message)).toMatch(/must be 2 holes from/);
    expect(right.kind).toBe('placed');
    expect(c.getParts()[0].pins).toEqual({ COM: 'M4.B30', '1': 'M4.B32', '0': 'M4.B34' });
  });

  it('refuses occupied holes, bridge-wire holes, and the same hole twice', () => {
    const c = freshCircuit();
    clicks(c, 'wire', ['M2.A10', 'M2.A20']);
    expect(say(clickHole(c, null, 'wire', 'M2.A10').message)).toBe('Hole M2.A10 already has a lead in it. Pick an empty hole.');
    expect(say(clickHole(c, null, 'wire', 'R1.+31').message)).toBe('Hole R1.+31 holds one end of a pre-installed bridge wire. Pick an empty hole.');
    const [, same] = clicks(c, 'wire', ['M3.A1', 'M3.A1']);
    expect(shown(same)).toMatchObject({ kind: 'refused', message: 'Pick a different hole for the second end.' });
  });
});

describe('placing chips by their upper-left pin', () => {
  it('puts pin 14 of a 14-pin chip in the clicked hole, the chip to the right, pin 1 across the channel', () => {
    const c = freshCircuit();
    const o = clickHole(c, null, 'ic7408', 'M2.E30');
    expect(o.kind).toBe('placed');
    const pins = c.getParts()[0].pins;
    expect(pins['14']).toBe('M2.E30');
    expect(pins['8']).toBe('M2.E36');
    expect(pins['1']).toBe('M2.F30');
    expect(pins['7']).toBe('M2.F36');
  });

  it('puts pin 16 of a 16-pin chip in the clicked hole, the chip to the right, pin 1 across the channel', () => {
    const c = freshCircuit();
    const o = clickHole(c, null, 'ic4511', 'M3.E5');
    expect(o.kind).toBe('placed');
    const pins = c.getParts()[0].pins;
    expect(pins['16']).toBe('M3.E5');
    expect(pins['9']).toBe('M3.E12');
    expect(pins['1']).toBe('M3.F5');
    expect(pins['8']).toBe('M3.F12');
  });

  it('puts the highest-numbered pin in the clicked hole for 20- and 28-pin chips too', () => {
    const c = freshCircuit();
    expect(clickHole(c, null, 'ic74573', 'M2.E10').kind).toBe('placed');
    expect(c.getParts()[0].pins['20']).toBe('M2.E10');
    expect(clickHole(c, null, 'ic62256', 'M4.D10').kind).toBe('placed');
    expect(c.getParts()[1].pins['28']).toBe('M4.D10');
    expect(c.getParts()[1].pins['1']).toBe('M4.H10');
  });

  it('tells the user which hole to click', () => {
    expect(say(firstInstruction('ic7408'))).toMatch(/upper-left pin \(pin 14, next to the notch\) in row E/);
    expect(say(firstInstruction('ic62256'))).toMatch(/upper-left pin \(pin 28, next to the notch\) in row D/);
  });

  it('refuses a click that does not fit, places nothing, and says why', () => {
    const c = freshCircuit();
    const offBoard = clickHole(c, null, 'ic4511', 'M2.E58');
    expect(shown(offBoard)).toMatchObject({ kind: 'refused', message: 'The chip would go off the board: it needs 8 columns from the clicked hole to the right.' });
    const noStraddle = clickHole(c, null, 'ic7408', 'M2.F30');
    expect(noStraddle.kind).toBe('refused');
    expect(say(noStraddle.message)).toMatch(/in row E, just above the central channel, so the chip straddles it/);
    expect(clickHole(c, null, 'ic7408', 'R2.+10').kind).toBe('refused');
    c.addPart('wire', { end1: 'M3.F23', end2: 'M3.J40' });
    const overlap = clickHole(c, null, 'ic7408', 'M3.E20');
    expect(shown(overlap)).toMatchObject({ kind: 'refused', message: 'Hole M3.F23 already has a lead in it.' });
    expect(c.getParts().map((p) => p.type)).toEqual(['wire']);
  });

  it('moves a placed chip by its upper-left pin as well', () => {
    const c = freshCircuit();
    clickHole(c, null, 'ic7404', 'M2.E10');
    const chip = c.getParts()[0];
    const start = startMove(c, chip.id);
    expect(say(start?.message)).toMatch(/Click the new hole for its upper-left pin \(pin 14, in row E\)/);
    const done = clickHole(c, start?.pending ?? null, 'ic7404', 'M2.E40');
    expect(done.kind).toBe('moved');
    expect(c.getPart(chip.id)?.pins['14']).toBe('M2.E40');
    expect(c.getPart(chip.id)?.pins['1']).toBe('M2.F40');
  });
});

describe('move messages', () => {
  /** Move a part by clicking `holes` after Move; the outcome's message in English and in Greek. */
  const moveText = (c: ReturnType<typeof freshCircuit>, partId: string, holes: string[]) => {
    let pending = startMove(c, partId)?.pending ?? null;
    let last: ClickOutcome | null = null;
    for (const h of holes) {
      last = clickHole(c, pending, c.getPart(partId)!.type, h);
      pending = last.kind === 'pending' || last.kind === 'refused' ? last.pending : null;
    }
    expect(last?.kind).toBe('moved');
    return { en: render(last!.message, 'en'), el: render(last!.message, 'el') };
  };
  const nestedBrackets = /\([^)]*\(/;

  it('names only the upper-left pin when a chip moves, in both languages', () => {
    const c = freshCircuit();
    clickHole(c, null, 'ic7408', 'M4.E30');
    const { en, el } = moveText(c, c.getParts()[0].id, ['M4.E45']);
    expect(en).toBe('U1 moved: pin 14 M4.E30 → M4.E45. Its connections now follow the new holes.');
    expect(el).toContain('14: M4.E30 → M4.E45');
    expect(el).not.toMatch(nestedBrackets);
    expect(el).not.toContain('M4.F30');
    expect(el.length).toBeLessThan(120);
  });

  it('does the same for a 28-pin chip and for a relay', () => {
    const c = freshCircuit();
    clickHole(c, null, 'ic62256', 'M4.D10');
    expect(moveText(c, c.getParts()[0].id, ['M4.D30']).en).toBe('U1 moved: pin 28 M4.D10 → M4.D30. Its connections now follow the new holes.');
    const relay = addRelay(c, 'M2.E10');
    const { en, el } = moveText(c, relay.id, ['M2.E30']);
    expect(en).toBe('Relay 1 moved: coil M2.E10 → M2.E30. Its connections now follow the new holes.');
    expect(el).toContain('M2.E10 → M2.E30');
    expect(el).not.toMatch(nestedBrackets);
  });

  it('still lists each pin of a small part, without nested brackets in Greek', () => {
    const c = ledWithResistor();
    const led = c.getParts()[1];
    const { en, el } = moveText(c, led.id, ['M3.D40', 'R3.-41']);
    expect(en).toBe('LED 1 moved: long leg (+) M3.D12 → M3.D40; short leg (−) R3.-15 → R3.-41. Its connections now follow the new holes.');
    expect(el).toContain('M3.D12 → M3.D40');
    expect(el).toContain('R3.-15 → R3.-41');
    expect(el).not.toMatch(/\([^)]*\([^)]*\)[^)]*\)/);
  });
});

describe('moving parts', () => {
  it('moves a part to new holes, keeps its id and colour, and reports each pin that changed', () => {
    const c = ledWithResistor();
    const led = c.getParts()[1];
    expect(ledState(simulate(c), led.id)).toBe('lit');
    const start = startMove(c, led.id);
    expect(say(start?.message)).toMatch(/^Moving LED 1\. Click the new hole for its long leg \(\+\)/);
    const [, done] = clicks(c, 'led', ['M3.D40', 'R3.-41'], start?.pending ?? null);
    expect(shown(done)).toMatchObject({ kind: 'moved', partId: led.id });
    expect(say(done.message)).toBe('LED 1 moved: long leg (+) M3.D12 → M3.D40; short leg (−) R3.-15 → R3.-41. Its connections now follow the new holes.');
    expect(c.getPart(led.id)?.props.color).toBe('red');
    // The connections really follow: column 40 is not fed by the resistor, so the LED goes dark.
    expect(ledState(simulate(c), led.id)).toBe('off');
  });

  it('lets a moved part reuse its own old hole', () => {
    const c = freshCircuit();
    clicks(c, 'wire', ['M2.A10', 'M2.A20']);
    const w = c.getParts()[0];
    const [, done] = clicks(c, 'wire', ['M2.A20', 'M2.A30'], startMove(c, w.id)?.pending ?? null);
    expect(done.kind).toBe('moved');
    expect(c.getPart(w.id)?.pins).toEqual({ end1: 'M2.A20', end2: 'M2.A30' });
  });

  it('refuses to move a part onto another part’s hole, and leaves it where it was', () => {
    const c = ledWithResistor();
    const [resistor, led] = c.getParts();
    const o = clickHole(c, startMove(c, led.id)?.pending ?? null, 'led', resistor.pins.lead2);
    expect(o.kind).toBe('refused');
    expect(c.getPart(led.id)?.pins).toEqual({ anode: 'M3.D12', cathode: 'R3.-15' });
  });

  it('says nothing changed when a part is put back in the same holes', () => {
    const c = ledWithResistor();
    const led = c.getParts()[1];
    const [, done] = clicks(c, 'led', ['M3.D12', 'R3.-15'], startMove(c, led.id)?.pending ?? null);
    expect(shown(done)).toMatchObject({ kind: 'moved', message: 'LED 1 is back in the same holes; nothing changed.' });
  });
});

describe('removing a part during a move', () => {
  it('Delete during a move cancels it: the next click works normally, with no "There is no part"', () => {
    const c = freshCircuit();
    const w = c.addPart('wire', { end1: 'M3.A10', end2: 'M3.A20' });
    const moving = startMove(c, w.id)!.pending;
    c.removePart(w.id); // Delete, or Remove in the Parts panel
    const after = pendingAfterRemove(moving, w.id);
    expect(after).toBeNull();
    // The next click on the board starts a new wire, as the Wire tool does.
    const next = clickHole(c, after, 'wire', 'M3.A30');
    expect(next.kind).toBe('pending');
    expect(say(next.message)).not.toMatch(/There is no part/);
    const done = clickHole(c, (next as { pending: Pending }).pending, 'wire', 'M3.A40');
    expect(done.kind).toBe('placed');
  });

  it('removing a different part keeps the move, and keeps a new placement', () => {
    const c = freshCircuit();
    const w1 = c.addPart('wire', { end1: 'M3.A10', end2: 'M3.A20' });
    const w2 = c.addPart('wire', { end1: 'M3.B30', end2: 'M3.B40' });
    const moving = startMove(c, w1.id)!.pending;
    c.removePart(w2.id);
    expect(pendingAfterRemove(moving, w2.id)).toBe(moving);
    const placing = clickHole(c, null, 'wire', 'M3.C50');
    const p = (placing as { pending: Pending }).pending;
    expect(pendingAfterRemove(p, w1.id)).toBe(p);
    expect(pendingAfterRemove(null, w1.id)).toBeNull();
  });
});

