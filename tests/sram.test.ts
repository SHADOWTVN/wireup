/**
 * Regression tests for the 62256-type static RAM, against the Alliance Memory AS6C62256 datasheet,
 * v1.2 (March 23, 2016). Page numbers count the file's pages, with the page's own printed number after them:
 *   - p. 3 (printed "Page 2 of 12"): Pin Configuration (28-pin PDIP) and Truth Table;
 *   - p. 4 (printed 3): DC levels; inputs are defined only as H (VIH) or L (VIL);
 *   - p. 7 (printed 6): write cycle notes 2 (a write is the overlap of CE# low and WE# low),
 *     4 (no input signal may be applied while the I/O pins are outputs) and 5 (a CE#-controlled
 *     write keeps the outputs in high impedance);
 *   - p. 8 (printed 7): data retention needs VCC of at least 1.5 V.
 * Expected values are written by hand from those pages. Where the datasheet says nothing (a floating
 * input, what a power-up word holds), the test says which WireUp rule it checks instead.
 */
import { describe, expect, it } from 'vitest';
import { getType, type OutputDrive, type Part } from '../src/components/catalog';
import { findings } from '../src/explain/warnings';
import { simulateBench, type BenchResult } from '../src/sim/bench';
import { freeHoleBeside, freeRailHole, poweredChip, tie } from './helpers';

type Bit = 0 | 1;
const bitsOf = (n: number, width: number): Bit[] => Array.from({ length: width }, (_, k) => ((n >> k) & 1) as Bit);

// From the PDIP drawing, p. 3, written out by hand.
const ADDRESS = ['10', '9', '8', '7', '6', '5', '4', '3', '25', '24', '21', '23', '2', '26', '1']; // A0 ... A14
const DATA = ['11', '12', '13', '15', '16', '17', '18', '19']; // DQ0 ... DQ7
const CE = '20';
const OE = '22';
const WE = '27';

/** A powered 62256 whose pins can be tied to + or ground, or left open, between moments; power can be switched. */
function ram() {
  const b = poweredChip('ic62256', 'M3.D20'); // a wide chip: pin 28 in row D, pin 1 in row H
  const wires = new Map<string, Part>();
  const set = (pin: string, level: Bit | null) => {
    const old = wires.get(pin);
    if (old) b.c.removePart(old.id);
    wires.delete(pin);
    if (level !== null) wires.set(pin, tie(b.c, b.hole(pin), level));
  };
  let last: BenchResult | null = null;
  let powerOn = true;
  const step = () => (last = simulateBench(b.c, { powerOn, random: () => 0.25, initialLogic: last?.logic, initialMemory: last?.memory }));
  const dq = (r: BenchResult = step()): OutputDrive[] => DATA.map((p) => r.chips[b.chip.id].outputs[p]);
  const address = (n: number) => bitsOf(n, 15).forEach((v, k) => set(ADDRESS[k], v));
  const data = (word: number | null) => DATA.forEach((p, k) => set(p, word === null ? null : bitsOf(word, 8)[k]));
  /** A WE#-controlled write (write cycle 1): CE# low, WE# low then high, data held meanwhile. */
  const write = (at: number, word: number) => {
    set(CE, 0);
    set(OE, 1);
    set(WE, 1);
    address(at);
    data(word);
    step();
    set(WE, 0);
    step();
    set(WE, 1);
    step();
    data(null);
  };
  /** A read: CE# low, OE# low, WE# high (Truth Table, Read). */
  const read = (at: number) => {
    set(CE, 0);
    set(WE, 1);
    set(OE, 0);
    address(at);
    return dq();
  };
  return {
    ...b,
    set,
    step,
    dq,
    address,
    data,
    write,
    read,
    power: (on: boolean) => {
      powerOn = on;
    },
    /** A resistor from DQ0 to ground, so the chip's outputs are in use (as with an LED on them). */
    load: () => b.c.addPart('resistor', { lead1: freeHoleBeside(b.c, b.hole(DATA[0])), lead2: freeRailHole(b.c, '-') }),
  };
}
/** The word as the data pins should drive it: DQ0 first. */
const word = (n: number): OutputDrive[] => bitsOf(n, 8).map((v) => String(v) as OutputDrive);
const Z: OutputDrive[] = DATA.map(() => 'Z');
/** No definite level, and not turned off on purpose: how the bench shows an output it cannot decide. */
const undecided = (res: BenchResult, chip: Part) => DATA.every((p) => res.chips[chip.id].outputs[p] === 'Z' && !res.chips[chip.id].released[p]);
const warnedOn = (res: BenchResult, r: { c: ReturnType<typeof ram>['c']; chip: Part }, pin: string) =>
  findings(r.c.breadboard, r.c.getParts(), res, true).some((f) => f.pins.some((p) => p.partId === r.chip.id && p.pin === pin));

