/** The inspector's plain-language text (what you see when pointing at a hole), and the drawing order. */
import { describe, expect, it } from 'vitest';
import { createBreadboard } from '../src/board/breadboard';
import { attachIoBoard } from '../src/board/ioboard';
import { createCircuit } from '../src/circuit/circuit';
import { describeHole, describePart } from '../src/ui/describe';
import { drawingOrder } from '../src/ui/order';
import { addSwitch, freshCircuit, ledWithResistor, poweredChip, simulate, tie } from './helpers';

describe('inspector text', () => {
  it('describes a terminal hole and its group of five', () => {
    const c = freshCircuit();
    expect(describeHole('M2.C35', c.breadboard, c, simulate(c, false))).toBe(
      'Hole M2.C35 is in module 2, column 35, rows A to E. The highlighted five holes are connected.',
    );
  });

  it('describes a bridge-wire hole on a power strip', () => {
    const c = freshCircuit();
    const text = describeHole('R1.+31', c.breadboard, c, simulate(c, false));
    expect(text).toMatch(/power strip 1, red \(\+\) line, left half/);
    expect(text).toMatch(/It holds one end of a pre-installed bridge wire\./);
  });

  it('names the part in a hole and gives the voltage with the power on', () => {
    const c = ledWithResistor();
    const text = describeHole('M3.D12', c.breadboard, c, simulate(c, true));
    expect(text).toMatch(/It holds the long leg \(\+\) of LED 1\./);
    expect(text).toMatch(/It is at 1\.88 V\./);
  });

  it('reports a hole with nothing connected as not connected to the supply', () => {
    const c = ledWithResistor();
    expect(describeHole('M4.C10', c.breadboard, c, simulate(c, true))).toMatch(/not connected to the supply/);
  });

  it('names a chip pin and gives its logic level', () => {
    const b = poweredChip('ic7404');
    tie(b.c, b.hole(1), 0);
    const text = describeHole(b.hole(2), b.c.breadboard, b.c, simulate(b.c, true));
    expect(text).toMatch(/It holds pin 2 \(inverter 1 output\) of U1\./);
    expect(text).toMatch(/V \(logic 1\)\.$/);
  });

  it('lists a chip by its pin-1 hole and power state', () => {
    const b = poweredChip('ic7404');
    expect(describePart(b.chip, b.c, simulate(b.c, true))).toBe('U1 (74HC04): pin 1 in M3.F20, notch on the left. Powered.');
  });

  it('says which I/O board signal a connector column carries', () => {
    const board = createBreadboard();
    const io = attachIoBoard(board);
    const c = createCircuit(board);
    const r = simulate(c, false);
    expect(describeHole('M1.C11', board, c, r, io)).toMatch(/This group carries the I\/O board’s signal A̅: switch A, inverted\./);
    expect(describeHole('M1.E52', board, c, r, io)).toMatch(/This group goes to the I\/O board’s red LED 7\./);
    expect(describeHole('M1.A10', board, c, r, io)).toMatch(/It holds a pin of the I\/O board’s switch connector \(signal A\)\./);
  });

  it('lists a lit LED with its colour, holes and current', () => {
    const c = ledWithResistor();
    const led = c.getParts()[1];
    expect(describePart(led, c, simulate(c, true))).toBe('LED 1 (red): long leg (+) in M3.D12, short leg (−) in R3.-15. Lit, 14.2 mA.');
  });
});

describe('drawing order', () => {
  it('draws chips lowest and switches on top, keeping placement order within a type', () => {
    const b = poweredChip('ic7486', 'M2.E40');
    addSwitch(b.c, 'M4.B5', 'M4.B7', 'M4.B9');
    b.c.addPart('wire', { end1: 'M4.A20', end2: 'M4.A30' });
    addSwitch(b.c, 'M4.H5', 'M4.H7', 'M4.H9');
    const order = drawingOrder(b.c.getParts()).map((p) => p.type);
    expect(order[0]).toBe('ic7486');
    expect(order.slice(-2)).toEqual(['microswitch', 'microswitch']);
    const wires = drawingOrder(b.c.getParts()).filter((p) => p.type === 'wire').map((p) => p.id);
    expect(wires).toEqual(b.c.getParts().filter((p) => p.type === 'wire').map((p) => p.id));
  });
});
