/**
 * A chip is in use if any of its pins connects to anything (a lone wire end counts). A chip in use
 * without supply gets a warning; a chip with nothing wired to it gets none, and the Parts panel says
 * it is not connected yet. The structural checks and the simulator agree on this.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { IoBoard } from '../src/board/ioboard';
import type { Circuit } from '../src/circuit/circuit';
import { inUse } from '../src/circuit/inUse';
import { pinsFromClicks, type ComponentType, type Part } from '../src/components/catalog';
import { structuralChecks } from '../src/explain/checks';
import { findings } from '../src/explain/warnings';
import { setLang } from '../src/i18n';
import { simulateBench } from '../src/sim/bench';
import { chipStateText } from '../src/ui/chipState';
import { addWire, freeHoleBeside, freshCircuit, ioBench, tie } from './helpers';

afterEach(() => setLang('en'));

const chipAt = (c: Circuit, type: ComponentType, at: string) => {
  const r = pinsFromClicks(type, [at], c.breadboard);
  if (r.status !== 'ok') throw new Error(`cannot place ${type} at ${at}`);
  return c.addPart(type, r.pins);
};
const ioHole = (c: Circuit, io: IoBoard, signal: string) => {
  const node = io.signals.find((s) => s.name === signal)?.node as string;
  const hole = c.breadboard.getNode(node)?.holeIds.find((h) => c.occupantOf(h) === null);
  if (!hole) throw new Error(`no free hole for ${signal}`);
  return hole;
};

/** The warnings about U1, as short codes: chip-power-missing gets which pin is missing. */
const codes = (c: Circuit, u1: Part, powerOn: boolean, io?: IoBoard) => {
  const r = simulateBench(c, { powerOn, io, random: () => 0.25 });
  return findings(c.breadboard, c.getParts(), r, powerOn, io)
    .filter((f) => f.parts.includes(u1.id) || f.pins.some((p) => p.partId === u1.id))
    .map((f) => (f.warning.code === 'chip-power-missing' ? `${f.warning.code}:${f.warning.missing}` : f.warning.code));
};
const panel = (c: Circuit, u1: Part, powerOn: boolean, io?: IoBoard) => chipStateText(u1, c, simulateBench(c, { powerOn, io, random: () => 0.25 }));
/** Whether each check counts U1 as in use: the simulator's flag, and a structural warning about it. */
const seenAsUsed = (c: Circuit, u1: Part, io?: IoBoard) => ({
  shared: inUse(c.breadboard, c.getParts(), io).part(u1),
  simulator: simulateBench(c, { powerOn: true, io, random: () => 0.25 }).chipsInUse[u1.id],
  structural: structuralChecks(c.breadboard, c.getParts(), io).some((f) => f.parts.includes(u1.id) || f.pins.some((p) => p.partId === u1.id)),
});

const BOTH = 'chip-power-missing:both';
const UNUSED_EL = '\u0394\u03B5\u03BD \u03AD\u03C7\u03B5\u03B9 \u03C3\u03C5\u03BD\u03B4\u03B5\u03B8\u03B5\u03AF \u03B1\u03BA\u03CC\u03BC\u03B7.';

interface Case {
  build(): { c: Circuit; u1: Part; io?: IoBoard };
  off: string[];
  on: string[];
  panelOn: RegExp | string;
}

