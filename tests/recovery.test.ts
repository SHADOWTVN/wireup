/** The recovery screen after an error: its texts in both languages, the saved language, and "Start with an empty board". */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { el } from '../src/i18n/el';
import { en } from '../src/i18n/en';
import { AUTOSAVE_KEY, UNRESTORABLE_KEY } from '../src/storage/store';
import { ErrorBoundary, errorMessage, RecoveryScreen, recoveryTexts, savedLang, startEmptyBoard } from '../src/ui/Recovery';

/** A store in memory, counting writes and removals. */
function memoryStore(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  const log: string[] = [];
  return {
    data,
    log,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      log.push(`set ${k}`);
      data.set(k, v);
    },
    removeItem: (k: string) => {
      log.push(`remove ${k}`);
      data.delete(k);
    },
  };
}
const blocked = {
  getItem: (): string | null => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};
const html = (props: Parameters<typeof RecoveryScreen>[0]) => renderToString(createElement(RecoveryScreen, props)).replace(/<!-- -->/g, '');

const EL_TITLE = '\u039A\u03AC\u03C4\u03B9 \u03C0\u03AE\u03B3\u03B5 \u03C3\u03C4\u03C1\u03B1\u03B2\u03AC';
const EL_RELOAD = '\u0395\u03C0\u03B1\u03BD\u03B1\u03C6\u03CC\u03C1\u03C4\u03C9\u03C3\u03B7';

describe('the screen', () => {
  it('in English: heading, one sentence, two buttons, collapsed details with the message only', () => {
    const page = html({ error: new Error('frame failed'), store: memoryStore({ 'wireup.lang': 'en' }), reload: () => {} });
    expect(page).toContain('lang="en"');
    expect(page).toMatch(/<h1[^>]*tabindex="-1"[^>]*>Something went wrong<\/h1>/);
    expect(page).toContain('<p>WireUp stopped because of an error. Your board was kept.</p>');
    expect(page).toContain('>Start with an empty board</button>');
    expect(page).toContain('>Reload</button>');
    expect(page).toMatch(/<details class="recovery-details"><summary>Technical details<\/summary><pre>frame failed<\/pre><\/details>/);
    expect(page).not.toContain(' open');
    expect(page).not.toMatch(/at .*\(|\.tsx?:\d+/); // the message only, no stack
  });

  it('in Greek, from the saved language', () => {
    const page = html({ error: new Error('x'), store: memoryStore({ 'wireup.lang': 'el' }), reload: () => {} });
    expect(page).toContain('lang="el"');
    expect(page).toContain(`>${EL_TITLE}</h1>`);
    expect(page).toContain(`>${EL_RELOAD}</button>`);
    expect(page).toContain(`<p>${el['recover.body']}</p>`);
  });

  it('in English when storage is blocked, missing or holds something else', () => {
    for (const store of [blocked, null, memoryStore({ 'wireup.lang': 'fr' }), memoryStore()]) {
      expect(html({ error: 'plain text', store, reload: () => {} })).toContain('>Something went wrong</h1>');
    }
  });

  it('never throws, whatever was thrown', () => {
    const odd = {
      toString() {
        throw new Error('no text');
      },
    };
    for (const error of [new Error(''), null, undefined, 42, odd]) {
      expect(() => html({ error, store: blocked, reload: () => {} })).not.toThrow();
    }
    expect(errorMessage(new Error(''))).toBe('Error');
    expect(errorMessage(odd)).toBe('?');
  });

  it('the texts come from the dictionaries, every one in both languages', () => {
    for (const [lang, dict] of [['en', en], ['el', el]] as const) {
      const texts = recoveryTexts(lang);
      expect(Object.keys(texts)).toHaveLength(5);
      for (const [key, text] of Object.entries(texts)) expect(text, `${lang} ${key}`).toBe(dict[key as keyof typeof en]);
      expect(Object.values(texts).every((s) => s.length > 0)).toBe(true);
    }
    expect(recoveryTexts('el')['recover.title']).not.toBe(recoveryTexts('en')['recover.title']);
  });

  it('the saved language: el or en, English otherwise', () => {
    expect(savedLang(memoryStore({ 'wireup.lang': 'el' }))).toBe('el');
    expect(savedLang(memoryStore({ 'wireup.lang': 'en' }))).toBe('en');
    expect(savedLang(blocked)).toBe('en');
    expect(savedLang(null)).toBe('en');
  });

  it('the boundary switches to the screen on an error', () => {
    expect(ErrorBoundary.getDerivedStateFromError(new Error('render failed'))).toEqual({ failed: true, error: new Error('render failed') });
  });
});

describe('"Start with an empty board"', () => {
  it('moves the autosave aside, touches nothing else, and reloads', () => {
    const store = memoryStore({ [AUTOSAVE_KEY]: '{"board":1}', 'wireup.lang': 'el', 'wireup.saves.v1': '{}', 'wireup.guide': 'seen' });
    let reloads = 0;
    startEmptyBoard(store, () => reloads++);
    expect(reloads).toBe(1);
    expect(store.data.get(UNRESTORABLE_KEY)).toBe('{"board":1}');
    expect(store.data.has(AUTOSAVE_KEY)).toBe(false);
    expect(store.log).toEqual([`set ${UNRESTORABLE_KEY}`, `remove ${AUTOSAVE_KEY}`]);
    expect(Object.fromEntries([...store.data].filter(([k]) => k !== UNRESTORABLE_KEY))).toEqual({ 'wireup.lang': 'el', 'wireup.saves.v1': '{}', 'wireup.guide': 'seen' });
  });

  it('with no autosave, changes nothing and reloads', () => {
    const store = memoryStore({ 'wireup.lang': 'en' });
    let reloads = 0;
    startEmptyBoard(store, () => reloads++);
    expect([reloads, store.log]).toEqual([1, []]);
  });

  it('with storage blocked or missing, it still reloads', () => {
    for (const store of [blocked, null]) {
      let reloads = 0;
      expect(() => startEmptyBoard(store, () => reloads++)).not.toThrow();
      expect(reloads).toBe(1);
    }
  });
});
