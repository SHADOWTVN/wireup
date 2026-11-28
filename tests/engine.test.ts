/** Simulation engine, using small hand-made netlists. */
import { describe, expect, it } from 'vitest';
import { LED_MODEL } from '../src/components/catalog';
import { solve, solveLinearSystem, type LedState, type ResistorState } from '../src/sim/engine';
import type { Element, Netlist } from '../src/sim/netlist';

const net = (elements: Element[], on = true): Netlist => ({ supply: { plus: 'P', ground: 'G', volts: 5, on }, elements });
const R = (id: string, a: string, b: string, ohms = 220): Element => ({ id, kind: 'resistor', a, b, ohms });
const D = (id: string, anode: string, cathode: string): Element => ({ id, kind: 'led', anode, cathode, model: LED_MODEL });
const W = (id: string, a: string, b: string): Element => ({ id, kind: 'conductor', a, b });
const led = (r: ReturnType<typeof solve>, id: string) => r.element(id) as LedState;

describe('engine', () => {
  it('gives about 14 mA for 5 V, 220 ohm and an LED', () => {
    const r = solve(net([R('r', 'P', 'X'), D('d', 'X', 'G')]));
    const d = led(r, 'd');
    expect(d.state).toBe('lit');
    expect(Math.abs(d.currentA - 0.014)).toBeLessThan(0.0015);
    expect(d.volts).toBeGreaterThan(1.6);
    expect(d.volts).toBeLessThan(2.0);
    expect(r.supply.currentA).toBeCloseTo(d.currentA, 9);
  });

  it('keeps a reversed LED off and reports it as reversed', () => {
    const r = solve(net([R('r', 'P', 'X'), D('d', 'G', 'X')]));
    expect(led(r, 'd').state).toBe('off');
    expect(led(r, 'd').reverseBiased).toBe(true);
  });

  it('marks an LED straight across 5 V as overloaded', () => {
    const r = solve(net([D('d', 'P', 'G')]));
    expect(led(r, 'd').state).toBe('overloaded');
    expect(r.warnings.some((w) => w.code === 'led-overloaded')).toBe(true);
  });

  it('lights nothing and reports no voltages with the power off', () => {
    const r = solve(net([R('r', 'P', 'X'), D('d', 'X', 'G')], false));
    expect(r.supply.status).toBe('off');
    expect(led(r, 'd').state).toBe('off');
    expect(r.voltageOf('X')).toBeNull();
  });

  it('trips the overload protection for a wire from + to ground', () => {
    const r = solve(net([W('w', 'P', 'G'), R('r', 'P', 'X'), D('d', 'X', 'G')]));
    expect(r.supply.status).toBe('overload');
    expect(led(r, 'd').state).toBe('off');
    expect(r.warnings.some((w) => w.code === 'short-circuit')).toBe(true);
  });

  it('keeps an LED bridged by a wire off while the resistor still conducts', () => {
    const r = solve(net([R('r', 'P', 'X'), D('d', 'X', 'G'), W('w', 'X', 'G')]));
    expect(led(r, 'd').state).toBe('off');
    expect((r.element('r') as ResistorState).currentA).toBeCloseTo(5 / 220, 6);
  });

  it('lights only the forward one of two back-to-back LEDs', () => {
    const r = solve(net([R('r1', 'P', 'A'), D('d1', 'A', 'B'), R('r2', 'B', 'G'), D('d2', 'B', 'A')]));
    expect(led(r, 'd1').state).toBe('lit');
    expect(led(r, 'd2').state).toBe('off');
  });

  it('keeps an LED across a balanced bridge off (both ends at 2.5 V)', () => {
    const r = solve(net([R('r1', 'P', 'A'), R('r2', 'A', 'G'), R('r3', 'P', 'B'), R('r4', 'B', 'G'), D('d', 'A', 'B')]));
    expect(led(r, 'd').state).toBe('off');
    expect(r.voltageOf('A')).toBeCloseTo(2.5, 6);
  });

  it('lights two LEDs in series with 220 ohm, more dimly', () => {
    const r = solve(net([R('r', 'P', 'X'), D('d1', 'X', 'Y'), D('d2', 'Y', 'G')]));
    expect(led(r, 'd1').state).toBe('lit');
    expect(led(r, 'd2').state).toBe('lit');
    expect(led(r, 'd1').currentA).toBeCloseTo((5 - 3.2) / 260, 5);
  });

  it('counts three LEDs in series at 5 V (under 1 mA) as off', () => {
    const r = solve(net([R('r', 'P', 'X'), D('d1', 'X', 'Y'), D('d2', 'Y', 'Z'), D('d3', 'Z', 'G')]));
    for (const id of ['d1', 'd2', 'd3']) expect(led(r, id).state, id).toBe('off');
  });

  it('lights two separate resistor+LED branches, and their currents add up', () => {
    const r = solve(net([R('r1', 'P', 'A'), D('d1', 'A', 'G'), R('r2', 'P', 'B'), D('d2', 'B', 'G')]));
    expect(led(r, 'd1').state).toBe('lit');
    expect(led(r, 'd2').state).toBe('lit');
    expect(r.supply.currentA).toBeCloseTo(led(r, 'd1').currentA + led(r, 'd2').currentA, 9);
  });

  it('reports nodes with no path to the supply as floating', () => {
    const r = solve(net([R('r1', 'P', 'X'), R('r2', 'Y', 'Z')]));
    expect(r.voltageOf('X')).toBeCloseTo(5, 6); // dead-end resistor: no current, full 5 V
    expect(r.voltageOf('Y')).toBeNull();
    expect(r.isFloating('Y')).toBe(true);
    expect(r.voltageOf('never-mentioned')).toBeNull();
  });

  it('solves a 2x2 linear system correctly', () => {
    const x = solveLinearSystem([new Float64Array([2, 1]), new Float64Array([1, 3])], new Float64Array([5, 10]));
    expect(x?.[0]).toBeCloseTo(1, 12);
    expect(x?.[1]).toBeCloseTo(3, 12);
  });
});