describe('pinout (p. 3, PDIP)', () => {
  it('every pin has the datasheet name', () => {
    const names = getType('ic62256').chip?.pinNames;
    expect(names).toEqual({
      '1': 'A14', '2': 'A12', '3': 'A7', '4': 'A6', '5': 'A5', '6': 'A4', '7': 'A3', '8': 'A2', '9': 'A1', '10': 'A0',
      '11': 'DQ0', '12': 'DQ1', '13': 'DQ2', '14': 'VSS', '15': 'DQ3', '16': 'DQ4', '17': 'DQ5', '18': 'DQ6', '19': 'DQ7',
      '20': 'CE\u2032', '21': 'A10', '22': 'OE\u2032', '23': 'A11', '24': 'A9', '25': 'A8', '26': 'A13', '27': 'WE\u2032', '28': 'VCC',
    });
    expect(getType('ic62256').chip?.power).toEqual({ vcc: '28', gnd: '14' });
  });
});

describe('truth table (p. 3)', () => {
  it('Standby: CE# high, whatever OE# and WE# are: the data pins are high impedance', () => {
    const r = ram();
    r.write(0x0123, 0x5a);
    r.set(CE, 1);
    for (const [oe, we] of [[0, 0], [0, 1], [1, 0], [1, 1]] as [Bit, Bit][]) {
      r.set(OE, oe);
      r.set(WE, we);
      expect(r.dq(), `OE# ${oe}, WE# ${we}`).toEqual(Z);
    }
  });

  it('Output Disable: CE# low, OE# high, WE# high: high impedance', () => {
    const r = ram();
    r.write(0x0123, 0x5a);
    r.set(CE, 0);
    r.set(OE, 1);
    r.set(WE, 1);
    r.address(0x0123);
    expect(r.dq()).toEqual(Z);
  });

  it('Read: CE# low, OE# low, WE# high: the data pins drive the word', () => {
    const r = ram();
    r.write(0x0123, 0x5a);
    expect(r.read(0x0123)).toEqual(word(0x5a));
  });

  it('Write: CE# low, WE# low, with OE# high or low (X): the data pins are inputs, and the word is stored', () => {
    for (const oe of [1, 0] as Bit[]) {
      const r = ram();
      r.set(CE, 0);
      r.set(OE, oe);
      r.set(WE, 1);
      r.address(0x0456);
      r.data(0xc3);
      r.step();
      r.set(WE, 0);
      expect(r.dq(), `OE# ${oe}: not driven while writing`).toEqual(Z);
      r.set(WE, 1);
      r.step();
      r.data(null);
      expect(r.read(0x0456), `OE# ${oe}`).toEqual(word(0xc3));
    }
  });

  it('no write without the overlap of CE# low and WE# low (note 2, p. 7)', () => {
    const r = ram();
    r.write(0x0200, 0x0f);
    r.set(CE, 1);
    r.set(OE, 1);
    r.set(WE, 1);
    r.address(0x0200);
    r.data(0xf0);
    r.step();
    r.set(WE, 0); // WE# low while CE# is high: standby, no write
    r.step();
    r.set(WE, 1);
    r.step();
    r.data(null);
    expect(r.read(0x0200)).toEqual(word(0x0f));
  });
});

