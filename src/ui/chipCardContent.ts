/** The chip card's content in the current language; no React, so it can be tested. It never says what to build. */
import type { Circuit } from '../circuit/circuit';
import { getType, pinKind, type ChipInfo, type Part, type PinKind } from '../components/catalog';
import { dateText, partLabel, t, words, type ChipType } from '../i18n';
import { levelOf, type BenchResult } from '../sim/bench';

export const PIN_KINDS: readonly PinKind[] = ['input', 'output', 'inout', 'control', 'power', 'ground'];

export interface CardPin {
  pin: string;
  name: string;
  kind: PinKind;
  kindText: string;
  /** 'bottom' for pins 1..n/2 (left to right), 'top' for the rest (right to left), as seen from above with the notch on the left. */
  side: 'bottom' | 'top';
  /** 0 to n/2 - 1: the position along its side, from the left. */
  slot: number;
  /** '0', '1' or the word for undefined; null while the power is off. */
  level: string | null;
  /** The same level in one character, for the drawing: '0', '1' or '?' (undefined). */
  levelMark: '0' | '1' | '?' | null;
}

export interface CardTable {
  caption: string;
  scopeText: string;
  /** Column headers: an optional mode column, then the inputs, then the outputs. */
  modeHeader: string | null;
  inputs: string[];
  outputs: string[];
  rows: { mode: string | null; cells: string[] }[];
  /** What the symbols used in this table mean. */
  key: string[];
}

export interface ChipCard {
  partId: string;
  /** The part number printed on the drawing (74HC08...). */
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

/** True if parts of this type have an info card: chips and relays. */
export const typeHasCard = (type: string): boolean => {
  const def = getType(type as ChipType);
  return !!(def.chip || def.relay);
};

/** True if this part has an info card (a chip card or a relay card). */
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

/** Everything the card shows for one chip on the board. */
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

/**
 * What a double-click on the board does. A wire corner keeps its meaning
 * (remove the corner); a chip or a relay opens its card, unless a part is being placed.
 */
export function doubleClickAction(o: { onCorner: boolean; partType: string | null; placing: boolean }): 'remove-corner' | 'open-card' | null {
  if (o.onCorner) return 'remove-corner';
  if (o.placing || !o.partType) return null;
  return typeHasCard(o.partType) ? 'open-card' : null;
}

/**
 * What a key press means for the card. While the card is open, Escape closes
 * it and other keys are kept from the board (so Delete cannot remove the part
 * behind it). Enter opens the card of the selected chip or relay, unless the key is
 * meant for a text field or another button.
 */
export function cardKeyAction(o: {
  key: string;
  cardOpen: boolean;
  selectedIsChip: boolean;
  /** The focused element: 'text' for inputs and selects, 'button' for buttons, 'part-row' for a parts-list row, 'other' otherwise. */
  focus: 'text' | 'button' | 'part-row' | 'other';
}): 'close' | 'swallow' | 'open' | null {
  if (o.cardOpen) return o.key === 'Escape' ? 'close' : o.key === 'Tab' ? null : 'swallow';
  if (o.key === 'Enter' && o.selectedIsChip && (o.focus === 'other' || o.focus === 'part-row')) return 'open';
  return null;
}
