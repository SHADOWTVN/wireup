/** Saved circuits: save under a name, load, delete, export and import a file. */
import { useRef, useState, type ChangeEvent } from 'react';
import { getLang, render, t, type Msg } from '../i18n';
import type { SaveSummary } from '../storage/store';
import { Fold } from './Fold';

export interface SavePanelProps {
  /** False if the browser does not allow storage here. */
  available: boolean;
  saves: SaveSummary[];
  damaged: string[];
  /** A problem with storage itself (for example, the autosave failed). */
  problem: Msg | null;
  onSave(name: string): void;
  onLoad(name: string): void;
  onDelete(name: string): void;
  onExport(): void;
  onImport(file: File): void;
  /** Whether the panel is open, and the click on its title. */
  fold: { open: boolean; onToggle(): void };
}

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(getLang() === 'el' ? 'el-GR' : 'en-GB');
};

export function SavePanel(p: SavePanelProps) {
  const [name, setName] = useState('');
  const fileInput = useRef<HTMLInputElement | null>(null);
  if (!p.available) {
    return (
      <Fold id="saves" className="saves-panel" title={t('saves.title')} open={p.fold.open} onToggle={p.fold.onToggle}>
        <p className="saves-problem">{t('saves.unavailable')}</p>
      </Fold>
    );
  }
  return (
    <Fold id="saves" className="saves-panel" title={t('saves.title')} open={p.fold.open} onToggle={p.fold.onToggle}>
      <p className="saves-note">{t('saves.note')}</p>
      <div className="save-row">
        <label className="visually-hidden" htmlFor="save-name">
          {t('saves.nameLabel')}
        </label>
        <input
          id="save-name"
          name="save-name"
          type="text"
          value={name}
          maxLength={60}
          placeholder={t('saves.placeholder')}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
          onKeyDown={(e: { key: string }) => {
            if (e.key === 'Enter') p.onSave(name);
          }}
        />
        <button type="button" className="secondary" onClick={() => p.onSave(name)}>
          {t('saves.save')}
        </button>
      </div>
      {p.problem && <p className="saves-problem">{render(p.problem)}</p>}
      <ul className="save-list" id="save-list">
        {p.saves.length === 0 && <li className="parts-empty">{t('saves.empty')}</li>}
        {p.saves.map((s) => (
          <li key={s.name}>
            <span className="save-name">{s.name}</span>
            <span className="save-meta">
              {t('saves.parts', { n: s.partCount })}
              {when(s.savedAt) ? `, ${when(s.savedAt)}` : ''}
            </span>
            <span className="save-actions">
              <button type="button" className="secondary" onClick={() => p.onLoad(s.name)} aria-label={t('saves.loadAria', { name: s.name })}>
                {t('saves.load')}
              </button>
              <button type="button" className="secondary" onClick={() => p.onDelete(s.name)} aria-label={t('saves.deleteAria', { name: s.name })}>
                {t('saves.delete')}
              </button>
            </span>
          </li>
        ))}
        {p.damaged.map((n) => (
          <li key={`damaged-${n}`} className="saves-problem">
            {t('saves.damaged', { name: n })}
            <button type="button" className="secondary" onClick={() => p.onDelete(n)}>
              {t('saves.delete')}
            </button>
          </li>
        ))}
      </ul>
      <div className="save-file-row">
        <button type="button" className="secondary" onClick={p.onExport} disabled={p.saves.length === 0}>
          {t('saves.export')}
        </button>
        <button type="button" className="secondary" onClick={() => fileInput.current?.click()}>
          {t('saves.import')}
        </button>
        <input
          ref={fileInput}
          id="import-file"
          name="import-file"
          type="file"
          accept=".json,application/json"
          className="visually-hidden"
          aria-label={t('saves.importAria')}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            const f = e.target.files?.[0];
            if (f) p.onImport(f);
            e.target.value = '';
          }}
        />
      </div>
    </Fold>
  );
}
