/** The Connections panel: the latest connection comments, newest first, with an on/off switch and Clear. */
import { render, t } from '../i18n';
import type { CommentEntry } from './commentary';
import { Fold } from './Fold';

export interface ConnectionsProps {
  on: boolean;
  onToggle(on: boolean): void;
  comments: readonly CommentEntry[];
  onClear(): void;
  /** Whether the panel is open, and the click on its title. */
  fold: { open: boolean; onToggle(): void };
}

export function Connections({ on, onToggle, comments, onClear, fold }: ConnectionsProps) {
  const clear = (
    <button type="button" onClick={onClear} disabled={comments.length === 0} aria-label={t('cm.clearAria')}>
      {t('cm.clear')}
    </button>
  );
  return (
    <Fold id="connections" className="connections-panel" title={t('cm.title')} extra={clear} open={fold.open} onToggle={fold.onToggle}>
      <label className="connections-toggle" htmlFor="connections-on">
        <input type="checkbox" id="connections-on" name="connections-on" checked={on} onChange={(e) => onToggle(e.target.checked)} />
        {t('cm.toggle')}
      </label>
      {!on && <p className="connections-note">{t('cm.off')}</p>}
      {on && comments.length === 0 && <p className="connections-note">{t('cm.empty')}</p>}
      {comments.length > 0 && (
        <ol className="connections-list" id="connections" aria-live="polite">
          {comments.map((c) => (
            <li key={c.id}>{render(c.msg)}</li>
          ))}
        </ol>
      )}
    </Fold>
  );
}
