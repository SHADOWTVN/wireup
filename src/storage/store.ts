/** Saving in the browser's local storage (passed in): named saves, the autosave, export and import; never throws. */
import type { Breadboard } from '../board/breadboard';
import { notOurs, parseSave, type Parsed, type SavedCircuit, type StorageProblem } from './format';

/** The part of the browser's Storage that we use. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const SAVES_KEY = 'wireup.saves.v1';
export const AUTOSAVE_KEY = 'wireup.autosave.v1';
export const UNRESTORABLE_KEY = 'wireup.autosave.unrestorable';
/** Written and read once at start-up, to see whether storage is allowed. */
export const PROBE_KEY = 'wireup.check';
export const EXPORT_FORMAT = 'wireup-saves';
const MAX_NAME_LENGTH = 60;

export interface SaveSummary {
  name: string;
  savedAt: string;
  partCount: number;
}

/**
 * Saves are kept in one object keyed by name, and a name can be anything a person types, including
 * "constructor" or "__proto__". So names are looked up with Object.hasOwn (never `in`, which also sees
 * what every object inherits), and the object has no prototype, with saves added through
 * defineProperty (never `obj[name] = …`, which for "__proto__" would change the object's prototype).
 */
type SaveMap = Record<string, unknown>;
const emptyMap = (): SaveMap => Object.create(null) as SaveMap;
/** A copy of `from` with no prototype: every own key, "__proto__" included, stays an ordinary key. */
function copyMap(from: SaveMap): SaveMap {
  const to = emptyMap();
  for (const [k, v] of Object.entries(from)) putSave(to, k, v);
  return to;
}
const hasSave = (map: SaveMap, name: string): boolean => Object.hasOwn(map, name);
function putSave(map: SaveMap, name: string, value: unknown): void {
  Object.defineProperty(map, name, { value, enumerable: true, writable: true, configurable: true });
}

const refused = (e: unknown): StorageProblem => ({ code: 'write-refused', detail: String((e as Error)?.message ?? e) });

function readRaw(store: KeyValueStore): Parsed<SaveMap> {
  let text: string | null;
  try {
    text = store.getItem(SAVES_KEY);
  } catch (e) {
    return { ok: false, error: { code: 'read-refused', detail: String((e as Error)?.message ?? e) } };
  }
  if (text === null) return { ok: true, value: emptyMap() };
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('not an object');
    return { ok: true, value: copyMap(data as SaveMap) };
  } catch {
    return { ok: false, error: { code: 'list-damaged' } };
  }
}

function writeRaw(store: KeyValueStore, all: SaveMap): Parsed<null> {
  try {
    store.setItem(SAVES_KEY, JSON.stringify(all));
    return { ok: true, value: null };
  } catch (e) {
    return { ok: false, error: refused(e) };
  }
}

/** Saved circuits, newest first. Damaged entries are listed as damaged, not hidden. */
export function listSaves(store: KeyValueStore): { saves: SaveSummary[]; damaged: string[]; error?: StorageProblem } {
  const all = readRaw(store);
  if (!all.ok) return { saves: [], damaged: [], error: all.error };
  const saves: SaveSummary[] = [];
  const damaged: string[] = [];
  for (const [name, raw] of Object.entries(all.value)) {
    const r = raw as Partial<SavedCircuit> | null;
    if (r && typeof r === 'object' && Array.isArray(r.parts)) saves.push({ name, savedAt: String(r.savedAt ?? ''), partCount: r.parts.length });
    else damaged.push(name);
  }
  saves.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  return { saves, damaged };
}

export function checkName(name: string): StorageProblem | null {
  const n = name.trim();
  if (n === '') return { code: 'name-empty' };
  if (n.length > MAX_NAME_LENGTH) return { code: 'name-too-long', max: MAX_NAME_LENGTH };
  return null;
}

/** Store a named save. If the name is taken and overwrite is false, nothing changes. */
export function saveNamed(store: KeyValueStore, save: SavedCircuit, overwrite = false): Parsed<null> & { exists?: boolean } {
  const bad = checkName(save.name);
  if (bad) return { ok: false, error: bad };
  const all = readRaw(store);
  if (!all.ok) return all;
  const name = save.name.trim();
  if (hasSave(all.value, name) && !overwrite) return { ok: false, error: { code: 'name-exists', name }, exists: true };
  const next = copyMap(all.value);
  putSave(next, name, { ...save, name });
  return writeRaw(store, next);
}

