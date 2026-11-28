/** Saving and loading: format checks, named saves, autosave, export/import. */
import { describe, expect, it } from 'vitest';
import { applySave, makeSave, parseSave, SAVE_FORMAT, SAVE_VERSION } from '../src/storage/format';
import {
  AUTOSAVE_KEY,
  deleteNamed,
  EXPORT_FORMAT,
  exportAll,
  exportFileName,
  importAll,
  listSaves,
  loadNamed,
  readAutosave,
  saveNamed,
  SAVES_KEY,
  UNRESTORABLE_KEY,
  PROBE_KEY,
  writeAutosave,
  type KeyValueStore,
} from '../src/storage/store';
import { addSwitch, freshCircuit, ledWithResistor, poweredChip, storageText } from './helpers';

/** A stand-in for the browser's localStorage. */
function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

/** A storage that refuses to write, like a full or disabled browser storage. */
const fullStore = (): KeyValueStore => ({
  getItem: () => null,
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {},
});

const T = new Date('2026-10-20T10:00:00Z');

/** A board with a chip, a switch, and coloured, bent wires. */
function mixedBoard() {
  const { c } = poweredChip('ic7432', 'M2.E40');
  addSwitch(c, 'M4.B5', 'M4.B7', 'M4.B9');
  c.addPart('wire', { end1: 'M4.A20', end2: 'M4.H30' }, { color: 'orange', bends: ['M4.C20', 'M4.C25'] });
  c.addPart('led', { anode: 'M4.J50', cathode: 'M4.J52' }, { color: 'yellow' });
  return c;
}

describe('names', () => {
  it('uses the wireup format, keys and export file name', () => {
    expect(SAVE_FORMAT).toBe('wireup');
    expect(EXPORT_FORMAT).toBe('wireup-saves');
    expect([SAVES_KEY, AUTOSAVE_KEY, UNRESTORABLE_KEY, PROBE_KEY].every((k) => k.startsWith('wireup.'))).toBe(true);
    expect(exportFileName(T)).toBe('wireup-saved-circuits-2026-10-20.json');
  });
});

describe('save format', () => {
  it('round-trips a board: chip, switch, wire colours and corners, LED colour', () => {
    const c = mixedBoard();
    const sw = c.getParts().find((p) => p.type === 'microswitch');
    if (sw) c.setProp(sw.id, 'held', true);
    const save = makeSave(c, 'Practice', T);
    const d = freshCircuit();
    expect(applySave(JSON.parse(JSON.stringify(save)), d)).toEqual({ ok: true, value: null });
    expect(d.serialize()).toEqual(c.serialize());
    expect(d.getParts().find((p) => p.type === 'microswitch')?.props.held).toBe(false); // runtime state is never saved
    expect(save.version).toBe(SAVE_VERSION);
    expect(Object.keys(save).sort()).toEqual(['format', 'name', 'parts', 'savedAt', 'setup', 'version']);
  });

  it('rejects something that is not a save', () => {
    const r = parseSave({ hello: 1 }, freshCircuit().breadboard);
    expect(!r.ok && storageText(r.error)).toBe('This is not a WireUp saved circuit.');
  });

  it('refuses a save from another app, naming its format', () => {
    const save = { ...makeSave(ledWithResistor(), 'Old', T), format: 'some-other-app' };
    const r = parseSave(save, freshCircuit().breadboard);
    expect(!r.ok && storageText(r.error)).toBe('This saved circuit was not made by WireUp: its format is “some-other-app”. WireUp opens only its own saves.');
  });

  it('rejects a save from a newer version, and says to update', () => {
    const save = { ...makeSave(freshCircuit(), 'X', T), version: SAVE_VERSION + 1 };
    const r = parseSave(save, freshCircuit().breadboard);
    expect(!r.ok && storageText(r.error)).toMatch(/newer version of WireUp/);
  });

  it('rejects an unknown part type and leaves the board untouched (all or nothing)', () => {
    const c = ledWithResistor();
    const before = c.serialize();
    const save = makeSave(freshCircuit(), 'Future', T);
    const bad = { ...save, parts: [{ type: 'wire', pins: { end1: 'M2.A1', end2: 'M2.A5' } }, { type: 'teleporter', pins: {} }] };
    const r = applySave(bad as never, c);
    expect(!r.ok && storageText(r.error)).toMatch(/“teleporter”, which this version of WireUp does not know/);
    expect(c.serialize()).toEqual(before);
  });

  it('rejects parts that cannot be placed (two in one hole), naming the problem', () => {
    const save = makeSave(freshCircuit(), 'Clash', T);
    const bad = { ...save, parts: [{ type: 'wire', pins: { end1: 'M2.A1', end2: 'M2.A5' } }, { type: 'wire', pins: { end1: 'M2.A1', end2: 'M2.A9' } }] };
    const r = parseSave(bad, freshCircuit().breadboard);
    expect(!r.ok && storageText(r.error)).toMatch(/cannot be placed on the board: Hole M2\.A1 already has a lead/);
  });
});

