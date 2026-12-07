/** The "Double-click for info" hint. */
import type { ComponentType, Part } from '../components/catalog';
import { t } from '../i18n';
import { typeHasCard } from './chipCardContent';

export type HintTarget = { kind: 'part'; type: ComponentType } | { kind: 'hex' };

/** Only for things with a card, and never mid-edit. */
export function hintOffered(target: HintTarget | null, state: { midPlacement: boolean; dragging: boolean; cardOpen: boolean }): boolean {
  if (!target || state.midPlacement || state.dragging || state.cardOpen) return false;
  return target.kind === 'hex' || typeHasCard(target.type);
}

/** In ms. */
export const HINT_DELAY_MS = 500;

/** Above and right of the pointer, flipped near the edges. */
export function hintPlacement(x: number, y: number, viewport: { width: number; height: number }): { left: number; top: number; flipX: boolean; flipY: boolean } {
  return { left: x, top: y, flipX: x > viewport.width - 200, flipY: y < 48 };
}

/** For keyboard users. */
export const withEnterHint = (text: string): string => text.replace(/\.\s*$/, '') + t('hint.cardEnter');

export const rowLabel = (text: string, part: Part): string => (typeHasCard(part.type) ? withEnterHint(text) : text);
