/** "Parts on the board": one line per part; click a line to select that part. */
import type { Circuit } from '../circuit/circuit';
import type { BenchResult } from '../sim/bench';
import { t } from '../i18n';
import { describePart } from './describe';
import { Fold } from './Fold';
import { rowLabel } from './hoverHint';

export interface PartsListProps {
  circuit: Circuit;
  result: BenchResult;
  selectedId: string | null;
  onSelect(id: string | null): void;
  /** Whether the panel is open, and the click on its title. */
  fold: { open: boolean; onToggle(): void };
}

export function PartsList({ circuit, result, selectedId, onSelect, fold }: PartsListProps) {
  const parts = circuit.getParts();
  return (
    <Fold id="parts" className="parts-panel" title={t('parts.title')} open={fold.open} onToggle={fold.onToggle}>
      <ul className="parts" id="parts">
        {parts.length === 0 && <li className="parts-empty">{t('parts.empty')}</li>}
        {parts.map((p) => {
          const text = describePart(p, circuit, result);
          return (
            <li key={p.id}>
              <button
                type="button"
                className={`part-row${p.id === selectedId ? ' is-selected' : ''}`}
                aria-pressed={p.id === selectedId}
                aria-label={rowLabel(text, p)}
                onClick={() => onSelect(p.id === selectedId ? null : p.id)}
              >
                {text}
              </button>
            </li>
          );
        })}
      </ul>
    </Fold>
  );
}
