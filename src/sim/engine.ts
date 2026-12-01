/**
 * Simulation engine, DC only: nodes joined by wires form groups; + and ground in one group is a short;
 * otherwise nodal analysis solves every group, with each LED guessed off or on (vOn + rOn) until stable.
 * No capacitors, time or transistors.
 */
import type { Element, LedElement, Netlist, ResistorElement } from './netlist';

/** Tiny leak to ground so unconnected nodes do not break the maths. */
const GMIN = 1e-12;
const MAX_ITERATIONS = 100;
/** Example value: the supply's protection trips above 3 A. */
const SUPPLY_TRIP_CURRENT_A = 3;

export type SupplyStatus = 'off' | 'on' | 'overload';

export interface SupplyInfo {
  status: SupplyStatus;
  volts: number;
  currentA: number;
  /** Why the protection cut the power, while status is 'overload'. */
  trip?: 'short' | 'overcurrent';
}

export interface LedState {
  kind: 'led';
  state: 'off' | 'lit' | 'overloaded';
  currentA: number;
  volts: number;
  /** 0 (off) to 1 (full brightness). */
  brightness: number;
  reverseBiased: boolean;
}

export interface ResistorState {
  kind: 'resistor';
  currentA: number;
  volts: number;
}

export type ElementState = LedState | ResistorState;

/** Warnings as codes plus values; the UI turns them into words. */
export type SimWarning =
  | { code: 'short-circuit' }
  | { code: 'led-overloaded'; elementId: string; mA: number }
  | { code: 'supply-overcurrent'; limitA: number }
  | { code: 'not-converged' };

export interface SimResult {
  supply: SupplyInfo;
  converged: boolean;
  warnings: SimWarning[];
  /** Voltage of a node, or null if the power is off or the node is floating. */
  voltageOf(nodeId: string): number | null;
  isFloating(nodeId: string): boolean;
  element(id: string): ElementState | undefined;
  /** True if two nodes are joined by wires alone. */
  sameGroup(a: string, b: string): boolean;
}

