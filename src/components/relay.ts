/** The relay: a coil and two changeover switches. */
import type { ComponentDef, RelayInfo } from './types';

/** Example values. */
const RELAY: RelayInfo = { coilOhms: 50, operateA: 0.075, releaseA: 0.01 };

export const relayPart = {
  relay: {
    type: 'relay',
    // Example footprint.
    pins: ['coilE', 'coilF', 'restE', 'poleE', 'activeE', 'restF', 'poleF', 'activeF'],
    pinRoles: {
      coilE: { role: 'relay-coil', row: 'E' },
      coilF: { role: 'relay-coil', row: 'F' },
      restE: { role: 'relay-rest', row: 'E' },
      poleE: { role: 'relay-pole', row: 'E' },
      activeE: { role: 'relay-active', row: 'E' },
      restF: { role: 'relay-rest', row: 'F' },
      poleF: { role: 'relay-pole', row: 'F' },
      activeF: { role: 'relay-active', row: 'F' },
    },
    footprint: { kind: 'relay' },
    defaults: {},
    relay: RELAY,
    toElements: (part, nodeOf, ctx) => {
      const on = !!ctx?.relayStates?.[part.id];
      return [
        { id: `${part.id}:coil`, kind: 'resistor', a: nodeOf.coilE, b: nodeOf.coilF, ohms: RELAY.coilOhms },
        // The pole touches the active contact while energized.
        { id: `${part.id}:E`, kind: 'conductor', a: nodeOf.poleE, b: on ? nodeOf.activeE : nodeOf.restE },
        { id: `${part.id}:F`, kind: 'conductor', a: nodeOf.poleF, b: on ? nodeOf.activeF : nodeOf.restF },
      ];
    },
  },
} satisfies Record<string, ComponentDef>;
