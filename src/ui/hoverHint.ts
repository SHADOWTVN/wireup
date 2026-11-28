/** The "Double-click for info" hint: when it is offered and where it goes. No React, so it can be tested. */
import { getType, type ComponentType, type Part } from '../components/catalog';
import { t } from '../i18n';

/** What the pointer rests on: a placed part, or the trainer board's hex display. */
export type HintTarget = { kind: 'part'; type: ComponentType } | { kind: 'hex' };

/** Only things that open a card (chips, the hex display), and never while placing, moving, dragging or with a card open. */
export function hintOffered(target: HintTarget | null, state: { placing: boolean; dragging: boolean; cardOpen: boolean }): boolean {
  if (!target || state.placing || state.dragging || state.cardOpen) return false;
  return target.kind === 'hex' || !!getType(target.type).chip;
}

/** How long the pointer must rest before the hint shows, in ms. */
export const HINT_DELAY_MS = 500;

/**
 * Where the hint goes: above and to the right of the pointer, so it never covers what is under it;
 * flipped to the left near the right edge, and below near the top edge.
 */
export function hintPlacement(x: number, y: number, viewport: { width: number; height: number }): { left: number; top: number; flipX: boolean; flipY: boolean } {
  return { left: x, top: y, flipX: x > viewport.width - 200, flipY: y < 48 };
}

/** For keyboard users: `text` followed by ", press Enter for info" (a final full stop is dropped first). */
export const withEnterHint = (text: string): string => text.replace(/\.\s*$/, '') + t('hint.cardEnter');

/** The accessible name of a parts-list row: chips mention the Enter hint. */
export const rowLabel = (text: string, part: Part): string => (getType(part.type).chip ? withEnterHint(text) : text);