class UnionFind {
  private parent = new Map<string, string>();
  add(x: string): void {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }
  has(x: string): boolean {
    return this.parent.has(x);
  }
  find(x: string): string {
    this.add(x);
    let r = x;
    while (this.parent.get(r) !== r) r = this.parent.get(r) as string;
    let c = x;
    while (this.parent.get(c) !== r) {
      const next = this.parent.get(c) as string;
      this.parent.set(c, r);
      c = next;
    }
    return r;
  }
  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

/** Solve A x = b by Gaussian elimination with partial pivoting. Null if singular. */
export function solveLinearSystem(A: Float64Array[], b: Float64Array): Float64Array | null {
  const n = b.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    let best = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(A[r][col]);
      if (v > best) {
        best = v;
        pivot = r;
      }
    }
    if (best < 1e-30) return null;
    if (pivot !== col) {
      [A[col], A[pivot]] = [A[pivot], A[col]];
      [b[col], b[pivot]] = [b[pivot], b[col]];
    }
    for (let r = col + 1; r < n; r++) {
      const f = A[r][col] / A[col][col];
      if (f === 0) continue;
      for (let k = col; k < n; k++) A[r][k] -= f * A[col][k];
      b[r] -= f * b[col];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

function terminalsOf(el: Element): [string, string] {
  return el.kind === 'led' ? [el.anode, el.cathode] : [el.a, el.b];
}

interface Device {
  el: ResistorElement | LedElement;
  p: string;
  q: string;
}

export function solve(netlist: Netlist): SimResult {
  const { supply } = netlist;
  const uf = new UnionFind();
  uf.add(supply.plus);
  uf.add(supply.ground);
  for (const el of netlist.elements) for (const t of terminalsOf(el)) uf.add(t);
  for (const el of netlist.elements) if (el.kind === 'conductor') uf.union(el.a, el.b);

  const gPlus = uf.find(supply.plus);
  const gGnd = uf.find(supply.ground);
  const devices: Device[] = [];
  for (const el of netlist.elements) {
    if (el.kind === 'conductor') continue;
    const [t0, t1] = terminalsOf(el);
    devices.push({ el, p: uf.find(t0), q: uf.find(t1) });
  }

  const states = new Map<string, ElementState>();
  const warnings: SimWarning[] = [];
  let groupVoltage: Map<string, number> | null = null;
  let driven = new Set<string>();
  let converged = true;
  const supplyInfo: SupplyInfo = { status: 'off', volts: 0, currentA: 0 };

  const setAllIdle = () => {
    for (const d of devices) {
      states.set(
        d.el.id,
        d.el.kind === 'led'
          ? { kind: 'led', state: 'off', currentA: 0, volts: 0, brightness: 0, reverseBiased: false }
          : { kind: 'resistor', currentA: 0, volts: 0 },
      );
    }
  };

  if (!supply.on) {
    setAllIdle();
  } else if (gPlus === gGnd) {
    // A short trips the overload protection: output drops to about 0 V.
    supplyInfo.status = 'overload';
    supplyInfo.trip = 'short';
    warnings.push({ code: 'short-circuit' });
    setAllIdle();
  } else {
    const op = solveOperatingPoint(devices, gPlus, gGnd, supply.volts);
    converged = op.converged;
    groupVoltage = op.groupVoltage;
    driven = op.driven;
    const gv = op.groupVoltage;

    let supplyCurrent = 0;
    // Per-part current warnings wait until the supply is known not to trip: after a trip no current
    // flows, so they would describe currents that are not there (the trip warning says what happened).
    const partWarnings: SimWarning[] = [];
    for (const d of devices) {
      const vd = (gv.get(d.p) ?? 0) - (gv.get(d.q) ?? 0);
      let current: number;
      if (d.el.kind === 'resistor') {
        current = vd / d.el.ohms;
        states.set(d.el.id, { kind: 'resistor', currentA: current, volts: vd });
      } else {
        const m = d.el.model;
        current = op.ledOn.get(d.el.id) ? Math.max(0, (vd - m.vOn) / m.rOn) : 0;
        let state: LedState['state'] = 'off';
        if (current > m.overloadAboveA) state = 'overloaded';
        else if (current >= m.litAboveA) state = 'lit';
        states.set(d.el.id, {
          kind: 'led',
          state,
          currentA: current,
          volts: vd,
          brightness: state === 'off' ? 0 : Math.min(1, current / m.fullBrightA),
          reverseBiased: vd < -0.5,
        });
        if (state === 'overloaded') {
          partWarnings.push({ code: 'led-overloaded', elementId: d.el.id, mA: Math.round(current * 1000) });
        }
      }
      if (d.p === gPlus) supplyCurrent += current;
      if (d.q === gPlus) supplyCurrent -= current;
    }

    if (supplyCurrent > SUPPLY_TRIP_CURRENT_A) {
      supplyInfo.status = 'overload';
      supplyInfo.trip = 'overcurrent';
      warnings.push({ code: 'supply-overcurrent', limitA: SUPPLY_TRIP_CURRENT_A });
      groupVoltage = null;
      setAllIdle();
    } else {
      supplyInfo.status = 'on';
      supplyInfo.volts = supply.volts;
      supplyInfo.currentA = supplyCurrent;
      warnings.push(...partWarnings);
    }
    if (!converged) {
      warnings.push({ code: 'not-converged' });
    }
  }

  const voltageOf = (nodeId: string): number | null => {
    if (supplyInfo.status !== 'on' || !groupVoltage) return null;
    if (!uf.has(nodeId)) return null; // nothing is connected to this node
    const g = uf.find(nodeId);
    if (!driven.has(g)) return null; // floating
    return groupVoltage.get(g) ?? null;
  };

  return {
    supply: supplyInfo,
    converged,
    warnings,
    voltageOf,
    isFloating: (nodeId) => supplyInfo.status === 'on' && voltageOf(nodeId) === null,
    element: (id) => states.get(id),
    sameGroup: (a, b) => uf.has(a) && uf.has(b) && uf.find(a) === uf.find(b),
  };
}

/** Nodal analysis with LED on/off guesses refined until stable. */
function solveOperatingPoint(devices: Device[], gPlus: string, gGnd: string, volts: number) {
  const fixed = new Map<string, number>([
    [gPlus, volts],
    [gGnd, 0],
  ]);
  const index = new Map<string, number>();
  for (const d of devices) {
    for (const g of [d.p, d.q]) if (!fixed.has(g) && !index.has(g)) index.set(g, index.size);
  }
  const n = index.size;
  const ledOn = new Map<string, boolean>();
  for (const d of devices) if (d.el.kind === 'led') ledOn.set(d.el.id, false);

  let groupVoltage = new Map(fixed);
  let converged = false;

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    const A: Float64Array[] = [];
    for (let i = 0; i < n; i++) {
      A.push(new Float64Array(n));
      A[i][i] = GMIN;
    }
    const b = new Float64Array(n);

    // Device current from p to q is  g*(Vp - Vq) - s.
    const stamp = (p: string, q: string, g: number, s: number) => {
      for (const [self, other, sign] of [
        [p, q, 1],
        [q, p, -1],
      ] as const) {
        const row = index.get(self);
        if (row === undefined) continue; // fixed-voltage group: no equation needed
        A[row][row] += g;
        const fv = fixed.get(other);
        if (fv !== undefined) b[row] += g * fv;
        else A[row][index.get(other) as number] -= g;
        b[row] += sign * s;
      }
    };

    for (const d of devices) {
      if (d.p === d.q) continue; // both ends in the same group: no current
      if (d.el.kind === 'resistor') stamp(d.p, d.q, 1 / d.el.ohms, 0);
      else if (ledOn.get(d.el.id)) stamp(d.p, d.q, 1 / d.el.model.rOn, d.el.model.vOn / d.el.model.rOn);
    }

    const x = n > 0 ? solveLinearSystem(A, b) : new Float64Array(0);
    if (!x) break;
    groupVoltage = new Map(fixed);
    index.forEach((i, g) => groupVoltage.set(g, x[i]));

    let changed = false;
    for (const d of devices) {
      if (d.el.kind !== 'led') continue;
      const vd = d.p === d.q ? 0 : (groupVoltage.get(d.p) ?? 0) - (groupVoltage.get(d.q) ?? 0);
      const m = d.el.model;
      const on = ledOn.get(d.el.id);
      if (!on && vd > m.vOn + 1e-9) {
        ledOn.set(d.el.id, true);
        changed = true;
      } else if (on && (vd - m.vOn) / m.rOn < -1e-12) {
        ledOn.set(d.el.id, false);
        changed = true;
      }
    }
    if (!changed) {
      converged = true;
      break;
    }
  }

  // A group is "driven" if a conducting path links it to + or ground.
  const driven = new Set<string>([gPlus, gGnd]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const d of devices) {
      const conducts = d.el.kind === 'resistor' || ledOn.get(d.el.id);
      if (!conducts || d.p === d.q) continue;
      if (driven.has(d.p) && !driven.has(d.q)) {
        driven.add(d.q);
        grew = true;
      }
      if (driven.has(d.q) && !driven.has(d.p)) {
        driven.add(d.p);
        grew = true;
      }
    }
  }

  return { groupVoltage, ledOn, converged, driven };
}
