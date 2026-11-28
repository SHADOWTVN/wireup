/** The trainer board's switches and keypad (src/board/keypad.ts). */
import { useMemo, useReducer, useState } from 'react';
import { ALL_ZERO, MOMENTARY_SWITCHES, type SwitchName, type SwitchValues } from '../../board/ioboard';
import { hex4, KEYPAD_START, keypadReducer, type KeypadAction, type KeypadState } from '../../board/keypad';
import { msg, type Text } from '../../i18n';

export interface IoSwitches {
  values: SwitchValues;
  held: SwitchName[];
  toggle(name: SwitchName): void;
  press(name: SwitchName): void;
  release(): void;
  toggleHold(name: SwitchName): void;
  keypad: KeypadState;
  /** A key, ENTER, or the power going off (the keypad starts over at 0000). */
  keypadAction(action: KeypadAction): void;
}

export function useIoSwitches(say: (text: Text) => void): IoSwitches {
  const [memory, setMemory] = useState<Pick<SwitchValues, 'Q' | 'M' | 'N'>>({ Q: 0, M: 0, N: 0 });
  const [pressed, setPressed] = useState<SwitchName | null>(null);
  const [held, setHeld] = useState<SwitchName[]>([]);
  const [keypad, dispatch] = useReducer(keypadReducer, KEYPAD_START);
  const values = useMemo<SwitchValues>(() => {
    const v: SwitchValues = { ...ALL_ZERO, ...memory, keypad: keypad.sent };
    for (const n of MOMENTARY_SWITCHES) v[n] = pressed === n || held.includes(n) ? 1 : 0;
    return v;
  }, [memory, pressed, held, keypad.sent]);
  return {
    values,
    held,
    toggle: (n) => {
      const next = memory[n as 'Q' | 'M' | 'N'] ? 0 : 1;
      setMemory((m) => ({ ...m, [n]: next }));
      say(msg('io.switchNow', { name: n, value: next }));
    },
    press: (n) => setPressed(n),
    release: () => setPressed(null),
    toggleHold: (n) => {
      const holding = held.includes(n);
      setHeld((h) => (holding ? h.filter((x) => x !== n) : [...h, n]));
      say(msg(holding ? 'io.letGo' : 'io.held', { name: n }));
    },
    keypad,
    keypadAction: (action) => {
      const after = keypadReducer(keypad, action);
      dispatch(action);
      if (action.type === 'enter') say(after.typing ? msg('kp.typing') : msg('kp.sent', { value: hex4(after.sent) }));
    },
  };
}
