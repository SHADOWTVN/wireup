/** Start-up: restore the autosaved board, or explain why it could not be restored. */
import type { Breadboard } from '../board/breadboard';
import { DEFAULT_SETUP, type IoSetup } from '../board/ioboard';
import { createCircuit, type Circuit } from '../circuit/circuit';
import { msg, type Msg } from '../i18n';
import { keepUnrestorableAutosave, PROBE_KEY, readAutosave, type KeyValueStore } from '../storage/store';

export const START_MESSAGE: Msg = msg('boot.start');

export interface Boot {
  circuit: Circuit;
  /** The trainer board's setup to attach: the autosave's, or 2 cables. */
  setup: IoSetup;
  message: { text: Msg; warn: boolean };
}

/** The browser's local storage, or null if this page may not use it. */
export function browserStore(): KeyValueStore | null {
  try {
    const s = window.localStorage;
    s.getItem(PROBE_KEY);
    return s;
  } catch {
    return null;
  }
}

/** The circuit to start with: the autosaved board (power off, switches released), if any. Attach the trainer board after this, in `setup`. */
export function bootCircuit(board: Breadboard, store: KeyValueStore | null): Boot {
  const circuit = createCircuit(board);
  let text = START_MESSAGE;
  let warn = false;
  let setup: IoSetup = DEFAULT_SETUP;
  const auto = store ? readAutosave(store, board) : null;
  if (auto?.ok) {
    circuit.load(auto.value.parts);
    setup = auto.value.setup ?? DEFAULT_SETUP;
    if (auto.value.parts.length > 0) text = msg('boot.restored');
  } else if (auto && !auto.ok && store) {
    // Keep the old board's data aside so the next autosave cannot overwrite it.
    keepUnrestorableAutosave(store);
    text = msg('boot.unrestorable', { problem: auto.error });
    warn = true;
  }
  return { circuit, setup, message: { text, warn } };
}
