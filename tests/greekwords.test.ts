/** Every Greek screen text, rendered with realistic values: fixed terms, no stray English, clean punctuation. */
import { afterEach, describe, expect, it } from 'vitest';
import { render, setLang, type Lang } from '../src/i18n';
import { el } from '../src/i18n/el';
import { en } from '../src/i18n/en';
import { CONTROL_INPUTS, CONTROL_RIBBON, DATAPATH_DISPLAYS } from '../src/components/datapath';
import { renderAll } from './textSamples';

afterEach(() => setLang('en'));

const KEYS = Object.keys(en);
const all = (lang: Lang) => KEYS.map((key) => ({ key, texts: renderAll(key, (lang === 'el' ? el : en) as unknown as Record<string, unknown>, lang) }));
const GREEK = all('el');
const ENGLISH = all('en');

/** Latin-letter words a Greek text may contain. Pin, hole, chip and signal names are allowed by shape below. */
const ALLOWED = new Set([
  'LED', 'WireUp', 'breadboard', 'Breadboard', 'browser', 'datasheet', 'bit', 'Bit', 'byte', 'flip-flop', 'CMOS', 'BCD', 'RAM',
  'Enter', 'ENTER', 'Escape', 'Shift', 'Delete', 'Backspace', 'Ctrl',
  'Hi-Z', 'High-Z', 'mA', 'ms', 'Texas', 'Instruments', 'Alliance', 'Memory', 'Hitachi', 'Tab',
  // The simple computer board's signal names, as printed on it.
  ...CONTROL_INPUTS, ...DATAPATH_DISPLAYS, ...CONTROL_RIBBON.flatMap((r) => [r.signal, ...r.pin.split('_')]), 'ck', 'ExtBus',
]);
/** English function words the chip buttons keep, allowed only in those button labels. */
const CHIP_BUTTON_KEYS = new Set(['tool.ic4511', 'tool.ic74283', 'tool.ic74573', 'tool.ic74574', 'tool.ic74257', 'tool.ic62256']);
const CHIP_BUTTON_WORDS = new Set(['adder', 'latch', 'mux']);
/** Names rather than words: with a digit (U1, DB7, M3.C12, 74HC08, 3Fh, FFh), one letter (Q, a), or short capitals (OE, CLK, R/W, AND). */
const isName = (w: string) => /\d/.test(w) || /^[A-Za-z]$/.test(w) || /^[A-Z][A-Z/]{0,4}$/.test(w) || /^[0-9A-F]+h$/.test(w) || /Error$/.test(w);

