/** The netlist: electrical elements between named nodes; the engine never sees holes or drawings. */

/** LED model (example values in components/parts.ts). */
export interface LedModel {
  /** Voltage at which the LED starts to conduct. */
  vOn: number;
  /** Internal resistance while conducting, in ohms. */
  rOn: number;
  /** Current above which the LED counts as lit. */
  litAboveA: number;
  /** Current at which the LED is at full brightness. */
  fullBrightA: number;
  /** Current above which the LED counts as overloaded. */
  overloadAboveA: number;
}

/** A wire or closed switch contact: zero resistance. */
export interface ConductorElement {
  id: string;
  kind: 'conductor';
  a: string;
  b: string;
  /** True for wiring that is part of the board, such as rail bridges. */
  fixed?: boolean;
}

export interface ResistorElement {
  id: string;
  kind: 'resistor';
  a: string;
  b: string;
  ohms: number;
  /** Set when this resistor models a logic output driving node `a`. */
  driver?: {
    /** The part that owns the output, e.g. 'ic7408-3'. */
    partId: string;
    /** The output pin, e.g. '3'. */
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
