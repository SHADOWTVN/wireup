/** Info cards work in every mode: Select or any part tool, as long as no placement is in progress. */
import { afterEach, describe, expect, it } from 'vitest';
import { catalog, type ComponentType } from '../src/components/catalog';
import { setLang, t } from '../src/i18n';
import { cardKeyAction, doubleClickAction, hasCard, partClickAction, typeHasCard } from '../src/ui/chipCardContent';
import { hintOffered } from '../src/ui/hoverHint';
import { freshCircuit } from './helpers';

afterEach(() => setLang('en'));

const types = Object.keys(catalog) as ComponentType[];
const withCard = types.filter((x) => typeHasCard(x));
const TOOLS = ['select', 'wire', 'led', 'resistor', 'ic7408', 'relay'] as const;

describe('which parts have a card', () => {
  it('is every part but the wire', () => {
    expect(types.filter((x) => !typeHasCard(x))).toEqual(['wire']);
    for (const must of ['ic62256', 'relay', 'led', 'microswitch', 'resistor', 'ic7408'] as const) expect(withCard).toContain(must);
  });
});

describe.each(withCard)('%s', (type) => {
  for (const tool of TOOLS) {
    const placing = tool !== 'select';
    it(`opens its card on a double-click, shows the hint and ignores the click, with ${tool} active`, () => {
      expect(doubleClickAction({ onCorner: false, partType: type, midPlacement: false })).toBe('open-card');
      expect(hintOffered({ kind: 'part', type }, { midPlacement: false, dragging: false, cardOpen: false })).toBe(true);
      // Select selects it; a part tool leaves the click alone, so nothing is placed or started.
      expect(partClickAction({ placing, midPlacement: false, partType: type })).toBe(placing ? 'ignore' : 'select-part');
    });
  }

  it('opens its card on Enter when selected, whatever the tool', () => {
    const c = freshCircuit();
    expect(hasCard({ id: 'x', type, pins: {}, props: {} } as never)).toBe(true);
    expect(cardKeyAction({ key: 'Enter', cardOpen: false, selectedIsChip: true, midPlacement: false, focus: 'other' })).toBe('open');
    expect(c.getParts()).toEqual([]);
  });

  it('does nothing with a placement or a move in progress', () => {
    expect(doubleClickAction({ onCorner: false, partType: type, midPlacement: true })).toBeNull();
    expect(hintOffered({ kind: 'part', type }, { midPlacement: true, dragging: false, cardOpen: false })).toBe(false);
    expect(partClickAction({ placing: true, midPlacement: true, partType: type })).toBe('hole');
    expect(cardKeyAction({ key: 'Enter', cardOpen: false, selectedIsChip: true, midPlacement: true, focus: 'other' })).toBeNull();
  });
});

describe('the wire', () => {
  it('has no card and no hint; a click on it reaches the hole beneath when a tool is active', () => {
    expect(doubleClickAction({ onCorner: false, partType: 'wire', midPlacement: false })).toBeNull();
    expect(hintOffered({ kind: 'part', type: 'wire' }, { midPlacement: false, dragging: false, cardOpen: false })).toBe(false);
    expect(partClickAction({ placing: true, midPlacement: false, partType: 'wire' })).toBe('hole');
    expect(partClickAction({ placing: false, midPlacement: false, partType: 'wire' })).toBe('select-part');
    expect(doubleClickAction({ onCorner: true, partType: 'wire', midPlacement: false })).toBe('remove-corner');
  });
  it('a click on bare board is a hole click', () => {
    expect(partClickAction({ placing: true, midPlacement: false, partType: null })).toBe('hole');
  });
});

describe('the line that says where to look', () => {
  it('is shown in both languages and says nothing about what to build', () => {
    expect(t('tray.cardNote')).toBe('Double-click a part on the board for its info card.');
    setLang('el');
    expect(t('tray.cardNote')).toBe('\u0394\u03b9\u03c0\u03bb\u03cc \u03ba\u03bb\u03b9\u03ba \u03c3\u03b5 \u03ad\u03bd\u03b1 \u03b5\u03be\u03ac\u03c1\u03c4\u03b7\u03bc\u03b1 \u03c3\u03c4\u03bf breadboard \u03b3\u03b9\u03b1 \u03c4\u03b7\u03bd \u03ba\u03ac\u03c1\u03c4\u03b1 \u03c0\u03bb\u03b7\u03c1\u03bf\u03c6\u03bf\u03c1\u03b9\u03ce\u03bd \u03c4\u03bf\u03c5.');
    for (const lang of ['en', 'el'] as const) {
      setLang(lang);
      expect(t('tray.cardNote')).not.toMatch(/connect|\u03c3\u03cd\u03bd\u03b4\u03b5/i);
    }
  });
});
