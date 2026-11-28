/**
 * What a change to the circuit joins, as data: what each end or pin now touches, and plain facts
 * ("this input now follows that output"). It describes, never judges; src/i18n turns it into words.
 */
import type { Breadboard } from '../board/breadboard';
import type { IoBoard } from '../board/ioboard';
import { partRefIn, type PartRef } from '../circuit/labels';
import { getType, pinKind, type ComponentType, type Part } from '../components/catalog';
import { netState as state, type Placed, type PinThing, type Thing } from './nets';

export type { PinThing, Thing } from './nets';

/** What is on one net: the first few things, and how many more there are. */
export interface OnNet {
  things: Thing[];
  more: number;
}

/** One end of a wire, or one pin of a part, and what its net holds (the part itself left out). */
export interface End {
  pin: string;
  on: OnNet;
}

/** A plain fact about what the change joined or separated. */
export type Fact =
  | { kind: 'power'; chip: PartRef; pin: string }
  | { kind: 'ground'; chip: PartRef; pin: string }
  | { kind: 'fixed'; target: PinThing; level: 0 | 1 }
  | { kind: 'follows'; target: PinThing; source: PinThing }
  | { kind: 'follows-io'; target: PinThing; signal: string }
  | { kind: 'drives-io'; source: PinThing; signal: string }
  | { kind: 'disconnected'; a: Thing; b: Thing };

export interface Commentary {
  action: 'placed' | 'moved' | 'removed';
  subject: PartRef;
  type: ComponentType;
  /** 'wire': two ends; 'part': a resistor, LED or switch, every pin; 'chip': a chip or relay, only the pins that touch something. */
  form: 'wire' | 'part' | 'chip';
  /** For a removed part: what each end was on, as the board is now. */
  ends: End[];
  /** For a chip or relay: how many more of its pins touch something. */
  moreEnds: number;
  /** For a wire: both ends are on one net even without it (joined another way), so both list the same things. */
  sameNet: boolean;
  facts: Fact[];
  moreFacts: number;
}

/** How many things a list names before "and N more". */
export const LIST_LIMIT = 4;
/** How many facts one comment states. */
export const FACT_LIMIT = 4;

const capped = (list: Placed[]): OnNet => ({ things: list.slice(0, LIST_LIMIT).map((p) => p.thing), more: Math.max(0, list.length - LIST_LIMIT) });

const isChipPin = (t: Thing): t is PinThing => t.kind === 'pin' && !!getType(t.type).chip;
const kindOf = (t: PinThing) => pinKind(getType(t.type).pinRoles[t.pin]);
const listens = (t: Thing): t is PinThing => isChipPin(t) && ['input', 'control', 'inout'].includes(kindOf(t));
const drives = (t: Thing): t is PinThing => isChipPin(t) && kindOf(t) === 'output';

/** The fact two things on one net make, if any. */
function factOf(a: Thing, b: Thing): Fact | null {
  for (const [x, y] of [
    [a, b],
    [b, a],
  ] as [Thing, Thing][]) {
    if (isChipPin(x) && y.kind === 'rail') {
      const role = getType(x.type).pinRoles[x.pin]?.role;
      if (role === 'power' && y.polarity === '+') return { kind: 'power', chip: x.ref, pin: x.pin };
      if (role === 'ground' && y.polarity === '-') return { kind: 'ground', chip: x.ref, pin: x.pin };
      if (listens(x)) return { kind: 'fixed', target: x, level: y.polarity === '+' ? 1 : 0 };
    }
    if (listens(x) && drives(y)) return { kind: 'follows', target: x, source: y };
    if (listens(x) && y.kind === 'io' && y.dir === 'out') return { kind: 'follows-io', target: x, signal: y.signal };
    if (drives(x) && y.kind === 'io' && y.dir === 'in') return { kind: 'drives-io', source: x, signal: y.signal };
  }
  return null;
}

const FACT_ORDER: Fact['kind'][] = ['power', 'ground', 'fixed', 'follows', 'follows-io', 'drives-io', 'disconnected'];

const thingKey = (t: Thing): string => (t.kind === 'pin' ? `${t.ref.chip ? 'U' : t.type}${t.ref.n}:${t.pin}` : t.kind === 'rail' ? `rail${t.polarity}` : `io${t.signal}`);
const factKey = (f: Fact): string => {
  switch (f.kind) {
    case 'power':
    case 'ground':
      return `${f.kind}:${f.chip.n}:${f.pin}`;
    case 'fixed':
      return `fixed:${thingKey(f.target)}`;
    case 'follows':
      return `follows:${thingKey(f.target)}:${thingKey(f.source)}`;
    case 'follows-io':
      return `fio:${thingKey(f.target)}:${f.signal}`;
    case 'drives-io':
      return `dio:${thingKey(f.source)}:${f.signal}`;
    case 'disconnected':
      return `dis:${thingKey(f.a)}:${thingKey(f.b)}`;
  }
};

/** A copy of the parts to keep from before a change: the circuit changes its parts in place. */
export const snapshot = (parts: readonly Part[]): Part[] => parts.map((p) => ({ ...p, pins: { ...p.pins }, props: { ...p.props } }));

