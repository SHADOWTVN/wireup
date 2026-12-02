/**
 * The clock, frame by frame: time passing, speed, Pause, Step 1 ms, Reset clock, relays pulling in and
 * releasing (also after the power goes off), the time graph's samples, and that a clock update reaches
 * only the time store, so the rest of the app is not redrawn.
 */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_ZERO } from '../src/board/ioboard';
import { catalog, getType, pinKind, type ComponentType } from '../src/components/catalog';
import { simulateBench } from '../src/sim/bench';
import { createClockEngine, runFrame, type ClockNow } from '../src/ui/clockEngine';
import { ClockTime } from '../src/ui/TimeControls';
import { createTimeStore } from '../src/ui/timeStore';
import { addRelay, addWire, ioBench, poweredChip, tie } from './helpers';

/** A clock on a bench with a relay (coil fed by a wire to +, added with `feed()`), counting what it tells the app. */
function bench(opts: Partial<ClockNow> = {}) {
  const { c, io } = ioBench();
  const rel = addRelay(c, 'M4.E30');
  addWire(c, 'M4.J30', 'R4.-36');
  const now: ClockNow = { circuit: c, io, powerOn: false, ioValues: ALL_ZERO, speed: 1, paused: false, ...opts };
  const relayReports: Record<string, boolean>[] = [];
  const engine = createClockEngine(() => now, (r) => relayReports.push(r));
  let shown = 0;
  engine.time.subscribe(() => shown++);
  let real = 0;
  engine.start(real);
  // The first frame solves the board and reports where each relay starts (released), as it always has.
  engine.frame((real = 16));
  relayReports.length = 0;
  /** `ms` of real time in 16 ms frames. */
  const play = (ms: number) => {
    const end = real + ms;
    while (real < end) {
      real = Math.min(real + 16, end);
      engine.frame(real);
    }
  };
  return {
    c,
    rel,
    now,
    engine,
    play,
    relayReports,
    shown: () => shown,
    feed: () => {
      addWire(c, 'M4.A30', 'R3.+36');
      engine.markDirty();
    },
    power: (on: boolean) => {
      now.powerOn = on;
      engine.markDirty();
    },
    t: () => engine.state().t,
  };
}

describe('the time store', () => {
  it('tells its subscribers about a new time, never about the same time again', () => {
    const s = createTimeStore();
    let heard = 0;
    const stop = s.subscribe(() => heard++);
    s.set(1.5);
    s.set(1.5);
    s.set(2);
    expect([s.get(), heard]).toEqual([2, 2]);
    stop();
    s.set(3);
    expect(heard).toBe(2);
  });

  it('the clock text shows it', () => {
    expect(renderToString(createElement(ClockTime, { time: createTimeStore(12.5) })).replace(/<!-- -->/g, '')).toContain('t = 12.5 ms');
  });
});

describe('time passing, as before', () => {
  it('runs at real time with the power off, and with the power on', () => {
    for (const powerOn of [false, true]) {
      const b = bench({ powerOn });
      const from = b.t();
      b.play(1000);
      expect(b.t() - from).toBeCloseTo(1000, 6);
    }
  });

  it('runs at real time \u00D7 speed', () => {
    const b = bench({ speed: 0.1 });
    const from = b.t();
    b.play(1000);
    expect(b.t() - from).toBeCloseTo(100, 6);
  });

  it('a frame counts at most 100 ms of real time (a tab in the background)', () => {
    const b = bench();
    const from = b.t();
    b.engine.frame(5000);
    expect(b.t() - from).toBe(100);
  });

  it('the time on screen is updated at most every 100 ms of real time', () => {
    const b = bench();
    b.play(1000);
    expect(b.shown()).toBeGreaterThanOrEqual(8);
    expect(b.shown()).toBeLessThanOrEqual(10);
    expect(b.engine.time.get()).toBeLessThanOrEqual(b.t());
  });
});

