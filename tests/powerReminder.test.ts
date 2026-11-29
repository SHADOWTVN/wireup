/** The real-bench reminder: with the first change after each power-on only, and its words in both languages. */
import { afterEach, describe, expect, it } from 'vitest';
import { render, setLang, t } from '../src/i18n';
import { powerReminder } from '../src/ui/powerReminder';

afterEach(() => setLang('en'));

/** Which of a run of changes get the reminder, with the power switched as given before each one. */
const run = (steps: ('change' | 'on' | 'off')[]) => {
  const r = powerReminder();
  const shown: boolean[] = [];
  for (const s of steps) {
    if (s === 'change') shown.push(r.due());
    else r.power(s === 'on');
  }
  return shown;
};

describe('when the reminder appears', () => {
  it('never with the power off', () => {
    expect(run(['change', 'change'])).toEqual([false, false]);
    expect(run(['on', 'off', 'change'])).toEqual([false]);
  });

  it('with the first change after power-on, not with later changes (undo and redo are changes too)', () => {
    expect(run(['on', 'change', 'change', 'change'])).toEqual([true, false, false]);
  });

  it('once more after the power is switched off and on again', () => {
    expect(run(['on', 'change', 'change', 'off', 'change', 'on', 'change', 'change'])).toEqual([true, false, false, true, false]);
  });

  it('off and on with no change in between still makes it due again', () => {
    expect(run(['on', 'change', 'off', 'on', 'change'])).toEqual([true, true]);
  });

  it('telling it the same position again changes nothing', () => {
    expect(run(['on', 'change', 'on', 'change'])).toEqual([true, false]);
    expect(run(['on', 'on', 'change'])).toEqual([true]);
  });
});

describe('its words', () => {
  it('say the simulator allows it, and a real bench needs the power off first', () => {
    expect(t('ed.powerTip')).toBe('Allowed in the simulator; on a real bench, power off first.');
    expect(render({ key: 'ed.powerTip' }, 'el')).toBe('\u0395\u03C0\u03B9\u03C4\u03C1\u03AD\u03C0\u03B5\u03C4\u03B1\u03B9 \u03C3\u03C4\u03BF\u03BD \u03C0\u03C1\u03BF\u03C3\u03BF\u03BC\u03BF\u03B9\u03C9\u03C4\u03AE\u00B7 \u03C3\u03B5 \u03C0\u03C1\u03B1\u03B3\u03BC\u03B1\u03C4\u03B9\u03BA\u03CC \u03C0\u03AC\u03B3\u03BA\u03BF, \u03BA\u03BB\u03B5\u03AF\u03C3\u03B5 \u03C0\u03C1\u03CE\u03C4\u03B1 \u03C4\u03B7\u03BD \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1.');
  });

  it('the guide makes the same difference', () => {
    expect(t('guide.power.1')).toContain('In WireUp you can keep building with the power on; on a real bench, switch it off first.');
    setLang('el');
    expect(t('guide.power.1')).toContain('\u03A3\u03C4\u03BF WireUp \u03BC\u03C0\u03BF\u03C1\u03B5\u03AF\u03C2 \u03BD\u03B1 \u03C3\u03C5\u03BD\u03B5\u03C7\u03AF\u03C3\u03B5\u03B9\u03C2 \u03BD\u03B1 \u03C6\u03C4\u03B9\u03AC\u03C7\u03BD\u03B5\u03B9\u03C2 \u03BC\u03B5 \u03C4\u03B7\u03BD \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 \u03B1\u03BD\u03BF\u03B9\u03C7\u03C4\u03AE\u00B7 \u03C3\u03B5 \u03C0\u03C1\u03B1\u03B3\u03BC\u03B1\u03C4\u03B9\u03BA\u03CC \u03C0\u03AC\u03B3\u03BA\u03BF, \u03BA\u03BB\u03B5\u03AF\u03C3\u03B5 \u03C4\u03B7\u03BD \u03C0\u03C1\u03CE\u03C4\u03B1.');
  });

  it('no old wording is left', () => {
    for (const lang of ['en', 'el'] as const) {
      setLang(lang);
      expect(t('ed.powerTip')).not.toMatch(/before changing a circuit|\u03C0\u03C1\u03B9\u03BD \u03B1\u03BB\u03BB\u03AC\u03BE\u03B5\u03B9\u03C2/);
      expect(t('guide.power.1')).not.toMatch(/^You can keep building/);
    }
  });
});
