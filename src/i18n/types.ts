/** Types shared by the dictionaries and the translation helper. */
import type { Occupancy } from '../board/breadboard';
import type { PartRef } from '../circuit/labels';
import type { ComponentType, Level, PlacementProblem } from '../components/catalog';
import type { Driver } from '../sim/bench';
import type { Fact, Thing } from '../explain/commentary';
import type { StorageProblem } from '../storage/format';

/** A message to show later: a dictionary key and its values. It is turned into words when drawn, in the language chosen then. */
export interface Msg {
  readonly key: string;
  readonly params?: unknown;
}

/** One message, or several shown one after another. */
export type Text = Msg | readonly Msg[];

/** What a dictionary entry may use to build its sentence. */
export interface Fmt {
  /** A number with `digits` decimals: 1.6 in English, 1,6 in Greek. */
  num(x: number, digits?: number): string;
  /** "pin 3 (gate 1 input)", "long leg (+)". */
  pinName(type: ComponentType, pin: string): string;
  /** "Chip 74HC08 (4 AND gates)". */
  partName(type: ComponentType): string;
  /** "Switch 2", "U1". */
  label(ref: PartRef): string;
  /** What fixed equipment sits in a hole. */
  occupant(o: Occupancy): string;
  /** "I/O board signal A", "U1 output pin 3". */
  driver(d: Driver): string;
  placement(p: PlacementProblem): string;
  storage(p: StorageProblem): string;
  /** "0", "1" or "undefined". */
  logic(level: Level): string;
  /** Something on a net: "the red (+) line, +5 V", "U1 pin 3 (gate 1 output, 74HC08)". `short` leaves out the role and chip number but keeps the bit. */
  thing(t: Thing, short?: boolean): string;
  /** One fact about a connection, as a sentence. */
  fact(x: Fact): string;
}