describe('addresses and data bits', () => {
  it('every address pin on its own reaches its own word (no two address pins swapped or joined)', () => {
    const r = ram();
    // Address 0, then each single address bit A0 ... A14: 16 different addresses, each with its own word.
    const at = [0, ...ADDRESS.map((_, k) => 1 << k)];
    const words = [0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f];
    at.forEach((a, k) => r.write(a, words[k] | 0x30));
    at.forEach((a, k) => expect(r.read(a), `address ${a.toString(16)}`).toEqual(word(words[k] | 0x30)));
  });

  it('the lowest and the highest address', () => {
    const r = ram();
    r.write(0x0000, 0x81);
    r.write(0x7fff, 0x7e);
    expect(r.read(0x0000)).toEqual(word(0x81));
    expect(r.read(0x7fff)).toEqual(word(0x7e));
  });

  it('every data bit on its own: a walking 1 and a walking 0', () => {
    const r = ram();
    for (let k = 0; k < 8; k++) {
      r.write(0x0100 + k, 1 << k);
      r.write(0x0110 + k, 0xff ^ (1 << k));
    }
    for (let k = 0; k < 8; k++) {
      expect(r.read(0x0100 + k), `walking 1, DQ${k}`).toEqual(word(1 << k));
      expect(r.read(0x0110 + k), `walking 0, DQ${k}`).toEqual(word(0xff ^ (1 << k)));
    }
  });

  it('a later write to the same address replaces the word', () => {
    const r = ram();
    r.write(0x0321, 0xaa);
    r.write(0x0321, 0x55);
    expect(r.read(0x0321)).toEqual(word(0x55));
  });

  it('reading follows the address: a new address gives its word with nothing else changed (read cycle 1, p. 6)', () => {
    const r = ram();
    r.write(0x0010, 0x3c);
    r.write(0x0020, 0xc3);
    expect(r.read(0x0010)).toEqual(word(0x3c));
    r.address(0x0020);
    expect(r.dq()).toEqual(word(0xc3));
  });
});

describe('write cycles (p. 7)', () => {
  it('WE#-controlled: the word stored is the data present when WE# goes back high', () => {
    const r = ram();
    r.set(CE, 0);
    r.set(OE, 1);
    r.set(WE, 1);
    r.address(0x0042);
    r.data(0x11);
    r.step();
    r.set(WE, 0);
    r.step();
    r.data(0x22); // data changes during the write pulse
    r.step();
    r.set(WE, 1);
    r.step();
    r.data(null);
    expect(r.read(0x0042)).toEqual(word(0x22));
  });

  it('CE#-controlled (write cycle 2): WE# low first, then CE# low and high; the outputs stay high impedance (note 5)', () => {
    const r = ram();
    r.set(CE, 1);
    r.set(OE, 0);
    r.set(WE, 0);
    r.address(0x0077);
    r.data(0x96);
    expect(r.dq()).toEqual(Z);
    r.set(CE, 0);
    expect(r.dq()).toEqual(Z);
    r.set(CE, 1);
    expect(r.dq()).toEqual(Z);
    r.set(WE, 1);
    r.step();
    r.data(null);
    expect(r.read(0x0077)).toEqual(word(0x96));
  });
});

