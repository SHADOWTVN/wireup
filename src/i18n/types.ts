/** Shared translation types. */
import type { Occupancy } from '../board/breadboard';
import type { PartRef } from '../circuit/labels';
import type { ComponentType, Level, PlacementProblem } from '../components/catalog';
import type { Driver } from '../sim/bench';
import type { Fact, Thing } from '../explain/commentary';
import type { StorageProblem } from '../storage/format';

/** Turned into words when drawn. */
export interface Msg {
  readonly key: string;
  readonly params?: unknown;
}

export type Text = Msg | readonly Msg[];

export interface Fmt {
  num(x: number, digits?: number): string;
  pinName(type: ComponentType, pin: string): string;
  partName(type: ComponentType): string;
  label(ref: PartRef): string;
  occupant(o: Occupancy): string;
  driver(d: Driver): string;
  placement(p: PlacementProblem): string;
  storage(p: StorageProblem): string;
  logic(level: Level): string;
  /** `short` leaves out the role and chip number. */
  thing(t: Thing, short?: boolean): string;
  fact(x: Fact): string;
}
