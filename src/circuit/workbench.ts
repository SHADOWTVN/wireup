/**
 * The workbench: the breadboard, the parts built on it, and the I/O board cabled to it in one of its
 * setups. Everything that changes the board as a whole goes through here: switching the setup, loading
 * a saved circuit, and putting the board back for undo and redo. No React, so it can be tested.
 *
 * The rule these share: the I/O board's connectors reserve their holes, and attaching the board does
 * not look at what is already in those holes. So the connectors come off before the parts change, and
 * go back on, in the new setup, after. Parts in the new setup's connector holes are refused first: when
 * switching (`switchSetup`), and for a save, by its check on a scratch board (storage/format.ts).
 */
import { attachIoBoard, DEFAULT_SETUP, setupHoles, type IoBoard, type IoSetup } from '../board/ioboard';
import type { Circuit, PartSpec } from './circuit';
import type { BenchState, Undoable } from './history';

export interface Workbench extends Undoable {
  readonly circuit: Circuit;
  /** The I/O board as attached now: a new one after each change of setup. */
  readonly io: IoBoard;
  /** Change the cables; every part stays. Refused, changing nothing, if parts sit in holes the new connectors need. */
  switchSetup(setup: IoSetup): { ok: true } | { ok: false; inTheWay: string[] };
  /** Replace every part with a checked save's, in the save's setup (2 cables if it names none). */
  load(save: { parts: PartSpec[]; setup?: IoSetup }): void;
}

export function createWorkbench(circuit: Circuit, setup: IoSetup): Workbench {
  let io = attachIoBoard(circuit.breadboard, setup);
  /** Take the connectors off, change the parts, and attach the board again in `next`. */
  const rebuild = (change: () => void, next: IoSetup) => {
    io.detach();
    change();
    io = attachIoBoard(circuit.breadboard, next);
  };
  return {
    circuit,
    get io() {
      return io;
    },
    switchSetup: (next) => {
      const inTheWay = setupHoles(next).filter((h) => circuit.occupantOf(h)?.kind === 'part');
      if (inTheWay.length > 0) return { ok: false, inTheWay };
      rebuild(() => {}, next);
      return { ok: true };
    },
    load: (save) => rebuild(() => circuit.load(save.parts), save.setup ?? DEFAULT_SETUP),
    state: (): BenchState => ({ ...circuit.state(), setup: io.setup }),
    restore: (s) => rebuild(() => circuit.restore(s), s.setup ?? DEFAULT_SETUP),
  };
}
