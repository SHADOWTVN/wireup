/** English and Greek screen text: complete dictionaries, choosing a language, and switching it. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DICTS, getLang, initialLang, LANG_KEY, loadLang, msg, num, render, saveLang, setLang, t, warningText, type Lang } from '../src/i18n';
import { SEVERITY, type AnyWarning, type WarningCode } from '../src/explain/warnings';
import { el } from '../src/i18n/el';
import { en } from '../src/i18n/en';
import type { Fmt } from '../src/i18n/types';
import { WARNING_CODES } from '../src/sim/bench';
import { START_MESSAGE } from '../src/ui/boot';
import { addWire, freshCircuit, ioBench, simulate } from './helpers';

afterEach(() => setLang('en'));

/** A stand-in for anything an entry might read from its values. */
const anything: unknown = new Proxy(function () {}, {
  get: (_target, key) => {
    if (key === Symbol.toPrimitive) return () => 1;
    if (key === 'map') return (fn: (x: unknown) => unknown) => [fn(anything)];
    return anything;
  },
  apply: () => anything,
});
const stubFmt: Fmt = { num: () => '1', pinName: () => 'x', partName: () => 'x', label: () => 'x', occupant: () => 'x', driver: () => 'x', placement: () => 'x', storage: () => 'x', logic: () => 'x', thing: () => 'x', fact: () => 'x' };

type Entry = string | ((p: unknown, f: Fmt) => string);
const entries = (lang: Lang) => Object.entries(DICTS[lang] as unknown as Record<string, Entry>);

describe('the dictionaries', () => {
  it('have exactly the same keys in English and Greek', () => {
    expect(Object.keys(el).sort()).toEqual(Object.keys(en).sort());
  });

  it('have the same kind of entry (text or function) for every key', () => {
    for (const [key, value] of entries('en')) expect(typeof (DICTS.el as unknown as Record<string, Entry>)[key], key).toBe(typeof value);
  });

  it.each(['en', 'el'] as Lang[])('%s: no entry is empty', (lang) => {
    for (const [key, value] of entries(lang)) {
      const text = typeof value === 'string' ? value : value(anything, stubFmt);
      expect(typeof text, key).toBe('string');
      expect(text.trim().length, key).toBeGreaterThan(0);
    }
  });

  it('really are in two languages: most plain-text entries differ', () => {
    const plain = entries('en').filter(([, v]) => typeof v === 'string');
    const same = plain.filter(([k, v]) => (DICTS.el as unknown as Record<string, Entry>)[k] === v).map(([k]) => k);
    // Only names that are the same in both languages (LED, Breadboard, the chip numbers in the tray) may match.
    expect(same.every((k) => /^(tool|part)\.(led|ic)/.test(k) || ['app.workspace', 'hex.col.hole'].includes(k)), same.join(', ')).toBe(true);
  });
});

