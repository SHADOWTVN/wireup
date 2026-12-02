/** Part references, turned into words by the UI. */
import { getType, type ComponentType, type Part } from '../components/catalog';
import type { Circuit } from './circuit';

export interface PartRef {
  type: ComponentType;
  n: number;
  chip: boolean;
}

export function partRef(part: Part, circuit: Circuit): PartRef {
  return partRefIn(part, circuit.getParts());
}

export function partRefIn(part: Part, parts: readonly Part[]): PartRef {
  const chip = !!getType(part.type).chip;
  const same = parts.filter((p) => (chip ? !!getType(p.type).chip : p.type === part.type));
  return { type: part.type, n: same.findIndex((p) => p.id === part.id) + 1, chip };
}
