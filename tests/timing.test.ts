/** Relay delays (example values) and the clock, on a relay whose coil + wire is added and removed between moments. */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import type { Part } from '../src/components/catalog';
import { simulateBench } from '../src/sim/bench';
import { advance, createTimeState, RELAY_TIMING, resetClock } from '../src/sim/timing';
import { addRelay, addWire, freshCircuit } from './helpers';

const solver = (c: Circuit) => (relays: Record<string, boolean>) => simulateBench(c, { powerOn: true, fixedRelays: relays });

/** A relay at M4.E30 with its row-F coil pin on ground; `feed()` wires its row-E coil pin to +, `cut()` removes that wire. */
function relayOnWires() {
  const c = freshCircuit();
  const rel = addRelay(c, 'M4.E30');
  addWire(c, 'M4.J30', 'R4.-36');
  let feed: Part | null = null;
  return {
    c,
    rel,
    feed: () => (feed = addWire(c, 'M4.A30', 'R3.+36')),
    cut: () => {
      if (feed) c.removePart(feed.id);
      feed = null;
    },
  };
}

describe('relay timing', () => {
  it('uses example delays: 5 ms to pull in, 3 ms to drop out', () => {
    expect(RELAY_TIMING).toEqual({ pullInMs: 5, dropOutMs: 3 });
  });

  it('pulls in 5 ms after the coil gets current, and drops out 3 ms after it loses it', () => {
    const { c, rel, feed, cut } = relayOnWires();
    const st = createTimeState();
    feed();
    const on = advance(st, c, 10, solver(c));
    expect(on.events.map((e) => [e.relayId, e.t, e.energized])).toEqual([[rel.id, 5, true]]);
    cut();
    const off = advance(st, c, 20, solver(c));
    expect(off.events.map((e) => [e.t, e.energized])).toEqual([[13, false]]);
  });

  it('records the coil current for the time graph', () => {
    const { c, rel, feed } = relayOnWires();
    const st = createTimeState();
    feed();
    advance(st, c, 10, solver(c));
    expect(st.trace[rel.id].map((s) => [s.t, Math.round(s.currentA * 1000)])[0]).toEqual([0, 100]);
  });

  it('does not move a relay whose coil current stops before the pull-in delay is over', () => {
    const { c, rel, feed, cut } = relayOnWires();
    const st = createTimeState();
    feed();
    advance(st, c, 3, solver(c)); // current for only 3 ms
    cut();
    const { events } = advance(st, c, 20, solver(c));
    expect(events).toEqual([]);
    expect(st.relays[rel.id].energized).toBe(false);
  });

  it('can restart the clock at 0 without changing any relay', () => {
    const { c, rel, feed, cut } = relayOnWires();
    const st = createTimeState();
    feed();
    advance(st, c, 6, solver(c)); // pulled in at 5
    cut();
    advance(st, c, 7, solver(c)); // current cut at 6 ms: drop-out due at 9
    resetClock(st);
    expect(st.t).toBe(0);
    expect(st.relays[rel.id]).toEqual({ energized: true, pendingAt: 2 });
  });
});