/** Every entry in every variant (each value it reads, tried with the values it can take), so missing branches show up. */
describe('rendered text', () => {
  const FN = ['output-enable', 'latch-enable', 'clock', 'lamp-test', 'blanking', 'select', 'chip-select', 'write-enable'];
  const BOOL = ['wide', 'bus', 'top', 'plus', 'left', 'led', 'inverted', 'memory', 'held', 'on', 'end', 'wire'];
  /** Sample comments: every form and action, ends that touch nothing, one thing or many, with and without facts. */
  const rail = { kind: 'rail', polarity: '+', volts: 5 };
  const on = (n: number) => ({ things: Array.from({ length: Math.min(n, 4) }, () => rail), more: Math.max(0, n - 4) });
  const subject = (form: string) => (form === 'chip' ? { chip: true, n: 1, type: 'ic7408' } : { chip: false, n: 2, type: form === 'wire' ? 'wire' : 'led' });
  const comments = ['wire', 'part', 'chip'].flatMap((form) =>
    ['placed', 'moved', 'removed'].flatMap((action) =>
      (form === 'wire' ? [[0, 0], [1, 0], [0, 1], [1, 6]] : form === 'part' ? [[1, 0], [0, 0]] : [[], [1], [6, 1]]).flatMap((counts) =>
        [0, 1, 3].flatMap((moreEnds) =>
          [[], [{ kind: 'power', chip: subject('chip'), pin: '14' }]].flatMap((facts) =>
            [0, 2].map((moreFacts) => ({
              action,
              subject: subject(form),
              type: subject(form).type,
              form,
              ends: counts.map((n, i) => ({ pin: form === 'wire' ? `end${i + 1}` : form === 'part' ? ['anode', 'cathode'][i] : String(i + 1), on: on(n) })),
              moreEnds: form === 'chip' ? moreEnds : 0,
              sameNet: form === 'wire' && counts[0] > 0 && moreEnds === 1,
              facts,
              moreFacts: facts.length ? moreFacts : 0,
            })),
          ),
        ),
      ),
    ),
  );
  const choices = (key: string, field: string): unknown[] => {
    if (key === 'hole.keypad' && field === 'bit') return [0, 15];
    if (key === 'occupant.io-pin' && field === 'connector') return ['switches', 'leds', 'keypad', 'middle', 'hex'];
    if (key === 'occupant.io-pin' && field === 'signal') return ['A', null, 'K15', 'L3'];
    if (key === 'driver.io' && field === 'signal') return ['A', 'K3'];
    if (key === 'cm.io') {
      if (field === 'what') return ['switch', 'led', 'segment', 'keypad', 'hex'];
      if (field === 'bit') return [0, 15];
      if (field === 'inverted') return [true, false];
      if (field === 'name') return ['A'];
    }
    if (key.startsWith('warning.')) {
      const pinT = { kind: 'pin', ref: { chip: true, n: 1, type: 'ic7408' }, type: 'ic7408', pin: '3', bit: null };
      if (field === 'off') return [true, false, undefined];
      if (field === 'alone') return [true, false];
      if (field === 'missing') return ['vcc', 'gnd', 'both'];
      if (field === 'polarity') return ['+', '-'];
      if (field === 'fn') return ['output-enable', 'chip-select'];
      if (field === 'number') return ['74HC573', '62256'];
      if (['source', 'target', 'a', 'b'].includes(field) && !['warning.io-switches-joined', 'warning.io-input-undefined'].includes(key)) return [pinT, { kind: 'io', signal: 'A', dir: 'out' }];
      if (field === 'more') return [0, 1, 5];
    }
    if (key.startsWith('cm.')) {
      if (field === 'c') return comments;
      if (field === 'polarity') return ['+', '-'];
      if (field === 'what') return ['switch', 'led', 'segment'];
      if (field === 'level') return [0, 1];
      if (field === 'group') return ['named', 'address', 'data', 'sum'];
      if (field === 'bus') return ['A', 'DQ'];
      if (field === 'bit') return key === 'cm.bit' ? [0, 3] : [null, 'bit 0 of A'];
      if (field === 'type') return ['resistor', 'microswitch', 'led', 'relay'];
      if (field === 'pin') return ['COM', '1'];
    }
    if (field === 'left' && key === 'ed.cornerRemoved') return [0, 1, 5];
    if (field === 'n' && key === 'ed.corners') return [0, 1, 5];
    if (field === 'n' && key.startsWith('role.')) return [1, 2];
    if (field === 'n' || field === 'more') return field === 'more' ? [0, 1, 5] : [1, 5];
    if (BOOL.includes(field)) return [true, false];
    if (field === 'signal') return key === 'occupant.io-pin' ? ['A', null] : key === 'warning.relay-weak-drive' ? ['A', undefined] : ['A'];
    if (field === 'format' || field === 'of') return ['X', undefined];
    if (field === 'bit' && (key === 'hex.role' || key === 'hole.hex')) return [0, 7, 15];
    if (field === 'bit') return [undefined, 'lsb', 'msb'];
    if (['logic', 'colour', 'spacing'].includes(field)) return [field === 'spacing' ? 2 : 'x', null];
    if (field === 'mA' && key === 'insp.relayReleased') return [12.5, null];
    if (['mA', 'needMA', 'volts', 'limitA', 'columns', 'pin', 'index', 'version', 'max', 'module', 'col', 'from', 'to', 'value', 'gate', 'mux'].includes(field)) return [7];
    if (field === 'what' && key.startsWith('hist.')) return [{ kind: 'placed', ref: { chip: false, n: 3, type: 'wire' } }, { kind: 'cleared' }, { kind: 'loaded', name: 'X' }, { kind: 'changed' }];
    if (field === 'what') return ['circuit', 'file'];
    if (field === 'connector') return ['switches', 'leds'];
    if (field === 'target') return ['led', 'segment'];
    if (field === 'input') return ['A', 'B'];
    if (field === 'fn') return FN;
    if (field === 'changes') return [[{ pin: '1', from: 'M2.F20', to: 'M2.F30' }]];
    if (field === 'holes') return [['M1.A30', 'M1.B30']];
    if (field === 'setup') return key === 'storage.setup-unknown' ? ['four-cables'] : ['two-cables', 'three-cables', 'computer-board'];
    if (field === 'drivers') return [['dmRd', 'acc2bus'], ['dmRd', 'acc2bus', 'ext2bus', 'im2bus']];
    if (field === 'circuit') return ['1B2C'];
    if (field === 'keypad' && key === 'io.hexAria') return ['0D7E', null];
    if (field === 'ref') {
      const refs = [{ chip: true, n: 1, type: 'ic7408' }, ...['wire', 'resistor', 'led', 'microswitch', 'relay'].map((type) => ({ chip: false, n: 2, type }))];
      return ['ed.unchanged', 'ed.reshaping'].includes(key) ? [...refs, null] : refs;
    }
    return ['x'];
  };
  const fmt: Fmt = { num: (x) => String(x), pinName: () => 'pin', partName: () => 'Part', label: () => 'U1', occupant: () => 'thing', driver: () => 'output', placement: () => 'problem', storage: () => 'problem', logic: () => '1', thing: () => 'thing', fact: () => 'fact' };
  const run = (fn: (p: unknown, f: Fmt) => string, values: Record<string, unknown>, seen: Set<string>) =>
    fn(new Proxy(values, { get: (o, k) => { if (typeof k === 'string') seen.add(k); return typeof k === 'string' && k in o ? o[k] : typeof k === 'string' ? 'x' : undefined; } }), fmt);
  const combos = (key: string, fields: string[]) => fields.reduce<Record<string, unknown>[]>((list, f) => list.flatMap((c) => choices(key, f).map((v) => ({ ...c, [f]: v }))), [{}]);

  it.each(['en', 'el'] as Lang[])('%s: no text contains null, undefined (except where it names the undefined level) or NaN, in any variant', (lang) => {
    const bad: string[] = [];
    let variants = 0;
    for (const [key, entry] of entries(lang)) {
      if (typeof entry === 'string') {
        // logic.X is the word for an undefined level; card.levelKey explains the "?" mark with that same word.
        if (!['logic.X', 'card.levelKey'].includes(key) && /\b(null|undefined|NaN)\b/.test(entry)) bad.push(`${key}: ${entry}`);
        continue;
      }
      let fields = new Set<string>();
      for (let i = 0; i < 6; i++) {
        const seen = new Set(fields);
        for (const c of combos(key, [...fields])) {
          try {
            run(entry, c, seen);
          } catch {
            // A field not tried yet (a list, say); the next round tries it.
          }
        }
        if (seen.size === fields.size) break;
        fields = seen;
      }
      for (const c of combos(key, [...fields])) {
        variants++;
        const text = run(entry, c, new Set());
        if (/\b(null|undefined|NaN)\b/.test(text)) bad.push(`${key} ${JSON.stringify(c)}: ${text}`);
      }
    }
    expect(bad).toEqual([]);
    expect(variants).toBeGreaterThan(200);
  });

  it('places a part even when the line problems come without a spacing', () => {
    for (const lang of ['en', 'el'] as Lang[]) {
      setLang(lang);
      for (const key of ['problem.line-mismatch', 'problem.line-second'] as const) {
        expect(t(key, { type: 'microswitch', spacing: null })).not.toMatch(/null/);
        expect(t(key, { type: 'microswitch', spacing: 2 })).toMatch(/2/);
      }
    }
  });
});

