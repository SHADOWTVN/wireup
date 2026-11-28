/**
 * Screen text in English and Greek, with no libraries: t() gives the text now; msg() keeps a message
 * that render() turns into text in the language current when it is drawn. Keys are type-checked.
 */
import type { Occupancy } from '../board/breadboard';
import { ioSignalInfo } from '../board/ioboard';
import { partRef, type PartRef } from '../circuit/labels';
import type { Circuit } from '../circuit/circuit';
import { getType, type ComponentType, type FunctionTable, type Level, type Part, type PinKind, type PinRole, type PlacementProblem } from '../components/catalog';
import type { Commentary, Fact, Thing } from '../explain/commentary';
import type { Finding, Severity, WarningCode } from '../explain/warnings';
import type { BenchWarning, Driver } from '../sim/bench';
import type { SimWarning } from '../sim/engine';
import type { StorageProblem } from '../storage/format';
import { el } from './el';
import { en } from './en';
import type { Fmt, Msg, Text } from './types';

export type { Msg, Text } from './types';
export { nativeName as EN_NAME } from './en';
export { nativeName as EL_NAME } from './el';

export type Lang = 'en' | 'el';
export const LANGS: readonly Lang[] = ['en', 'el'];
/** Where the chosen language is remembered. */
export const LANG_KEY = 'wireup.lang';

export type Dict = typeof en;
export type Key = keyof Dict;
type ParamsOf<K extends Key> = Dict[K] extends (p: infer P, f: Fmt) => string ? P : never;
type Args<K extends Key> = Dict[K] extends string ? [] : [params: ParamsOf<K>];

export const DICTS: Record<Lang, Dict> = { en, el };

let current: Lang = 'en';
export const getLang = (): Lang => current;
export const setLang = (lang: Lang) => {
  current = lang;
};

/** The language to start with: the saved choice if there is one, else Greek for a Greek browser, else English. */
export function initialLang(browserLanguage: string | undefined | null, saved: string | null | undefined): Lang {
  if (saved === 'en' || saved === 'el') return saved;
  return (browserLanguage ?? '').toLowerCase().startsWith('el') ? 'el' : 'en';
}

/** The language to use on this visit: the choice saved in `store`, else from the browser's language. */
export function loadLang(store: Pick<Storage, 'getItem'> | null, browserLanguage: string | undefined | null): Lang {
  let saved: string | null = null;
  try {
    saved = store?.getItem(LANG_KEY) ?? null;
  } catch {
    saved = null;
  }
  return initialLang(browserLanguage, saved);
}

/** Remember the user's choice. Returns false if the browser does not allow it. */
export function saveLang(store: Pick<Storage, 'setItem'> | null, lang: Lang): boolean {
  try {
    store?.setItem(LANG_KEY, lang);
    return !!store;
  } catch {
    return false;
  }
}

type AnyEntry = string | ((p: unknown, f: Fmt) => string);

function lookup(key: string, params: unknown, lang: Lang): string {
  const entry = (DICTS[lang] as unknown as Record<string, AnyEntry | undefined>)[key];
  if (entry === undefined) return key;
  return typeof entry === 'string' ? entry : entry(params, fmt(lang));
}

/** The text for a key, now, in the current language. */
export function t<K extends Key>(key: K, ...args: Args<K>): string {
  return lookup(key, args[0], current);
}

/** A message to show later (see render). */
export function msg<K extends Key>(key: K, ...args: Args<K>): Msg {
  return { key, params: args[0] };
}

/** A message, or several, as text in the current language. */
export function render(text: Text, lang: Lang = current): string {
  const list: readonly Msg[] = Array.isArray(text) ? text : [text as Msg];
  return list.map((m) => lookup(m.key, m.params, lang)).join(' ');
}

/** A number with `digits` decimals in the current language's style (1.6 / 1,6). */
export function num(x: number, digits = 0, lang: Lang = current): string {
  const s = x.toFixed(digits);
  return lang === 'el' ? s.replace('.', ',') : s;
}

