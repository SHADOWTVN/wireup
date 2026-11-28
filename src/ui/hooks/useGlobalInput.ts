/** Listening to the whole page: the keyboard, and letting go of the mouse anywhere. */
import { useEffect, useRef } from 'react';

export interface GlobalInputHandlers {
  keyDown(e: KeyboardEvent): void;
  keyUp(e: KeyboardEvent): void;
  /** The mouse button was let go (or the window lost focus). */
  release(): void;
}

export function useGlobalInput(handlers: GlobalInputHandlers): void {
  // The listeners are attached once and always call the latest handlers.
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase() ?? '';
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return; // typing in a field
      latest.current.keyDown(e);
    };
    const keyUp = (e: KeyboardEvent) => latest.current.keyUp(e);
    const release = () => latest.current.release();
    document.addEventListener('keydown', keyDown);
    document.addEventListener('keyup', keyUp);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      document.removeEventListener('keydown', keyDown);
      document.removeEventListener('keyup', keyUp);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, []);
}
