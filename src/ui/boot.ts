/** Start-up: restore the autosaved board. */
import type { Breadboard } from '../board/breadboard';
import { DEFAULT_SETUP, type IoSetup } from '../board/ioboard';
import { createCircuit, type Circuit } from '../circuit/circuit';
import { msg, type Msg } from '../i18n';
import { memoriesFromSave, type Memories } from '../storage/format';
import { keepUnrestorableAutosave, PROBE_KEY, readAutosave, type KeyValueStore } from '../storage/store';

export const START_MESSAGE: Msg = msg('boot.start');

export interface Boot {
  circuit: Circuit;
  setup: IoSetup;
  /** The simple computer board's memories. */
  memories: Memories;
  message: { text: Msg; warn: boolean };
}

export function browserStore(): KeyValueStore | null {
  try {
    const s = window.localStorage;
    s.getItem(PROBE_KEY);
    return s;
  } catch {
    return null;
  }
}

/** Attach the I/O board after this, in `setup`. */
export function bootCircuit(board: Breadboard, store: KeyValueStore | null): Boot {
  const circuit = createCircuit(board);
  let text = START_MESSAGE;
  let warn = false;
  let setup: IoSetup = DEFAULT_SETUP;
  let memories = memoriesFromSave(undefined) as Memories;
  const auto = store ? readAutosave(store, board) : null;
  if (auto?.ok) {
    circuit.load(auto.value.parts);
    setup = auto.value.setup ?? DEFAULT_SETUP;
    memories = memoriesFromSave(auto.value.datapath) ?? memories;
    if (auto.value.parts.length > 0) text = msg('boot.restored');
  } else if (auto && !auto.ok && store) {
    // Kept aside so the next autosave cannot overwrite it.
    keepUnrestorableAutosave(store);
    text = msg('boot.unrestorable', { problem: auto.error });
    warn = true;
  }
  return { circuit, setup, memories, message: { text, warn } };
}
