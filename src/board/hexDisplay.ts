/**
 * The hex display: two lines of four hex digits. The first shows the circuit's 16 inputs L15...L0
 * (frozen while typing on the keypad); the second, once ENTER has been pressed, what the keypad
 * sends. No React, so it can be tested.
 */
import type { KeypadState } from './keypad';

/** One input's reading: 1, 0, or neither (between the logic thresholds). */
export type BitState = 'on' | 'off' | 'undefined';

/**
 * The 16 inputs as four hex digits, bit 15 first, leading zeros kept. A digit with an undefined
 * bit shows '?'. A missing bit reads 0, like an input with nothing on it (its pull-down).
 */
export function hexDigits(bits: Readonly<Record<string, BitState>>): string {
  return [3, 2, 1, 0]
    .map((d) => {
      const nibble = [0, 1, 2, 3].map((k) => bits[String(4 * d + k)] ?? 'off');
      if (nibble.includes('undefined')) return '?';
      return nibble.reduce((n, st, k) => n + (st === 'on' ? 1 << k : 0), 0).toString(16).toUpperCase();
    })
    .join('');
}

export interface HexScreen {
  /** The first line's four digits: the circuit's value, or the value frozen at ENTER. */
  circuit: string;
  /** The second line's four characters (' ' where nothing has been shown yet), or null while hidden. */
  keypad: string | null;
  /** The cursor: on line 0 after the four digits (index 4), or on line 1 at the next digit to type. */
  cursor: { line: 0 | 1; index: number };
}

/** What the display shows, from the keypad's state and the circuit's value now (`live`, four hex digits). */
export function hexScreen(kp: KeypadState, live: string): HexScreen {
  return {
    circuit: kp.typing && kp.frozen !== null ? kp.frozen : live,
    keypad: kp.shown ? kp.digits.map((d) => d || ' ').join('') : null,
    cursor: kp.typing ? { line: 1, index: kp.position } : { line: 0, index: 4 },
  };
}
