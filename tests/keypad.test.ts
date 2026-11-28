/** The trainer board's keypad and hex display: typing, sending, the two lines, the 16 outputs and inputs, and the computer keyboard. */
import { describe, expect, it } from 'vitest';
import { ioOutputLevel, KEYPAD_CONNECTOR } from '../src/board/ioboard';
import { digitOfKey, KEYPAD_ROWS, KEYPAD_START, keypadActionOfKey, keypadReducer, type KeypadAction, type KeypadKey } from '../src/board/keypad';
import { hexDigits, hexScreen } from '../src/board/hexDisplay';
import { simulateBench } from '../src/sim/bench';
import { ALL_ZERO } from '../src/board/ioboard';
import { ioBench } from './helpers';

const run = (actions: KeypadAction[], from = KEYPAD_START) => actions.reduce(keypadReducer, from);
const keys = (s: string): KeypadAction[] => [...s].map((key) => ({ type: 'key', key: key as KeypadKey }));
const ENTER: KeypadAction = { type: 'enter' };

describe('the keypad', () => {
  it('has one layout: 1 2 3 A / 4 5 6 B / 7 8 9 C / * 0 # D', () => {
    expect(KEYPAD_ROWS.map((r) => r.join(' '))).toEqual(['1 2 3 A', '4 5 6 B', '7 8 9 C', '* 0 # D']);
  });

  it('sends 0000 at power-up; the display shows only its first line, with the cursor after it', () => {
    expect(KEYPAD_START.sent).toBe(0);
    expect(hexScreen(KEYPAD_START, '1B2C')).toEqual({ circuit: '1B2C', keypad: null, cursor: { line: 0, index: 4 } });
  });

  it('ignores keys until ENTER starts typing', () => {
    expect(run(keys('12'))).toEqual(KEYPAD_START);
  });

  it('ENTER, four digits, ENTER: sends them; nothing changes on the outputs while typing', () => {
    const typing = run([{ type: 'enter', top: '1B2C' }, ...keys('3C5')]);
    expect(typing.sent).toBe(0);
    // The first line is frozen at what it showed at ENTER; the second shows the digits typed so far.
    expect(hexScreen(typing, '1234')).toEqual({ circuit: '1B2C', keypad: '3C5 ', cursor: { line: 1, index: 3 } });
    const sent = run([ENTER, ...keys('3C51'), ENTER]);
    expect(sent.sent).toBe(0x3c51);
    // Back on the first line, which follows the circuit again; the second keeps the number sent.
    expect(hexScreen(sent, '1234')).toEqual({ circuit: '1234', keypad: '3C51', cursor: { line: 0, index: 4 } });
  });

  it('digits never typed count as 0 when sent', () => {
    expect(run([ENTER, ...keys('7'), ENTER]).sent).toBe(0x7000);
  });

  it('partial typing overwrites from the left; untyped digits keep the last value sent', () => {
    const first = run([ENTER, ...keys('3C51'), ENTER]);
    const second = run([ENTER, ...keys('9'), ENTER], first);
    expect(second.sent).toBe(0x9c51);
    expect(run([ENTER, ENTER], second).sent).toBe(0x9c51); // nothing typed: the same number again
  });

  it('a fifth digit is ignored', () => {
    const s = run([ENTER, ...keys('12345')]);
    expect(s.digits.join('')).toBe('1234');
    expect(hexScreen(s, '0000').cursor).toEqual({ line: 1, index: 4 });
  });

  it('* types E and # types F (not confirmed against hardware)', () => {
    expect((['*', '#', '0', 'D'] as KeypadKey[]).map(digitOfKey)).toEqual(['E', 'F', '0', 'D']);
    expect(run([ENTER, ...keys('*#2B'), ENTER]).sent).toBe(0xef2b);
  });

  it('switching the power off starts over at 0000', () => {
    expect(run([ENTER, ...keys('3C51'), ENTER, { type: 'power-off' }])).toEqual(KEYPAD_START);
  });

  it('the computer keyboard: 0-9, A-F (either case), * and #, Enter; nothing else', () => {
    expect(['7', 'b', 'D', 'e', 'F', '*', '#', 'Enter', 'g', 'Delete', ' '].map(keypadActionOfKey)).toEqual([
      { type: 'key', key: '7' },
      { type: 'key', key: 'B' },
      { type: 'key', key: 'D' },
      { type: 'key', key: '*' },
      { type: 'key', key: '#' },
      { type: 'key', key: '*' },
      { type: 'key', key: '#' },
      { type: 'enter' },
      null,
      null,
      null,
    ]);
  });
});

