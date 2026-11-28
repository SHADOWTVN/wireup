/** Which part is which, without words ("the 2nd switch", "chip U1"); the UI turns a PartRef into a label. */
import { getType, type ComponentType, type Part } from '../components/catalog';
import type { Circuit } from './circuit';

/** A part's type and its number: by placement order within its type, or across all chips (U1, U2, ...). */
export interface PartRef {
  type: ComponentType;
  n: number;
  chip: boolean;
}

export function partRef(part: Part, circuit: Circuit): PartRef {
  return partRefIn(part, circuit.getParts());
}

/** The same, for a list of parts in placement order (such as a copy of the circuit taken before a change). */
export function partRefIn(part: Part, parts: readonly Part[]): PartRef {
  const chip = !!getType(part.type).chip;
  const same = parts.filter((p) => (chip ? !!getType(p.type).chip : p.type === part.type));
  return { type: part.type, n: same.findIndex((p) => p.id === part.id) + 1, chip };
}
