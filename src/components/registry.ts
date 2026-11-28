/** The registry: every part type, looked up by name. */
import { gateChips } from './chips/gates';
import { ic4511Chip } from './chips/ic4511';
import { ic74283Chip } from './chips/ic74283';
import { registerChips } from './chips/registers';
import { sramChip } from './chips/sram';
import { simpleParts } from './parts';
import { relayPart } from './relay';
import type { ComponentDef, ComponentType } from './types';

export const catalog: Record<ComponentType, ComponentDef> = {
  ...simpleParts,
  ...relayPart,
  ...gateChips,
  ...ic4511Chip,
  ...ic74283Chip,
  ...registerChips,
  ...sramChip,
};

export function getType(type: ComponentType): ComponentDef {
  const def = catalog[type];
  if (!def) throw new Error(`Unknown component type: ${type}`);
  return def;
}
