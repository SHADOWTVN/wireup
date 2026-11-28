/** The chip card: a chip's pinout and pin levels; not modal, so it follows the language switch. */
import { useEffect, useRef } from 'react';
import type { Circuit } from '../circuit/circuit';
import type { Part } from '../components/catalog';
import { t } from '../i18n';
import type { BenchResult } from '../sim/bench';
import { chipCard, PIN_KINDS, type CardPin } from './chipCardContent';

export interface ChipCardProps {
  part: Part;
  circuit: Circuit;
  result: BenchResult;
  onClose(): void;
}

const SLOT = 46;
const PAD = 28;
const BODY_H = 64;
const PIN = 16;

/** The chip from above: notch on the left, pins 1..n/2 along the bottom, the rest along the top. */
function Pinout({ pins, perSide, number }: { pins: CardPin[]; perSide: number; number: string }) {
  const w = PAD * 2 + perSide * SLOT;
  const top = 34;
  const bodyY = top + PIN;
  const h = bodyY + BODY_H + PIN + 34;
  const x = (slot: number) => PAD + slot * SLOT + SLOT / 2;
  return (
    <svg className="card-pinout" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t('card.pinout')}>
      <rect x={PAD} y={bodyY} width={perSide * SLOT} height={BODY_H} rx={4} className="card-body" />
      <path d={`M ${PAD} ${bodyY + BODY_H / 2 - 10} a 10 10 0 0 1 0 20`} className="card-notch" />
      <text x={PAD + (perSide * SLOT) / 2} y={bodyY + BODY_H / 2} className="card-number">
        {number}
      </text>
      {pins.map((p) => {
        const cx = x(p.slot);
        const onTop = p.side === 'top';
        const y = onTop ? top : bodyY + BODY_H;
        return (
          <g key={p.pin} className={`card-pin kind-${p.kind}`}>
            <rect x={cx - PIN / 2} y={y} width={PIN} height={PIN} rx={2} className="card-pin-box" />
            <text x={cx} y={onTop ? bodyY + 12 : bodyY + BODY_H - 9} className="card-pin-number">
              {p.pin}
            </text>
            <text x={cx} y={onTop ? top - 8 : y + PIN + 14} className="card-pin-name">
              {p.name}
            </text>
            {p.levelMark !== null && (
              <text x={cx} y={onTop ? top - 22 : y + PIN + 28} className="card-pin-level">
                {p.levelMark}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function ChipCard({ part, circuit, result, onClose }: ChipCardProps) {
  const ref = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const card = chipCard(part, circuit, result);

  // Focus the card when it opens; give the focus back when it closes. Never
  // scroll the page for it: the card is fixed in place, and a scroll could hide
  // the language switch.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, [part.id]);

  // A click outside the card closes it; the language switch does not count as outside.
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el || ref.current?.contains(el) || el.closest('.lang-switch')) return;
      onClose();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [onClose]);

  const sorted = [...card.pins].sort((a, b) => Number(a.pin) - Number(b.pin));
  return (
    <section ref={ref} className="chip-card" role="dialog" aria-labelledby="chip-card-title" data-chip-card={part.id}>
      <header className="chip-card-head">
        <h2 id="chip-card-title">{card.title}</h2>
        <button ref={closeRef} type="button" className="chip-card-close" aria-label={t('card.close')} title={t('card.close')} onClick={onClose}>
          ×
        </button>
      </header>
      {card.pending && (
        <p className="chip-card-pending" role="note">
          {card.pending}
        </p>
      )}
      <h3>{t('card.doesTitle')}</h3>
      <p>{card.does}</p>

      <h3>{t('card.pinout')}</h3>
      <Pinout pins={card.pins} perSide={card.pinsPerSide} number={card.number} />
      {card.powered && <p className="chip-card-note">{t('card.levelKey')}</p>}
      <ul className="chip-card-legend" aria-label={t('card.legend')}>
        {PIN_KINDS.filter((k) => card.pins.some((p) => p.kind === k)).map((k) => (
          <li key={k}>
            <span className={`swatch kind-${k}`} aria-hidden="true" />
            {t(`kind.${k}`)}
          </li>
        ))}
      </ul>

      {card.gatesTitle && (
        <>
          <h3>{card.gatesTitle}</h3>
          <ul className="chip-card-gates">
            {card.gates.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </>
      )}

      {card.table && (
        <>
          <h3>{card.table.caption}</h3>
          <p className="chip-card-note">{card.table.scopeText}</p>
          <div className="chip-card-scroll">
            <table className="chip-card-table">
              <thead>
                <tr>
                  {card.table.modeHeader && <th scope="col">{card.table.modeHeader}</th>}
                  {card.table.inputs.map((h) => (
                    <th key={`in-${h}`} scope="col" className="is-input">
                      {h}
                    </th>
                  ))}
                  {card.table.outputs.map((h) => (
                    <th key={`out-${h}`} scope="col" className="is-output">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {card.table.rows.map((r, i) => (
                  <tr key={i}>
                    {r.mode !== null && <th scope="row">{r.mode}</th>}
                    {r.cells.map((c, j) => (
                      <td key={j}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="chip-card-note">{card.table.key.join(' · ')}</p>
        </>
      )}

      <h3>{t('card.levels')}</h3>
      {!card.powered && <p className="chip-card-note">{t('card.powerOff')}</p>}
      <div className="chip-card-scroll">
        <table className="chip-card-pins">
          <thead>
            <tr>
              <th scope="col">{t('card.col.pin')}</th>
              <th scope="col">{t('card.col.name')}</th>
              <th scope="col">{t('card.col.kind')}</th>
              {card.powered && <th scope="col">{t('card.col.level')}</th>}
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => (
              <tr key={p.pin} data-card-pin={p.pin}>
                <td>{p.pin}</td>
                <td>{p.name}</td>
                <td>
                  <span className={`swatch kind-${p.kind}`} aria-hidden="true" />
                  {p.kindText}
                </td>
                {card.powered && <td className="level">{p.level}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="chip-card-source">{card.source}</p>
    </section>
  );
}