describe('Greek texts follow the fixed terms', () => {
  it('every entry that takes values has sample values', () => {
    expect(GREEK.length).toBe(KEYS.length);
    expect(Object.keys(el).sort()).toEqual([...KEYS].sort());
  });

  it('use \u03C5\u03C8\u03B7\u03BB\u03AE \u03C3\u03CD\u03BD\u03B8\u03B5\u03C4\u03B7 \u03B1\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7, \u03B4\u03C1\u03BF\u03BC\u03AD\u03B1\u03C2 and \u03BB\u03BF\u03B3\u03B9\u03BA\u03AE \u03C3\u03C4\u03AC\u03B8\u03BC\u03B7, never the old words', () => {
    const old = /\u03B5\u03BC\u03C0\u03AD\u03B4\u03B7\u03C3|\u03BA\u03AD\u03C1\u03C3\u03BF\u03C1|\u03BB\u03BF\u03B3\u03B9\u03BA\u03AE \u03C4\u03B9\u03BC\u03AE|\u03B5\u03C0\u03AF\u03C0\u03B5\u03B4|\u03B5\u03C0\u03B9\u03C0\u03AD\u03B4/i;
    for (const { key, texts } of GREEK) for (const text of texts) expect(text, key).not.toMatch(old);
    setLang('el');
    expect(render({ key: 'sym.Z', params: { symbol: 'Z' } } as never)).toContain('\u03C5\u03C8\u03B7\u03BB\u03AE \u03C3\u03CD\u03BD\u03B8\u03B5\u03C4\u03B7 \u03B1\u03BD\u03C4\u03AF\u03C3\u03C4\u03B1\u03C3\u03B7');
    expect(render({ key: 'io.keypadNote' } as never)).toContain('\u03B4\u03C1\u03BF\u03BC\u03AD\u03B1');
  });

  it('contain no English words, only allowed terms and names', () => {
    const stray: string[] = [];
    for (const { key, texts } of GREEK)
      for (const text of texts)
        for (const w of text.match(/[0-9A-Za-z][0-9A-Za-z’'/-]*/g) ?? [])
          if (/[A-Za-z]/.test(w) && !ALLOWED.has(w) && !(CHIP_BUTTON_KEYS.has(key) && CHIP_BUTTON_WORDS.has(w)) && !isName(w.replace(/[-/’']+$/, ''))) stray.push(`${key}: ${w}`);
    expect(stray).toEqual([]);
  });
});

describe('punctuation, in both languages', () => {
  it('never two bracket groups side by side, or one inside another', () => {
    for (const { key, texts } of [...GREEK, ...ENGLISH])
      for (const text of texts) {
        expect(text, key).not.toMatch(/\)\s*\(/);
        expect(text, key).not.toMatch(/\([^()]*\([^()]*\)[^()]*\)/);
      }
  });

  it('a sentence never starts with a lower-case letter', () => {
    for (const { key, texts } of [...GREEK, ...ENGLISH])
      for (const text of texts) expect(text, key).not.toMatch(/[^.]\.\s+[a-z\u03AC-\u03CE]/);
  });
});

describe('the corrected entries', () => {
  const both = (key: string, params: object) => (['en', 'el'] as const).map((lang) => render({ key, params } as never, lang));
  const U1 = { type: 'ic7408', n: 1, chip: true };
  const LED1 = { type: 'led', n: 1, chip: false };

  it('the logic word of a hole, in Greek too', () => {
    expect(both('hole.notConnected', { logic: 'undefined' })[0]).toBe('It is not connected to the supply (logic undefined).');
    expect(render({ key: 'hole.notConnected', params: { logic: render({ key: 'logic.X' } as never, 'el') } } as never, 'el')).toBe(
      '\u0394\u03B5\u03BD \u03C3\u03C5\u03BD\u03B4\u03AD\u03B5\u03C4\u03B1\u03B9 \u03BC\u03B5 \u03C4\u03B7\u03BD \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 (\u03BB\u03BF\u03B3\u03B9\u03BA\u03AE \u03C3\u03C4\u03AC\u03B8\u03BC\u03B7: \u03B1\u03C0\u03C1\u03BF\u03C3\u03B4\u03B9\u03CC\u03C1\u03B9\u03C3\u03C4\u03B7).',
    );
  });

  it('a moved part lists its pins after a capital letter', () => {
    const [, gr] = both('ed.moved', { ref: LED1, type: 'led', changes: [{ pin: 'anode', from: 'M3.D12', to: 'M3.D14' }, { pin: 'cathode', from: 'R3.-15', to: 'R3.-17' }] });
    expect(gr).toContain('. \u039C\u03B1\u03BA\u03C1\u03CD \u03C0\u03CC\u03B4\u03B9 (+): M3.D12 → M3.D14· \u03BA\u03BF\u03BD\u03C4\u03CC \u03C0\u03CC\u03B4\u03B9 (−): R3.-15 → R3.-17. ');
  });

  it('the part a hole holds, and the first pin to place, without double brackets', () => {
    expect(both('hole.partPin', { type: 'ic7408', pin: '3', ref: U1 })[1]).toBe('\u0395\u03B4\u03CE \u03B2\u03C1\u03AF\u03C3\u03BA\u03B5\u03C4\u03B1\u03B9: U1, \u03B1\u03BA\u03C1\u03BF\u03B4\u03AD\u03BA\u03C4\u03B7\u03C2 3 (\u03AD\u03BE\u03BF\u03B4\u03BF\u03C2 \u03C0\u03CD\u03BB\u03B7\u03C2 1).');
    expect(both('hole.partPin', { type: 'led', pin: 'anode', ref: LED1 })[1]).toBe('\u0395\u03B4\u03CE \u03B2\u03C1\u03AF\u03C3\u03BA\u03B5\u03C4\u03B1\u03B9: LED 1, \u03BC\u03B1\u03BA\u03C1\u03CD \u03C0\u03CC\u03B4\u03B9 (+).');
    const [enFirst, grFirst] = both('ed.partFirst', { type: 'led', pin: 'anode' });
    expect(grFirst).toBe('\u039A\u03AC\u03BD\u03B5 \u03BA\u03BB\u03B9\u03BA \u03C3\u03B5 \u03BC\u03B9\u03B1 \u03C4\u03C1\u03CD\u03C0\u03B1 \u03B3\u03B9\u03B1: LED, \u03BC\u03B1\u03BA\u03C1\u03CD \u03C0\u03CC\u03B4\u03B9 (+). \u03A0\u03AC\u03C4\u03B1 Escape \u03B3\u03B9\u03B1 \u03B1\u03BA\u03CD\u03C1\u03C9\u03C3\u03B7.');
    expect(enFirst).toBe('LED: click a hole for its long leg (+). Press Escape to cancel.');
  });

  it('English keeps part names as they are', () => {
    expect(both('ed.partFirst', { type: 'wire', pin: 'end1' })[0]).toMatch(/^Wire: click a hole for its /);
    expect(both('ed.partFirst', { type: 'resistor', pin: 'lead1' })[0]).toMatch(/^Resistor 220 \u03A9: /);
  });

  it('an output that belongs to an input says so', () => {
    const [enOut, grOut] = both('role.output', { name: '1Q', of: '1D' });
    expect(enOut).toBe('output 1Q (for input 1D)');
    expect(grOut).toBe('\u03AD\u03BE\u03BF\u03B4\u03BF\u03C2 1Q (\u03B3\u03B9\u03B1 \u03C4\u03B7\u03BD \u03B5\u03AF\u03C3\u03BF\u03B4\u03BF 1D)');
  });
});
