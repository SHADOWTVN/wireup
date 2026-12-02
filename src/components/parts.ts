/** The simple parts. */
import type { ComponentDef, LedModel } from './types';

/** Example values for every colour. */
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
    // `bends` are shape only.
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
    // Example value.
    defaults: { ohms: 220, bands: ['red', 'red', 'brown', 'gold'] },
    toElements: (part, nodeOf) => [{ id: part.id, kind: 'resistor', a: nodeOf.lead1, b: nodeOf.lead2, ohms: Number(part.props.ohms) }],
  },

  led: {
    type: 'led',
    pins: ['anode', 'cathode'],
    pinRoles: { anode: { role: 'anode' }, cathode: { role: 'cathode' } },
    footprint: { kind: 'any' },
    colors: ['red', 'yellow'],
    defaults: { color: 'red' },
    toElements: (part, nodeOf) => [{ id: part.id, kind: 'led', anode: nodeOf.anode, cathode: nodeOf.cathode, model: LED_MODEL }],
  },

  microswitch: {
    type: 'microswitch',
    // COM touches 0 when released, 1 when pressed.
    pins: ['COM', '1', '0'],
    pinRoles: { COM: { role: 'switch-com' }, '1': { role: 'switch-1' }, '0': { role: 'switch-0' } },
    footprint: { kind: 'line', spacing: 2 },
    // held: stays pressed until clicked again.
    defaults: { pressed: false, held: false },
    runtimeProps: ['pressed', 'held'],
    toElements: (part, nodeOf) => [
      { id: part.id, kind: 'conductor', a: nodeOf.COM, b: part.props.pressed ? nodeOf['1'] : nodeOf['0'] },
    ],
  },
} satisfies Record<string, ComponentDef>;
