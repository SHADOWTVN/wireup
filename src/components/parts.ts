/** The simple parts: wire, resistor, LED and push-button switch. */
import type { ComponentDef, LedModel } from './types';

/** Example values for a small indicator LED: off below 1.6 V, then 20 ohms; overloaded above 30 mA; one model for every colour. */
export const LED_MODEL: LedModel = {
  vOn: 1.6,
  rOn: 20,
  litAboveA: 0.001,
  fullBrightA: 0.02,
  overloadAboveA: 0.03,
};

export const simpleParts = {
  wire: {
    type: 'wire',
    pins: ['end1', 'end2'],
    pinRoles: { end1: { role: 'wire-end', n: 1 }, end2: { role: 'wire-end', n: 2 } },
    footprint: { kind: 'any' },
    colors: ['red', 'black', 'yellow', 'orange'],
    defaults: { color: 'red' },
    // Optional prop `bends`: corners, shape only (a jumper wire is insulated: only its ends connect).
    propsProblem: (props, board) => {
      const bends = props.bends;
      if (bends === undefined) return null;
      if (!Array.isArray(bends)) return { code: 'bends-not-list' };
      const bad = bends.find((h) => !board.getHole(h));
      return bad ? { code: 'bend-no-hole', hole: bad } : null;
    },
    toElements: (part, nodeOf) => [{ id: part.id, kind: 'conductor', a: nodeOf.end1, b: nodeOf.end2 }],
  },

  resistor: {
    type: 'resistor',
    pins: ['lead1', 'lead2'],
    pinRoles: { lead1: { role: 'lead', n: 1 }, lead2: { role: 'lead', n: 2 } },
    footprint: { kind: 'any' },
    // Example value: one common resistor, 220 ohms (red = 2, red = 2, brown = ×10, gold = 5 %).
    defaults: { ohms: 220, bands: ['red', 'red', 'brown', 'gold'] },
    toElements: (part, nodeOf) => [{ id: part.id, kind: 'resistor', a: nodeOf.lead1, b: nodeOf.lead2, ohms: Number(part.props.ohms) }],
  },

  led: {
    type: 'led',
    pins: ['anode', 'cathode'],
    // The longer leg (anode) goes to the higher (positive) voltage.
    pinRoles: { anode: { role: 'anode' }, cathode: { role: 'cathode' } },
    footprint: { kind: 'any' },
    colors: ['red', 'yellow'],
    defaults: { color: 'red' },
    toElements: (part, nodeOf) => [{ id: part.id, kind: 'led', anode: nodeOf.anode, cathode: nodeOf.cathode, model: LED_MODEL }],
  },

  microswitch: {
    type: 'microswitch',
    // Momentary changeover switch: COM touches 0 when released, 1 when pressed. Pins COM, 1, 0 in every other hole.
    pins: ['COM', '1', '0'],
    pinRoles: { COM: { role: 'switch-com' }, '1': { role: 'switch-1' }, '0': { role: 'switch-0' } },
    footprint: { kind: 'line', spacing: 2 },
    // held: kept pressed down until clicked again.
    defaults: { pressed: false, held: false },
    runtimeProps: ['pressed', 'held'],
    toElements: (part, nodeOf) => [
      { id: part.id, kind: 'conductor', a: nodeOf.COM, b: part.props.pressed ? nodeOf['1'] : nodeOf['0'] },
    ],
  },
} satisfies Record<string, ComponentDef>;