const CASES: Record<string, Case> = {
  'A: no connections at all': {
    build: () => {
      const c = freshCircuit();
      return { c, u1: chipAt(c, 'ic7408', 'M3.E20') };
    },
    off: [],
    on: [],
    panelOn: 'Not connected yet.',
  },
  'B: both supply pins open, input 1 on +': {
    build: () => {
      const c = freshCircuit();
      const u1 = chipAt(c, 'ic7408', 'M3.E20');
      tie(c, u1.pins['1'], 1);
      return { c, u1 };
    },
    off: [BOTH],
    on: [BOTH],
    panelOn: /^U1 \(74HC08\) has no power\./,
  },
  'C: VCC missing': {
    build: () => {
      const c = freshCircuit();
      const u1 = chipAt(c, 'ic7408', 'M3.E20');
      tie(c, u1.pins['7'], 0);
      return { c, u1 };
    },
    off: ['chip-power-missing:vcc'],
    on: ['chip-power-missing:vcc'],
    panelOn: /^U1 \(74HC08\) has no power\./,
  },
  'D: GND missing': {
    build: () => {
      const c = freshCircuit();
      const u1 = chipAt(c, 'ic7408', 'M3.E20');
      tie(c, u1.pins['14'], 1);
      return { c, u1 };
    },
    off: ['chip-power-missing:gnd'],
    on: ['chip-power-missing:gnd'],
    panelOn: /^U1 \(74HC08\) has no power\./,
  },
  'E: both supply pins connected': {
    build: () => {
      const c = freshCircuit();
      const u1 = chipAt(c, 'ic7408', 'M3.E20');
      tie(c, u1.pins['14'], 1);
      tie(c, u1.pins['7'], 0);
      return { c, u1 };
    },
    off: [],
    on: [],
    panelOn: 'Powered: pin 14 is at +5 V and pin 7 at ground.',
  },
  'F: only a wire from output 3 to an empty column': {
    build: () => {
      const c = freshCircuit();
      const u1 = chipAt(c, 'ic7408', 'M3.E20');
      addWire(c, freeHoleBeside(c, u1.pins['3']), 'M3.A50');
      return { c, u1 };
    },
    // Its gate is in use too, so the gate's open inputs are floating.
    off: [BOTH, 'input-floating', 'input-floating'],
    on: [BOTH, 'input-floating', 'input-floating'],
    panelOn: /^U1 \(74HC08\) has no power\./,
  },
  'G: output 3 to a powered 74HC04, no supply': {
    build: () => {
      const c = freshCircuit();
      const u1 = chipAt(c, 'ic7408', 'M3.E20');
      const u2 = chipAt(c, 'ic7404', 'M3.E40');
      tie(c, u2.pins['14'], 1);
      tie(c, u2.pins['7'], 0);
      addWire(c, freeHoleBeside(c, u1.pins['3']), freeHoleBeside(c, u2.pins['1']));
      return { c, u1 };
    },
    off: [BOTH, 'input-floating', 'input-floating'],
    on: [BOTH, 'input-floating', 'input-floating'],
    panelOn: /^U1 \(74HC08\) has no power\./,
  },
  'H: input 1 from an I/O board switch, no supply': {
    build: () => {
      const { c, io } = ioBench();
      const u1 = chipAt(c, 'ic7408', 'M3.E20');
      const out = io.signals.find((s) => s.kind === 'out')?.name as string;
      addWire(c, freeHoleBeside(c, u1.pins['1']), ioHole(c, io, out));
      return { c, u1, io };
    },
    off: [BOTH],
    on: [BOTH],
    panelOn: /^U1 \(74HC08\) has no power\./,
  },
  'I: VCC only through a resistor, GND open': {
    build: () => {
      const c = freshCircuit();
      const u1 = chipAt(c, 'ic7408', 'M3.E20');
      c.addPart('resistor', { lead1: freeHoleBeside(c, u1.pins['14']), lead2: 'R2.+10' });
      return { c, u1 };
    },
    off: [BOTH],
    on: [BOTH],
    panelOn: /^U1 \(74HC08\) has no power\./,
  },
};

describe('a chip in use without supply gets a warning; a chip with nothing wired to it gets none', () => {
  for (const [name, k] of Object.entries(CASES)) {
    it(name, () => {
      const { c, u1, io } = k.build();
      expect(codes(c, u1, false, io), 'power off').toEqual(k.off);
      expect(codes(c, u1, true, io), 'power on').toEqual(k.on);
      expect(codes(c, u1, true, io)).not.toContain('chip-no-power'); // the structural warning says it
      expect(panel(c, u1, false, io)).toBe('The power supply is off.');
      const text = panel(c, u1, true, io);
      if (typeof k.panelOn === 'string') expect(text).toBe(k.panelOn);
      else expect(text).toMatch(k.panelOn);
    });
  }
});

describe('one meaning of "in use", in both checks', () => {
  it('every case: the shared helper, the simulator and the structural checks agree', () => {
    for (const [name, k] of Object.entries(CASES)) {
      const { c, u1, io } = k.build();
      const s = seenAsUsed(c, u1, io);
      expect(s.shared, name).toBe(!name.startsWith('A'));
      expect(s.simulator, name).toBe(s.shared);
      // E is in use but has nothing wrong, so no structural warning about it.
      expect(s.structural, name).toBe(s.shared && !name.startsWith('E'));
    }
  });

  it('F: a lone wire end counts in both checks, power off and on', () => {
    const { c, u1 } = CASES['F: only a wire from output 3 to an empty column'].build();
    expect(structuralChecks(c.breadboard, c.getParts()).map((f) => f.warning.code)).toContain('chip-power-missing');
    expect(simulateBench(c, { powerOn: true }).allWarnings.map((w) => w.code)).toContain('chip-no-power');
    expect(simulateBench(c, { powerOn: true }).chipsInUse[u1.id]).toBe(true);
  });

  it('the wire end counts only in the pin\u2019s own group: a wire in the next column does not', () => {
    const c = freshCircuit();
    const u1 = chipAt(c, 'ic7408', 'M3.E20');
    addWire(c, 'M3.A30', 'M3.A50');
    expect(inUse(c.breadboard, c.getParts()).part(u1)).toBe(false);
    expect(codes(c, u1, true)).toEqual([]);
  });
});

describe('the Parts panel, in both languages', () => {
  it('A: not connected yet; F: no power', () => {
    const a = CASES['A: no connections at all'].build();
    const f = CASES['F: only a wire from output 3 to an empty column'].build();
    expect(panel(a.c, a.u1, true)).toBe('Not connected yet.');
    expect(panel(f.c, f.u1, true)).toBe('U1 (74HC08) has no power. Its power pins are 14 (+) and 7 (ground).');
    setLang('el');
    expect(panel(a.c, a.u1, true)).toBe(UNUSED_EL);
    expect(panel(f.c, f.u1, true)).toMatch(/^\u03A4\u03BF U1 \(74HC08\) /);
    expect(panel(a.c, a.u1, false)).toBe('\u0397 \u03C4\u03C1\u03BF\u03C6\u03BF\u03B4\u03BF\u03C3\u03AF\u03B1 \u03B5\u03AF\u03BD\u03B1\u03B9 \u03BA\u03BB\u03B5\u03B9\u03C3\u03C4\u03AE.');
  });
});
