/**
 * The keypad and the hex display's second line, run by the I/O board: ENTER moves the cursor to
 * the second line and freezes the first; up to four hex digits overwrite from the left (the others
 * keep what was sent last); ENTER again sends them on K15...K0 and the first line follows the circuit
 * again. It sends 0000 at power-up and after power-off, when the second line is hidden until ENTER.
 */
import { setupConnects, type IoSetup } from './ioboard';

/** The keys, row by row, as on the board. */
export const KEYPAD_ROWS: readonly (readonly KeypadKey[])[] = [
  ['1', '2', '3', 'A'],
  ['4', '5', '6', 'B'],
  ['7', '8', '9', 'C'],
  ['*', '0', '#', 'D'],
];
export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'A' | 'B' | 'C' | 'D' | '*' | '#';

/**
 * The hex digit each key types: * types E and # types F. Not confirmed
 * against hardware.
 */
export function digitOfKey(key: KeypadKey): string {
  if (key === '*') return 'E';
  if (key === '#') return 'F';
  return key;
}

export interface KeypadState {
  /** True between the first ENTER and the second: the cursor is on the display's second line. */
  typing: boolean;
  /** The second line's four digits, most significant first; '' where nothing has been shown yet. */
  digits: string[];
  /** The next digit to type over, 0 to 4 (4: all four typed). */
  position: number;
  /** The 16-bit number the outputs drive. */
  sent: number;
  /** The first line's digits, frozen while typing; null when it follows the circuit. */
  frozen: string | null;
  /** False until the first ENTER after power-up: only the first line shows. */
  shown: boolean;
}

export const hex4 = (n: number) => n.toString(16).toUpperCase().padStart(4, '0');

/**
 * The number to mention after switching to `setup`: what the keypad sends (four hex digits), when that
 * setup connects the keypad and it sends something other than 0000; otherwise null. The keypad keeps
 * its number across setups, like the switches, so a number typed while it was not connected reaches
 * the circuit as soon as it is.
 */
export function keypadSendingAfterSwitch(setup: IoSetup, sent: number): string | null {
  return setupConnects(setup).keypad && sent !== 0 ? hex4(sent) : null;
}

/** At power-up: sending 0000, not typing, the second line hidden. */
export const KEYPAD_START: KeypadState = { typing: false, digits: ['', '', '', ''], position: 0, sent: 0, frozen: null, shown: false };

/** ENTER takes `top`, what the display's first line shows at that moment, to freeze it while typing. */
export type KeypadAction = { type: 'key'; key: KeypadKey } | { type: 'enter'; top?: string } | { type: 'power-off' };

export function keypadReducer(state: KeypadState, action: KeypadAction): KeypadState {
  switch (action.type) {
    case 'power-off':
      return KEYPAD_START;
    case 'key': {
      if (!state.typing || state.position >= 4) return state;
      const digits = state.digits.slice();
      digits[state.position] = digitOfKey(action.key);
      return { ...state, digits, position: state.position + 1 };
    }
    case 'enter': {
      if (!state.typing) return { ...state, typing: true, position: 0, frozen: action.top ?? null, shown: true };
      // Digits never shown count as 0, as at power-up.
      const digits = state.digits.map((d) => d || '0');
      return { ...state, typing: false, sent: parseInt(digits.join(''), 16), digits, position: 0, frozen: null };
    }
  }
}

/**
 * A key or ENTER pressed on the I/O board (on screen or on the computer keyboard): nothing while the
 * board has no power; ENTER takes `live`, what the display's first line shows, to freeze it while typing.
 */
export function keypadPress(powered: boolean, live: string, action: KeypadAction): KeypadAction | null {
  if (!powered) return null;
  return action.type === 'enter' ? { type: 'enter', top: live } : action;
}

/** A computer key as a keypad action, while the keypad has the focus: 0-9, A-F, * and #, and Enter. E and F type themselves. */
export function keypadActionOfKey(key: string): KeypadAction | null {
  if (key === 'Enter') return { type: 'enter' };
  const k = key.toUpperCase();
  if (k === 'E') return { type: 'key', key: '*' };
  if (k === 'F') return { type: 'key', key: '#' };
  if (/^[0-9A-D*#]$/.test(k)) return { type: 'key', key: k as KeypadKey };
  return null;
}