/** A named save, checked and ready to apply. */
export function loadNamed(store: KeyValueStore, name: string, board: Breadboard): Parsed<SavedCircuit> {
  const all = readRaw(store);
  if (!all.ok) return all;
  if (!hasSave(all.value, name)) return { ok: false, error: { code: 'no-such-save', name } };
  return parseSave(all.value[name], board);
}

export function deleteNamed(store: KeyValueStore, name: string): Parsed<null> {
  const all = readRaw(store);
  if (!all.ok) return all;
  const rest = copyMap(all.value);
  if (hasSave(rest, name)) delete rest[name];
  return writeRaw(store, rest);
}

export function writeAutosave(store: KeyValueStore, save: SavedCircuit): Parsed<null> {
  try {
    store.setItem(AUTOSAVE_KEY, JSON.stringify(save));
    return { ok: true, value: null };
  } catch (e) {
    return { ok: false, error: refused(e) };
  }
}

/** The autosaved board, checked; null if there is none. */
export function readAutosave(store: KeyValueStore, board: Breadboard): Parsed<SavedCircuit> | null {
  let text: string | null;
  try {
    text = store.getItem(AUTOSAVE_KEY);
  } catch (e) {
    return { ok: false, error: { code: 'autosave-read-refused', detail: String((e as Error)?.message ?? e) } };
  }
  if (text === null) return null;
  try {
    return parseSave(JSON.parse(text), board);
  } catch {
    return { ok: false, error: { code: 'autosave-damaged' } };
  }
}

/** All named saves as one file's text (JSON). */
export function exportAll(store: KeyValueStore, now: Date = new Date()): Parsed<string> {
  const all = readRaw(store);
  if (!all.ok) return all;
  return { ok: true, value: JSON.stringify({ format: EXPORT_FORMAT, version: 1, exportedAt: now.toISOString(), saves: Object.values(all.value) }, null, 2) };
}

/** The file name for an export made on a given day: wireup-saved-circuits-YYYY-MM-DD.json. */
export const exportFileName = (now: Date = new Date()) => `wireup-saved-circuits-${now.toISOString().slice(0, 10)}.json`;

export interface ImportReport {
  imported: string[];
  /** Saves stored under a new name because the old one was taken: [original, new]. */
  renamed: [string, string][];
  skipped: { name: string; error: StorageProblem }[];
  error?: StorageProblem;
}

/** Add the saves from an exported file. Existing saves are never overwritten. */
export function importAll(store: KeyValueStore, text: string, board: Breadboard): ImportReport {
  const report: ImportReport = { imported: [], renamed: [], skipped: [] };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ...report, error: { code: 'file-unreadable' } };
  }
  const file = data as { format?: unknown; saves?: unknown };
  if (typeof data !== 'object' || data === null || file.format !== EXPORT_FORMAT || !Array.isArray(file.saves)) {
    return { ...report, error: notOurs('file', typeof data === 'object' && data !== null ? file.format : undefined) };
  }
  const all = readRaw(store);
  if (!all.ok) return { ...report, error: all.error };
  const next = copyMap(all.value);
  for (const raw of file.saves) {
    const parsed = parseSave(raw, board);
    const label = typeof (raw as { name?: unknown })?.name === 'string' ? String((raw as { name: string }).name) : '(no name)';
    if (!parsed.ok) {
      report.skipped.push({ name: label, error: parsed.error });
      continue;
    }
    let name = parsed.value.name;
    if (hasSave(next, name)) {
      let k = 2;
      while (hasSave(next, `${name} (${k})`)) k++;
      report.renamed.push([name, `${name} (${k})`]);
      name = `${name} (${k})`;
    }
    putSave(next, name, { ...parsed.value, name });
    report.imported.push(name);
  }
  const w = writeRaw(store, next);
  if (!w.ok) return { imported: [], renamed: [], skipped: report.skipped, error: w.error };
  return report;
}

/**
 * If the autosaved board cannot be restored, move its data aside so the next
 * autosave does not overwrite it. Nothing is deleted.
 */
export function keepUnrestorableAutosave(store: KeyValueStore): Parsed<null> {
  try {
    const text = store.getItem(AUTOSAVE_KEY);
    if (text !== null) {
      store.setItem(UNRESTORABLE_KEY, text);
      store.removeItem(AUTOSAVE_KEY);
    }
    return { ok: true, value: null };
  } catch (e) {
    return { ok: false, error: refused(e) };
  }
}
