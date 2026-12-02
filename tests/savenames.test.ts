/**
 * Save names that are also names of object properties ("constructor", "toString", "hasOwnProperty",
 * "__proto__") must behave exactly like any other name: save, list, load, overwrite, delete, export and
 * import, without touching anything else in storage.
 */
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/circuit/circuit';
import { makeSave } from '../src/storage/format';
import { deleteNamed, exportAll, importAll, listSaves, loadNamed, saveNamed, SAVES_KEY } from '../src/storage/store';
import { addWire, freshCircuit } from './helpers';

const T = new Date('2026-11-20T10:00:00Z');
const NAMES = ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'proto', 'Normal board'];

/** A store in memory, with another save, an autosave and settings already in it. */
function storeWithOthers() {
  const data = new Map<string, string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  const other = makeSave(boardWith(1), 'Other', T);
  saveNamed(store, other);
  data.set('wireup.autosave.v1', '{"keep":"autosave"}');
  data.set('wireup.lang', 'el');
  return { store, data, otherText: () => JSON.stringify((JSON.parse(data.get(SAVES_KEY) as string) as Record<string, unknown>).Other) };
}
/** A board with `n` wires. */
function boardWith(n: number): Circuit {
  const c = freshCircuit();
  for (let k = 0; k < n; k++) addWire(c, `M3.A${10 + 2 * k}`, `M3.B${11 + 2 * k}`);
  return c;
}
/** The saves map as stored, read without any prototype tricks. */
const stored = (data: Map<string, string>) => JSON.parse(data.get(SAVES_KEY) as string) as Record<string, { parts: unknown[] }>;
const ownKeys = (data: Map<string, string>) => Object.keys(stored(data)).sort();

describe.each(NAMES)('a save named %j behaves like any other name', (name) => {
  it('save, list, load', () => {
    const s = storeWithOthers();
    const before = s.otherText();
    expect(saveNamed(s.store, makeSave(boardWith(2), name, T)).ok).toBe(true);
    expect(ownKeys(s.data)).toEqual(['Other', name].sort());
    expect(listSaves(s.store).saves.map((x) => [x.name, x.partCount]).sort()).toEqual([['Other', 1], [name, 2]].sort());
    const loaded = loadNamed(s.store, name, freshCircuit().breadboard);
    expect(loaded.ok && loaded.value.parts.length).toBe(2);
    expect([s.otherText(), s.data.get('wireup.autosave.v1'), s.data.get('wireup.lang')]).toEqual([before, '{"keep":"autosave"}', 'el']);
  });

  it('a name not saved yet is not taken, and loading it says there is no such save', () => {
    const s = storeWithOthers();
    const r = loadNamed(s.store, name, freshCircuit().breadboard);
    expect(r.ok ? null : r.error).toEqual({ code: 'no-such-save', name });
  });

  it('overwrite: refused without asking, replaced when asked', () => {
    const s = storeWithOthers();
    saveNamed(s.store, makeSave(boardWith(2), name, T));
    const again = saveNamed(s.store, makeSave(boardWith(3), name, T));
    expect(again.ok ? null : [again.error, again.exists]).toEqual([{ code: 'name-exists', name }, true]);
    expect(saveNamed(s.store, makeSave(boardWith(3), name, T), true).ok).toBe(true);
    const loaded = loadNamed(s.store, name, freshCircuit().breadboard);
    expect(loaded.ok && loaded.value.parts.length).toBe(3);
    expect(ownKeys(s.data)).toEqual(['Other', name].sort());
  });

  it('delete: only that save goes', () => {
    const s = storeWithOthers();
    const before = s.otherText();
    saveNamed(s.store, makeSave(boardWith(2), name, T));
    expect(deleteNamed(s.store, name).ok).toBe(true);
    expect(ownKeys(s.data)).toEqual(['Other']);
    expect([s.otherText(), s.data.get('wireup.autosave.v1'), s.data.get('wireup.lang')]).toEqual([before, '{"keep":"autosave"}', 'el']);
  });

  it('export and import into another browser: imported under its own name, nothing renamed or lost', () => {
    const from = storeWithOthers();
    saveNamed(from.store, makeSave(boardWith(2), name, T));
    const file = exportAll(from.store, T);
    expect(file.ok).toBe(true);
    const to = storeWithOthers();
    const report = importAll(to.store, (file as { ok: true; value: string }).value, freshCircuit().breadboard);
    // "Other" is in both: it is the one renamed. The special name keeps its own.
    expect(report.imported.sort()).toEqual(['Other (2)', name].sort());
    expect(report.renamed).toEqual([['Other', 'Other (2)']]);
    expect(ownKeys(to.data)).toEqual(['Other', 'Other (2)', name].sort());
    const loaded = loadNamed(to.store, name, freshCircuit().breadboard);
    expect(loaded.ok && loaded.value.parts.length).toBe(2);
    expect([to.data.get('wireup.autosave.v1'), to.data.get('wireup.lang')]).toEqual(['{"keep":"autosave"}', 'el']);
    // No object's prototype changed along the way.
    expect(({} as Record<string, unknown>).parts).toBeUndefined();
  });
});

describe('the stored format', () => {
  it('is one JSON object keyed by name, as earlier versions wrote it: such a list reads back, "__proto__" included', () => {
    const save = (n: number, name: string) => ({ ...makeSave(boardWith(n), name, T), name });
    // Written by hand, as text, the way the list has always been stored.
    const text = `{"__proto__":${JSON.stringify(save(1, '__proto__'))},"Other":${JSON.stringify(save(2, 'Other'))}}`;
    const data = new Map([[SAVES_KEY, text]]);
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    expect(listSaves(store).saves.map((x) => [x.name, x.partCount]).sort()).toEqual([['Other', 2], ['__proto__', 1]]);
    const loaded = loadNamed(store, '__proto__', freshCircuit().breadboard);
    expect(loaded.ok && loaded.value.parts.length).toBe(1);
    // A change writes the same shape back: the untouched entries exactly as they were.
    expect(saveNamed(store, save(3, 'New')).ok).toBe(true);
    const after = JSON.parse(data.get(SAVES_KEY) as string) as Record<string, unknown>;
    expect(Object.keys(after).sort()).toEqual(['New', 'Other', '__proto__']);
    expect(JSON.stringify(after.__proto__)).toBe(JSON.stringify(save(1, '__proto__')));
  });
});
