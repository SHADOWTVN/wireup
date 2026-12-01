/**
 * The relay's info card in the current language; no React, so it can be tested. It states what the
 * relay model does (src/components/relay.ts, src/sim/timing.ts) and never says what to connect.
 */
import type { Circuit } from '../circuit/circuit';
import { getType, type Part, type PinRole, type RelayInfo } from '../components/catalog';
import { num, partLabel, t } from '../i18n';
import type { BenchResult } from '../sim/bench';
import { RELAY_TIMING } from '../sim/timing';

export interface RelayCardPin {
  /** The model's pin name: coilE, restE, poleE, activeE, coilF, restF, poleF, activeF. */
  pin: string;
  /** The breadboard hole it sits in now. */
  hole: string;
  /** What it is, in words ("coil pin (row E)", "pole, switch in row E"). */
  role: string;
}

export interface RelayCard {
  partId: string;
  title: string;
  does: string;
  /** Coil pins first, then each switch: rest contact, pole, active contact. */
  pins: RelayCardPin[];
  facts: string[];
  values: { label: string; value: string }[];
  valuesNote: string;
  /** Pulled in or not, and the coil current; or that the power is off. */
  now: string;
}

/** The order the pins are listed in: the coil, then the switch in row E, then the switch in row F. */
const PIN_ORDER = ['coilE', 'coilF', 'restE', 'poleE', 'activeE', 'restF', 'poleF', 'activeF'];

/** The words for one relay pin's role. */
function roleText(role: PinRole): string {
  switch (role.role) {
    case 'relay-coil':
      return t('role.relay-coil', role);
    case 'relay-rest':
      return t('role.relay-rest', role);
    case 'relay-pole':
      return t('role.relay-pole', role);
    case 'relay-active':
      return t('role.relay-active', role);
    default:
      return '';
  }
}

/** The relay's state in words: released or pulled in, with the coil current; or that the power is off. Shared with the Parts panel. */
export function relayStateText(part: Part, result: BenchResult): string {
  const st = result.relays[part.id];
  if (result.supply.status !== 'on') return t('insp.relayOff');
  if (st?.energized) return t('insp.relayOn', { mA: st.coilCurrentA * 1000 });
  return t('insp.relayReleased', { mA: st && st.coilCurrentA > 0.0005 ? st.coilCurrentA * 1000 : null });
}

export function relayCard(part: Part, circuit: Circuit, result: BenchResult): RelayCard {
  const def = getType(part.type);
  const info = def.relay as RelayInfo;
  const pullInMA = info.operateA * 1000;
  const dropOutMA = info.releaseA * 1000;
  return {
    partId: part.id,
    title: t('card.title', { label: partLabel(part, circuit), name: t('part.relay') }),
    does: t('rcard.does'),
    pins: PIN_ORDER.filter((pin) => def.pinRoles[pin]).map((pin) => ({ pin, hole: part.pins[pin], role: roleText(def.pinRoles[pin]) })),
    facts: [
      t('rcard.fact.coil', { pullIn: pullInMA, dropOut: dropOutMA }),
      t('rcard.fact.contacts'),
      t('rcard.fact.separate'),
      t('rcard.fact.delay', { pullIn: RELAY_TIMING.pullInMs, dropOut: RELAY_TIMING.dropOutMs }),
    ],
    values: [
      { label: t('rcard.value.coil'), value: `${num(info.coilOhms)} Ω` },
      { label: t('rcard.value.pullIn'), value: `${num(pullInMA)} mA` },
      { label: t('rcard.value.dropOut'), value: `${num(dropOutMA)} mA` },
      { label: t('rcard.value.pullInDelay'), value: `${num(RELAY_TIMING.pullInMs)} ms` },
      { label: t('rcard.value.dropOutDelay'), value: `${num(RELAY_TIMING.dropOutMs)} ms` },
    ],
    valuesNote: t('rcard.valuesNote'),
    now: relayStateText(part, result),
  };
}
