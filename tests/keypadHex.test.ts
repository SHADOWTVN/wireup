/**
 * Regression tests for the trainer board's keypad and hex display, end to end on the breadboard.
 *
 * UNVERIFIED: there is no datasheet and no bench checklist for these. Every expectation comes from the
 * README ("Keypad + hex display" and "Keypad" under Limits) or from a labelled example value in
 * src/board/ioboard.ts (IO_ELECTRICAL: outputs strong enough for chips and LEDs, unconnected inputs
 * read 0), not from real hardware. If the real board differs, these tests are what to change.
 */
import { describe, expect, it } from 'vitest';
import { ALL_ZERO, type IoBoard } from '../src/board/ioboard';
import { hexDigits, hexScreen } from '../src/board/hexDisplay';
import { KEYPAD_START, keypadPress, keypadReducer, type KeypadAction, type KeypadKey, type KeypadState } from '../src/board/keypad';
import type { Circuit } from '../src/circuit/circuit';
import { findings } from '../src/explain/warnings';
import { simulateBench, type BenchResult } from '../src/sim/bench';
import type { LedState } from '../src/sim/engine';
import { freeHoleBeside, ioBench, poweredChip, tie } from './helpers';

const ENTER: KeypadAction = { type: 'enter' };
const keys = (s: string): KeypadAction[] => [...s].map((key) => ({ type: 'key', key: key as KeypadKey }));
/** The keypad after these presses, made the way the panel makes them (power on). */
const typed = (actions: KeypadAction[], from: KeypadState = KEYPAD_START) =>
  actions.reduce((st, a) => {
    const press = keypadPress(true, '0000', a);
    return press ? keypadReducer(st, press) : st;
  }, from);
/** A free hole in the column of one I/O board signal. */
const ioHole = (c: Circuit, io: IoBoard, signal: string) => {
  const node = io.signals.find((s) => s.name === signal)?.node as string;
  const hole = c.breadboard.getNode(node)?.holeIds.find((h) => c.occupantOf(h) === null);
  if (!hole) throw new Error(`no free hole for ${signal}`);
  return hole;
};
const sim = (c: Circuit, io: IoBoard, keypad: number, powerOn = true): BenchResult => simulateBench(c, { powerOn, io, ioValues: { ...ALL_ZERO, keypad }, random: () => 0.25 });
const shown = (r: BenchResult) => hexDigits(r.io?.hex ?? {});

describe('pressing keys (README: Keypad + hex display, and Limits)', () => {
  it('with the power off, no key and no ENTER does anything', () => {
    for (const a of [ENTER, ...keys('7C')]) expect(keypadPress(false, '1B2C', a)).toBeNull();
  });

  it('with the power on, ENTER takes what the first line shows, to keep it while typing', () => {
    expect(keypadPress(true, '1B2C', ENTER)).toEqual({ type: 'enter', top: '1B2C' });
    expect(keypadPress(true, '1B2C', { type: 'key', key: '5' })).toEqual({ type: 'key', key: '5' });
  });
});

