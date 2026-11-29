/**
 * Which pins are in use: the one meaning of "connected" shared by the structural checks and the
 * simulator. A pin is connected if anything else sits in its group of holes: another part's pin or
 * leg, a wire end (even one whose other end goes nowhere), or an I/O board signal. A chip is in use
 * if any of its pins is connected; a chip with nothing wired to it gets no warnings.
 */
import type { Breadboard } from '../board/breadboard';
import type { IoBoard } from '../board/ioboard';
import { getType, type Part } from '../components/catalog';

export interface InUse {
  /** Something besides this pin sits in its group of holes. */
  pin(part: Part, pin: string): boolean;
  /** Any of the part's pins is connected. */
  part(part: Part): boolean;
}

export function inUse(board: Breadboard, parts: readonly Part[], io?: IoBoard): InUse {
  const count = new Map<string, number>();
  const add = (node: string | undefined) => node && count.set(node, (count.get(node) ?? 0) + 1);
  for (const p of parts) for (const hole of Object.values(p.pins)) add(board.nodeOfHole(hole));
  // The I/O board's signals count as something sitting in their column.
  for (const s of io?.signals ?? []) add(s.node);
  const pin = (part: Part, name: string) => {
    const node = board.nodeOfHole(part.pins[name]);
    return !!node && (count.get(node) ?? 0) > 1;
  };
  return { pin, part: (part) => getType(part.type).pins.some((name) => pin(part, name)) };
}