describe('a clock update does not redraw the rest of the app', () => {
  it('while time passes and nothing moves, only the time store hears from the clock', () => {
    for (const powerOn of [false, true]) {
      const b = bench({ powerOn });
      b.play(2000);
      expect(b.shown()).toBeGreaterThan(15);
      expect(b.relayReports).toEqual([]); // the app's only clock state: relay positions
    }
  });

  it('the app hears from the clock only when a relay moves', () => {
    const b = bench({ powerOn: true });
    b.feed();
    b.play(2000);
    expect(b.relayReports).toEqual([{ [b.rel.id]: true }]);
  });

  it('the hook keeps no React state for the time, and the app does not read it', () => {
    const hook = readFileSync('src/ui/hooks/useClock.ts', 'utf8');
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(hook).not.toMatch(/\[\s*time\w*\s*,\s*set\w*\s*\]\s*=\s*useState/i);
    expect(hook).toMatch(/time: engine\.time/);
    expect(app).not.toMatch(/useSyncExternalStore|\.time\.get\(|timeMs/);
  });
});

describe('Pause and Step 1 ms', () => {
  it('while paused, time stands still; each step moves it on by exactly 1 ms and shows it', () => {
    const b = bench();
    b.play(500);
    b.now.paused = true;
    b.engine.showNow();
    const at = b.t();
    expect(b.engine.time.get()).toBe(at);
    b.play(1000);
    expect(b.t()).toBe(at);
    b.engine.step();
    b.engine.step();
    expect(b.t()).toBeCloseTo(at + 2, 9);
    expect(b.engine.time.get()).toBeCloseTo(at + 2, 9);
    b.now.paused = false;
    b.play(100);
    expect(b.t()).toBeCloseTo(at + 102, 6);
  });

  it('a relay moves step by step while paused: in on the 5th step', () => {
    const b = bench({ powerOn: true, paused: true });
    b.feed();
    b.play(50); // paused: the change is solved, but no time passes
    expect(b.t()).toBe(0);
    for (let i = 1; i <= 4; i++) b.engine.step();
    expect(b.engine.relays()[b.rel.id]).toBe(false);
    b.engine.step();
    expect(b.engine.relays()[b.rel.id]).toBe(true);
    expect(b.relayReports).toEqual([{ [b.rel.id]: true }]);
  });
});

describe('relays', () => {
  it('pull in 5 ms after the coil gets current', () => {
    const b = bench({ powerOn: true, speed: 0.01 }); // 1 ms of clock per 100 ms of real time
    b.feed();
    b.play(480);
    expect(b.engine.relays()[b.rel.id]).toBe(false);
    b.play(100);
    expect(b.engine.relays()[b.rel.id]).toBe(true);
  });

  it('release 3 ms after the power goes off, while the clock keeps running', () => {
    const b = bench({ powerOn: true });
    b.feed();
    b.play(100);
    expect(b.engine.relays()[b.rel.id]).toBe(true);
    b.now.speed = 0.01;
    b.power(false);
    b.play(16); // the change is seen at once
    b.play(250); // under 3 ms of clock
    expect(b.engine.relays()[b.rel.id]).toBe(true);
    b.play(100);
    expect(b.engine.relays()[b.rel.id]).toBe(false);
    expect(b.relayReports).toEqual([{ [b.rel.id]: true }, { [b.rel.id]: false }]);
  });
});

describe('Reset clock and the time graph', () => {
  it('the graph gets the coil current; Reset clock sets 0, clears the graph and moves no relay', () => {
    const b = bench({ powerOn: true });
    b.feed();
    b.play(100);
    const trace = b.engine.trace(b.rel.id);
    expect(trace.length).toBeGreaterThan(0);
    expect(Math.round(trace[trace.length - 1].currentA * 1000)).toBe(100);
    b.engine.resetClock();
    expect([b.t(), b.engine.time.get()]).toEqual([0, 0]);
    expect(b.engine.trace(b.rel.id)).toEqual([]);
    expect(b.engine.relays()[b.rel.id]).toBe(true);
    b.play(100);
    expect(b.t()).toBeCloseTo(100, 6);
  });

  it('a relay on its way keeps its remaining delay across a reset', () => {
    const b = bench({ powerOn: true, paused: true });
    b.feed();
    b.play(16);
    b.engine.step();
    b.engine.step(); // 2 ms into the 5 ms pull-in
    b.engine.resetClock();
    b.engine.step();
    b.engine.step();
    expect(b.engine.relays()[b.rel.id]).toBe(false);
    b.engine.step(); // 3 ms after the reset: 5 ms in all
    expect(b.engine.relays()[b.rel.id]).toBe(true);
  });

  it('forgetting (loading a board) releases every relay and starts at 0', () => {
    const b = bench({ powerOn: true });
    b.feed();
    b.play(100);
    b.engine.forget();
    expect(b.relayReports[b.relayReports.length - 1]).toEqual({});
    expect([b.t(), b.engine.time.get()]).toEqual([0, 0]);
  });
});

describe('an error inside a frame', () => {
  it('is reported, not swallowed, and stops the loop; a good frame carries on', () => {
    const failure = new Error('frame failed');
    const broken = createClockEngine(() => {
      throw failure;
    }, () => {});
    const reported: unknown[] = [];
    broken.start(0);
    expect(runFrame(broken, 16, (e) => reported.push(e))).toBe(false);
    expect(reported).toEqual([failure]);
    const b = bench();
    expect(runFrame(b.engine, 32, (e) => reported.push(e))).toBe(true);
    expect(reported).toHaveLength(1);
  });
});

/**
 * Moments, notifications and the write-back guard. A moment starts with a relay event (or forget);
 * each one is reported to React exactly once, and the screen's solve is written back only in the current moment.
 */
describe('moments: every relay event reaches the screen', () => {
  /** A clock counting notifications and moment increases per frame. */
  function watched(c: ReturnType<typeof ioBench>['c'], io: ReturnType<typeof ioBench>['io'], opts: Partial<ClockNow> = {}) {
    const now: ClockNow = { circuit: c, io, powerOn: true, ioValues: ALL_ZERO, speed: 1, paused: false, ...opts };
    let notes = 0;
    const engine = createClockEngine(() => now, () => notes++);
    let real = 0;
    engine.start(real);
    /** One 16 ms frame: [notifications, moment increase]. */
    const frame = (): [number, number] => {
      const [n0, m0] = [notes, engine.moment];
      engine.frame((real += 16));
      return [notes - n0, engine.moment - m0];
    };
    return { engine, now, frame, notes: () => notes };
  }
  /** The buzzer of tests/relayLoad.test.ts: its contact joins + and ground, the overload cuts its coil, it falls back, and again. */
  function buzzer() {
    const { c, io } = ioBench();
    const rel = addRelay(c, 'M4.E10');
    tie(c, rel.pins.poleE, 1);
    tie(c, rel.pins.activeE, 0);
    tie(c, rel.pins.coilE, 1);
    tie(c, rel.pins.coilF, 0);
    return { c, io, rel };
  }

  it('a buzzing relay: each of 300 frames of 16 ms has relay events, and each notifies once and starts one moment', () => {
    const { c, io } = buzzer();
    const w = watched(c, io);
    const frames = Array.from({ length: 300 }, () => w.frame());
    const withEvents = w.engine.state().trace; // the relay moves every 3 or 5 ms, so every 16 ms frame has events
    expect(Object.keys(withEvents)).toHaveLength(1);
    expect(frames.filter(([n]) => n === 1).length).toBe(300);
    expect(frames.every(([n, m]) => n === 1 && m === 1)).toBe(true);
  });

  it('a frame with a relay pending but not yet due: no notification, the moment unchanged; then it pulls in and notifies', () => {
    const { c, io } = ioBench();
    const rel = addRelay(c, 'M4.E30');
    tie(c, rel.pins.coilE, 1);
    tie(c, rel.pins.coilF, 0);
    const w = watched(c, io, { speed: 0.01 }); // 0.16 ms of clock per frame: the 5 ms pull-in takes about 31 frames
    w.frame(); // the first frame solves the board: the relay is now pending
    const waiting = Array.from({ length: 20 }, () => w.frame());
    expect(waiting.every(([n, m]) => n === 0 && m === 0)).toBe(true);
    const rest = Array.from({ length: 20 }, () => w.frame());
    expect(rest.filter(([n]) => n > 0)).toEqual([[1, 1]]);
    expect(w.engine.relays()[rel.id]).toBe(true);
  });

  it('forget() starts a new moment and notifies', () => {
    const { c, io } = buzzer();
    const w = watched(c, io);
    w.frame();
    const [n0, m0] = [w.notes(), w.engine.moment];
    w.engine.forget();
    expect([w.notes() - n0, w.engine.moment - m0]).toEqual([1, 1]);
  });

  it('writeBack: an older moment is refused and changes nothing; the current one is accepted; after forget(), an old one is refused', () => {
    const { c, io } = buzzer();
    const w = watched(c, io);
    w.frame();
    const old = w.engine.moment;
    const kept = [w.engine.logic, w.engine.memory];
    w.frame(); // a buzz event: a new moment
    expect(w.engine.moment).toBe(old + 1);
    const before = [w.engine.logic, w.engine.memory];
    expect(w.engine.writeBack(old, {}, {})).toBe(false);
    expect([w.engine.logic, w.engine.memory]).toEqual(before);
    expect([w.engine.logic, w.engine.memory]).not.toBe(kept);
    const mine = { x: { '1': '1' as const } };
    expect(w.engine.writeBack(w.engine.moment, mine, {})).toBe(true);
    expect(w.engine.logic).toBe(mine);
    const current = w.engine.moment;
    w.engine.forget();
    expect(w.engine.writeBack(current, mine, {})).toBe(false);
    expect(w.engine.logic).toEqual({});
  });

  it('every increase of the moment comes with exactly one notification; re-solves, resetClock, step and refused write-backs change neither', () => {
    const { c, io } = buzzer();
    const w = watched(c, io);
    let increases = 0;
    let notes = 0;
    const track = (act: () => void) => {
      const [n0, m0] = [w.notes(), w.engine.moment];
      act();
      increases += w.engine.moment - m0;
      notes += w.notes() - n0;
    };
    for (let k = 0; k < 40; k++) track(() => w.frame());
    track(() => w.engine.markDirty());
    track(() => w.frame());
    const [n1, m1] = [w.notes(), w.engine.moment];
    w.engine.resetClock();
    w.engine.writeBack(m1 - 1, {}, {});
    expect([w.notes(), w.engine.moment]).toEqual([n1, m1]);
    track(() => w.engine.forget());
    w.now.paused = true;
    for (let k = 0; k < 10; k++) track(() => w.engine.step());
    expect(increases).toBeGreaterThan(40);
    expect(notes).toBe(increases);
  });
});

describe('the same-moment rule (checked for the current chips, not proven for every circuit)', () => {
  /** A small fixed sequence of pseudo-random numbers, so the patterns are the same on every run. */
  const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const CHIPS = (Object.keys(catalog) as ComponentType[]).filter((t) => getType(t).chip);

  it.each(CHIPS)('%s: re-solving a moment from its own result changes neither logic nor memory', (type) => {
    const def = getType(type);
    const wide = def.footprint.kind === 'dip' && def.footprint.wide;
    const rnd = seeded(type.length * 7919);
    for (let pattern = 0; pattern < 12; pattern++) {
      const b = poweredChip(type, wide ? 'M3.D20' : 'M3.E20');
      for (const pin of def.pins) {
        const kind = pinKind(def.pinRoles[pin]);
        if (kind === 'input' || kind === 'control' || kind === 'inout') tie(b.c, b.hole(pin), rnd() < 0.5 ? 0 : 1);
      }
      const first = simulateBench(b.c, { powerOn: true, random: rnd });
      const again = simulateBench(b.c, { powerOn: true, random: () => 0.9, initialLogic: first.logic, initialMemory: first.memory });
      const third = simulateBench(b.c, { powerOn: true, random: () => 0.1, initialLogic: again.logic, initialMemory: again.memory });
      expect(again.logic, `pattern ${pattern}`).toEqual(first.logic);
      expect(again.memory, `pattern ${pattern}`).toEqual(first.memory);
      expect(third.logic).toEqual(again.logic);
      expect(third.memory).toEqual(again.memory);
    }
  });
});

