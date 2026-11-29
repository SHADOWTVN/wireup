/** The Parts panel's line about a chip: power off, not connected yet, powered, reversed or without power. */
import type { Circuit } from '../circuit/circuit';
import { getType, type ChipInfo, type Part } from '../components/catalog';
import { partLabel, t } from '../i18n';
import type { BenchResult } from '../sim/bench';

export function chipStateText(part: Part, circuit: Circuit, result: BenchResult): string {
  const info = getType(part.type).chip as ChipInfo;
  const { vcc, gnd } = info.power;
  const power = result.chips[part.id]?.power;
  if (result.supply.status !== 'on') return t('insp.chipOff');
  // Nothing wired to it: no warning either, so no alarm here.
  if (!result.chipsInUse[part.id]) return t('insp.chipUnused');
  if (power === 'ok') return t('insp.chipOk', { vcc, gnd });
  if (power === 'reversed') return t('insp.chipReversed');
  return t('insp.chipNoPower', { chip: partLabel(part, circuit), number: info.number, vcc, gnd });
}