describe('the keypad drives a number on K15-K0, the hex display reads L15-L0 (README)', () => {
  it('every K wired to its L: the display shows the number sent, digit for digit', () => {
    const { c, io } = ioBench('three-cables');
    for (let b = 0; b < 16; b++) c.addPart('wire', { end1: ioHole(c, io, `K${b}`), end2: ioHole(c, io, `L${b}`) });
    const kp = typed([ENTER, ...keys('3D69'), ENTER]);
    expect(kp.sent).toBe(0x3d69);
    expect(shown(sim(c, io, kp.sent))).toBe('3D69');
    // The first line shows the circuit; the second, what was sent.
    expect(hexScreen(kp, shown(sim(c, io, kp.sent)))).toEqual({ circuit: '3D69', keypad: '3D69', cursor: { line: 0, index: 4 } });
  });

  it('while typing, the outputs keep the number sent before, and the first line keeps what it showed at ENTER', () => {
    const { c, io } = ioBench('three-cables');
    for (let b = 0; b < 16; b++) c.addPart('wire', { end1: ioHole(c, io, `K${b}`), end2: ioHole(c, io, `L${b}`) });
    const before = typed([ENTER, ...keys('4E01'), ENTER]);
    const typing = keypadReducer(before, keypadPress(true, shown(sim(c, io, before.sent)), ENTER) as KeypadAction);
    const midway = typed(keys('9'), typing);
    expect(midway.sent).toBe(0x4e01);
    expect(shown(sim(c, io, midway.sent))).toBe('4E01');
    expect(hexScreen(midway, '0000').circuit).toBe('4E01');
  });

  it('through a chip: K0 into a 74HC04 inverter, its output on L0', () => {
    const { c, io } = ioBench('three-cables');
    const inv = poweredChip('ic7404', 'M3.E20', c);
    c.addPart('wire', { end1: ioHole(c, io, 'K0'), end2: freeHoleBeside(c, inv.hole(1)) });
    c.addPart('wire', { end1: freeHoleBeside(c, inv.hole(2)), end2: ioHole(c, io, 'L0') });
    expect(shown(sim(c, io, 0x0001))).toBe('0000');
    expect(shown(sim(c, io, 0x0000))).toBe('0001');
  });

  it('a keypad output is strong enough to light an LED through a 220 ohm resistor (example value)', () => {
    const { c, io } = ioBench('three-cables');
    const r = c.addPart('resistor', { lead1: ioHole(c, io, 'K0'), lead2: 'M3.C12' });
    const led = c.addPart('led', { anode: 'M3.D12', cathode: 'R3.-15' });
    expect(r).toBeTruthy();
    expect((sim(c, io, 0x0001).element(led.id) as LedState).state).toBe('lit');
    expect((sim(c, io, 0x0000).element(led.id) as LedState).state).toBe('off');
  });

  it('switching the power off and on: the keypad starts over and sends 0000 (README: power-off; keypad reducer)', () => {
    const { c, io } = ioBench('three-cables');
    for (let b = 0; b < 16; b++) c.addPart('wire', { end1: ioHole(c, io, `K${b}`), end2: ioHole(c, io, `L${b}`) });
    const kp = typed([ENTER, ...keys('7C'), ENTER]);
    expect(shown(sim(c, io, kp.sent))).toBe('7C00');
    expect(sim(c, io, kp.sent, false).io?.powered).toBe(false);
    const after = keypadReducer(kp, { type: 'power-off' });
    expect(after).toEqual(KEYPAD_START);
    expect(shown(sim(c, io, after.sent))).toBe('0000');
  });
});

describe('what the hex display reads (README: undefined input "?", nothing on it reads 0)', () => {
  it('L0 through one 220 ohm resistor from +: a clear 1 (the pull-down is far weaker, example value)', () => {
    const { c, io } = ioBench('three-cables');
    c.addPart('resistor', { lead1: 'R2.+10', lead2: ioHole(c, io, 'L0') });
    expect(shown(sim(c, io, 0))).toBe('0001');
  });

  it('L0 on the middle of two 220 ohm resistors between + and ground: halfway, so its digit shows ?', () => {
    const { c, io } = ioBench('three-cables');
    c.addPart('resistor', { lead1: 'R2.+10', lead2: 'M3.C12' });
    c.addPart('resistor', { lead1: 'M3.D12', lead2: 'R3.-15' });
    c.addPart('wire', { end1: 'M3.E12', end2: ioHole(c, io, 'L0') });
    tie(c, ioHole(c, io, 'L15'), 1); // another digit still shows
    expect(shown(sim(c, io, 0))).toBe('800?');
  });

  it('a hex display input is never reported as floating: it has its pull-down', () => {
    const { c, io } = ioBench('three-cables');
    const inv = poweredChip('ic7404', 'M3.E20', c);
    tie(c, inv.hole(1), 0);
    c.addPart('wire', { end1: freeHoleBeside(c, inv.hole(2)), end2: ioHole(c, io, 'L4') });
    const r = sim(c, io, 0);
    expect(shown(r)).toBe('0010');
    expect(findings(c.breadboard, c.getParts(), r, true).filter((f) => f.warning.code === 'input-floating' || f.warning.code === 'io-input-undefined')).toEqual([]);
  });
});

describe('contention and recovery', () => {
  it('a keypad output joined to a chip output at the other level is dangerous; without the wire, all is well again', () => {
    const { c, io } = ioBench('three-cables');
    const inv = poweredChip('ic7404', 'M3.E20', c);
    tie(c, inv.hole(1), 1); // 1Y = 0
    const w = c.addPart('wire', { end1: ioHole(c, io, 'K3'), end2: freeHoleBeside(c, inv.hole(2)) });
    const danger = (r: BenchResult) => findings(c.breadboard, c.getParts(), r, true).filter((f) => f.severity === 'danger');
    expect(danger(sim(c, io, 0x0008)).length).toBeGreaterThan(0); // K3 = 1 against 1Y = 0
    expect(danger(sim(c, io, 0x0000))).toEqual([]); // both 0: no fight (a warning, not a danger)
    c.removePart(w.id);
    expect(danger(sim(c, io, 0x0008))).toEqual([]);
  });
});
