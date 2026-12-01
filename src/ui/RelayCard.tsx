/** The relay's info card (double-click a relay, or Enter on a selected one); same look and behaviour as the chip and hex cards. */
import { useEffect, useRef } from 'react';
import type { Circuit } from '../circuit/circuit';
import type { Part } from '../components/catalog';
import { t } from '../i18n';
import type { BenchResult } from '../sim/bench';
import { relayCard } from './relayCardContent';

export function RelayCard({ part, circuit, result, onClose }: { part: Part; circuit: Circuit; result: BenchResult; onClose(): void }) {
  const ref = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const card = relayCard(part, circuit, result);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el || ref.current?.contains(el) || el.closest('.lang-switch')) return;
      onClose();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [onClose]);

  return (
    <section ref={ref} className="chip-card" role="dialog" aria-labelledby="relay-card-title" data-relay-card={part.id}>
      <header className="chip-card-head">
        <h2 id="relay-card-title">{card.title}</h2>
        <button ref={closeRef} type="button" className="chip-card-close" aria-label={t('card.close')} title={t('card.close')} onClick={onClose}>
          ×
        </button>
      </header>
      <h3>{t('card.doesTitle')}</h3>
      <p>{card.does}</p>
      <h3>{t('rcard.pinsTitle')}</h3>
      <div className="chip-card-scroll">
        <table className="chip-card-pins">
          <thead>
            <tr>
              <th scope="col">{t('card.col.name')}</th>
              <th scope="col">{t('hex.col.hole')}</th>
              <th scope="col">{t('rcard.col.role')}</th>
            </tr>
          </thead>
          <tbody>
            {card.pins.map((p) => (
              <tr key={p.pin} data-relay-pin={p.pin}>
                <td>{p.pin}</td>
                <td>{p.hole}</td>
                <td>{p.role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>{t('rcard.factsTitle')}</h3>
      <ul className="chip-card-gates">
        {card.facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <h3>{t('rcard.valuesTitle')}</h3>
      <table className="chip-card-pins">
        <tbody>
          {card.values.map((v) => (
            <tr key={v.label}>
              <th scope="row">{v.label}</th>
              <td>{v.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="chip-card-source">{card.valuesNote}</p>
      <h3>{t('rcard.nowTitle')}</h3>
      <p data-relay-now="">{card.now}</p>
    </section>
  );
}
