/** Nets: holes joined by metal (strips, rails, bridges, wires) and what sits on each; parts never join their sides. */
import { SUPPLY_GROUND, SUPPLY_PLUS, type Breadboard, type Polarity } from '../board/breadboard';
import type { IoBoard } from '../board/ioboard';
import { partRefIn, type PartRef } from '../circuit/labels';
import { getType, pinBit, type ComponentType, type Part, type PinBit } from '../components/catalog';

/** A part's pin that sits on a net. */
export interface PinThing {
  kind: 'pin';
  ref: PartRef;
  type: ComponentType;
  pin: string;
  /** Which bit of which group the pin carries, for chip pins such as A0 or S2. */
  bit: PinBit | null;
}

/** Something that can be on a net. Wires are never listed: they only join. */
export type Thing =
  | { kind: 'rail'; polarity: Polarity; volts: number }
  /** An I/O board signal: 'out' comes from a switch (M, M'), 'in' goes to an LED (0 to 7) or a display segment (a to g, DP). */
  | { kind: 'io'; signal: string; dir: 'out' | 'in' }
  | PinThing;

export const RAIL_NODE: Record<Polarity, string> = { '+': SUPPLY_PLUS, '-': SUPPLY_GROUND };

/** Groups of joined nodes: the board's fixed connections plus the given wires. */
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

/** Every thing on the board in one state of the circuit, with the node it sits on. */
export interface Placed {
  thing: Thing;
  node: string;
  /** The part and pin, for pins. */
  partId?: string;
  /** For sorting: rails, then the I/O board, then chip pins, then other parts. */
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

/** One state of the circuit, ready for questions. */
export function netState(board: Breadboard, parts: readonly Part[], io: IoBoard | undefined, leaveOutWire?: string) {
  const find = nets(
    board,
    parts.filter((p) => p.type === 'wire' && p.id !== leaveOutWire),
  );
  const things = placedThings(board, parts, io).sort(byOrder);
  const key = (p: Placed) => (p.thing.kind === 'pin' ? `${p.partId}:${p.thing.pin}` : p.thing.kind === 'rail' ? `rail:${p.thing.polarity}` : `io:${p.thing.signal}`);
  const byKey = new Map(things.map((p) => [key(p), p]));
  /** The things on the net of `node`, without the pins of the part `skipPart`. */
  const on = (node: string | undefined, skipPart?: string): Placed[] => {
    if (!node) return [];
    const root = find(node);
    return things.filter((p) => (!skipPart || p.partId !== skipPart) && find(p.node) === root);
  };
  /** True if the things with these keys are both on the board and on one net. */
  const joined = (ka: string, kb: string) => {
    const a = byKey.get(ka);
    const b = byKey.get(kb);
    return !!a && !!b && find(a.node) === find(b.node);
  };
  return { find, things, on, key, byKey, joined };
}

