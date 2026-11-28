/** The undo and redo shortcuts: Ctrl+Z undoes, Ctrl+Y and Ctrl+Shift+Z redo (Cmd on a Mac). Never while typing in a field. */

export interface KeyInfo {
  key: string;
  /** The physical key ("KeyZ"), so the shortcut also works with a Greek keyboard layout. */
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey?: boolean;
  target?: { tagName?: string; isContentEditable?: boolean } | null;
}

/** Whether the key went to a place where text is typed. */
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
