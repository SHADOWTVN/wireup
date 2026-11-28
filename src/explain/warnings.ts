/**
 * The warnings list: structural checks and simulator warnings, with severity and the parts and pins
 * involved. Power off: the structural checks, marked `off`; power on: the simulator's warnings plus
 * the structural checks it does not cover. danger = damages parts, warning = unreliable, note = a fact.
 */
import type { IoBoard } from '../board/ioboard';
import { display } from '../board/ioboard';
import type { Breadboard } from '../board/breadboard';
import { getType, type Part } from '../components/catalog';
import type { BenchResult, BenchWarning, Driver } from '../sim/bench';
import type { SimWarning } from '../sim/engine';
import { structuralChecks, type PinRef, type Source, type StructuralCheck } from './checks';

export type { PinRef } from './checks';
export type Severity = 'danger' | 'warning' | 'note';
export const SEVERITIES: readonly Severity[] = ['danger', 'warning', 'note'];

export type AnyWarning = SimWarning | BenchWarning | StructuralCheck;
export type WarningCode = AnyWarning['code'];

export const SEVERITY: Record<WarningCode, Severity> = {
  'short-circuit': 'danger',
  'supply-overcurrent': 'danger',
  'led-overloaded': 'danger',
  'chip-power-reversed': 'danger',
  'output-to-rail': 'danger',
  'output-overloaded': 'danger',
  'outputs-fighting': 'danger',
  'chip-power-missing': 'warning',
  'chip-no-power': 'warning',
  'input-floating': 'warning',
  'chip-input-undefined': 'warning',
  'outputs-joined': 'warning',
  'outputs-agree': 'warning',
  'io-switches-joined': 'warning',
  'io-input-undefined': 'warning',
  'relay-weak-drive': 'warning',
  'logic-unstable': 'warning',
  'not-converged': 'warning',
  'outputs-off': 'note',
  'display-test': 'note',
  'display-blank': 'note',
};

export interface Finding {
  /** The warning as data; `off` is true for a structural check shown while the power is off. */
  warning: AnyWarning & { off?: boolean };
  severity: Severity;
  parts: string[];
  pins: PinRef[];
  /** Stays the same while the warning applies, for selecting it. */
  key: string;
}

const pinKey = (p: PinRef) => `${p.partId}:${p.pin}`;
const driverPin = (d: Driver): PinRef | null => (d.kind === 'chip' ? { partId: d.partId, pin: d.pin } : null);
/** The same output, seen by the structural checks (Source) and by the simulator (Driver). */
const sourceKey = (s: Source, ids: (ref: { chip: boolean; n: number }) => string | undefined): string =>
  s.kind === 'io' ? `io:${display(s.signal)}` : `${ids(s.ref)}:${s.pin}`;
const driverKey = (d: Driver) => (d.kind === 'io' ? `io:${d.signal}` : `${d.partId}:${d.pin}`);

/** What each simulator warning is about on the board. */
function involved(w: SimWarning | BenchWarning): { parts: string[]; pins: PinRef[] } {
  switch (w.code) {
    case 'led-overloaded':
      return { parts: [w.elementId], pins: [] };
    case 'relay-weak-drive':
      return { parts: [w.partId], pins: [] };
    case 'chip-power-reversed':
    case 'chip-no-power':
      return { parts: [w.partId], pins: [{ partId: w.partId, pin: w.vcc }, { partId: w.partId, pin: w.gnd }] };
    case 'chip-input-undefined':
    case 'outputs-off':
    case 'display-test':
    case 'display-blank':
      return { parts: [], pins: [{ partId: w.partId, pin: w.pin }] };
    case 'output-overloaded': {
      const p = driverPin(w.driver);
      return { parts: [], pins: p ? [p] : [] };
    }
    case 'outputs-fighting':
    case 'outputs-agree':
      return { parts: [], pins: [driverPin(w.a), driverPin(w.b)].filter((p): p is PinRef => !!p) };
    default:
      return { parts: [], pins: [] };
  }
}

