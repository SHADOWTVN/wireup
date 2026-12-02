/** The keypad and the hex display's second line. */
import { setupConnects, type IoSetup } from './ioboard';

export const KEYPAD_ROWS: readonly (readonly KeypadKey[])[] = [
  ['1', '2', '3', 'A'],
  ['4', '5', '6', 'B'],
  ['7', '8', '9', 'C'],
  ['*', '0', '#', 'D'],
];
export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'A' | 'B' | 'C' | 'D' | '*' | '#';

/** Not confirmed against hardware. */
export function digitOfKey(key: KeypadKey): string {
  if (key === '*') return 'E';
  if (key === '#') return 'F';
  return key;
}

export interface KeypadState {
  typing: boolean;
  digits: string[];
  position: number;
  sent: number;
  /** Null when it follows the circuit. */
  frozen: string | null;
  shown: boolean;
}

export const hex4 = (n: number) => n.toString(16).toUpperCase().padStart(4, '0');

export function keypadSendingAfterSwitch(setup: IoSetup, sent: number): string | null {
  return setupConnects(setup).keypad && sent !== 0 ? hex4(sent) : null;
}

export const KEYPAD_START: KeypadState = { typing: false, digits: ['', '', '', ''], position: 0, sent: 0, frozen: null, shown: false };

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
      // Unshown digits count as 0.
      const digits = state.digits.map((d) => d || '0');
      return { ...state, typing: false, sent: parseInt(digits.join(''), 16), digits, position: 0, frozen: null };
    }
  }
}

export function keypadPress(powered: boolean, live: string, action: KeypadAction): KeypadAction | null {
  if (!powered) return null;
  return action.type === 'enter' ? { type: 'enter', top: live } : action;
}

export function keypadActionOfKey(key: string): KeypadAction | null {
  if (key === 'Enter') return { type: 'enter' };
  const k = key.toUpperCase();
  if (k === 'E') return { type: 'key', key: '*' };
  if (k === 'F') return { type: 'key', key: '#' };
  if (/^[0-9A-D*#]$/.test(k)) return { type: 'key', key: k as KeypadKey };
  return null;
}
