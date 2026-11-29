/**
 * The real-bench reminder on the status line: shown with the first change (undo and redo count)
 * after each power-on, not with every change. Switching the power off and on again shows it once more.
 */
export interface PowerReminder {
  /** The power switch's position; a new power-on makes the reminder due again. */
  power(on: boolean): void;
  /** Whether this change gets the reminder; true at most once per power-on. */
  due(): boolean;
}

export function powerReminder(): PowerReminder {
  let on = false;
  let shown = false;
  return {
    power(next) {
      if (next !== on) shown = false;
      on = next;
    },
    due() {
      if (!on || shown) return false;
      shown = true;
      return true;
    },
  };
}
