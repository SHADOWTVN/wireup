/**
 * The clock's time shown on screen, kept outside React state: only the components that show the
 * time (the clock line and the time graph) subscribe, so a clock update does not re-render the app.
 */
export interface TimeStore {
  /** The time on screen, in ms. */
  get(): number;
  /** Show a new time; subscribers hear about it only if it changed. */
  set(timeMs: number): void;
  /** Call `listener` on every change; returns the function that stops it. */
  subscribe(listener: () => void): () => void;
}

export function createTimeStore(start = 0): TimeStore {
  let now = start;
  const listeners = new Set<() => void>();
  return {
    get: () => now,
    set(timeMs) {
      if (timeMs === now) return;
      now = timeMs;
      for (const l of [...listeners]) l();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
