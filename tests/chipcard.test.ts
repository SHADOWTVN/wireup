/** The chip card: its data for every chip, how it opens and closes, its language, and live pin levels. */
import { afterEach, describe, expect, it } from 'vitest';
import { catalog, getType, type ChipInfo, type ComponentType } from '../src/components/catalog';
import { setLang, type Lang } from '../src/i18n';
import { el } from '../src/i18n/el';
import { en } from '../src/i18n/en';
import { simulateBench } from '../src/sim/bench';
import { cardKeyAction, chipCard, doubleClickAction, hasCard } from '../src/ui/chipCardContent';
import { freshCircuit, poweredChip, tie } from './helpers';

afterEach(() => setLang('en'));

const CHIPS = (Object.keys(catalog) as ComponentType[]).filter((t) => getType(t).chip);
const info = (t: ComponentType) => getType(t).chip as ChipInfo;
/** Where a chip is clicked to place it: its upper-left pin. */
const anchor = (t: ComponentType) => (getType(t).footprint.kind === 'dip' && (getType(t).footprint as { wide?: boolean }).wide ? 'M3.D20' : 'M3.E20');

describe('card data in the chip definitions', () => {
  it('covers all eleven chips', () => {
    expect(CHIPS.sort()).toEqual(['ic4511', 'ic62256', 'ic7402', 'ic7404', 'ic7408', 'ic7432', 'ic7486', 'ic74257', 'ic74283', 'ic74573', 'ic74574'].sort());
  });

  it.each(CHIPS)('%s: every pin has a name and a role, and the datasheet is named', (t) => {
    const def = getType(t);
    for (const pin of def.pins) {
      expect(info(t).pinNames[pin], `${t} pin ${pin} name`).toBeTruthy();
      expect(def.pinRoles[pin], `${t} pin ${pin} role`).toBeDefined();
    }
    expect(Object.keys(info(t).pinNames).sort()).toEqual([...def.pins].sort());
    const ds = info(t).datasheet;
    expect(ds.maker && ds.part && ds.doc).toBeTruthy();
    expect(ds.revised).toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
    expect(en).toHaveProperty(`card.name.${t}`);
    expect(en).toHaveProperty(`card.does.${t}`);
  });

  it.each(CHIPS)('%s: the power pins are named as power and ground', (t) => {
    const { vcc, gnd } = info(t).power;
    expect(info(t).pinNames[vcc]).toBe('VCC');
    expect(['GND', 'VSS']).toContain(info(t).pinNames[gnd]);
    expect(getType(t).pinRoles[vcc]).toEqual({ role: 'power' });
    expect(getType(t).pinRoles[gnd]).toEqual({ role: 'ground' });
  });

  it('every gate list matches the pin definitions (gate n: nA, nB -> nY)', () => {
    for (const t of CHIPS.filter((c) => info(c).gates)) {
      for (const g of info(t).gates ?? []) {
        const names = g.inputs.map((p) => info(t).pinNames[p]);
        expect(names, `${t} gate ${g.number} inputs`).toEqual(g.op === 'not' ? [`${g.number}A`] : [`${g.number}A`, `${g.number}B`]);
        expect(info(t).pinNames[g.output], `${t} gate ${g.number} output`).toBe(`${g.number}Y`);
        for (const p of g.inputs) expect(getType(t).pinRoles[p]?.role).toMatch(/-in$/);
        expect(getType(t).pinRoles[g.output]?.role).toMatch(/-out$/);
      }
    }
  });

  it('has a function table only where the datasheet has a short one', () => {
    const withTable = CHIPS.filter((t) => info(t).functionTable).sort();
    expect(withTable).toEqual(['ic62256', 'ic7402', 'ic7404', 'ic7408', 'ic7432', 'ic7486', 'ic74257', 'ic74573', 'ic74574'].sort());
    for (const t of withTable) {
      const ft = info(t).functionTable!;
      for (const r of ft.rows) {
        expect(r.in.length, t).toBe(ft.inputs.length);
        expect(r.out.length, t).toBe(ft.outputs.length);
      }
    }
  });

  it('no chip is still waiting for a datasheet check', () => {
    expect(CHIPS.filter((t) => info(t).pending)).toEqual([]);
  });
});

