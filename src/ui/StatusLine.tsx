/**
 * The status line under the tray. Its height is fixed, so a long message never pushes the board down.
 * A message that does not fit is cut with a fade; pointing at it, or focusing it with Tab, shows the
 * whole text over the board, and its tooltip holds the whole text too. Screen readers get the whole text.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { render, type Text } from '../i18n';

export function StatusLine({ text, warn }: { text: Text; warn: boolean }) {
  const ref = useRef<HTMLParagraphElement | null>(null);
  const [clipped, setClipped] = useState(false);
  const full = render(text);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setClipped(el.scrollHeight > el.clientHeight + 1);
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [full]);
  return (
    <div className={`message-box${clipped ? ' is-clipped' : ''}`} tabIndex={clipped ? 0 : undefined} title={clipped ? full : undefined} data-status="">
      <p ref={ref} className={`message${warn ? ' message-warn' : ''}`} role="status" id="message">
        {full}
      </p>
    </div>
  );
}
