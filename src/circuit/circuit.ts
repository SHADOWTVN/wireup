/** The circuit you have built: which parts are in which holes, turned into a netlist for the engine. */
import type { Breadboard, Reservation } from '../board/breadboard';
import { coveredHoles, footprintProblem, getType, pinsFromClicks, PlacementError, type ComponentType, type OutputDrive, type Part, type PartProps, type PlacementProblem } from '../components/catalog';
import type { Element, Netlist } from '../sim/netlist';

/** A placed part in saveable form: all `pins`, or for a chip just `at`, the hole for its upper-left (highest-numbered) pin. */
export interface PartSpec {
  type: ComponentType;
  pins?: Record<string, string>;
  at?: string;
  props?: PartProps;
}

export type Occupant =
  | { kind: 'part'; partId: string; pin: string }
  | { kind: 'fixed'; reservation: Reservation };

export type Verdict = { ok: true } | { ok: false; problem: PlacementProblem };

/** One pin of a moved part: which hole it left and which it went to. */
export interface PinChange {
  pin: string;
  from: string;
  to: string;
}

/** Everything about the circuit that undo and redo bring back: its parts (with their ids, in order) and the id counter. */
export interface CircuitState {
  parts: Part[];
  counter: number;
}

export type MoveVerdict = { ok: true; changes: PinChange[] } | { ok: false; problem: PlacementProblem };

export interface NetlistOptions {
  powerOn: boolean;
  /** "What if" values, e.g. { 'microswitch-1': { pressed: true } }, without changing the circuit. */
  overrides?: Record<string, PartProps>;
  /** For chips: what each output pin drives (computed by sim/bench.ts). */
  logicOutputs?: Record<string, Record<string, OutputDrive>>;
  /** Elements from fixed equipment, such as the I/O board. */
  extraElements?: Element[];
  /** For relays: true while energized (computed by sim/bench.ts). */
  relayStates?: Record<string, boolean>;
}

export interface Circuit {
  breadboard: Breadboard;
  /** ignorePartId: a part being moved may reuse its own old holes. */
  checkPlacement(type: ComponentType, pins: Record<string, string>, ignorePartId?: string): Verdict;
  addPart(type: ComponentType, pins: Record<string, string>, props?: PartProps): Part;
  removePart(partId: string): boolean;
  /** Move a part to new holes, keeping its id; propsPatch may change shape properties such as a wire's bends. */
  movePart(partId: string, pins: Record<string, string>, propsPatch?: PartProps): MoveVerdict;
  clear(): void;
  getParts(): Part[];
  getPart(partId: string): Part | undefined;
  /** Change a property while the circuit is in use (e.g. pressing a switch). */
  setProp(partId: string, key: string, value: PartProps[string]): boolean;
  occupantOf(holeId: string): Occupant | null;
  toNetlist(options: NetlistOptions): Netlist;
  serialize(): PartSpec[];
  load(list: PartSpec[]): void;
  /** A copy of the parts as built, without runtime props (pressed or held switches). */
  state(): CircuitState;
  /** Put back a state taken earlier. Parts still on the board keep their runtime props; ids are never reused. */
  restore(state: CircuitState): void;
}

