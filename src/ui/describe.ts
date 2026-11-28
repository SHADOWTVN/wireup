/** Plain-language descriptions for the inspector and the parts list; no React, so it can be tested. */
import type { Breadboard } from '../board/breadboard';
import { display, ioSignalInfo, type IoBoard } from '../board/ioboard';
import type { Circuit } from '../circuit/circuit';
import { partRef } from '../circuit/labels';
import { getType, type Part } from '../components/catalog';
import { partLabel, t, words } from '../i18n';
import { levelOf, type BenchResult } from '../sim/bench';
import type { LedState, ResistorState } from '../sim/engine';

export { partLabel };

/** What a hole is, what is in it, and (with power on) its voltage. */
export function describeHole(holeId: string, board: Breadboard, circuit: Circuit, result: BenchResult, io?: IoBoard): string {
  const h = board.getHole(holeId);
  if (!h) return t('hole.none', { hole: holeId });
  const parts: string[] = [];
  if (h.kind === 'terminal') parts.push(t('hole.terminal', { hole: holeId, module: h.module, col: h.col, top: h.half === 'top' }));
  else parts.push(t('hole.rail', { hole: holeId, module: h.module, plus: h.polarity === '+', left: h.side === 'L' }));
  const occ = circuit.occupantOf(holeId);
  if (occ?.kind === 'fixed') parts.push(t('hole.holds', { occupant: occ.reservation.occupant }));
  const sig = io?.signalOfNode(h.node);
  if (sig) {
    const info = ioSignalInfo(sig.name);
    if (info.what === 'keypad') parts.push(t('hole.keypad', { bit: info.bit }));
    else if (info.what === 'hex') parts.push(t('hole.hex', { bit: info.bit }));
    else if (info.what === 'switch') parts.push(t('hole.ioOut', { signal: display(sig.name), switchName: info.name, inverted: info.inverted }));
    else parts.push(t('hole.ioIn', { led: info.what === 'led', name: info.name }));
  }
  let chipPin = false;
  if (occ?.kind === 'part') {
    const part = circuit.getPart(occ.partId) as Part;
    chipPin = !!getType(part.type).chip;
    parts.push(t('hole.partPin', { type: part.type, pin: occ.pin, ref: partRef(part, circuit) }));
  }
  if (result.supply.status === 'on') {
    const v = result.voltageOf(h.node);
    const logic = chipPin ? words().logic(levelOf(v)) : null;
    parts.push(v === null ? t('hole.notConnected', { logic }) : t('hole.at', { volts: v, logic }));
  }
  return parts.join(' ');
}

/** One line for the parts list, e.g. "LED 1 (red): long leg (+) in M2.C35, ... Lit, 14.2 mA." */
export function describePart(part: Part, circuit: Circuit, result: BenchResult): string {
  const def = getType(part.type);
  const ref = partRef(part, circuit);
  const powered = result.supply.status === 'on';
  if (def.relay) {
    const st = result.relays[part.id];
    const line = t('dp.relay', {
      ref,
      coilE: part.pins.coilE,
      coilF: part.pins.coilF,
      from: circuit.breadboard.getHole(part.pins.restE)?.col ?? 0,
      to: circuit.breadboard.getHole(part.pins.activeE)?.col ?? 0,
    });
    return !powered || !st ? line : `${line} ${t(st.energized ? 'dp.energized' : 'dp.released')}`;
  }
  if (def.chip) {
    const st = result.chips[part.id];
    const line = t('dp.chip', { ref, number: def.chip.number, pin1: part.pins['1'] });
    if (!powered || !st) return line;
    return `${line} ${t(st.power === 'ok' ? 'dp.powered' : st.power === 'reversed' ? 'dp.reversed' : 'dp.noPower')}`;
  }
  const where = def.pins.map((pin) => t('dp.pinIn', { type: part.type, pin, hole: part.pins[pin] })).join(', ');
  const colour = part.type === 'led' ? t(`colour.${String(part.props.color)}` as 'colour.red') : null;
  const out = [t('dp.part', { ref, colour, where })];
  const bends = part.type === 'wire' ? ((part.props.bends as string[] | undefined) ?? []) : [];
  if (bends.length) out.push(t('dp.bent', { bends: bends.join(', ') }));
  if (part.type === 'microswitch') out.push(t(part.props.held ? 'dp.held' : part.props.pressed ? 'dp.pressed' : 'dp.released'));
  else if (powered) {
    const sim = result.element(part.id);
    if (part.type === 'led' && sim) {
      const s = sim as LedState;
      const mA = s.currentA * 1000;
      out.push(s.state === 'overloaded' ? t('dp.overloaded', { mA }) : s.state === 'lit' ? t('dp.lit', { mA }) : t(s.reverseBiased ? 'dp.offReversed' : 'dp.off'));
    } else if (part.type === 'resistor' && sim && Math.abs((sim as ResistorState).currentA) > 1e-6) {
      out.push(t('dp.current', { mA: Math.abs((sim as ResistorState).currentA) * 1000 }));
    }
  }
  return out.join(' ');
}
