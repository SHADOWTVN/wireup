/** Nets: holes joined by metal. */
import { SUPPLY_GROUND, SUPPLY_PLUS, type Breadboard, type Polarity } from '../board/breadboard';
import type { IoBoard } from '../board/ioboard';
import { partRefIn, type PartRef } from '../circuit/labels';
import { getType, pinBit, type ComponentType, type Part, type PinBit } from '../components/catalog';

export interface PinThing {
  kind: 'pin';
  ref: PartRef;
  type: ComponentType;
  pin: string;
  bit: PinBit | null;
}

/** Wires are never listed: they only join. */
export type Thing =
  | { kind: 'rail'; polarity: Polarity; volts: number }
  /** An I/O board signal: 'out' comes from a switch (M, M'), 'in' goes to an LED (0 to 7) or a display segment (a to g, DP). */
  | { kind: 'io'; signal: string; dir: 'out' | 'in' }
  | PinThing;

export const RAIL_NODE: Record<Polarity, string> = { '+': SUPPLY_PLUS, '-': SUPPLY_GROUND };

export function nets(board: Breadboard, wires: readonly Part[]) {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r) as string;
    let y = x;
    while (y !== r) {
      const next = parent.get(y) as string;
      parent.set(y, r);
      y = next;
    }
    return r;
  };
  const join = (a: string | undefined, b: string | undefined) => {
    if (!a || !b) return;
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (const fc of board.fixedConnections) join(fc.a, fc.b);
  for (const w of wires) join(board.nodeOfHole(w.pins.end1), board.nodeOfHole(w.pins.end2));
  return find;
}

export interface Placed {
  thing: Thing;
  node: string;
  partId?: string;
  order: number[];
}

const TYPE_ORDER: ComponentType[] = ['led', 'resistor', 'microswitch', 'relay'];

function placedThings(board: Breadboard, parts: readonly Part[], io: IoBoard | undefined): Placed[] {
  const list: Placed[] = (['+', '-'] as Polarity[]).map((polarity, i) => ({
    thing: { kind: 'rail', polarity, volts: polarity === '+' ? board.supply.volts : 0 },
    node: RAIL_NODE[polarity],
    order: [0, i],
  }));
  io?.signals.forEach((s, i) => list.push({ thing: { kind: 'io', signal: s.name, dir: s.kind }, node: s.node, order: [1, i] }));
  for (const part of parts) {
    if (part.type === 'wire') continue;
    const def = getType(part.type);
    const ref = partRefIn(part, parts);
    def.pins.forEach((pin, i) => {
      const node = board.nodeOfHole(part.pins[pin]);
      if (!node) return;
      const bit = def.chip ? pinBit(def.pinRoles[pin]) : null;
      const order = def.chip ? [2, ref.n, i] : [3, TYPE_ORDER.indexOf(part.type), ref.n, i];
      list.push({ thing: { kind: 'pin', ref, type: part.type, pin, bit }, node, partId: part.id, order });
    });
  }
  return list;
}

const byOrder = (a: Placed, b: Placed) => {
  for (let i = 0; i < Math.max(a.order.length, b.order.length); i++) {
    const d = (a.order[i] ?? -1) - (b.order[i] ?? -1);
    if (d) return d;
  }
  return 0;
};

export function netState(board: Breadboard, parts: readonly Part[], io: IoBoard | undefined, leaveOutWire?: string) {
  const find = nets(
    board,
    parts.filter((p) => p.type === 'wire' && p.id !== leaveOutWire),
  );
  const things = placedThings(board, parts, io).sort(byOrder);
  const key = (p: Placed) => (p.thing.kind === 'pin' ? `${p.partId}:${p.thing.pin}` : p.thing.kind === 'rail' ? `rail:${p.thing.polarity}` : `io:${p.thing.signal}`);
  const byKey = new Map(things.map((p) => [key(p), p]));
  const on = (node: string | undefined, skipPart?: string): Placed[] => {
    if (!node) return [];
    const root = find(node);
    return things.filter((p) => (!skipPart || p.partId !== skipPart) && find(p.node) === root);
  };
  const joined = (ka: string, kb: string) => {
    const a = byKey.get(ka);
    const b = byKey.get(kb);
    return !!a && !!b && find(a.node) === find(b.node);
  };
  return { find, things, on, key, byKey, joined };
}

