/** The cards of the LED, the push-button switch and the resistor. */
import type { Circuit } from '../circuit/circuit';
import { getType, LED_MODEL, type Part, type PinRole } from '../components/catalog';
import { num, partLabel, t } from '../i18n';
import type { BenchResult } from '../sim/bench';
import type { LedState, ResistorState } from '../sim/engine';

/** The part types, besides chips and the relay, that have a card. */
export const SIMPLE_CARD_TYPES = ['led', 'microswitch', 'resistor'] as const;
export type SimpleCardType = (typeof SIMPLE_CARD_TYPES)[number];
export const hasSimpleCard = (type: string): type is SimpleCardType => (SIMPLE_CARD_TYPES as readonly string[]).includes(type);

export interface PartCardPin {
  name: string;
  hole: string;
  role: string;
}

export interface PartCard {
  partId: string;
  kind: SimpleCardType;
  title: string;
  does: string;
  pins: PartCardPin[];
  facts: string[];
  /** Null when the card has no values table. */
  valuesTitle: string | null;
  values: { label: string; value: string }[];
  valuesNote: string | null;
  now: string;
}

function roleText(role: PinRole): string {
  switch (role.role) {
    case 'lead':
      return t('role.lead', role);
    case 'anode':
      return t('role.anode');
    case 'cathode':
      return t('role.cathode');
    case 'switch-com':
      return t('role.switch-com');
    case 'switch-1':
      return t('role.switch-1');
    case 'switch-0':
      return t('role.switch-0');
    default:
      return '';
  }
}

/** What the pin is called in the table: the LED's two pins by name, the resistor's by number, the switch's as printed. */
function pinName(type: SimpleCardType, pin: string): string {
  if (type === 'led') return t(pin === 'anode' ? 'pcard.led.anode' : 'pcard.led.cathode');
  if (type === 'resistor') return pin === 'lead1' ? '1' : '2';
  return pin;
}

/** Lit or not, and the current. */
export function ledStateText(part: Part, result: BenchResult): string {
  if (result.supply.status !== 'on') return t('pcard.off');
  const s = result.element(part.id) as LedState | undefined;
  if (!s) return t('pcard.off');
  if (s.state === 'overloaded') return t('insp.ledOverloaded', { mA: s.currentA * 1000 });
  if (s.state === 'lit') return t('insp.ledLit', { mA: s.currentA * 1000 });
  return t(s.reverseBiased ? 'insp.ledReversed' : 'insp.ledOff');
}

/** Pressed or released, and which pin COM is connected to. */
export function switchStateText(part: Part): string {
  if (part.props.held) return t('pcard.sw.now.held');
  return t(part.props.pressed ? 'pcard.sw.now.pressed' : 'pcard.sw.now.released');
}

/** The current through the resistor, with the power on. */
export function resistorStateText(part: Part, result: BenchResult): string {
  if (result.supply.status !== 'on') return t('pcard.off');
  const s = result.element(part.id) as ResistorState | undefined;
  const mA = s ? Math.abs(s.currentA) * 1000 : 0;
  return mA > 0.0005 ? t('pcard.res.now', { mA }) : t('pcard.res.noCurrent');
}

function title(part: Part, circuit: Circuit): string {
  const colour = part.type === 'led' ? ` (${t(`colour.${String(part.props.color)}` as 'colour.red')})` : '';
  return t('card.title', { label: partLabel(part, circuit), name: `${t(`part.${part.type}` as 'part.led')}${colour}` });
}

export function partCard(part: Part, circuit: Circuit, result: BenchResult): PartCard {
  const type = part.type as SimpleCardType;
  const def = getType(part.type);
  const common = {
    partId: part.id,
    kind: type,
    title: title(part, circuit),
    pins: def.pins.map((pin) => ({ name: pinName(type, pin), hole: part.pins[pin], role: roleText(def.pinRoles[pin]) })),
  };
  if (type === 'led') {
    return {
      ...common,
      does: t('pcard.led.does'),
      facts: [t('pcard.led.fact.direction')],
      valuesTitle: t('pcard.exampleValues'),
      values: [
        { label: t('pcard.led.value.lights'), value: `${num(LED_MODEL.litAboveA * 1000)} mA` },
        { label: t('pcard.led.value.overloaded'), value: `${num(LED_MODEL.overloadAboveA * 1000)} mA` },
      ],
      valuesNote: t('pcard.led.valuesNote'),
      now: ledStateText(part, result),
    };
  }
  if (type === 'microswitch') {
    return {
      ...common,
      does: t('pcard.sw.does'),
      facts: [t('pcard.sw.fact.contacts'), t('pcard.sw.fact.held')],
      valuesTitle: null,
      values: [],
      valuesNote: null,
      now: switchStateText(part),
    };
  }
  return {
    ...common,
    does: t('pcard.res.does'),
    facts: [t('pcard.res.fact.direction'), t('pcard.res.fact.oneValue', { ohms: Number(part.props.ohms) })],
    valuesTitle: t('pcard.valueTitle'),
    values: [{ label: t('pcard.res.value.resistance'), value: `${num(Number(part.props.ohms))} Ω` }],
    valuesNote: null,
    now: resistorStateText(part, result),
  };
}