export function createCircuit(breadboard: Breadboard): Circuit {
  let parts: Part[] = [];
  let counter = 0;

  const occupantOf = (holeId: string): Occupant | null => {
    const reservation = breadboard.reservedHoles.get(holeId);
    if (reservation) return { kind: 'fixed', reservation };
    for (const part of parts) {
      for (const pin of Object.keys(part.pins)) {
        if (part.pins[pin] === holeId) return { kind: 'part', partId: part.id, pin };
      }
    }
    return null;
  };

  const checkPlacement = (type: ComponentType, pins: Record<string, string>, ignorePartId?: string): Verdict => {
    const def = getType(type);
    const used = new Set<string>();
    for (const pin of def.pins) {
      const holeId = pins[pin];
      if (!holeId) return { ok: false, problem: { code: 'pin-missing', type, pin } };
      if (!breadboard.getHole(holeId)) return { ok: false, problem: { code: 'no-such-hole', hole: holeId } };
      if (used.has(holeId)) return { ok: false, problem: { code: 'same-hole' } };
      const occ = occupantOf(holeId);
      if (occ?.kind === 'fixed') return { ok: false, problem: { code: 'hole-fixed', hole: holeId, occupant: occ.reservation.occupant } };
      if (occ && occ.partId !== ignorePartId) return { ok: false, problem: { code: 'hole-taken', hole: holeId } }; // one lead per hole
      used.add(holeId);
    }
    const shape = footprintProblem(type, pins, breadboard);
    if (shape) return { ok: false, problem: shape };
    // A wide chip's body covers the rows between its pins: nothing can go in or under it.
    for (const other of parts) {
      if (other.id === ignorePartId) continue;
      const under = new Set(coveredHoles(other.type, other.pins, breadboard));
      const hole = def.pins.map((p) => pins[p]).find((h) => under.has(h));
      if (hole) return { ok: false, problem: { code: 'under-chip', hole, number: getType(other.type).chip?.number ?? '' } };
    }
    for (const hole of coveredHoles(type, pins, breadboard)) {
      const occ = occupantOf(hole);
      if (occ?.kind === 'fixed') return { ok: false, problem: { code: 'covers-fixed', hole, occupant: occ.reservation.occupant } };
      if (occ && occ.partId !== ignorePartId) return { ok: false, problem: { code: 'covers-taken', hole } };
    }
    return { ok: true };
  };

  const addPart = (type: ComponentType, pins: Record<string, string>, props: PartProps = {}): Part => {
    const verdict = checkPlacement(type, pins);
    if (!verdict.ok) throw new PlacementError(verdict.problem);
    const problem = getType(type).propsProblem?.(props, breadboard);
    if (problem) throw new PlacementError(problem);
    counter += 1;
    const part: Part = { id: `${type}-${counter}`, type, pins: { ...pins }, props: { ...getType(type).defaults, ...props } };
    parts.push(part);
    return part;
  };

  const getPart = (partId: string) => parts.find((p) => p.id === partId);

  const toNetlist = ({ powerOn, overrides = {}, logicOutputs = {}, extraElements = [], relayStates = {} }: NetlistOptions): Netlist => {
    const elements: Element[] = breadboard.fixedConnections.map((fc) => ({ id: fc.id, kind: 'conductor', a: fc.a, b: fc.b, fixed: true }));
    for (const part of parts) {
      const def = getType(part.type);
      const nodeOf: Record<string, string> = {};
      for (const pin of def.pins) nodeOf[pin] = breadboard.nodeOfHole(part.pins[pin]) as string;
      const view = overrides[part.id] ? { ...part, props: { ...part.props, ...overrides[part.id] } } : part;
      elements.push(...def.toElements(view, nodeOf, { logicOutputs, relayStates }));
    }
    elements.push(...extraElements);
    return { supply: { ...breadboard.supply, on: powerOn }, elements };
  };

  const serialize = (): PartSpec[] =>
    parts.map((p) => {
      const props = { ...p.props };
      for (const k of getType(p.type).runtimeProps ?? []) delete props[k];
      return { type: p.type, pins: { ...p.pins }, props };
    });

  const clear = () => {
    parts = [];
  };

  const withoutRuntime = (p: Part): Part => {
    const props = { ...p.props };
    for (const k of getType(p.type).runtimeProps ?? []) delete props[k];
    return { id: p.id, type: p.type, pins: { ...p.pins }, props };
  };

  return {
    breadboard,
    checkPlacement,
    addPart,
    removePart: (partId) => {
      const before = parts.length;
      parts = parts.filter((p) => p.id !== partId);
      return parts.length < before;
    },
    clear,
    movePart: (partId, pins, propsPatch) => {
      const part = getPart(partId);
      if (!part) return { ok: false, problem: { code: 'no-such-part', id: partId } };
      const verdict = checkPlacement(part.type, pins, partId);
      if (!verdict.ok) return verdict;
      if (propsPatch) {
        const problem = getType(part.type).propsProblem?.({ ...part.props, ...propsPatch }, breadboard);
        if (problem) return { ok: false, problem };
        part.props = { ...part.props, ...propsPatch };
      }
      const changes: PinChange[] = [];
      for (const pin of getType(part.type).pins) {
        if (part.pins[pin] !== pins[pin]) changes.push({ pin, from: part.pins[pin], to: pins[pin] });
      }
      part.pins = { ...pins };
      return { ok: true, changes };
    },
    getParts: () => parts.slice(),
    getPart,
    setProp: (partId, key, value) => {
      const part = getPart(partId);
      if (!part) return false;
      part.props[key] = value;
      return true;
    },
    occupantOf,
    toNetlist,
    serialize,
    state: () => ({ parts: parts.map(withoutRuntime), counter }),
    restore: (state) => {
      const now = new Map(parts.map((p) => [p.id, p]));
      parts = state.parts.map((p) => {
        const def = getType(p.type);
        const runtime: PartProps = {};
        for (const k of def.runtimeProps ?? []) {
          const v = now.get(p.id)?.props[k] ?? def.defaults[k];
          if (v !== undefined) runtime[k] = v;
        }
        return { id: p.id, type: p.type, pins: { ...p.pins }, props: { ...p.props, ...runtime } };
      });
      counter = Math.max(counter, state.counter);
    },
    load: (list) => {
      clear();
      for (const p of list) {
        let pins = p.pins;
        if (!pins && p.at) {
          const r = pinsFromClicks(p.type, [p.at], breadboard);
          if (r.status !== 'ok') throw new PlacementError(r.status === 'error' ? r.problem : { code: 'no-such-hole', hole: p.at });
          pins = r.pins;
        }
        if (!pins) throw new PlacementError({ code: 'pin-missing', type: p.type, pin: getType(p.type).pins[0] });
        addPart(p.type, pins, p.props);
      }
    },
  };
}
