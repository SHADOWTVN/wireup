/** Saved circuits: autosave, named saves, export and import. All in the browser. */
import { useEffect, useMemo, useState } from 'react';
import type { Breadboard } from '../../board/breadboard';
import type { IoSetup } from '../../board/ioboard';
import type { Circuit } from '../../circuit/circuit';
import { makeSave, type SavedCircuit } from '../../storage/format';
import { msg, storageMsg, t, type Msg, type Text } from '../../i18n';
import { deleteNamed, exportAll, exportFileName, importAll, listSaves, loadNamed, saveNamed, writeAutosave, type KeyValueStore, type SaveSummary } from '../../storage/store';

export interface Saves {
  available: boolean;
  saves: SaveSummary[];
  damaged: string[];
  problem: Msg | null;
  saveAs(name: string): void;
  load(name: string): void;
  remove(name: string): void;
  exportFile(): void;
  importFile(file: File): Promise<void>;
}

export interface SavesOptions {
  store: KeyValueStore | null;
  board: Breadboard;
  circuit: Circuit;
  /** Changes whenever the circuit changes. */
  version: number;
  /** The I/O board's setup now, saved with the circuit. */
  setup: IoSetup;
  say(text: Text, warn?: boolean): void;
  /** Called with a checked save once the user confirms loading it. */
  onLoad(save: SavedCircuit, name: string): void;
}

export function useSaves({ store, board, circuit, version, setup, say, onLoad }: SavesOptions): Saves {
  const [listVersion, setListVersion] = useState(0);
  const [autosaveProblem, setAutosaveProblem] = useState<Msg | null>(null);
  const reread = () => setListVersion((v) => v + 1);

  // Autosave after every change. Runtime state (pressed switches) is not saved.
  useEffect(() => {
    if (!store) return;
    const r = writeAutosave(store, makeSave(circuit, 'Autosave', new Date(), setup));
    setAutosaveProblem(r.ok ? null : msg('saves.autosaveFailed', { problem: r.error }));
  }, [store, circuit, version, setup]);

  // `listVersion` is listed so the list is re-read after saving or deleting.
  const list = useMemo(() => (store ? listSaves(store) : { saves: [], damaged: [] }), [store, listVersion]);

  return {
    available: !!store,
    saves: list.saves,
    damaged: list.damaged,
    problem: autosaveProblem ?? (list.error ? storageMsg(list.error) : null),
    saveAs: (name) => {
      if (!store) return;
      const save = makeSave(circuit, name.trim(), new Date(), setup);
      let r = saveNamed(store, save);
      if (!r.ok && r.exists) {
        if (!window.confirm(t('saves.confirmReplace', { name: name.trim() }))) return;
        r = saveNamed(store, save, true);
      }
      reread();
      say(r.ok ? msg('saves.saved', { name: name.trim() }) : storageMsg(r.error), !r.ok);
    },
    load: (name) => {
      if (!store) return;
      const r = loadNamed(store, name, board);
      if (!r.ok) return say(storageMsg(r.error), true);
      if (circuit.getParts().length > 0 && !window.confirm(t('saves.confirmLoad', { name }))) return;
      onLoad(r.value, name);
    },
    remove: (name) => {
      if (!store || !window.confirm(t('saves.confirmDelete', { name }))) return;
      const r = deleteNamed(store, name);
      reread();
      say(r.ok ? msg('saves.deleted', { name }) : storageMsg(r.error), !r.ok);
    },
    exportFile: () => {
      if (!store) return;
      const r = exportAll(store);
      if (!r.ok) return say(storageMsg(r.error), true);
      const url = URL.createObjectURL(new Blob([r.value], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = exportFileName();
      a.click();
      // Revoke the link a little later: revoking it straight after the click can cancel the download
      // in some browsers.
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      const n = list.saves.length;
      say(msg('saves.exported', { n }));
    },
    importFile: async (file) => {
      if (!store) return;
      const report = importAll(store, await file.text(), board);
      reread();
      if (report.error) return say(storageMsg(report.error), true);
      const lines: Msg[] = [msg('saves.imported', { n: report.imported.length })];
      for (const [from, to] of report.renamed) lines.push(msg('saves.renamed', { from, to }));
      for (const s of report.skipped) lines.push(msg('saves.skipped', { name: s.name, problem: s.error }));
      say(lines, report.skipped.length > 0);
    },
  };
}