function fmt(lang: Lang): Fmt {
  const say = (key: string, params?: unknown) => lookup(key, params, lang);
  const f: Fmt = {
    num: (x, digits = 0) => num(x, digits, lang),
    pinName: (type, pin) => {
      const def = getType(type);
      const role = def.pinRoles[pin];
      const text = role ? say(`role.${role.role}`, role) : pin;
      return def.chip ? say('pin.chip', { pin, role: text }) : text;
    },
    partName: (type) => say(`part.${type}`),
    label: (ref) => say('label.part', { ref }),
    occupant: (o: Occupancy) => say(`occupant.${o.kind}`, o),
    driver: (d: Driver) => say(`driver.${d.kind}`, d),
    placement: (p: PlacementProblem) => say(`problem.${p.code}`, p),
    storage: (p: StorageProblem) => say(`storage.${p.code}`, p),
    logic: (level: Level) => (level === 'X' ? say('logic.X') : String(level)),
    fact: (x: Fact) => say(`cm.fact.${x.kind}`, x),
    thing: (t: Thing, short = false) => {
      if (t.kind === 'rail') return say('cm.rail', t);
      if (t.kind === 'io') return say('cm.io', ioSignalInfo(t.signal));
      const def = getType(t.type);
      const role = def.pinRoles[t.pin];
      // The bit is said separately, so the role's own "least significant" note is left out.
      const roleText = role ? say(`role.${role.role}`, { ...role, bit: undefined }) : t.pin;
      const label = f.label(t.ref);
      if (!def.chip) return say('cm.partPin', { label, type: t.type, pin: t.pin, role: roleText });
      const bit = t.bit ? say('cm.bit', t.bit) : null;
      if (short) return say('cm.chipPinShort', { label, pin: t.pin, name: def.chip.pinNames[t.pin] ?? t.pin, bit });
      return say('cm.chipPin', { label, pin: t.pin, role: roleText, bit, number: def.chip.number });
    },
  };
  return f;
}

/** The words helpers, for code that builds text itself. */
export const words = (): Fmt => fmt(current);

/** A part's label in the current language: "Switch 2", "U1". */
export const partLabel = (part: Part, circuit: Circuit): string => fmt(current).label(partRef(part, circuit));
export { partRef, type PartRef };

/** Messages for problems and warnings, kept as data until drawn. */
export const placementMsg = (p: PlacementProblem): Msg => ({ key: `problem.${p.code}`, params: p });
export const storageMsg = (p: StorageProblem): Msg => ({ key: `storage.${p.code}`, params: p });
export const warningText = (w: SimWarning | BenchWarning): string => lookup(`warning.${w.code}`, w, current);
/** A finding from the warnings list, in the current language. */
export const findingText = (f: Finding): string => lookup(`warning.${f.warning.code}`, f.warning, current);
/** A connection comment, kept as data until drawn (so it follows the language switch). */
export const commentMsg = (c: Commentary): Msg => ({ key: 'cm.comment', params: { c } });

// Compile-time checks: every problem, storage, warning, part, role and
// occupant code has a dictionary entry. A missing one fails the typecheck.
type MustHave<T extends string> = Exclude<T, Key>;
type Assert<T extends never> = T;
export type I18nCoverage = [
  Assert<MustHave<`problem.${PlacementProblem['code']}`>>,
  Assert<MustHave<`storage.${StorageProblem['code']}`>>,
  Assert<MustHave<`warning.${WarningCode}`>>,
  Assert<MustHave<`warnings.group.${Severity}`>>,
  Assert<MustHave<`part.${ComponentType}`>>,
  Assert<MustHave<`tool.${ComponentType}`>>,
  Assert<MustHave<`role.${PinRole['role']}`>>,
  Assert<MustHave<`occupant.${Occupancy['kind']}`>>,
  Assert<MustHave<`driver.${Driver['kind']}`>>,
  Assert<MustHave<`card.name.${ChipType}`>>,
  Assert<MustHave<`card.does.${ChipType}`>>,
  Assert<MustHave<`kind.${PinKind}`>>,
  Assert<MustHave<`card.scope.${FunctionTable['scope']}`>>,
  Assert<MustHave<`mode.${NonNullable<FunctionTable['rows'][number]['mode']>}`>>,
  Assert<MustHave<`cm.fact.${Fact['kind']}`>>,
];

/** The part types that are chips. */
export type ChipType = Exclude<ComponentType, 'wire' | 'resistor' | 'led' | 'microswitch' | 'relay'>;

/** A date written YYYY-MM or YYYY-MM-DD, in the current language ("April 2022", "23 March 2016"). */
export function dateText(iso: string, lang: Lang = current): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  return date.toLocaleDateString(lang === 'el' ? 'el-GR' : 'en-GB', { year: 'numeric', month: 'long', ...(d ? { day: 'numeric' } : {}), timeZone: 'UTC' });
}
