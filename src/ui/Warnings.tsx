/** The warnings, grouped by severity with colour, icon and heading (never colour alone); click to outline. */
import type { Finding, Severity } from '../explain/warnings';
import { SEVERITIES } from '../explain/warnings';
import { findingText, t } from '../i18n';
import { Fold } from './Fold';

/** A small shape per severity: octagon, triangle, circle. */
export function SeverityIcon({ severity }: { severity: Severity }) {
  return (
    <svg className={`severity-icon severity-${severity}`} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      {severity === 'danger' && (
        <>
          <polygon points="5,1 11,1 15,5 15,11 11,15 5,15 1,11 1,5" />
          <path d="M5.5 5.5 L10.5 10.5 M10.5 5.5 L5.5 10.5" className="severity-mark" />
        </>
      )}
      {severity === 'warning' && (
        <>
          <polygon points="8,1 15,14.5 1,14.5" />
          <path d="M8 5.5 V10 M8 12 V12.6" className="severity-mark" />
        </>
      )}
      {severity === 'note' && (
        <>
          <circle cx="8" cy="8" r="7" />
          <path d="M8 7 V12 M8 4.2 V4.8" className="severity-mark" />
        </>
      )}
    </svg>
  );
}

export interface WarningsProps {
  findings: readonly Finding[];
  /** The warning outlined on the board, if any. */
  shownKey: string | null;
  onShow(key: string | null): void;
  /** Whether the panel is open, and the click on its title. */
  fold: { open: boolean; onToggle(): void };
}

export function Warnings({ findings, shownKey, onShow, fold }: WarningsProps) {
  // The count stays on the title when the panel is closed, coloured by the most serious warning.
  const worst = SEVERITIES.find((s) => findings.some((f) => f.severity === s));
  const badge = (
    <span className={`fold-badge${worst ? ` severity-${worst}` : ' is-zero'}`} data-warning-count={findings.length}>
      <span aria-hidden="true">{findings.length}</span>
      {/* The comma keeps the title and the count apart in the button's accessible name. */}
      <span className="visually-hidden">, {t('warnings.count', { n: findings.length })}</span>
    </span>
  );
  return (
    <Fold id="warnings" className="warnings" title={t('warnings.title')} badge={badge} open={fold.open} onToggle={fold.onToggle} live>
      {findings.length === 0 && <p className="warnings-none">{t('warnings.none')}</p>}
      {SEVERITIES.map((severity) => {
        const list = findings.filter((f) => f.severity === severity);
        if (list.length === 0) return null;
        return (
          <div key={severity} className={`warning-group severity-${severity}`} data-severity={severity}>
            <h4>
              <SeverityIcon severity={severity} />
              {t(`warnings.group.${severity}`)}
            </h4>
            <ul>
              {list.map((f) => {
                const shown = f.key === shownKey;
                const pointsAt = f.parts.length + f.pins.length > 0;
                return (
                  <li key={f.key}>
                    <button
                      type="button"
                      className={`warning-item${shown ? ' is-shown' : ''}`}
                      aria-pressed={shown}
                      disabled={!pointsAt}
                      onClick={() => onShow(shown ? null : f.key)}
                    >
                      <SeverityIcon severity={severity} />
                      <span>{findingText(f)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {findings.length > 0 && <p className="warnings-hint">{t('warnings.hint')}</p>}
    </Fold>
  );
}
