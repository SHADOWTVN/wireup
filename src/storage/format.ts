/** The save format (JSON with a format name and version), and its checks; loading is all-or-nothing. */
import { createBreadboard, type Breadboard } from '../board/breadboard';
import { attachIoBoard, DEFAULT_SETUP, IO_SETUPS, type IoSetup } from '../board/ioboard';
import { createCircuit, type Circuit, type PartSpec } from '../circuit/circuit';
import { catalog, PlacementError, type ComponentType, type PartProps, type PlacementProblem } from '../components/catalog';

export const SAVE_FORMAT = 'wireup';
export const SAVE_VERSION = 1;

export interface SavedCircuit {
  format: typeof SAVE_FORMAT;
  version: number;
  name: string;
  /** When it was saved, as an ISO date-time. */
  savedAt: string;
  parts: PartSpec[];
  /** How the trainer board is cabled; saves without it are 2 cables. */
  setup?: IoSetup;
}

/** What went wrong with saving or loading, as data; the UI turns it into words. */
export type StorageProblem =
  | { code: 'not-ours'; what: 'circuit' | 'file'; format?: string }
  | { code: 'no-version' }
  | { code: 'newer-version'; version: number }
  | { code: 'no-name' }
  | { code: 'no-parts'; name: string }
  | { code: 'part-damaged'; name: string; index: number }
  | { code: 'part-unknown'; name: string; index: number; type: string }
  | { code: 'pins-damaged'; name: string; index: number }
  | { code: 'position-damaged'; name: string; index: number }
  | { code: 'settings-damaged'; name: string; index: number }
  | { code: 'cannot-place'; name: string; problem: PlacementProblem }
  | { code: 'setup-unknown'; name: string; setup: string }
  | { code: 'read-refused'; detail: string }
  | { code: 'list-damaged' }
  | { code: 'write-refused'; detail: string }
  | { code: 'autosave-read-refused'; detail: string }
  | { code: 'autosave-damaged' }
  | { code: 'name-empty' }
  | { code: 'name-too-long'; max: number }
  | { code: 'name-exists'; name: string }
  | { code: 'no-such-save'; name: string }
  | { code: 'file-unreadable' };

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: StorageProblem };

/** A save of the current board and setup. Runtime state (pressed switches) is never saved. */
export function makeSave(circuit: Circuit, name: string, now: Date = new Date(), setup: IoSetup = DEFAULT_SETUP): SavedCircuit {
  return { format: SAVE_FORMAT, version: SAVE_VERSION, name, savedAt: now.toISOString(), setup, parts: circuit.serialize() };
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isPropValue = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || (Array.isArray(v) && v.every((x) => typeof x === 'string'));

/** Something that is not a WireUp save (`format` names its format, when it has one). */
export function notOurs(what: 'circuit' | 'file', format: unknown): StorageProblem {
  return typeof format === 'string' ? { code: 'not-ours', what, format } : { code: 'not-ours', what };
}

/** Check anything read from storage or a file. Never throws. */
export function parseSave(raw: unknown, board: Breadboard): Parsed<SavedCircuit> {
  if (!isObject(raw)) return { ok: false, error: notOurs('circuit', undefined) };
  if (raw.format !== SAVE_FORMAT) return { ok: false, error: notOurs('circuit', raw.format) };
  if (typeof raw.version !== 'number' || raw.version < 1) return { ok: false, error: { code: 'no-version' } };
  if (raw.version > SAVE_VERSION) {
    return { ok: false, error: { code: 'newer-version', version: raw.version } };
  }
  const name = raw.name;
  if (typeof name !== 'string' || name.trim() === '') return { ok: false, error: { code: 'no-name' } };
  if (!Array.isArray(raw.parts)) return { ok: false, error: { code: 'no-parts', name } };
  const setup = raw.setup === undefined ? DEFAULT_SETUP : raw.setup;
  if (!IO_SETUPS.includes(setup as IoSetup)) return { ok: false, error: { code: 'setup-unknown', name, setup: String(setup) } };

  const parts: PartSpec[] = [];
  for (let i = 0; i < raw.parts.length; i++) {
    const p: unknown = raw.parts[i];
    const where = { name, index: i + 1 };
    if (!isObject(p) || typeof p.type !== 'string') return { ok: false, error: { code: 'part-damaged', ...where } };
    if (!(p.type in catalog)) return { ok: false, error: { code: 'part-unknown', ...where, type: p.type } };
    const spec: PartSpec = { type: p.type as ComponentType };
    if (p.pins !== undefined) {
      if (!isObject(p.pins) || !Object.values(p.pins).every((h) => typeof h === 'string')) return { ok: false, error: { code: 'pins-damaged', ...where } };
      spec.pins = p.pins as Record<string, string>;
    }
    if (p.at !== undefined) {
      if (typeof p.at !== 'string') return { ok: false, error: { code: 'position-damaged', ...where } };
      spec.at = p.at;
    }
    if (p.props !== undefined) {
      if (!isObject(p.props) || !Object.values(p.props).every(isPropValue)) return { ok: false, error: { code: 'settings-damaged', ...where } };
      spec.props = p.props as PartProps;
    }
    parts.push(spec);
  }

  // Try it on a scratch board with the trainer board attached in the save's setup, as in the app:
  // every part must fit, without touching the real board.
  const scratchBoard = createBreadboard(board.config);
  attachIoBoard(scratchBoard, setup as IoSetup);
  const scratch = createCircuit(scratchBoard);
  try {
    scratch.load(parts);
  } catch (e) {
    const problem: PlacementProblem = e instanceof PlacementError ? e.problem : { code: 'no-such-hole', hole: '?' };
    return { ok: false, error: { code: 'cannot-place', name, problem } };
  }

  return {
    ok: true,
    value: {
      format: SAVE_FORMAT,
      version: SAVE_VERSION,
      name,
      savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : new Date(0).toISOString(),
      setup: setup as IoSetup,
      parts,
    },
  };
}

/** Replace the board's parts with a checked save (the caller sets up the trainer board). All or nothing. */
export function applySave(save: SavedCircuit, circuit: Circuit): Parsed<null> {
  const checked = parseSave(save, circuit.breadboard);
  if (!checked.ok) return checked;
  circuit.load(checked.value.parts);
  return { ok: true, value: null };
}
