/** Folding panels: which start open, and how the choice is remembered (versioned key, never throws). */
import { afterEach, describe, expect, it } from 'vitest';
import { render, setLang } from '../src/i18n';
import { DEFAULT_PANELS, loadPanels, PANEL_IDS, PANELS_KEY, savePanels } from '../src/ui/panels';

afterEach(() => setLang('en'));

const memoryStore = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
};
const refusing = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('the panels', () => {
  it('Warnings and Connections start open; the others, and Advanced, start closed', () => {
    expect(DEFAULT_PANELS).toEqual({ warnings: true, connections: true, inspector: false, saves: false, parts: false, advanced: false });
    expect(Object.keys(DEFAULT_PANELS).sort()).toEqual([...PANEL_IDS].sort());
  });

  it('remembers each panel under a versioned key', () => {
    expect(PANELS_KEY).toMatch(/\.v\d+$/);
    const store = memoryStore();
    expect(loadPanels(store)).toEqual(DEFAULT_PANELS);
    const changed = { ...DEFAULT_PANELS, warnings: false, parts: true };
    expect(savePanels(store, changed)).toBe(true);
    expect(JSON.parse(store.data.get(PANELS_KEY) as string)).toEqual(changed);
    expect(loadPanels(store)).toEqual(changed);
  });

  it('damaged or partial data falls back panel by panel; blocked storage never throws', () => {
    const store = memoryStore();
    store.setItem(PANELS_KEY, '{not json');
    expect(loadPanels(store)).toEqual(DEFAULT_PANELS);
    store.setItem(PANELS_KEY, JSON.stringify({ saves: true, warnings: 'yes', unknown: true }));
    expect(loadPanels(store)).toEqual({ ...DEFAULT_PANELS, saves: true });
    store.setItem(PANELS_KEY, '[true]');
    expect(loadPanels(store)).toEqual(DEFAULT_PANELS);
    expect(loadPanels(refusing)).toEqual(DEFAULT_PANELS);
    expect(loadPanels(null)).toEqual(DEFAULT_PANELS);
    expect(savePanels(refusing, DEFAULT_PANELS)).toBe(false);
    expect(savePanels(null, DEFAULT_PANELS)).toBe(false);
  });
});

describe('the warning count on the Warnings title', () => {
  it('in both languages', () => {
    const count = (n: number, lang: 'en' | 'el') => render({ key: 'warnings.count', params: { n } }, lang);
    expect([0, 1, 3].map((n) => count(n, 'en'))).toEqual(['no warnings', '1 warning', '3 warnings']);
    expect(count(1, 'el')).toBe('1 \u03C0\u03C1\u03BF\u03B5\u03B9\u03B4\u03BF\u03C0\u03BF\u03AF\u03B7\u03C3\u03B7');
    expect(count(3, 'el')).toBe('3 \u03C0\u03C1\u03BF\u03B5\u03B9\u03B4\u03BF\u03C0\u03BF\u03B9\u03AE\u03C3\u03B5\u03B9\u03C2');
  });
});