describe('contention and recovery (note 4, p. 7)', () => {
  it('something else driving a data pin while the chip reads is reported as dangerous; without it, the read is right again', () => {
    const r = ram();
    r.write(0x0300, 0x01); // DQ0 = 1
    r.read(0x0300);
    r.set(DATA[0], 0); // DQ0 pulled to ground while the chip drives 1
    const res = r.step();
    const list = findings(r.c.breadboard, r.c.getParts(), res, true);
    const onDq0 = list.filter((f) => f.pins.some((p) => p.partId === r.chip.id && p.pin === DATA[0]));
    expect(onDq0.map((f) => f.severity)).toContain('danger');
    r.set(DATA[0], null);
    expect(r.dq()).toEqual(word(0x01));
  });
});

describe('floating and undefined inputs (WireUp rule: the datasheet defines only H and L, p. 4)', () => {
  it('an address pin with nothing on it while reading: no definite word, and a warning on that pin', () => {
    const r = ram();
    r.load();
    r.write(0x0001, 0x5a);
    r.read(0x0001);
    r.set(ADDRESS[3], null); // A3 left open
    const res = r.step();
    expect(undecided(res, r.chip)).toBe(true);
    expect(warnedOn(res, r, ADDRESS[3])).toBe(true);
  });

  it('CE#, OE# or WE# with nothing on it while reading: no definite output, and a warning on that pin', () => {
    for (const pin of [CE, OE, WE]) {
      const r = ram();
      r.load();
      r.write(0x0005, 0x5a);
      r.read(0x0005);
      r.set(pin, null);
      const res = r.step();
      expect(undecided(res, r.chip), pin).toBe(true);
      expect(warnedOn(res, r, pin), pin).toBe(true);
    }
  });

  it('while not selected, open address pins change no output, but are still reported as floating', () => {
    // Standby (truth table, p. 3) drives nothing whatever the address. The standby current ISB1
    // (p. 4) assumes the other pins at 0.2 V or VCC - 0.2 V, so open inputs still deserve a warning;
    // it comes from the wiring check, not from the simulator, which knows the address is not used.
    const r = ram();
    r.load();
    r.set(CE, 1);
    r.set(OE, 0);
    r.set(WE, 1);
    const res = r.step();
    expect(r.dq(res)).toEqual(Z);
    const onAddress = findings(r.c.breadboard, r.c.getParts(), res, true).filter((f) => f.pins.some((p) => p.partId === r.chip.id && ADDRESS.includes(p.pin)));
    expect(new Set(onAddress.map((f) => f.warning.code))).toEqual(new Set(['input-floating']));
    expect(onAddress.flatMap((f) => f.pins.map((p) => p.pin)).sort()).toEqual([...ADDRESS].sort());
  });
});

describe('power (data retention, p. 8)', () => {
  it('with the power off the chip drives nothing; after power-on the words written before are gone', () => {
    const r = ram();
    const at = [0x0400, 0x0401, 0x0402, 0x0403];
    const stored = [0x12, 0x34, 0x56, 0x78];
    at.forEach((a, k) => r.write(a, stored[k]));
    at.forEach((a, k) => expect(r.read(a)).toEqual(word(stored[k])));
    r.power(false);
    const off = r.step();
    expect(off.chips[r.chip.id].power).toBe('none');
    expect(r.dq(off).every((v) => v !== '0' && v !== '1')).toBe(true);
    r.power(true);
    r.step();
    // 0 V is below the 1.5 V retention voltage: nothing written before may still be expected.
    // (WireUp rule: a power-up word is unpredictable; with this fixed seed, at least one differs.)
    const after = at.map((a) => r.read(a));
    expect(after.some((v, k) => JSON.stringify(v) !== JSON.stringify(word(stored[k])))).toBe(true);
    expect(after.every((v) => v.every((d) => d === '0' || d === '1'))).toBe(true); // a power-up word is still a definite word
  });

  it('after power-on, writing and reading work again', () => {
    const r = ram();
    r.write(0x0500, 0x0f);
    r.power(false);
    r.step();
    r.power(true);
    r.step();
    r.write(0x0500, 0xf0);
    expect(r.read(0x0500)).toEqual(word(0xf0));
  });
});
