/** A panel that opens and closes by its title: a button inside the heading, so Enter, Space and screen readers work. */
import type { ReactNode } from 'react';

export interface FoldProps {
  id: string;
  className: string;
  title: ReactNode;
  /** Shown on the title, open or closed (e.g. how many warnings there are). */
  badge?: ReactNode;
  /** Controls beside the title, shown only while open (e.g. a Clear button). */
  extra?: ReactNode;
  open: boolean;
  onToggle(): void;
  /** Heading level: 3 in the side column, 2 for the section under the board. */
  level?: 2 | 3;
  children: ReactNode;
  /** Extra attributes for the section, e.g. aria-live. */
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
