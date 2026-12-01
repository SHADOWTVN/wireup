/**
 * After the supply trips (overcurrent or short), no per-part current warnings: no current flows, so
 * "LED overloaded" or "output overloaded" would describe currents that are not there. Without a trip
 * they are still reported. Real circuits, not text samples.
 */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import { findings } from '../src/explain/warnings';
import { simulateBench } from '../src/sim/bench';
import type { LedState } from '../src/sim/engine';
import { addWire, freeHoleBeside, freeRailHole, freshCircuit, poweredChip, tie } from './helpers';

/** LEDs straight across the + and ground lines, spread over the power strips: each about 170 mA. */
function ledsAcrossRails(c: Circuit, n: number) {
  const leds = [];
  for (let k = 0; k < n; k++) leds.push(c.addPart('led', { anode: freeRailHole(c, '+', 1 + (k % 4)), cathode: freeRailHole(c, '-', 1 + (k % 4)) }));
  return leds;
}
/** A 74HC04 with output 1Y at 1 driving an LED straight to ground: the output and the LED both overloaded. */
function overloadedOutput(c: Circuit) {
  const inv = poweredChip('ic7404', 'M3.E20', c);
  tie(c, inv.hole(1), 0);
  return c.addPart('led', { anode: freeHoleBeside(c, inv.hole(2)), cathode: freeRailHole(c, '-', 3) });
}
const run = (c: Circuit) => {
  const r = simulateBench(c, { powerOn: true });
  return { r, sim: r.allWarnings.map((w) => w.code), list: findings(c.breadboard, c.getParts(), r, true).map((f) => f.warning.code) };
};

describe('no trip: per-part current warnings are reported', () => {
  it('one LED across the rails: about 170 mA, reported as overloaded, and the supply stays on', () => {
    const c = freshCircuit();
    const [led] = ledsAcrossRails(c, 1);
    const { r, sim, list } = run(c);
    expect(r.supply.status).toBe('on');
    expect((r.element(led.id) as LedState).state).toBe('overloaded');
    expect(sim).toEqual(['led-overloaded']);
    expect(list).toEqual(['led-overloaded']);
  });

  it('a chip output driving an LED to ground: both the output and the LED are reported', () => {
    const c = freshCircuit();
    overloadedOutput(c);
    const { r, list } = run(c);
    expect(r.supply.status).toBe('on');
    expect(list).toContain('led-overloaded');
    expect(list).toContain('output-overloaded');
  });
});

describe('overcurrent trip: only the trip is reported', () => {
  it('twenty LEDs across the rails (about 3.4 A): supply-overcurrent alone, every LED off', () => {
    const c = freshCircuit();
    const leds = ledsAcrossRails(c, 20);
    const { r, sim, list } = run(c);
    expect([r.supply.status, r.supply.trip]).toEqual(['overload', 'overcurrent']);
    expect(leds.every((l) => (r.element(l.id) as LedState).state === 'off')).toBe(true);
    expect(sim).toEqual(['supply-overcurrent']);
    expect(list).toEqual(['supply-overcurrent']);
  });

  it('the same with an overloaded chip output on the board: no output or LED warnings either', () => {
    const c = freshCircuit();
    ledsAcrossRails(c, 20);
    overloadedOutput(c);
    const { r, list } = run(c);
    expect(r.supply.trip).toBe('overcurrent');
    expect(list).not.toContain('led-overloaded');
    expect(list).not.toContain('output-overloaded');
    expect(list).toContain('supply-overcurrent');
  });
});

describe('short circuit: the same rule', () => {
  it('a wire from + to ground with an LED across the rails and an overloaded output: only the short', () => {
    const c = freshCircuit();
    ledsAcrossRails(c, 1);
    overloadedOutput(c);
    addWire(c, freeRailHole(c, '+', 2), freeRailHole(c, '-', 2));
    const { r, sim, list } = run(c);
    expect([r.supply.status, r.supply.trip]).toEqual(['overload', 'short']);
    expect(sim).toEqual(['short-circuit']);
    expect(list).not.toContain('led-overloaded');
    expect(list).not.toContain('output-overloaded');
    expect(list).toContain('short-circuit');
  });
});
