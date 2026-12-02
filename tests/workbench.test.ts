/** The workbench: switching the I/O board's setup, loading a saved circuit, and undo across both. */
import { describe, expect, it } from 'vitest';
import { createBreadboard } from '../src/board/breadboard';
import { createCircuit } from '../src/circuit/circuit';
import { createTracker } from '../src/circuit/history';
import { createWorkbench } from '../src/circuit/workbench';
import { addWire } from './helpers';

const bench = (setup: 'two-cables' | 'three-cables') => createWorkbench(createCircuit(createBreadboard()), setup);
/** Where each part sits, to compare boards. */
const parts = (b: ReturnType<typeof bench>) => b.circuit.state().parts.map((p) => [p.type, p.pins]);

// M1.A30 is free with 2 cables and the middle connector's with 3; M1.A19 is free with 3 cables and switch E's complement with 2.
describe('switching the setup', () => {
  it('moves the connectors and keeps every part', () => {
    const b = bench('two-cables');
    addWire(b.circuit, 'M1.C10', 'M3.A10');
    expect(b.switchSetup('three-cables')).toEqual({ ok: true });
    expect(b.io.setup).toBe('three-cables');
    expect(b.circuit.occupantOf('M1.A30')?.kind).toBe('fixed');
    expect(b.circuit.occupantOf('M1.A19')).toBeNull();
    expect(b.circuit.getParts()).toHaveLength(1);
  });

  it('is refused when a part is in the way, naming the holes and changing nothing', () => {
    const b = bench('two-cables');
    addWire(b.circuit, 'M1.A30', 'M3.A30');
    const io = b.io;
    expect(b.switchSetup('three-cables')).toEqual({ ok: false, inTheWay: ['M1.A30'] });
    expect(b.io).toBe(io);
    expect(b.circuit.occupantOf('M1.A30')?.kind).toBe('part');
    expect(b.circuit.occupantOf('M1.A19')?.kind).toBe('fixed');
  });
});

describe('loading a saved circuit', () => {
  it('in another setup: the parts and connectors of the save, even where the old connectors were', () => {
    const b = bench('three-cables');
    // A "Switches + LEDs" save with a wire on M1.A30, a hole the current (3-cable) connectors hold.
    b.load({ setup: 'two-cables', parts: [{ type: 'wire', pins: { end1: 'M1.A30', end2: 'M3.A30' } }] });
    expect(b.io.setup).toBe('two-cables');
    expect(b.circuit.occupantOf('M1.A30')?.kind).toBe('part');
    expect(b.circuit.occupantOf('M1.A19')?.kind).toBe('fixed');
  });

  it('a save without a setup loads with 2 cables', () => {
    const b = bench('three-cables');
    b.load({ parts: [] });
    expect(b.io.setup).toBe('two-cables');
  });
});

describe('undo and redo, through the history', () => {
  it('a load across setups and a setup change go back and forth exactly', () => {
    const b = bench('two-cables');
    const h = createTracker(b);
    addWire(b.circuit, 'M1.A30', 'M3.A30');
    h.note();
    const built = parts(b);
    b.load({ setup: 'three-cables', parts: [{ type: 'wire', pins: { end1: 'M1.A19', end2: 'M3.A19' } }] });
    h.note({ kind: 'loaded', name: 'Keys' });
    const loaded = parts(b);

    expect(h.undo()).toEqual({ kind: 'loaded', name: 'Keys' });
    expect([b.io.setup, parts(b)]).toEqual(['two-cables', built]);
    // The wire is back in its hole, and no connector sits on it.
    expect(b.circuit.occupantOf('M1.A30')?.kind).toBe('part');

    h.redo();
    expect([b.io.setup, parts(b)]).toEqual(['three-cables', loaded]);
    expect(b.circuit.occupantOf('M1.A19')?.kind).toBe('part');
    expect(b.circuit.occupantOf('M1.A30')?.kind).toBe('fixed');

    expect(b.switchSetup('two-cables')).toEqual({ ok: false, inTheWay: ['M1.A19'] });
    expect(h.note()).toBe(false); // a refused switch is not a step
  });
});
