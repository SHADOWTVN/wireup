/** The guide: opened by itself on the first visit only, its steps in both languages, its keys, and the breadboard facts it states. */
import { afterEach, describe, expect, it } from 'vitest';
import { createBreadboard, DEFAULT_CONFIG } from '../src/board/breadboard';
import { render, setLang, t } from '../src/i18n';
import { el } from '../src/i18n/el';
import { en } from '../src/i18n/en';
import { GUIDE_KEY, GUIDE_STEPS, guideKeyAction, guideSeen, markGuideSeen } from '../src/ui/guide';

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

describe('when the guide opens by itself', () => {
  it('on the first visit, and never again once closed', () => {
    const store = memoryStore();
    expect(guideSeen(store)).toBe(false);
    expect(markGuideSeen(store)).toBe(true);
    expect(store.data.get(GUIDE_KEY)).toBe('seen');
    expect(guideSeen(store)).toBe(true);
  });

  it('without storage it counts as not seen, and remembering fails quietly', () => {
    expect(guideSeen(null)).toBe(false);
    expect(guideSeen(refusing)).toBe(false);
    expect(markGuideSeen(null)).toBe(false);
    expect(markGuideSeen(refusing)).toBe(false);
  });
});

describe('its keys', () => {
  it('arrows move between steps, never past either end; Escape closes; other keys are left alone', () => {
    const last = GUIDE_STEPS.length - 1;
    expect(guideKeyAction('ArrowRight', 0)).toBe('next');
    expect(guideKeyAction('ArrowRight', last)).toBeNull();
    expect(guideKeyAction('ArrowLeft', 1)).toBe('back');
    expect(guideKeyAction('ArrowLeft', 0)).toBeNull();
    expect(guideKeyAction('Escape', 2)).toBe('close');
    expect(guideKeyAction('Enter', 0)).toBeNull();
    expect(guideKeyAction('z', 0)).toBeNull();
  });
});

describe('its steps, in both languages', () => {
  it('four steps, each with a title and paragraphs, different in English and Greek', () => {
    expect([...GUIDE_STEPS]).toEqual(['start', 'breadboard', 'power', 'more']);
    for (const step of GUIDE_STEPS) {
      const keys = Object.keys(en).filter((k) => k.startsWith(`guide.${step}.`));
      expect(keys, step).toContain(`guide.${step}.title`);
      expect(keys.length, step).toBeGreaterThanOrEqual(3);
      for (const k of keys) expect(Object.keys(el), k).toContain(k);
    }
    expect(t('guide.start.title')).toBe('Place parts');
    setLang('el');
    expect(t('guide.start.title')).toBe('\u03A4\u03BF\u03C0\u03BF\u03B8\u03AD\u03C4\u03B7\u03C3\u03B7 \u03B5\u03BE\u03B1\u03C1\u03C4\u03B7\u03BC\u03AC\u03C4\u03C9\u03BD');
    expect(t('help.open')).toBe('\u0392\u03BF\u03AE\u03B8\u03B5\u03B9\u03B1: \u03C0\u03CE\u03C2 \u03B4\u03BF\u03C5\u03BB\u03B5\u03CD\u03B5\u03B9 \u03C4\u03BF WireUp');
  });

  it('the step counter', () => {
    expect(t('guide.step', { n: 2, total: 4 })).toBe('step 2 of 4');
    expect(render({ key: 'guide.step', params: { n: 2, total: 4 } }, 'el')).toBe('\u03B2\u03AE\u03BC\u03B1 2 \u03B1\u03C0\u03CC 4');
  });
});

describe('the breadboard explanation states what the simulated board does', () => {
  const board = createBreadboard();
  const node = (h: string) => board.nodeOfHole(h);

  it('the numbers come from the board itself', () => {
    expect(t('guide.breadboard.1', { modules: DEFAULT_CONFIG.modules, columns: DEFAULT_CONFIG.columns })).toMatch(/^The breadboard has 4 modules of 64 columns\./);
    expect(t('guide.breadboard.2', { split: DEFAULT_CONFIG.splitAfterColumn })).toContain('split after column 32');
  });

  it('in a column, A to E are one group and F to J another; the channel keeps them apart', () => {
    expect(new Set(['A', 'B', 'C', 'D', 'E'].map((r) => node(`M2.${r}3`))).size).toBe(1);
    expect(new Set(['F', 'G', 'H', 'I', 'J'].map((r) => node(`M2.${r}6`))).size).toBe(1);
    expect(node('M2.A3')).not.toBe(node('M2.F3'));
    expect(node('M2.A3')).not.toBe(node('M2.A4'));
  });

  it('a rail line is one group on each side of the split, and a bridge wire joins the halves', () => {
    expect(node('R2.+10')).toBe(node('R2.+28'));
    expect(node('R2.+10')).not.toBe(node('R2.+40'));
    const bridge = board.fixedConnections.find((c) => c.kind === 'bridge' && c.a === node('R2.+10') && c.b === node('R2.+40'));
    expect(bridge).toBeDefined();
  });

  it('the hole names it gives as examples exist', () => {
    for (const h of ['M2.C35', 'R2.+10']) expect(board.getHole(h), h).toBeDefined();
  });
});
