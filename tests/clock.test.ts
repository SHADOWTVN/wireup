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
import { createClockEngine, runFrame, type ClockNow } from '../src/ui/clockEngine';
import { ClockTime } from '../src/ui/TimeControls';
import { createTimeStore } from '../src/ui/timeStore';
import { addRelay, addWire, ioBench } from './helpers';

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

