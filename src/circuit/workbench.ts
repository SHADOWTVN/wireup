/** The board and its I/O setup, whose connectors come off while parts change. */
import { attachIoBoard, DEFAULT_SETUP, setupHoles, type IoBoard, type IoSetup } from '../board/ioboard';
import type { Circuit, PartSpec } from './circuit';
import type { BenchState, Undoable } from './history';

export interface Workbench extends Undoable {
  readonly circuit: Circuit;
  readonly io: IoBoard;
  /** Refused if parts are in the new connectors' holes. */
  switchSetup(setup: IoSetup): { ok: true } | { ok: false; inTheWay: string[] };
  load(save: { parts: PartSpec[]; setup?: IoSetup }): void;
}

export function createWorkbench(circuit: Circuit, setup: IoSetup): Workbench {
  let io = attachIoBoard(circuit.breadboard, setup);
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
