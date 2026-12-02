/** The hex display's two lines. */
import type { KeypadState } from './keypad';

export type BitState = 'on' | 'off' | 'undefined';

/** A digit with an undefined bit shows '?'. */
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
  circuit: string;
  /** Null while hidden. */
  keypad: string | null;
  cursor: { line: 0 | 1; index: number };
}

export function hexScreen(kp: KeypadState, live: string): HexScreen {
  return {
    circuit: kp.typing && kp.frozen !== null ? kp.frozen : live,
    keypad: kp.shown ? kp.digits.map((d) => d || ' ').join('') : null,
    cursor: kp.typing ? { line: 1, index: kp.position } : { line: 0, index: 4 },
  };
}