describe('its 16 outputs', () => {
  it('are K15 (left) to K0 (right), and drive the bits of the number sent, like the switches (3 cables)', () => {
    expect(KEYPAD_CONNECTOR[0]).toBe('K15');
    expect(KEYPAD_CONNECTOR[15]).toBe('K0');
    const values = { ...ALL_ZERO, keypad: 0x8001 };
    expect(KEYPAD_CONNECTOR.map((k) => ioOutputLevel(k, values)).join('')).toBe('1000000000000001');
    const { c, io } = ioBench('three-cables');
    const r = simulateBench(c, { powerOn: true, io, ioValues: values });
    const volts = (name: string) => r.voltageOf(io.signals.find((s) => s.name === name)?.node as string);
    expect(volts('K15')).toBeCloseTo(5, 1);
    expect(volts('K0')).toBeCloseTo(5, 1);
    expect(volts('K7')).toBeCloseTo(0, 1);
  });
});

describe('the hex display', () => {
  const bits = (hex: string) => Object.fromEntries([...Array(16).keys()].map((b) => [String(b), ((parseInt(hex, 16) >> b) & 1 ? 'on' : 'off') as 'on' | 'off']));

  it('shows the 16 inputs as four hex digits, L15 first, with leading zeros', () => {
    expect(hexDigits(bits('1B2C'))).toBe('1B2C');
    expect(hexDigits(bits('0000'))).toBe('0000');
    expect(hexDigits(bits('FFFF'))).toBe('FFFF');
  });

  it('a digit with an input between the thresholds shows ?; the others still show', () => {
    expect(hexDigits({ ...bits('1234'), '5': 'undefined' })).toBe('12?4');
  });

  it('an input with nothing on it reads 0: its pull-down', () => {
    expect(hexDigits({})).toBe('0000');
    const { c, io } = ioBench('three-cables');
    const r = simulateBench(c, { powerOn: true, io, ioValues: ALL_ZERO });
    expect(r.io?.hex['15']).toBe('off');
    expect(hexDigits(r.io?.hex ?? {})).toBe('0000');
  });

  it('reads a wire from the + line on L15 and L0 as 8001; without power it reads nothing', () => {
    const { c, io } = ioBench('three-cables');
    const L15 = io.signals.find((s) => s.name === 'L15')!;
    const L0 = io.signals.find((s) => s.name === 'L0')!;
    expect([L15.col, L0.col]).toEqual([47, 62]);
    c.addPart('wire', { end1: 'M1.C47', end2: 'R1.+40' });
    c.addPart('wire', { end1: 'M1.C62', end2: 'R1.+42' });
    expect(hexDigits(simulateBench(c, { powerOn: true, io, ioValues: ALL_ZERO }).io!.hex)).toBe('8001');
    expect(simulateBench(c, { powerOn: false, io, ioValues: ALL_ZERO }).io!.powered).toBe(false);
  });

  it('switching the power off clears the second line and the frozen first line', () => {
    const s = run([{ type: 'enter', top: '1B2C' }, ...keys('12'), { type: 'power-off' }]);
    expect(hexScreen(s, '0003')).toEqual({ circuit: '0003', keypad: null, cursor: { line: 0, index: 4 } });
  });
});
