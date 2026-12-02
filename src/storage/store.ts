/** Saves in the browser's storage. */
import type { Breadboard } from '../board/breadboard';
import { notOurs, parseSave, type Parsed, type SavedCircuit, type StorageProblem } from './format';

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const SAVES_KEY = 'wireup.saves.v1';
export const AUTOSAVE_KEY = 'wireup.autosave.v1';
export const UNRESTORABLE_KEY = 'wireup.autosave.unrestorable';
/** Tests whether storage is allowed. */
export const PROBE_KEY = 'wireup.check';
export const EXPORT_FORMAT = 'wireup-saves';
const MAX_NAME_LENGTH = 60;

export interface SaveSummary {
  name: string;
  savedAt: string;
  partCount: number;
}

/** A Map, since a save name can be "__proto__". */
type SaveMap = Map<string, unknown>;

const refused = (e: unknown): StorageProblem => ({ code: 'write-refused', detail: String((e as Error)?.message ?? e) });

function readRaw(store: KeyValueStore): Parsed<SaveMap> {
  let text: string | null;
  try {
    text = store.getItem(SAVES_KEY);
  } catch (e) {
    return { ok: false, error: { code: 'read-refused', detail: String((e as Error)?.message ?? e) } };
  }
  if (text === null) return { ok: true, value: new Map() };
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('not an object');
    return { ok: true, value: new Map(Object.entries(data)) };
  } catch {
    return { ok: false, error: { code: 'list-damaged' } };
  }
}

function writeRaw(store: KeyValueStore, all: SaveMap): Parsed<null> {
  try {
    store.setItem(SAVES_KEY, JSON.stringify(Object.fromEntries(all)));
    return { ok: true, value: null };
  } catch (e) {
    return { ok: false, error: refused(e) };
  }
}

/** Newest first, damaged ones included. */
export function listSaves(store: KeyValueStore): { saves: SaveSummary[]; damaged: string[]; error?: StorageProblem } {
  const all = readRaw(store);
  if (!all.ok) return { saves: [], damaged: [], error: all.error };
  const saves: SaveSummary[] = [];
  const damaged: string[] = [];
  for (const [name, raw] of all.value) {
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

export function saveNamed(store: KeyValueStore, save: SavedCircuit, overwrite = false): Parsed<null> & { exists?: boolean } {
  const bad = checkName(save.name);
  if (bad) return { ok: false, error: bad };
  const all = readRaw(store);
  if (!all.ok) return all;
  const name = save.name.trim();
  if (all.value.has(name) && !overwrite) return { ok: false, error: { code: 'name-exists', name }, exists: true };
  all.value.set(name, { ...save, name });
  return writeRaw(store, all.value);
}

export function loadNamed(store: KeyValueStore, name: string, board: Breadboard): Parsed<SavedCircuit> {
  const all = readRaw(store);
  if (!all.ok) return all;
  if (!all.value.has(name)) return { ok: false, error: { code: 'no-such-save', name } };
  return parseSave(all.value.get(name), board);
}

export function deleteNamed(store: KeyValueStore, name: string): Parsed<null> {
  const all = readRaw(store);
  if (!all.ok) return all;
  all.value.delete(name);
  return writeRaw(store, all.value);
}

export function writeAutosave(store: KeyValueStore, save: SavedCircuit): Parsed<null> {
  try {
    store.setItem(AUTOSAVE_KEY, JSON.stringify(save));
    return { ok: true, value: null };
  } catch (e) {
    return { ok: false, error: refused(e) };
  }
}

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

export function exportAll(store: KeyValueStore, now: Date = new Date()): Parsed<string> {
  const all = readRaw(store);
  if (!all.ok) return all;
  return { ok: true, value: JSON.stringify({ format: EXPORT_FORMAT, version: 1, exportedAt: now.toISOString(), saves: [...all.value.values()] }, null, 2) };
}

export const exportFileName = (now: Date = new Date()) => `wireup-saved-circuits-${now.toISOString().slice(0, 10)}.json`;

export interface ImportReport {
  imported: string[];
  /** [original, new] */
  renamed: [string, string][];
  skipped: { name: string; error: StorageProblem }[];
  error?: StorageProblem;
}

/** Existing saves are never overwritten. */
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
  const next = all.value;
  for (const raw of file.saves) {
    const parsed = parseSave(raw, board);
    const label = typeof (raw as { name?: unknown })?.name === 'string' ? String((raw as { name: string }).name) : '(no name)';
    if (!parsed.ok) {
      report.skipped.push({ name: label, error: parsed.error });
      continue;
    }
    let name = parsed.value.name;
    if (next.has(name)) {
      let k = 2;
      while (next.has(`${name} (${k})`)) k++;
      report.renamed.push([name, `${name} (${k})`]);
      name = `${name} (${k})`;
    }
    next.set(name, { ...parsed.value, name });
    report.imported.push(name);
  }
  const w = writeRaw(store, next);
  if (!w.ok) return { imported: [], renamed: [], skipped: report.skipped, error: w.error };
  return report;
}

/** Moved aside, never deleted. */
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
