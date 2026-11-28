/**
 * The relay: a coil and two changeover switches, isolated from the coil; current may flow either way.
 * Example values (not from a datasheet): coil 50 ohms, pulls in at 75 mA, drops out at 10 mA; the
 * footprint and the delays (sim/timing.ts) too. A trainer board output (50 ohms) cannot pull it in.
 */
import type { ComponentDef, RelayInfo } from './types';

/** Example values. */
const RELAY: RelayInfo = { coilOhms: 50, operateA: 0.075, releaseA: 0.01 };

export const relayPart = {
  relay: {
    type: 'relay',
    // Example footprint: coil pins at column x in rows E and F; each row's switch: rest x+6, pole x+8, active x+10.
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
        // Released: pole touches the rest contact. Energized: the active contact.
        { id: `${part.id}:E`, kind: 'conductor', a: nodeOf.poleE, b: on ? nodeOf.activeE : nodeOf.restE },
        { id: `${part.id}:F`, kind: 'conductor', a: nodeOf.poleF, b: on ? nodeOf.activeF : nodeOf.restF },
      ];
    },
  },
} satisfies Record<string, ComponentDef>;
