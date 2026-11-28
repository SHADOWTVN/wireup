/** The hex display's info panel (double-click the display); not modal, so it follows the language switch. */
import { useEffect, useRef } from 'react';
import { t } from '../i18n';
import { hexCard } from './hexCardContent';

export function HexCard({ onClose }: { onClose(): void }) {
  const ref = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const card = hexCard();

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
    <section ref={ref} className="chip-card" role="dialog" aria-labelledby="hex-card-title" data-hex-card="">
      <header className="chip-card-head">
        <h2 id="hex-card-title">{card.title}</h2>
        <button ref={closeRef} type="button" className="chip-card-close" aria-label={t('card.close')} title={t('card.close')} onClick={onClose}>
          ×
        </button>
      </header>
      <h3>{t('card.doesTitle')}</h3>
      <p>{card.does}</p>
      <h3>{t('hex.pinsTitle')}</h3>
      <div className="chip-card-scroll">
        <table className="chip-card-pins">
          <thead>
            <tr>
              <th scope="col">{t('card.col.name')}</th>
              <th scope="col">{t('hex.col.hole')}</th>
              <th scope="col">{t('hex.col.role')}</th>
            </tr>
          </thead>
          <tbody>
            {card.pins.map((p) => (
              <tr key={p.bit} data-hex-pin={p.bit}>
                <td>L{p.bit}</td>
                <td>{p.hole}</td>
                <td>{p.role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="chip-card-source">{card.note}</p>
    </section>
  );
}