/** Every warning that applies now, most severe first, in a fixed order within each severity. */
export function findings(board: Breadboard, parts: readonly Part[], result: BenchResult, powerOn: boolean, io?: IoBoard): Finding[] {
  const structural = structuralChecks(board, parts, io);
  const list: Omit<Finding, 'key' | 'severity'>[] = [];
  const add = (warning: Finding['warning'], parts: string[], pins: PinRef[]) => list.push({ warning, parts, pins });

  if (!powerOn) {
    for (const f of structural) add({ ...f.warning, off: true }, f.parts, f.pins);
    // What the simulator says without power (a relay coil on an I/O board signal).
    for (const w of result.allWarnings) add(w, involved(w).parts, involved(w).pins);
  } else {
    const chips = parts.filter((p) => getType(p.type).chip);
    const idOf = (ref: { chip: boolean; n: number }) => (ref.chip ? chips[ref.n - 1]?.id : undefined);
    const sim = result.allWarnings;
    const supplyOn = result.supply.status === 'on';

    // Pins the structural checks already explain, so the simulator's version is left out.
    const floating = new Set(structural.filter((f) => f.warning.code === 'input-floating').flatMap((f) => f.pins.map(pinKey)));
    const onRail = new Set(structural.filter((f) => f.warning.code === 'output-to-rail').flatMap((f) => f.pins.map(pinKey)));
    const fighting = new Set(sim.flatMap((w) => (w.code === 'outputs-fighting' ? [driverKey(w.a), driverKey(w.b)] : [])));
    const ioJoined = new Set(structural.flatMap((f) => (f.warning.code === 'io-switches-joined' ? [`io:${display(f.warning.a)}`, `io:${display(f.warning.b)}`] : [])));
    const simPairs = new Set(sim.flatMap((w) => (w.code === 'outputs-fighting' || w.code === 'outputs-agree' ? [[driverKey(w.a), driverKey(w.b)].sort().join('|')] : [])));
    const chipPower = (id: string) => result.chips[id]?.power;

    // The short: the simulator's, pointing at the structural check's wires.
    const shortWires = structural.find((f) => f.warning.code === 'short-circuit')?.parts ?? [];
    // Outputs that fight, counted per pair of parts (a bus of eight wires is one warning).
    const groups = new Map<string, { w: BenchWarning & { code: 'outputs-fighting' | 'outputs-agree' }; pins: PinRef[] }>();

    for (const w of sim) {
      const inv = involved(w);
      switch (w.code) {
        case 'short-circuit':
          add(w, shortWires, []);
          continue;
        case 'chip-no-power':
          // During an overload every chip loses power: the overload warning says it.
          if (!supplyOn || structural.some((f) => 'partId' in f.warning && f.warning.partId === w.partId)) continue;
          break;
        case 'chip-power-reversed':
          continue; // taken from the structural check below if it found one; otherwise added there
        case 'chip-input-undefined':
          if (floating.has(`${w.partId}:${w.pin}`)) continue;
          break;
        case 'output-overloaded': {
          const k = driverKey(w.driver);
          if (onRail.has(k) || fighting.has(k) || ioJoined.has(k)) continue;
          break;
        }
        case 'outputs-fighting':
        case 'outputs-agree': {
          const owner = (d: Driver) => (d.kind === 'io' ? 'io' : d.partId);
          const key = `${w.code}|${owner(w.a)}|${owner(w.b)}`;
          const g = groups.get(key);
          if (g) {
            g.w = { ...g.w, more: g.w.more + 1 };
            g.pins.push(...inv.pins);
          } else groups.set(key, { w, pins: [...inv.pins] });
          continue;
        }
      }
      add(w, inv.parts, inv.pins);
    }
    for (const { w, pins } of groups.values()) add(w, [], pins);

    // Reversed power: the simulator's verdict, with the structural check's details if it has them.
    for (const w of sim) {
      if (w.code !== 'chip-power-reversed') continue;
      const s = structural.find((f) => f.warning.code === 'chip-power-reversed' && f.warning.partId === w.partId);
      add(w, s?.parts ?? involved(w).parts, s?.pins ?? involved(w).pins);
    }

    for (const f of structural) {
      const w = f.warning;
      switch (w.code) {
        case 'short-circuit':
          continue; // the simulator reports it
        case 'chip-power-reversed':
          // The simulator knows best whether the power is really reversed.
          if (chipPower(w.partId) === 'ok' || chipPower(w.partId) === 'reversed') continue;
          break;
        case 'chip-power-missing':
          // A power pin off its line stays a warning even when some voltage
          // reaches the chip another way (through a resistor, say).
          if (chipPower(w.partId) === 'reversed') continue;
          break;
        case 'outputs-joined':
          if (simPairs.has([sourceKey(w.a, idOf), sourceKey(w.b, idOf)].sort().join('|'))) continue;
          break;
      }
      add(w, f.parts, f.pins);
    }
  }

  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const f of list) {
    const key = JSON.stringify(f.warning);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...f, severity: SEVERITY[f.warning.code], key });
  }
  return out.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
}

