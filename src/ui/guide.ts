/** The guide: when it opens by itself (the first visit only), its steps, and its keys. No React, so it can be tested. */

/** Where the browser remembers that the guide has been seen. */
export const GUIDE_KEY = 'wireup.guide';

/** The guide's steps, in order; each has a title and paragraphs in the dictionaries (guide.<step>.*). */
export const GUIDE_STEPS = ['start', 'breadboard', 'power', 'more'] as const;
export type GuideStep = (typeof GUIDE_STEPS)[number];

/** True once the guide has been closed on an earlier visit. Without storage it counts as not seen. */
export function guideSeen(store: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return store?.getItem(GUIDE_KEY) === 'seen';
  } catch {
    return false;
  }
}

/** Remember that the guide was seen. Returns false if the browser does not allow it. */
export function markGuideSeen(store: Pick<Storage, 'setItem'> | null): boolean {
  try {
    store?.setItem(GUIDE_KEY, 'seen');
    return !!store;
  } catch {
    return false;
  }
}

/** What a key does in the guide: arrows move between steps, Escape closes. Other keys are left alone. */
export function guideKeyAction(key: string, step: number): 'back' | 'next' | 'close' | null {
  if (key === 'Escape') return 'close';
  if (key === 'ArrowRight') return step < GUIDE_STEPS.length - 1 ? 'next' : null;
  if (key === 'ArrowLeft') return step > 0 ? 'back' : null;
  return null;
}
