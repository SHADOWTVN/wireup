/** A panel that opens and closes by its title. */
import type { ReactNode } from 'react';

export interface FoldProps {
  id: string;
  className: string;
  title: ReactNode;
  badge?: ReactNode;
  /** Shown only while open. */
  extra?: ReactNode;
  open: boolean;
  onToggle(): void;
  level?: 2 | 3;
  children: ReactNode;
  live?: boolean;
}

export function Fold({ id, className, title, badge, extra, open, onToggle, level = 3, children, live }: FoldProps) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <section className={`${className} fold${open ? '' : ' is-closed'}`} aria-labelledby={`${id}-title`} data-fold={id} aria-live={live ? 'polite' : undefined}>
      <div className="fold-head">
        <H id={`${id}-title`} className="fold-title">
          <button type="button" className="fold-toggle" aria-expanded={open} aria-controls={`${id}-body`} onClick={onToggle}>
            <span className="fold-chevron" aria-hidden="true" />
            <span className="fold-label">{title}</span>
            {badge}
          </button>
        </H>
        {open && extra}
      </div>
      <div id={`${id}-body`} className="fold-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
