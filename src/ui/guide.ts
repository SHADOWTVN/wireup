/** The guide's steps, keys and first-visit flag. */

export const GUIDE_KEY = 'wireup.guide';

export const GUIDE_STEPS = ['start', 'breadboard', 'power', 'more'] as const;
export type GuideStep = (typeof GUIDE_STEPS)[number];

/** Without storage it counts as not seen. */
export function guideSeen(store: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return store?.getItem(GUIDE_KEY) === 'seen';
  } catch {
    return false;
  }
}

export function markGuideSeen(store: Pick<Storage, 'setItem'> | null): boolean {
  try {
    store?.setItem(GUIDE_KEY, 'seen');
    return !!store;
  } catch {
    return false;
  }
}

export function guideKeyAction(key: string, step: number): 'back' | 'next' | 'close' | null {
  if (key === 'Escape') return 'close';
  if (key === 'ArrowRight') return step < GUIDE_STEPS.length - 1 ? 'next' : null;
  if (key === 'ArrowLeft') return step > 0 ? 'back' : null;
  return null;
}
