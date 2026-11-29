/**
 * Regression tests for relay contacts under load: LEDs, a chip input, another relay's coil, the relay's
 * own coil, and a short between + and ground.
 *
 * UNVERIFIED: the relay has no datasheet and there is no bench checklist. Every expectation comes from the
 * relay's labelled example values (src/components/relay.ts: coil 50 ohms, pulls in at 75 mA, drops out at
 * 10 mA; src/sim/timing.ts: 5 ms to pull in, 3 ms to drop out) and from the README ("a short through ... a
 * relay contact is found only with the power on"). The contacts are ideal: no resistance, bounce or rating.
 */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import type { Part } from '../src/components/catalog';
import { findings } from '../src/explain/warnings';
import { simulateBench } from '../src/sim/bench';
import type { LedState } from '../src/sim/engine';
import { advance, createTimeState, type TimeState } from '../src/sim/timing';
import { addRelay, freeHoleBeside, freeRailHole, freshCircuit, join, poweredChip, tie } from './helpers';

const solver = (c: Circuit, powerOn = true) => (relays: Record<string, boolean>) => simulateBench(c, { powerOn, fixedRelays: relays, random: () => 0.25 });
/** Run the clock to `t` ms; the relay moves on the way, as [relay, ms, energized]. */
const runTo = (st: TimeState, c: Circuit, t: number, names: Record<string, string>, powerOn = true) => {
  const { result, events } = advance(st, c, t, solver(c, powerOn));
  return { result, events: events.map((e) => [names[e.relayId], e.t, e.energized]) };
};
/** A 220 ohm resistor from a contact's group, then an LED to ground below module 2. */
function ledOn(c: Circuit, contactHole: string, col: number) {
  c.addPart('resistor', { lead1: freeHoleBeside(c, contactHole), lead2: `M2.C${col}` });
  return c.addPart('led', { anode: `M2.D${col}`, cathode: freeRailHole(c, '-', 2) });
}
const ledState = (r: ReturnType<typeof simulateBench>, led: Part) => (r.element(led.id) as LedState).state;

describe('a contact carrying an LED current', () => {
  it('released: the rest contact lights its LED; energized: the active one does, 5 ms after the coil gets current', () => {
    const c = freshCircuit();
    const rel = addRelay(c, 'M4.E10');
    tie(c, rel.pins.poleE, 1);
    const rest = ledOn(c, rel.pins.restE, 50);
    const active = ledOn(c, rel.pins.activeE, 54);
    const st = createTimeState();
    let r = runTo(st, c, 10, { [rel.id]: 'K1' });
    expect([ledState(r.result, rest), ledState(r.result, active)]).toEqual(['lit', 'off']);
    expect(r.events).toEqual([]);
    tie(c, rel.pins.coilE, 1);
    tie(c, rel.pins.coilF, 0);
    r = runTo(st, c, 14.9, { [rel.id]: 'K1' }); // under 5 ms of coil current
    expect([ledState(r.result, rest), ledState(r.result, active)]).toEqual(['lit', 'off']);
    r = runTo(st, c, 20, { [rel.id]: 'K1' });
    expect(r.events).toEqual([['K1', 15, true]]);
    expect([ledState(r.result, rest), ledState(r.result, active)]).toEqual(['off', 'lit']);
  });
});

describe('a contact switching a chip input', () => {
  it('pole to a 74HC04 input, rest to ground, active to +: the input is 0, then 1 once the relay pulls in, never undefined', () => {
    const c = freshCircuit();
    const inv = poweredChip('ic7404', 'M2.E20', c);
    const rel = addRelay(c, 'M4.E10');
    tie(c, rel.pins.restF, 0);
    tie(c, rel.pins.activeF, 1);
    join(c, rel.pins.poleF, inv.hole(1));
    tie(c, rel.pins.coilE, 1);
    tie(c, rel.pins.coilF, 0);
    const st = createTimeState();
    const at = (t: number) => runTo(st, c, t, { [rel.id]: 'K1' }).result.chips[inv.chip.id];
    for (const t of [1, 2, 3, 4, 4.9]) expect([t, at(t).inputs['1'], at(t).outputs['2']]).toEqual([t, 0, '1']);
    for (const t of [5, 6, 10]) expect([t, at(t).inputs['1'], at(t).outputs['2']]).toEqual([t, 1, '0']);
  });
});

