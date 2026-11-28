/** The guide: four short steps, opened by itself on the first visit and by the "?" button. A modal dialog. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { BreadboardConfig } from '../board/breadboard';
import { t, type Lang } from '../i18n';
import { GUIDE_STEPS, guideKeyAction, type GuideStep } from './guide';

export interface GuideProps {
  config: BreadboardConfig;
  lang: Lang;
  onLang(lang: Lang): void;
  langNames: { en: string; el: string };
  onClose(): void;
}

/** How many paragraphs each step has: guide.<step>.1 ... guide.<step>.n. */
const PARAGRAPHS: Record<GuideStep, number> = { start: 3, breadboard: 3, power: 2, more: 3 };

/**
 * A piece of the breadboard: eight columns, rows A-E and F-J on either side of the channel, and the
 * power strip below. Column 3, rows A-E, is outlined in amber; column 6, rows F-J, in green; the red (+) line in red.
 */
function BoardDiagram() {
  const cols = [1, 2, 3, 4, 5, 6, 7, 8];
  const x = (c: number) => 34 + (c - 1) * 30;
  const top = ['A', 'B', 'C', 'D', 'E'];
  const bottom = ['F', 'G', 'H', 'I', 'J'];
  const yTop = (k: number) => 22 + k * 12;
  const yBottom = (k: number) => 102 + k * 12;
  const yPlus = 182;
  const yMinus = 196;
  return (
    <svg className="guide-diagram" viewBox="0 0 300 212" role="img" aria-label={t('guide.diagramAria')}>
      <rect x={8} y={8} width={284} height={156} rx={6} className="gd-body" />
      <rect x={8} y={83} width={284} height={8} className="gd-channel" />
      <text x={150} y={87} className="gd-channel-text">
        {t('guide.channel')}
      </text>
      <rect x={8} y={170} width={284} height={36} rx={4} className="gd-body" />
      <line x1={22} x2={278} y1={yPlus - 7} y2={yPlus - 7} className="gd-red" />
      <line x1={22} x2={278} y1={yMinus + 7} y2={yMinus + 7} className="gd-blue" />
      <rect x={20} y={yPlus - 5} width={260} height={10} rx={5} className="gd-mark-red" />
      <rect x={x(3) - 7} y={yTop(0) - 7} width={14} height={yTop(4) - yTop(0) + 14} rx={7} className="gd-mark-amber" />
      <rect x={x(6) - 7} y={yBottom(0) - 7} width={14} height={yBottom(4) - yBottom(0) + 14} rx={7} className="gd-mark-green" />
      {cols.map((c) => (
        <g key={c}>
          {top.map((r, k) => (
            <rect key={r} x={x(c) - 3} y={yTop(k) - 3} width={6} height={6} rx={1} className="gd-hole" />
          ))}
          {bottom.map((r, k) => (
            <rect key={r} x={x(c) - 3} y={yBottom(k) - 3} width={6} height={6} rx={1} className="gd-hole" />
          ))}
          <rect x={x(c) - 3} y={yPlus - 3} width={6} height={6} rx={1} className="gd-hole" />
          <rect x={x(c) - 3} y={yMinus - 3} width={6} height={6} rx={1} className="gd-hole" />
        </g>
      ))}
      {[...top.map((r, k) => [r, yTop(k)] as const), ...bottom.map((r, k) => [r, yBottom(k)] as const)].map(([r, y]) => (
        <text key={r} x={18} y={y} className="gd-label">
          {r}
        </text>
      ))}
      <text x={18} y={yPlus} className="gd-label gd-plus">
        +
      </text>
      <text x={18} y={yMinus} className="gd-label gd-minus">
        −
      </text>
    </svg>
  );
}

export function Guide({ config, lang, onLang, langNames, onClose }: GuideProps) {
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const id = GUIDE_STEPS[step];
  const last = step === GUIDE_STEPS.length - 1;

  // Focus moves into the guide, to the step's title, and goes back where it was when the guide closes.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [step]);

  const keyDown = (e: KeyboardEvent) => {
    const action = guideKeyAction(e.key, step);
    if (action) {
      e.preventDefault();
      if (action === 'close') onClose();
      else setStep((s) => s + (action === 'next' ? 1 : -1));
      return;
    }
    // Tab stays inside the dialog.
    if (e.key === 'Tab' && dialogRef.current) {
      const items = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')];
      if (items.length === 0) return;
      const first = items[0];
      const end = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === titleRef.current)) {
        e.preventDefault();
        end.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const para = (n: number) => {
    const key = `guide.${id}.${n}` as 'guide.start.1';
    if (key === ('guide.breadboard.1' as string)) return t('guide.breadboard.1', { modules: config.modules, columns: config.columns });
    if (key === ('guide.breadboard.2' as string)) return t('guide.breadboard.2', { split: config.splitAfterColumn });
    return t(key);
  };

  return (
    <div className="guide-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialogRef} className="guide" role="dialog" aria-modal="true" aria-labelledby="guide-title" onKeyDown={keyDown} data-guide="">
        <header className="guide-head">
          <p className="guide-kicker">
            {t('guide.title')} · {t('guide.step', { n: step + 1, total: GUIDE_STEPS.length })}
          </p>
          <div className="guide-lang" role="group" aria-label={t('app.language')}>
            {(['en', 'el'] as const).map((l) => (
              <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => onLang(l)}>
                {langNames[l]}
              </button>
            ))}
          </div>
          <button type="button" className="chip-card-close" aria-label={t('card.close')} title={t('card.close')} onClick={onClose}>
            ×
          </button>
        </header>
        <h2 id="guide-title" ref={titleRef} tabIndex={-1} className="guide-title">
          {t(`guide.${id}.title` as 'guide.start.title')}
        </h2>
        {id === 'breadboard' && <BoardDiagram />}
        {Array.from({ length: PARAGRAPHS[id] }, (_, i) => (
          <p key={i}>{para(i + 1)}</p>
        ))}
        <footer className="guide-foot">
          <span className="guide-dots" aria-hidden="true">
            {GUIDE_STEPS.map((s, i) => (
              <span key={s} className={`guide-dot${i === step ? ' is-on' : ''}`} />
            ))}
          </span>
          <button type="button" className="plain" onClick={() => setStep(step - 1)} disabled={step === 0}>
            {t('guide.back')}
          </button>
          {last ? (
            <button type="button" className="guide-primary" onClick={onClose} data-guide-done="">
              {t('guide.done')}
            </button>
          ) : (
            <button type="button" className="guide-primary" onClick={() => setStep(step + 1)} data-guide-next="">
              {t('guide.next')}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