describe('the chip buttons in the parts tray', () => {
  const CHIPS = ['ic7408', 'ic7432', 'ic7404', 'ic7486', 'ic7402', 'ic4511', 'ic74283', 'ic74573', 'ic74574', 'ic74257', 'ic62256'] as const;
  it('show a short label (part number and a short word), the same in both languages', () => {
    expect(CHIPS.map((c) => en[`tool.${c}`])).toEqual(['74HC08 AND', '74HC32 OR', '74HC04 NOT', '74HC86 XOR', '74HC02 NOR', '74HC4511 7-seg', '74HC283 adder', '74HC573 latch', '74HC574 flip-flop', '74HC257 mux', '62256 RAM']);
    for (const c of CHIPS) expect(el[`tool.${c}`], c).toBe(en[`tool.${c}`]);
  });

  it('have a full name for the tooltip in each language, containing the short number', () => {
    for (const c of CHIPS) {
      const number = en[`tool.${c}`].split(' ')[0];
      expect(en[`part.${c}`]).toContain(number);
      expect(el[`part.${c}`]).toContain(number);
      expect(el[`part.${c}`]).not.toBe(en[`part.${c}`]);
    }
  });
});

describe('choosing the language', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };

  it('starts in Greek for a browser language starting with "el", otherwise in English', () => {
    expect(initialLang('el', null)).toBe('el');
    expect(initialLang('el-GR', null)).toBe('el');
    expect(initialLang('EL-gr', null)).toBe('el');
    expect(initialLang('en-US', null)).toBe('en');
    expect(initialLang('de', null)).toBe('en');
    expect(initialLang(undefined, null)).toBe('en');
  });

  it('then follows the saved choice, whatever the browser language', () => {
    const store = memory();
    expect(loadLang(store, 'el-GR')).toBe('el'); // first visit
    expect(saveLang(store, 'en')).toBe(true);
    expect(store.data.get(LANG_KEY)).toBe('en');
    expect(LANG_KEY).toBe('wireup.lang');
    expect(loadLang(store, 'el-GR')).toBe('en'); // the saved choice wins
    saveLang(store, 'el');
    expect(loadLang(store, 'en-US')).toBe('el');
  });

  it('ignores a saved value that is not a language, and works without storage', () => {
    const store = memory();
    store.data.set(LANG_KEY, 'fr');
    expect(loadLang(store, 'el')).toBe('el');
    expect(loadLang(null, 'en')).toBe('en');
    expect(saveLang(null, 'el')).toBe(false);
    const refusing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(loadLang(refusing, 'el')).toBe('el');
    expect(saveLang(refusing, 'en')).toBe(false);
  });
});

