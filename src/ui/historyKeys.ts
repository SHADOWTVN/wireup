/** The undo and redo shortcuts. */

export interface KeyInfo {
  key: string;
  /** So the shortcuts also work with a Greek layout. */
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey?: boolean;
  target?: { tagName?: string; isContentEditable?: boolean } | null;
}

export const inTextField = (target: KeyInfo['target']): boolean => {
  const tag = target?.tagName?.toLowerCase() ?? '';
  return tag === 'input' || tag === 'textarea' || tag === 'select' || !!target?.isContentEditable;
};

export function historyShortcut(e: KeyInfo): 'undo' | 'redo' | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || inTextField(e.target)) return null;
  const k = e.code === 'KeyZ' || e.key.toLowerCase() === 'z' ? 'z' : e.code === 'KeyY' || e.key.toLowerCase() === 'y' ? 'y' : null;
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
  if (k === 'y' && !e.shiftKey) return 'redo';
  return null;
}
