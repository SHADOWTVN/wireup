/** Shared by every logic chip. */
import type { Element } from '../../sim/netlist';
import { chipBlocks, type ChipInfo, type ElementContext, type Part, type PinRole } from '../types';

/** Example value, not from a datasheet. */
export const EXAMPLE_OUTPUT_OHMS = 50;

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

/** Driven outputs as resistances to the chip's own power pins. */
export function chipElements(info: ChipInfo, part: Part, nodeOf: Record<string, string>, ctx?: ElementContext): Element[] {
  const outs = ctx?.logicOutputs?.[part.id] ?? {};
  const els: Element[] = [];
  for (const pin of chipBlocks(info).flatMap((b) => b.outputs)) {
    const drive = outs[pin];
    if (drive !== '0' && drive !== '1') continue;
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
