/** The real-bench reminder, once per power-on. */
export interface PowerReminder {
  power(on: boolean): void;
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