describe('the card content', () => {
  const cardFor = (t: ComponentType, powerOn = false) => {
    const b = poweredChip(t, anchor(t));
    return { ...b, card: chipCard(b.chip, b.c, simulateBench(b.c, { powerOn })) };
  };

  it('has the title, description, pinout, gate list, table and source', () => {
    const { card } = cardFor('ic7408');
    expect(card.title).toBe('U1 · 74HC08 (4 AND gates)');
    expect(card.does).toBe(en['card.does.ic7408']);
    expect(card.pins).toHaveLength(14);
    expect(card.pins.find((p) => p.pin === '14')).toMatchObject({ name: 'VCC', kind: 'power', side: 'top', slot: 0 });
    expect(card.pins.find((p) => p.pin === '1')).toMatchObject({ name: '1A', kind: 'input', side: 'bottom', slot: 0 });
    expect(card.pins.find((p) => p.pin === '3')).toMatchObject({ name: '1Y', kind: 'output' });
    expect(card.gates).toEqual(['Gate 1: inputs 1, 2 → output 3', 'Gate 2: inputs 4, 5 → output 6', 'Gate 3: inputs 9, 10 → output 8', 'Gate 4: inputs 12, 13 → output 11']);
    expect(card.table?.inputs).toEqual(['A', 'B']);
    expect(card.table?.rows.map((r) => r.cells.join(''))).toEqual(['HHH', 'LXL', 'XLL']);
    expect(card.source).toBe('Source: Texas Instruments SN74HC08 datasheet, SCLS081J (revised February 2025).');
    expect(card.pending).toBeNull();
  });

  it('shows no table for the 74HC4511 and the 74HC283, and the SRAM table with its modes', () => {
    expect(cardFor('ic4511').card.table).toBeNull();
    expect(cardFor('ic74283').card.table).toBeNull();
    const sram = cardFor('ic62256').card;
    expect(sram.table?.rows.map((r) => r.mode)).toEqual(['Standby', 'Output disable', 'Read', 'Write']);
    expect(sram.source).toBe('Source: Alliance Memory AS6C62256 datasheet, v1.2 (revised 23 March 2016).');
    expect(sram.pins.find((p) => p.pin === '11')).toMatchObject({ name: 'DQ0', kind: 'inout' });
  });

  it('shows the pending note for a chip marked pending, and not for checked chips', () => {
    for (const t of CHIPS) expect(cardFor(t).card.pending, t).toBeNull();
    const chip = info('ic74283');
    chip.pending = true;
    try {
      expect(cardFor('ic74283').card.pending).toBe('Pin numbers not yet checked against a datasheet');
      setLang('el');
      expect(cardFor('ic74283').card.pending).toBe(el['card.pending']);
    } finally {
      delete chip.pending;
    }
  });

  it('says the power is off, then shows each pin level once it is on', () => {
    const off = cardFor('ic7404');
    expect(off.card.powered).toBe(false);
    expect(off.card.pins.every((p) => p.level === null)).toBe(true);
    const b = poweredChip('ic7404', 'M3.E20');
    tie(b.c, b.hole(1), 0);
    tie(b.c, b.hole(3), 1);
    const on = chipCard(b.chip, b.c, simulateBench(b.c, { powerOn: true }));
    const level = (pin: string) => on.pins.find((p) => p.pin === pin)?.level;
    expect(on.powered).toBe(true);
    expect([level('1'), level('2'), level('3'), level('4'), level('14'), level('7')]).toEqual(['0', '1', '1', '0', '1', '0']);
    expect(level('5')).toBe('undefined'); // an unconnected input
    // The drawing shows one character per pin, so long words never overlap there.
    expect(on.pins.find((p) => p.pin === '5')?.levelMark).toBe('?');
    expect(on.pins.find((p) => p.pin === '2')?.levelMark).toBe('1');
    expect(off.card.pins.every((p) => p.levelMark === null)).toBe(true);
  });

  it('changes language with the switch; pin names stay the same', () => {
    const english = cardFor('ic74257').card;
    setLang('el');
    const greek = cardFor('ic74257').card;
    expect(greek.title).not.toBe(english.title);
    expect(greek.does).toBe(el['card.does.ic74257']);
    expect(greek.source).not.toBe(english.source);
    expect(greek.table?.scopeText).not.toBe(english.table?.scopeText);
    expect(greek.pins.map((p) => p.name)).toEqual(english.pins.map((p) => p.name));
    expect(greek.pins.map((p) => p.kindText)).not.toEqual(english.pins.map((p) => p.kindText));
  });

  it('describes the chip only: no text tells you what to build or connect', () => {
    for (const lang of ['en', 'el'] as Lang[]) {
      setLang(lang);
      for (const t of CHIPS) {
        const card = cardFor(t).card;
        const text = [card.does, ...card.gates, ...(card.table?.key ?? []), card.source].join(' ');
        expect(text, `${lang} ${t}`).not.toMatch(/\b(connect|wire|build)|(\u03C3\u03CD\u03BD\u03B4\u03B5\u03C3|\u03C3\u03C5\u03BD\u03B4\u03AD\u03C3|\u03BA\u03B1\u03BB\u03CE\u03B4\u03B9|\u03C6\u03C4\u03B9\u03AC\u03BE)/i);
      }
    }
  });
});