describe('switching the language', () => {
  it('changes the start message, a button and a bench warning at once', () => {
    const c = freshCircuit();
    addWire(c, 'R1.+3', 'R1.-3'); // a short circuit
    const short = simulate(c).allWarnings.find((w) => w.code === 'short-circuit');
    expect(short).toBeDefined();

    setLang('en');
    const before = { start: render(START_MESSAGE), button: t('tool.wire'), warning: warningText(short!) };
    expect(before).toEqual({ start: en['boot.start'], button: en['tool.wire'], warning: en['warning.short-circuit']({}) });

    setLang('el');
    expect(getLang()).toBe('el');
    const after = { start: render(START_MESSAGE), button: t('tool.wire'), warning: warningText(short!) };
    expect(after).toEqual({ start: el['boot.start'], button: el['tool.wire'], warning: el['warning.short-circuit']({}) });
    for (const k of ['start', 'button', 'warning'] as const) expect(after[k], k).not.toBe(before[k]);
  });

  it('redraws a message made before the switch in the new language', () => {
    const shown = msg('app.loaded', { name: 'My circuit' });
    setLang('en');
    const english = render(shown);
    setLang('el');
    const greek = render(shown);
    expect(english).not.toBe(greek);
    // What the user typed is never translated.
    expect(english).toContain('My circuit');
    expect(greek).toContain('My circuit');
  });

  it('writes decimals with a point in English and a comma in Greek', () => {
    expect(num(1.6, 1, 'en')).toBe('1.6');
    expect(num(1.6, 1, 'el')).toBe('1,6');
    setLang('en');
    expect(t('psu.on', { mA: 14.23 })).toContain('14.2 mA');
    setLang('el');
    expect(t('psu.on', { mA: 14.23 })).toContain('14,2 mA');
  });

  it('keeps pin and chip names the same in both languages', () => {
    const b = ioBench();
    b.c.addPart('ic7408', { 1: 'M3.F20', 2: 'M3.F21', 3: 'M3.F22', 4: 'M3.F23', 5: 'M3.F24', 6: 'M3.F25', 7: 'M3.F26', 8: 'M3.E26', 9: 'M3.E25', 10: 'M3.E24', 11: 'M3.E23', 12: 'M3.E22', 13: 'M3.E21', 14: 'M3.E20' });
    for (const lang of ['en', 'el'] as Lang[]) {
      setLang(lang);
      expect(t('part.ic7408')).toContain('74HC08');
      expect(render(msg('warning.chip-no-power', { chip: 'U1', number: '74HC08', vcc: '14', gnd: '7' }))).toMatch(/U1 \(74HC08\).*14.*7/);
    }
  });
});

