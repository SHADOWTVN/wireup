/** The one definition of a connected pin. */
import type { Breadboard } from '../board/breadboard';
import type { IoBoard } from '../board/ioboard';
import { getType, type Part } from '../components/catalog';

export interface InUse {
  pin(part: Part, pin: string): boolean;
  part(part: Part): boolean;
}

export function inUse(board: Breadboard, parts: readonly Part[], io?: IoBoard): InUse {
  const count = new Map<string, number>();
  const add = (node: string | undefined) => node && count.set(node, (count.get(node) ?? 0) + 1);
  for (const p of parts) for (const hole of Object.values(p.pins)) add(board.nodeOfHole(hole));
  // I/O board signals count as connections.
  for (const s of io?.signals ?? []) add(s.node);
  const pin = (part: Part, name: string) => {
    const node = board.nodeOfHole(part.pins[name]);
    return !!node && (count.get(node) ?? 0) > 1;
  };
  return { pin, part: (part) => getType(part.type).pins.some((name) => pin(part, name)) };
}