/**
 * What changed between two states of the circuit, as a Commentary. Null
 * unless exactly one part was placed, moved (to other holes) or removed.
 */
export function explainChange(board: Breadboard, before: readonly Part[], after: readonly Part[], io?: IoBoard): Commentary | null {
  const beforeIds = new Map(before.map((p) => [p.id, p]));
  const afterIds = new Map(after.map((p) => [p.id, p]));
  const added = after.filter((p) => !beforeIds.has(p.id));
  const removed = before.filter((p) => !afterIds.has(p.id));
  const moved = after.filter((p) => {
    const old = beforeIds.get(p.id);
    return old && Object.keys(p.pins).some((pin) => p.pins[pin] !== old.pins[pin]);
  });
  if (added.length + removed.length + moved.length !== 1) return null;
  const action: Commentary['action'] = added.length ? 'placed' : removed.length ? 'removed' : 'moved';
  const subject = (added[0] ?? removed[0] ?? moved[0]) as Part;
  const def = getType(subject.type);
  const form: Commentary['form'] = subject.type === 'wire' ? 'wire' : def.chip || subject.type === 'relay' ? 'chip' : 'part';
  const isWire = form === 'wire';

  // Things are listed from the board as it is now, leaving out the wire itself.
  const skipWire = isWire ? subject.id : undefined;
  const now = state(board, after, io, skipWire);
  const was = state(board, before, io, skipWire);
  const full = { now: isWire ? state(board, after, io) : now, was: isWire ? state(board, before, io) : was };
  const old = beforeIds.get(subject.id);
  const current = afterIds.get(subject.id);
  const skip = isWire ? undefined : subject.id;
  const where = (current ?? old) as Part;
  const nets = def.pins.map((pin) => ({ pin, list: now.on(board.nodeOfHole(where.pins[pin]), skip) }));

  let ends: End[] = nets.map((n) => ({ pin: n.pin, on: capped(n.list) }));
  let moreEnds = 0;
  if (form === 'chip') {
    const touching = ends.filter((e) => e.on.things.length);
    ends = touching.slice(0, LIST_LIMIT);
    moreEnds = touching.length - ends.length;
  }

  const facts: Fact[] = [];
  const seen = new Set<string>();
  /** On a + or − line each input is simply fixed at 0 or 1, so "follows" an output there says nothing more. */
  const add = (f: Fact | null, onRail = false) => {
    if (!f || seen.has(factKey(f)) || (onRail && f.kind === 'follows')) return;
    seen.add(factKey(f));
    facts.push(f);
  };
  /** Joined by the change: on one net now, and not before. */
  const newlyJoined = (ka: string, kb: string) => full.now.joined(ka, kb) && !full.was.joined(ka, kb);

  if (current) {
    if (isWire) {
      const [a, b] = nets;
      const rail = [...a.list, ...b.list].some((x) => x.thing.kind === 'rail');
      for (const x of a.list) for (const y of b.list) if (newlyJoined(now.key(x), now.key(y))) add(factOf(x.thing, y.thing), rail);
    } else {
      for (const n of nets) {
        const self = now.byKey.get(`${subject.id}:${n.pin}`);
        const rail = n.list.some((x) => x.thing.kind === 'rail');
        if (self) for (const x of n.list) if (newlyJoined(now.key(self), now.key(x))) add(factOf(self.thing, x.thing), rail);
      }
    }
  }

  if (old) {
    // Separated by the change: on one net before, and not now. One pair per
    // wire (the first thing at each end), one per pin of a part.
    if (isWire) {
      const [a, b] = def.pins.map((pin) => was.on(board.nodeOfHole(old.pins[pin])));
      const [x, y] = [a[0], b[0]];
      if (x && y) {
        const [kx, ky] = [was.key(x), was.key(y)];
        if (full.was.joined(kx, ky) && !full.now.joined(kx, ky)) add({ kind: 'disconnected', a: (now.byKey.get(kx) ?? x).thing, b: (now.byKey.get(ky) ?? y).thing });
      }
    } else {
      for (const pin of def.pins) {
        const self = was.byKey.get(`${subject.id}:${pin}`);
        const first = was.on(board.nodeOfHole(old.pins[pin]), subject.id)[0];
        if (!self || !first) continue;
        const k = was.key(first);
        if (!full.now.joined(was.key(self), k)) add({ kind: 'disconnected', a: self.thing, b: (now.byKey.get(k) ?? first).thing });
      }
    }
  }

  facts.sort((a, b) => FACT_ORDER.indexOf(a.kind) - FACT_ORDER.indexOf(b.kind));
  return {
    action,
    subject: partRefIn(subject, action === 'removed' ? before : after),
    type: subject.type,
    form,
    ends,
    moreEnds,
    sameNet: isWire && nets[0].list.length > 0 && nets[0].list.every((x) => nets[1].list.includes(x)) && nets[0].list.length === nets[1].list.length,
    facts: facts.slice(0, FACT_LIMIT),
    moreFacts: Math.max(0, facts.length - FACT_LIMIT),
  };
}
