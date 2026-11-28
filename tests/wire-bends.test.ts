/** Bendable wires: corners are shape only; only a wire's two ends connect. */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import {
  bendTarget,
  cancelBendDrag,
  clickHole,
  dragPath,
  finishBendDrag,
  movedEnough,
  nearestHole,
  removeCorner,
  removeLastBend,
  startBendDrag,
  startMove,
  type ClickOutcome,
  type Pending,
} from '../src/ui/editor';
import { describePart } from '../src/ui/describe';
import { computeLayout, type Point } from '../src/ui/layout';
import { freshCircuit, ledState, say, shown, simulate } from './helpers';

/** Clicks as [hole, shift?]; returns every outcome. */
function draw(c: Circuit, steps: [string, boolean?][], start: Pending | null = null) {
  let pending = start;
  const out: ClickOutcome[] = [];
  for (const [hole, shift] of steps) {
    const o = clickHole(c, pending, 'wire', hole, { color: 'yellow' }, { shift: !!shift });
    out.push(o);
    pending = o.kind === 'pending' || o.kind === 'refused' ? o.pending : null;
  }
  return { out, pending };
}

describe('bendable wires', () => {
  it('draws A1 → C1 → C6 → C7 → H10 with three corners (Shift+click) and ends in A1 and H10', () => {
    const c = freshCircuit();
    const { out } = draw(c, [['M2.A1'], ['M2.C1', true], ['M2.C6', true], ['M2.C7', true], ['M2.H10']]);
    expect(say(out[0].message)).toMatch(/Shift\+click the holes where it should turn/);
    expect(say(out[1].message)).toMatch(/^Corner 1 at M2\.C1\./);
    expect(out[4].kind).toBe('placed');
    const w = c.getParts()[0];
    expect(w.pins).toEqual({ end1: 'M2.A1', end2: 'M2.H10' });
    expect(w.props.bends).toEqual(['M2.C1', 'M2.C6', 'M2.C7']);
  });

  it('does not connect at its corners: the holes it bends over stay free and unconnected', () => {
    const c = freshCircuit();
    // Wire from + to M2.A30, bending over M2.C20 on the way.
    draw(c, [['R1.+19'], ['M2.C20', true], ['M2.A30']]);
    expect(c.occupantOf('M2.C20')).toBeNull();
    // An LED fed from column 20 stays dark: the corner does not touch the hole.
    c.addPart('resistor', { lead1: 'M2.D20', lead2: 'M2.F20' });
    c.addPart('led', { anode: 'M2.H20', cathode: 'R2.-21' });
    const r = simulate(c);
    expect(r.sameGroup('M2.top.20', 'SUPPLY+')).toBe(false);
    expect(ledState(r, 'led-3')).toBe('off');
  });

  it('may bend over a hole that already holds another part', () => {
    const c = freshCircuit();
    c.addPart('wire', { end1: 'M2.C5', end2: 'M2.C9' });
    const { out } = draw(c, [['M2.A1'], ['M2.C5', true], ['M2.A10']]);
    expect(out[2].kind).toBe('placed');
  });

  it('refuses the same corner twice in a row, and Backspace removes the last corner', () => {
    const c = freshCircuit();
    const { out, pending } = draw(c, [['M2.A1'], ['M2.C1', true], ['M2.C1', true], ['M2.C6', true]]);
    expect(out[2].kind).toBe('refused');
    expect(pending?.bends).toEqual(['M2.C1', 'M2.C6']);
    const back = removeLastBend(pending);
    expect(back?.pending.bends).toEqual(['M2.C1']);
    expect(removeLastBend({ type: 'wire', clicks: ['M2.A1'], bends: [] })).toBeNull();
  });

  it('keeps its shape when saved and loaded', () => {
    const c = freshCircuit();
    draw(c, [['M2.A1'], ['M2.C1', true], ['M2.C6', true], ['M2.H10']]);
    const saved = c.serialize();
    const d = freshCircuit();
    d.load(saved);
    expect(d.getParts()[0].props.bends).toEqual(['M2.C1', 'M2.C6']);
  });

  it('refuses a corner at a hole that does not exist', () => {
    const c = freshCircuit();
    expect(() => c.addPart('wire', { end1: 'M2.A1', end2: 'M2.A5' }, { bends: ['M2.Z99'] })).toThrow();
  });

  it('can be redrawn with a new shape using Move, and the message says so', () => {
    const c = freshCircuit();
    draw(c, [['M2.A1'], ['M2.C1', true], ['M2.H10']]);
    const w = c.getParts()[0];
    const { out } = draw(c, [['M2.A1'], ['M2.E1', true], ['M2.E10', true], ['M2.H10']], startMove(c, w.id)?.pending ?? null);
    expect(shown(out[3])).toMatchObject({ kind: 'moved', message: 'Wire 1 reshaped; its ends stay in the same holes. Its shape has 2 corners.' });
    expect(c.getPart(w.id)?.props.bends).toEqual(['M2.E1', 'M2.E10']);
  });

  it('lists its corners in the parts list', () => {
    const c = freshCircuit();
    draw(c, [['M2.A1'], ['M2.C1', true], ['M2.C6', true], ['M2.H10']]);
    expect(describePart(c.getParts()[0], c, simulate(c, false))).toBe('Wire 1: first end in M2.A1, second end in M2.H10. Bent at M2.C1, M2.C6.');
  });
});

