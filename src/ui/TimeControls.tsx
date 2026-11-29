/** The simulation clock: the time and Run/Pause on the side; speed, step and reset in Advanced. */
import { useSyncExternalStore, type ChangeEvent } from 'react';
import { num, t } from '../i18n';
import type { TimeStore } from './timeStore';

export const SPEEDS = [
  { value: 1, label: 'speed.1' },
  { value: 0.1, label: 'speed.0.1' },
  { value: 0.01, label: 'speed.0.01' },
  { value: 0.001, label: 'speed.0.001' },
] as const;

export interface ClockLineProps {
  time: TimeStore;
  paused: boolean;
  onPause(paused: boolean): void;
}

/** The clock on the side: the time now, and Run/Pause. */
export function ClockLine(p: ClockLineProps) {
  return (
    <section className="time-controls clock-line" aria-labelledby="time-title">
      <h3 id="time-title">
        {t('time.title')} <ClockTime time={p.time} />
      </h3>
      <button type="button" className="secondary" onClick={() => p.onPause(!p.paused)} aria-pressed={p.paused}>
        {t(p.paused ? 'time.run' : 'time.pause')}
      </button>
    </section>
  );
}

/** "t = ... ms": the only part of the clock line that redraws as time passes. */
export function ClockTime({ time }: { time: TimeStore }) {
  const timeMs = useSyncExternalStore(time.subscribe, time.get, time.get);
  return (
    <span className="time-value" aria-live="off">
      t = {num(timeMs, 1)} ms
    </span>
  );
}

export interface TimeAdvancedProps {
  speed: number;
  paused: boolean;
  onSpeed(speed: number): void;
  onStep(): void;
  onResetClock(): void;
}

/** In Advanced: the simulation speed, stepping 1 ms while paused, and resetting the clock. */
export function TimeAdvanced(p: TimeAdvancedProps) {
  return (
    <div className="time-advanced">
      <div className="time-row">
        <label className="time-speed" htmlFor="clock-speed">
          {t('time.speed')}
          <select id="clock-speed" name="clock-speed" value={p.speed} onChange={(e: ChangeEvent<HTMLSelectElement>) => p.onSpeed(Number(e.target.value))} aria-label={t('time.speedAria')}>
            {SPEEDS.map((s) => (
              <option key={s.value} value={s.value}>
                {t(s.label)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="secondary" onClick={p.onStep} disabled={!p.paused}>
          {t('time.step')}
        </button>
        <button type="button" className="secondary" onClick={p.onResetClock}>
          {t('time.reset')}
        </button>
      </div>
      <p className="time-note">{t('time.note')}</p>
    </div>
  );
}
