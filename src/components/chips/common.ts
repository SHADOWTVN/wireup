/** What every logic chip shares: pin roles and output elements. */
import type { Element } from '../../sim/netlist';
import { chipBlocks, type ChipInfo, type ElementContext, type Part, type PinRole } from '../types';

/** Example value, not from a datasheet: each output is 50 ohms to the chip's own + pin (1) or ground pin (0). */
export const EXAMPLE_OUTPUT_OHMS = 50;

/** What each pin does: from the chip's own list, or worked out from its gates. */
export function chipPinRoles(info: ChipInfo): Record<string, PinRole> {
  const roles: Record<string, PinRole> = { ...(info.pinRoles ?? {}) };
  for (const g of info.gates ?? []) {
    const inverter = g.op === 'not';
    for (const i of g.inputs) roles[i] = { role: inverter ? 'inverter-in' : 'gate-in', gate: g.number };
    roles[g.output] = { role: inverter ? 'inverter-out' : 'gate-out', gate: g.number };
  }
  roles[info.power.vcc] = { role: 'power' };
  roles[info.power.gnd] = { role: 'ground' };
  return roles;
}

/** Elements for a chip's outputs: each driven pin connects to the chip's own + or ground pin. */
export function chipElements(info: ChipInfo, part: Part, nodeOf: Record<string, string>, ctx?: ElementContext): Element[] {
  const outs = ctx?.logicOutputs?.[part.id] ?? {};
  const els: Element[] = [];
  for (const pin of chipBlocks(info).flatMap((b) => b.outputs)) {
    const drive = outs[pin];
    if (drive !== '0' && drive !== '1') continue; // 'Z' or not computed yet: not driving
    els.push({
      id: `${part.id}:out${pin}`,
      kind: 'resistor',
      a: nodeOf[pin],
      b: drive === '1' ? nodeOf[info.power.vcc] : nodeOf[info.power.gnd],
      ohms: info.outputOhms,
      driver: { partId: part.id, pin },
    });
  }
  return els;
}