describe('reshaping a selected wire by dragging', () => {
  /** A wire from M2.A1 to M2.H10 with the given corners, and the board's geometry. */
  function setup(bends: string[] = []) {
    const c = freshCircuit();
    const w = c.addPart('wire', { end1: 'M2.A1', end2: 'M2.H10' }, bends.length ? { bends } : {});
    const layout = computeLayout(c.breadboard);
    const at = (h: string) => layout.hole.get(h) as Point;
    const path = () => [w.pins.end1, ...((c.getPart(w.id)?.props.bends as string[] | undefined) ?? []), w.pins.end2].map(at);
    const between = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    return { c, w, layout, at, path, between, grab: 0.6 * layout.pitch };
  }
  /** What the simulator connects, element by element. */
  const connections = (c: ReturnType<typeof freshCircuit>) =>
    c
      .toNetlist({ powerOn: true })
      .elements.map((e) => JSON.stringify(e))
      .sort();

  it('starts a drag only after the pointer has moved about 4 pixels', () => {
    expect(movedEnough({ x: 0, y: 0 }, { x: 3, y: 0 })).toBe(false);
    expect(movedEnough({ x: 0, y: 0 }, { x: 3, y: 3 })).toBe(true);
  });

  it('grabs a corner near it, the nearest stretch elsewhere, and nothing at either end', () => {
    const { path, at, between, grab } = setup(['M2.C1', 'M2.C6']);
    expect(bendTarget(path(), at('M2.C6'), grab)).toEqual({ kind: 'corner', index: 1 });
    expect(bendTarget(path(), between(at('M2.C1'), at('M2.C6')), grab)).toEqual({ kind: 'segment', index: 1 });
    expect(bendTarget(path(), at('M2.A1'), grab)).toBeNull();
    expect(bendTarget(path(), at('M2.H10'), grab)).toBeNull();
  });

  it('inserts a corner where the wire was grabbed, following the pointer, then snapping to the nearest hole', () => {
    const { c, w, layout, path, at, between, grab } = setup(['M2.C1', 'M2.C6']);
    const target = bendTarget(path(), between(at('M2.C1'), at('M2.C6')), grab);
    const drag = startBendDrag(c, w.id, target!, { x: 0, y: 0 });
    // While dragging, the new corner sits at the pointer, between C1 and C6.
    const pointer = { x: at('M2.E4').x + 2, y: at('M2.E4').y - 3 };
    const drawn = dragPath(c, { ...drag!, at: pointer }, (h) => layout.hole.get(h));
    expect(drawn).toEqual([at('M2.A1'), at('M2.C1'), pointer, at('M2.C6'), at('M2.H10')]);
    expect(c.getPart(w.id)?.props.bends).toEqual(['M2.C1', 'M2.C6']); // nothing stored yet
    const hole = nearestHole(layout.hole, pointer, 2 * layout.pitch);
    expect(hole).toBe('M2.E4');
    const o = finishBendDrag(c, { ...drag!, at: pointer }, hole);
    expect(shown(o)).toEqual({ changed: true, message: 'Corner added at M2.E4; the ends stay in the same holes. Its shape has 3 corners.' });
    expect(c.getPart(w.id)?.props.bends).toEqual(['M2.C1', 'M2.E4', 'M2.C6']);
  });

  it('can bend a straight wire', () => {
    const { c, w, path, between, grab } = setup();
    const target = bendTarget(path(), between(path()[0], path()[1]), grab);
    expect(target).toEqual({ kind: 'segment', index: 0 });
    finishBendDrag(c, startBendDrag(c, w.id, target!, { x: 0, y: 0 })!, 'M2.C8');
    expect(c.getPart(w.id)?.props.bends).toEqual(['M2.C8']);
  });

  it('moves an existing corner', () => {
    const { c, w } = setup(['M2.C1', 'M2.C6']);
    const drag = startBendDrag(c, w.id, { kind: 'corner', index: 1 }, { x: 0, y: 0 });
    expect(say(finishBendDrag(c, drag!, 'M2.E6').message)).toBe('Corner moved to M2.E6; the ends stay in the same holes. Its shape has 2 corners.');
    expect(c.getPart(w.id)?.props.bends).toEqual(['M2.C1', 'M2.E6']);
  });

  it('leaves the wire unchanged when a corner is dropped back where it was, or onto a neighbouring point', () => {
    const { c, w } = setup(['M2.C1', 'M2.C6']);
    const move = startBendDrag(c, w.id, { kind: 'corner', index: 1 }, { x: 0, y: 0 })!;
    expect(shown(finishBendDrag(c, move, 'M2.C6'))).toEqual({ changed: false, message: 'Wire 1 is unchanged.' });
    expect(finishBendDrag(c, move, 'M2.C1').changed).toBe(false);
    const insert = startBendDrag(c, w.id, { kind: 'segment', index: 2 }, { x: 0, y: 0 })!;
    expect(say(finishBendDrag(c, insert, 'M2.H10').message)).toBe('That hole is one of its ends, so a corner there would do nothing. Wire 1 is unchanged.');
    expect(c.getPart(w.id)?.props.bends).toEqual(['M2.C1', 'M2.C6']);
  });

  it('removes a corner on double-click', () => {
    const { c, w } = setup(['M2.C1', 'M2.C6']);
    expect(shown(removeCorner(c, w.id, 0))).toEqual({ changed: true, message: 'Corner at M2.C1 removed; the ends stay in the same holes. Its shape has 1 corner.' });
    expect(c.getPart(w.id)?.props.bends).toEqual(['M2.C6']);
    expect(say(removeCorner(c, w.id, 0).message)).toBe('Corner at M2.C6 removed; the ends stay in the same holes. It is straight now.');
    expect(shown(removeCorner(c, w.id, 0))).toEqual({ changed: false, message: 'There is no corner there.' });
  });

  it('cancels with Escape or a release off the board, leaving the wire unchanged', () => {
    const { c, w } = setup(['M2.C1', 'M2.C6']);
    const drag = startBendDrag(c, w.id, { kind: 'corner', index: 0 }, { x: 0, y: 0 })!;
    expect(shown(cancelBendDrag(c, { ...drag, at: { x: 999, y: 999 } }))).toEqual({ changed: false, message: 'Wire 1 is unchanged.' });
    expect(shown(finishBendDrag(c, drag, null))).toEqual({ changed: false, message: 'Wire 1 is unchanged.' });
    expect(c.getPart(w.id)?.props.bends).toEqual(['M2.C1', 'M2.C6']);
  });

  it('finds no hole far off the board, so letting go there cancels', () => {
    const { layout } = setup();
    expect(nearestHole(layout.hole, { x: -100, y: -100 }, 2 * layout.pitch)).toBeNull();
  });

  it('only drags wires', () => {
    const { c } = setup();
    const r = c.addPart('resistor', { lead1: 'M2.D20', lead2: 'M2.D25' });
    expect(startBendDrag(c, r.id, { kind: 'segment', index: 0 }, { x: 0, y: 0 })).toBeNull();
  });

  it('never moves the wire’s ends or changes any connection, and its corners stay free holes', () => {
    const { c, w } = setup(['M2.C1']);
    c.addPart('resistor', { lead1: 'M2.D20', lead2: 'M2.F20' });
    c.addPart('wire', { end1: 'R1.+19', end2: 'M2.A20' });
    const pinsBefore = { ...w.pins };
    const before = connections(c);
    expect(simulate(c).sameGroup('M2.top.1', 'M2.bot.10')).toBe(true);

    finishBendDrag(c, startBendDrag(c, w.id, { kind: 'segment', index: 1 }, { x: 0, y: 0 })!, 'M2.D20'); // over a resistor lead
    finishBendDrag(c, startBendDrag(c, w.id, { kind: 'corner', index: 0 }, { x: 0, y: 0 })!, 'M2.E5');
    removeCorner(c, w.id, 0);
    cancelBendDrag(c, startBendDrag(c, w.id, { kind: 'corner', index: 0 }, { x: 0, y: 0 })!);

    expect(c.getPart(w.id)?.props.bends).toEqual(['M2.D20']);
    expect(c.getPart(w.id)?.pins).toEqual(pinsBefore);
    expect(connections(c)).toEqual(before);
    expect(simulate(c).sameGroup('M2.top.1', 'M2.bot.10')).toBe(true); // the wire still joins its two ends
    expect(simulate(c).sameGroup('M2.top.5', 'M2.top.1')).toBe(false); // and nothing at its corners
    expect(c.occupantOf('M2.E5')).toBeNull();
    expect(c.occupantOf('M2.D20')).toMatchObject({ kind: 'part', pin: 'lead1' }); // still the resistor's
  });
});
