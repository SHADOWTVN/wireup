/** The chip card's content. */
import type { Circuit } from '../circuit/circuit';
import { getType, pinKind, type ChipInfo, type Part, type PinKind } from '../components/catalog';
import { dateText, partLabel, t, words, type ChipType } from '../i18n';
import { levelOf, type BenchResult } from '../sim/bench';
import { hasSimpleCard } from './partCardContent';

export const PIN_KINDS: readonly PinKind[] = ['input', 'output', 'inout', 'control', 'power', 'ground'];

export interface CardPin {
  pin: string;
  name: string;
  kind: PinKind;
  kindText: string;
  /** Seen from above, notch on the left. */
  side: 'bottom' | 'top';
  slot: number;
  /** Null while the power is off. */
  level: string | null;
  levelMark: '0' | '1' | '?' | null;
}

export interface CardTable {
  caption: string;
  scopeText: string;
  modeHeader: string | null;
  inputs: string[];
  outputs: string[];
  rows: { mode: string | null; cells: string[] }[];
  key: string[];
}

export interface ChipCard {
  partId: string;
  number: string;
  title: string;
  does: string;
  pending: string | null;
  pins: CardPin[];
  pinsPerSide: number;
  gatesTitle: string | null;
  gates: string[];
  table: CardTable | null;
  powered: boolean;
  source: string;
}

export const typeHasCard = (type: string): boolean => {
  const def = getType(type as ChipType);
  return !!(def.chip || def.relay || hasSimpleCard(type));
};

export const hasCard = (part: Part | null | undefined): part is Part => !!part && typeHasCard(part.type);

const Z_SYMBOLS = ['Z', 'Hi-Z', 'High-Z'];

function tableOf(info: ChipInfo): CardTable | null {
  const ft = info.functionTable;
  if (!ft) return null;
  const cell = (c: string) => (c === 'H or L' ? t('sym.HorL') : c);
  const used = new Set(ft.rows.flatMap((r) => [...r.in, ...r.out]));
  const key: string[] = [];
  if (used.has('H') || used.has('H or L')) key.push(t('sym.H'));
  if (used.has('L') || used.has('H or L')) key.push(t('sym.L'));
  if (used.has('X')) key.push(t('sym.X'));
  if (used.has('↑')) key.push(t('sym.rise'));
  for (const z of Z_SYMBOLS) if (used.has(z)) key.push(t('sym.Z', { symbol: z }));
  if (used.has('Q0')) key.push(t('sym.Q0'));
  if (used.has('DOUT')) key.push(t('sym.DOUT'));
  if (used.has('DIN')) key.push(t('sym.DIN'));
  const hasMode = ft.rows.some((r) => r.mode);
  return {
    caption: t('card.table'),
    scopeText: t(`card.scope.${ft.scope}`),
    modeHeader: hasMode ? t('card.mode') : null,
    inputs: ft.inputs,
    outputs: ft.outputs,
    rows: ft.rows.map((r) => ({ mode: r.mode ? t(`mode.${r.mode}`) : null, cells: [...r.in, ...r.out].map(cell) })),
    key,
  };
}

export function chipCard(part: Part, circuit: Circuit, result: BenchResult): ChipCard {
  const def = getType(part.type);
  const info = def.chip as ChipInfo;
  const type = part.type as ChipType;
  const n = def.pins.length;
  const half = n / 2;
  const powered = result.supply.status === 'on';
  const fmt = words();
  const pins: CardPin[] = def.pins.map((pin) => {
    const k = Number(pin);
    const kind = pinKind(def.pinRoles[pin]);
    const v = powered ? result.voltageOf(circuit.breadboard.nodeOfHole(part.pins[pin]) as string) : null;
    const lv = levelOf(v);
    return {
      pin,
      name: info.pinNames[pin] ?? pin,
      kind,
      kindText: t(`kind.${kind}`),
      side: k <= half ? 'bottom' : 'top',
      slot: k <= half ? k - 1 : n - k,
      level: powered ? fmt.logic(lv) : null,
      levelMark: powered ? (lv === 'X' ? '?' : (String(lv) as '0' | '1')) : null,
    };
  });
  const gates = (info.gates ?? []).map((g) =>
    g.op === 'not'
      ? t('card.inverter', { n: g.number, input: g.inputs[0], output: g.output })
      : t('card.gate', { n: g.number, inputs: g.inputs.join(', '), output: g.output }),
  );
  const ds = info.datasheet;
  return {
    partId: part.id,
    number: info.number,
    title: t('card.title', { label: partLabel(part, circuit), name: t(`card.name.${type}`) }),
    does: t(`card.does.${type}`),
    pending: info.pending ? t('card.pending') : null,
    pins,
    pinsPerSide: half,
    gatesTitle: gates.length ? t(info.gates?.every((g) => g.op === 'not') ? 'card.inverters' : 'card.gates') : null,
    gates,
    table: tableOf(info),
    powered,
    source: t('card.source', { maker: ds.maker, part: ds.part, doc: ds.doc, date: dateText(ds.revised) }),
  };
}

/** Unless a part is being placed. */
export function doubleClickAction(o: { onCorner: boolean; partType: string | null; midPlacement: boolean }): 'remove-corner' | 'open-card' | null {
  if (o.onCorner) return 'remove-corner';
  if (o.midPlacement || !o.partType) return null;
  return typeHasCard(o.partType) ? 'open-card' : null;
}

/**
 * What a click on the board does when it lands on a part. Select tool: select it. A part tool with nothing pending: a part with a
 * card takes the click and nothing is placed (so a double-click only opens its card); a wire lets the click through to the hole.
 * Mid-placement the parts are click-through.
 */
export function partClickAction(o: { placing: boolean; midPlacement: boolean; partType: string | null }): 'select-part' | 'ignore' | 'hole' {
  if (!o.partType) return 'hole';
  if (!o.placing) return 'select-part';
  return !o.midPlacement && typeHasCard(o.partType) ? 'ignore' : 'hole';
}

/** While the card is open, other keys are kept from the board. */
export function cardKeyAction(o: {
  key: string;
  cardOpen: boolean;
  selectedIsChip: boolean;
  /** A first click or a move is under way. */
  midPlacement?: boolean;
  focus: 'text' | 'button' | 'part-row' | 'other';
}): 'close' | 'swallow' | 'open' | null {
  if (o.cardOpen) return o.key === 'Escape' ? 'close' : o.key === 'Tab' ? null : 'swallow';
  if (o.key === 'Enter' && o.selectedIsChip && !o.midPlacement && (o.focus === 'other' || o.focus === 'part-row')) return 'open';
  return null;
}