describe('named saves and autosave', () => {
  it('saves, lists (newest first), loads and deletes', () => {
    const store = memoryStore();
    const board = freshCircuit().breadboard;
    expect(saveNamed(store, makeSave(ledWithResistor(), 'First', new Date('2026-10-20T09:00:00Z'))).ok).toBe(true);
    expect(saveNamed(store, makeSave(mixedBoard(), 'Second', T)).ok).toBe(true);
    expect(listSaves(store).saves.map((s) => [s.name, s.partCount])).toEqual([
      ['Second', 6],
      ['First', 2],
    ]);
    const loaded = loadNamed(store, 'First', board);
    expect(loaded.ok && loaded.value.parts).toHaveLength(2);
    expect(deleteNamed(store, 'First').ok).toBe(true);
    expect(listSaves(store).saves.map((s) => s.name)).toEqual(['Second']);
    expect([...store.data.keys()]).toEqual([SAVES_KEY]);
  });

  it('does not overwrite an existing name unless asked to', () => {
    const store = memoryStore();
    saveNamed(store, makeSave(ledWithResistor(), 'Mine', T));
    const again = saveNamed(store, makeSave(freshCircuit(), 'Mine', T));
    expect(again.ok).toBe(false);
    expect(again.exists).toBe(true);
    expect(listSaves(store).saves[0].partCount).toBe(2);
    expect(saveNamed(store, makeSave(freshCircuit(), 'Mine', T), true).ok).toBe(true);
    expect(listSaves(store).saves[0].partCount).toBe(0);
  });

  it('refuses an empty name', () => {
    expect(saveNamed(memoryStore(), makeSave(freshCircuit(), '   ', T)).ok).toBe(false);
  });

  it('keeps an autosave and restores it; no autosave gives null', () => {
    const store = memoryStore();
    const board = freshCircuit().breadboard;
    expect(readAutosave(store, board)).toBeNull();
    writeAutosave(store, makeSave(mixedBoard(), 'Autosave', T));
    expect(store.data.has(AUTOSAVE_KEY)).toBe(true);
    const r = readAutosave(store, board);
    expect(r?.ok && r.value.parts).toHaveLength(6);
  });

  it('reports a damaged autosave instead of crashing', () => {
    const store = memoryStore();
    store.setItem(AUTOSAVE_KEY, '{not json');
    const r = readAutosave(store, freshCircuit().breadboard);
    expect(r?.ok).toBe(false);
  });

  it('reports a full or disabled storage instead of crashing', () => {
    const r = saveNamed(fullStore(), makeSave(freshCircuit(), 'X', T));
    expect(!r.ok && storageText(r.error)).toMatch(/browser refused to save/);
    expect(writeAutosave(fullStore(), makeSave(freshCircuit(), 'A', T)).ok).toBe(false);
  });
});

describe('export and import', () => {
  it('exports all saves to a file and imports them into another browser', () => {
    const a = memoryStore();
    saveNamed(a, makeSave(ledWithResistor(), 'LED', T));
    saveNamed(a, makeSave(mixedBoard(), 'Mixed', T));
    const file = exportAll(a, T);
    expect(file.ok && JSON.parse(file.value).format).toBe('wireup-saves');
    const b = memoryStore();
    const report = importAll(b, file.ok ? file.value : '', freshCircuit().breadboard);
    expect(report.error).toBeUndefined();
    expect(report.imported.sort()).toEqual(['LED', 'Mixed']);
    expect(listSaves(b).saves).toHaveLength(2);
  });

  it('never overwrites on import: a taken name gets " (2)"', () => {
    const store = memoryStore();
    saveNamed(store, makeSave(ledWithResistor(), 'LED', T));
    const file = exportAll(store, T);
    const report = importAll(store, file.ok ? file.value : '', freshCircuit().breadboard);
    expect(report.renamed).toEqual([['LED', 'LED (2)']]);
    expect(listSaves(store).saves.map((s) => s.name).sort()).toEqual(['LED', 'LED (2)']);
  });

  it('skips damaged saves in a file and reports them, importing the rest', () => {
    const good = makeSave(ledWithResistor(), 'Good', T);
    const bad = { ...good, name: 'Bad', parts: [{ type: 'teleporter' }] };
    const text = JSON.stringify({ format: 'wireup-saves', version: 1, saves: [good, bad] });
    const report = importAll(memoryStore(), text, freshCircuit().breadboard);
    expect(report.imported).toEqual(['Good']);
    expect(report.skipped.map((s) => s.name)).toEqual(['Bad']);
  });

  it('refuses a file that is not a WireUp saves file, with a clear message', () => {
    expect(storageText(importAll(memoryStore(), 'hello', freshCircuit().breadboard).error)).toMatch(/cannot be read/);
    expect(storageText(importAll(memoryStore(), '{"a":1}', freshCircuit().breadboard).error)).toBe('This is not a WireUp saved-circuits file.');
    const other = JSON.stringify({ format: 'another-app-saves', version: 1, saves: [] });
    expect(storageText(importAll(memoryStore(), other, freshCircuit().breadboard).error)).toBe(
      'This saved-circuits file was not made by WireUp: its format is “another-app-saves”. WireUp opens only its own saves.',
    );
  });
});
