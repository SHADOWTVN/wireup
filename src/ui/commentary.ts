/** The Connections panel's state. */
import type { Msg } from '../i18n';

export const COMMENTARY_KEY = 'wireup.commentary';
export const COMMENT_LIMIT = 10;

export interface CommentEntry {
  id: number;
  msg: Msg;
}

export function loadCommentary(store: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return store?.getItem(COMMENTARY_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveCommentary(store: Pick<Storage, 'setItem'> | null, on: boolean): boolean {
  try {
    store?.setItem(COMMENTARY_KEY, on ? 'on' : 'off');
    return !!store;
  } catch {
    return false;
  }
}

export function pushComment(list: readonly CommentEntry[], entry: CommentEntry): CommentEntry[] {
  return [entry, ...list].slice(0, COMMENT_LIMIT);
}
