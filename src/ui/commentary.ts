/** The Connections panel's state, without React: the on/off choice and recent comments (kept as messages). */
import type { Msg } from '../i18n';

/** Where the on/off choice is remembered. */
export const COMMENTARY_KEY = 'wireup.commentary';
/** How many comments the panel keeps. */
export const COMMENT_LIMIT = 10;

export interface CommentEntry {
  id: number;
  msg: Msg;
}

/** On unless the user turned it off on an earlier visit. */
export function loadCommentary(store: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return store?.getItem(COMMENTARY_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** Remember the choice. Returns false if the browser does not allow it. */
export function saveCommentary(store: Pick<Storage, 'setItem'> | null, on: boolean): boolean {
  try {
    store?.setItem(COMMENTARY_KEY, on ? 'on' : 'off');
    return !!store;
  } catch {
    return false;
  }
}

/** The list with a new comment at the top, keeping the newest COMMENT_LIMIT. */
export function pushComment(list: readonly CommentEntry[], entry: CommentEntry): CommentEntry[] {
  return [entry, ...list].slice(0, COMMENT_LIMIT);
}