describe('bench warnings', () => {
  const pin = (n: number, p: string, type: 'ic7408' | 'ic74283' = 'ic7408') => ({ kind: 'pin' as const, ref: { chip: true, n, type }, type, pin: p, bit: null });
  const samples: Record<WarningCode, AnyWarning> = {
    'short-circuit': { code: 'short-circuit' },
    'led-overloaded': { code: 'led-overloaded', elementId: 'led-1', mA: 157 },
    'supply-overcurrent': { code: 'supply-overcurrent', limitA: 3 },
    'not-converged': { code: 'not-converged' },
    'logic-unstable': { code: 'logic-unstable' },
    'relay-weak-drive': { code: 'relay-weak-drive', partId: 'relay-1', mA: 40, needMA: 75 },
    'chip-power-reversed': { code: 'chip-power-reversed', partId: 'ic7404-1', chip: 'U1', number: '74HC04', vcc: '14', gnd: '7' },
    'chip-power-missing': { code: 'chip-power-missing', partId: 'ic7404-1', chip: 'U1', number: '74HC04', missing: 'gnd', vcc: '14', gnd: '7' },
    'chip-no-power': { code: 'chip-no-power', partId: 'ic7404-1', chip: 'U1', number: '74HC04', vcc: '14', gnd: '7' },
    'chip-input-undefined': { code: 'chip-input-undefined', partId: 'ic7404-1', chip: 'U1', number: '74HC04', pin: '3' },
    'input-floating': { code: 'input-floating', target: pin(1, '2'), alone: true },
    'output-to-rail': { code: 'output-to-rail', source: pin(1, '3'), polarity: '+' },
    'output-overloaded': { code: 'output-overloaded', partId: 'ic7404-1', mA: 27, driver: { kind: 'chip', chip: 'U1', pin: '2', partId: 'ic7404-1' } },
    'outputs-joined': { code: 'outputs-joined', a: { kind: 'io', signal: 'A', dir: 'out' }, b: pin(2, '8') },
    'outputs-fighting': { code: 'outputs-fighting', a: { kind: 'io', signal: 'A' }, b: { kind: 'chip', chip: 'U2', pin: '8', partId: 'ic7408-2' }, more: 0 },
    'outputs-agree': { code: 'outputs-agree', a: { kind: 'io', signal: 'A' }, b: { kind: 'chip', chip: 'U2', pin: '8', partId: 'ic7408-2' }, more: 2 },
    'io-switches-joined': { code: 'io-switches-joined', a: 'A', b: "B'" },
    'io-input-undefined': { code: 'io-input-undefined', target: 'segment', name: 'd' },
    'outputs-off': { code: 'outputs-off', partId: 'ic74573-1', chip: 'U1', number: '74HC573', pin: '1', name: 'OE′', fn: 'output-enable' },
    'display-test': { code: 'display-test', partId: 'ic4511-1', chip: 'U1', pin: '3' },
    'display-blank': { code: 'display-blank', partId: 'ic4511-1', chip: 'U1', pin: '4' },
    'board-bus-conflict': { code: 'board-bus-conflict', drivers: ['dmRd', 'acc2bus', 'ext2bus'] },
  };
  const textOf = (w: AnyWarning) => render({ key: `warning.${w.code}`, params: w });

  it('every simulator warning has a severity', () => {
    for (const code of WARNING_CODES) expect(SEVERITY[code], code).toMatch(/^(danger|warning|note)$/);
  });

  it.each(Object.keys(SEVERITY) as WarningCode[])('%s has its own text in English and in Greek', (code) => {
    expect(en).toHaveProperty(`warning.${code}`);
    expect(el).toHaveProperty(`warning.${code}`);
    setLang('en');
    const english = textOf(samples[code]);
    setLang('el');
    const greek = textOf(samples[code]);
    expect(english.length).toBeGreaterThan(10);
    expect(greek.length).toBeGreaterThan(10);
    expect(greek).not.toBe(english);
    expect(english).not.toContain('warning.');
    expect(greek).not.toContain('warning.');
  });

  it('carry their values into both languages (27 mA, pin 2)', () => {
    for (const lang of ['en', 'el'] as Lang[]) {
      setLang(lang);
      const text = textOf(samples['output-overloaded']);
      expect(text).toContain('27 mA');
      expect(text).toContain('U1');
    }
  });
});

describe('the simulator knows no languages', () => {
  const filesUnder = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => (name.includes('.') ? [join(dir, name)] : filesUnder(join(dir, name))));

  it('src/sim, src/board, src/components, src/circuit and src/storage never import the dictionaries', () => {
    const root = join(__dirname, '..', 'src');
    for (const dir of ['sim', 'board', 'components', 'circuit', 'storage']) {
      for (const file of filesUnder(join(root, dir))) expect(readFileSync(file, 'utf8'), file).not.toMatch(/i18n/);
    }
  });
});
