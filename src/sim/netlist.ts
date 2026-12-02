/** Electrical elements between named nodes. */

/** Example values in components/parts.ts. */
export interface LedModel {
  vOn: number;
  rOn: number;
  litAboveA: number;
  fullBrightA: number;
  overloadAboveA: number;
}

/** Zero resistance. */
export interface ConductorElement {
  id: string;
  kind: 'conductor';
  a: string;
  b: string;
  /** Part of the board, such as rail bridges. */
  fixed?: boolean;
}

export interface ResistorElement {
  id: string;
  kind: 'resistor';
  a: string;
  b: string;
  ohms: number;
  /** A logic output driving node `a`. */
  driver?: {
    partId: string;
    pin: string;
  };
}

export interface LedElement {
  id: string;
  kind: 'led';
  anode: string;
  cathode: string;
  model: LedModel;
}

export type Element = ConductorElement | ResistorElement | LedElement;

export interface Supply {
  plus: string;
  ground: string;
  volts: number;
  on: boolean;
}

export interface Netlist {
  supply: Supply;
  elements: Element[];
}
