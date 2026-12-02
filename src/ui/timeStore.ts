/** The time on screen, outside React state. */
export interface TimeStore {
  /** In ms. */
  get(): number;
  /** Subscribers hear only if it changed. */
  set(timeMs: number): void;
  /** Returns the function that stops it. */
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