describe('opening and closing', () => {
  // With a part tool chosen but no click pending, the double-click still opens the card: only a first click or a move
  // under way (midPlacement) turns it off. The active tool is not an input.
  it('opens on a double-click on a chip, but not while a placement or move is under way and not on a wire', () => {
    expect(doubleClickAction({ onCorner: false, partType: 'ic7408', midPlacement: false })).toBe('open-card');
    expect(doubleClickAction({ onCorner: false, partType: 'ic7408', midPlacement: true })).toBeNull();
    expect(doubleClickAction({ onCorner: false, partType: 'wire', midPlacement: false })).toBeNull();
    expect(doubleClickAction({ onCorner: false, partType: null, midPlacement: false })).toBeNull();
  });

  it('keeps the old double-click on a wire corner (remove the corner)', () => {
    expect(doubleClickAction({ onCorner: true, partType: 'wire', midPlacement: false })).toBe('remove-corner');
  });

  it('opens with Enter on the selected chip, closes with Escape, and keeps keys from the board while open', () => {
    expect(cardKeyAction({ key: 'Enter', cardOpen: false, selectedIsChip: true, focus: 'other' })).toBe('open');
    expect(cardKeyAction({ key: 'Enter', cardOpen: false, selectedIsChip: true, focus: 'part-row' })).toBe('open');
    expect(cardKeyAction({ key: 'Enter', cardOpen: false, selectedIsChip: true, focus: 'button' })).toBeNull();
    expect(cardKeyAction({ key: 'Enter', cardOpen: false, selectedIsChip: true, focus: 'text' })).toBeNull();
    expect(cardKeyAction({ key: 'Enter', cardOpen: false, selectedIsChip: false, focus: 'other' })).toBeNull();
    expect(cardKeyAction({ key: 'Escape', cardOpen: true, selectedIsChip: true, focus: 'button' })).toBe('close');
    expect(cardKeyAction({ key: 'Delete', cardOpen: true, selectedIsChip: true, focus: 'other' })).toBe('swallow');
    expect(cardKeyAction({ key: 'Tab', cardOpen: true, selectedIsChip: true, focus: 'button' })).toBeNull();
  });

  it('chips have a card, and so does an LED; a wire does not', () => {
    const c = freshCircuit();
    const led = c.addPart('led', { anode: 'M2.A1', cathode: 'M2.A3' });
    const wire = c.addPart('wire', { end1: 'M2.B1', end2: 'M2.B3' });
    expect(hasCard(led)).toBe(true);
    expect(hasCard(wire)).toBe(false);
    expect(hasCard(poweredChip('ic7408').chip)).toBe(true);
  });
});
