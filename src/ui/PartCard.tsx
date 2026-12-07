/** The card of an LED, a push-button switch or a resistor, like the relay card. */
import { useEffect, useRef } from 'react';
import type { Circuit } from '../circuit/circuit';
import type { Part } from '../components/catalog';
import { t } from '../i18n';
import type { BenchResult } from '../sim/bench';
import { partCard } from './partCardContent';

export function PartCard({ part, circuit, result, onClose }: { part: Part; circuit: Circuit; result: BenchResult; onClose(): void }) {
  const ref = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const card = partCard(part, circuit, result);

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
    <section ref={ref} className="chip-card" role="dialog" aria-labelledby="part-card-title" data-part-card={part.id}>
      <header className="chip-card-head">
        <h2 id="part-card-title">{card.title}</h2>
        <button ref={closeRef} type="button" className="chip-card-close" aria-label={t('card.close')} title={t('card.close')} onClick={onClose}>
          ×
        </button>
      </header>
      <h3>{t('card.doesTitle')}</h3>
      <p>{card.does}</p>
      <h3>{t('pcard.pinsTitle')}</h3>
      <div className="chip-card-scroll">
        <table className="chip-card-pins">
          <thead>
            <tr>
              <th scope="col">{t('card.col.name')}</th>
              <th scope="col">{t('hex.col.hole')}</th>
              <th scope="col">{t('pcard.col.role')}</th>
            </tr>
          </thead>
          <tbody>
            {card.pins.map((p) => (
              <tr key={p.name} data-part-pin={p.name}>
                <td>{p.name}</td>
                <td>{p.hole}</td>
                <td>{p.role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>{t('pcard.factsTitle')}</h3>
      <ul className="chip-card-gates">
        {card.facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      {card.valuesTitle && (
        <>
          <h3>{card.valuesTitle}</h3>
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
          {card.valuesNote && <p className="chip-card-source">{card.valuesNote}</p>}
        </>
      )}
      <h3>{t('pcard.nowTitle')}</h3>
      <p data-part-now="">{card.now}</p>
    </section>
  );
}