describe('a contact feeding another relay', () => {
  it('K1 pulls in at 5 ms and feeds K2, which pulls in 5 ms later; cutting K1 drops it 3 ms later, and K2 3 ms after that', () => {
    const c = freshCircuit();
    const k1 = addRelay(c, 'M4.E10');
    const k2 = addRelay(c, 'M4.E30');
    const names = { [k1.id]: 'K1', [k2.id]: 'K2' };
    tie(c, k1.pins.poleE, 1);
    join(c, k1.pins.activeE, k2.pins.coilE);
    tie(c, k2.pins.coilF, 0);
    tie(c, k1.pins.coilF, 0);
    const feed = tie(c, k1.pins.coilE, 1);
    const st = createTimeState();
    expect(runTo(st, c, 20, names).events).toEqual([['K1', 5, true], ['K2', 10, true]]);
    c.removePart(feed.id);
    expect(runTo(st, c, 40, names).events).toEqual([['K1', 23, false], ['K2', 26, false]]);
  });
});

describe('a relay holding itself in through its own contact', () => {
  it('a short feed pulls it in; it stays in without the feed; cutting the hold drops it after 3 ms', () => {
    const c = freshCircuit();
    const rel = addRelay(c, 'M4.E10');
    const names = { [rel.id]: 'K1' };
    tie(c, rel.pins.coilF, 0);
    const hold = tie(c, rel.pins.poleE, 1);
    join(c, rel.pins.activeE, rel.pins.coilE);
    const feed = tie(c, rel.pins.coilE, 1);
    const st = createTimeState();
    expect(runTo(st, c, 10, names).events).toEqual([['K1', 5, true]]);
    c.removePart(feed.id);
    const held = runTo(st, c, 50, names);
    expect(held.events).toEqual([]);
    expect(held.result.relays[rel.id].energized).toBe(true);
    expect(held.result.relays[rel.id].coilCurrentA).toBeCloseTo(0.1, 6);
    c.removePart(hold.id);
    expect(runTo(st, c, 60, names).events).toEqual([['K1', 53, false]]);
  });
});

describe('a contact joining + and ground (README: found only with the power on)', () => {
  /** Pole on +, active contact on ground: a short whenever the relay is in. */
  function shortingRelay() {
    const c = freshCircuit();
    const rel = addRelay(c, 'M4.E10');
    tie(c, rel.pins.poleE, 1);
    tie(c, rel.pins.activeE, 0);
    tie(c, rel.pins.coilE, 1);
    tie(c, rel.pins.coilF, 0);
    return { c, rel };
  }
  const codes = (c: Circuit, r: ReturnType<typeof simulateBench>, powerOn: boolean) => findings(c.breadboard, c.getParts(), r, powerOn).map((f) => f.warning.code);

  it('with the power off, the wiring check cannot see it', () => {
    const { c } = shortingRelay();
    expect(codes(c, simulateBench(c, { powerOn: false }), false)).not.toContain('short-circuit');
  });

  it('with the power on: no short while released; a short, reported as danger, once the relay is in', () => {
    const { c, rel } = shortingRelay();
    const released = solver(c)({ [rel.id]: false });
    expect(released.supply.status).toBe('on');
    expect(codes(c, released, true)).not.toContain('short-circuit');
    const pulledIn = solver(c)({ [rel.id]: true });
    expect(pulledIn.supply.status).toBe('overload');
    expect(codes(c, pulledIn, true)).toContain('short-circuit');
  });

  it('the overload cuts the coil current too, so the relay drops out after 3 ms, the power comes back, and it buzzes', () => {
    const { c, rel } = shortingRelay();
    const st = createTimeState();
    expect(runTo(st, c, 20, { [rel.id]: 'K1' }).events).toEqual([
      ['K1', 5, true],
      ['K1', 8, false],
      ['K1', 13, true],
      ['K1', 16, false],
    ]);
  });
});
