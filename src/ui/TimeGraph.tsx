/** A relay's coil current over the last 40 ms; folded away by default, so you can predict it first. */
import { useSyncExternalStore, type ChangeEvent } from 'react';
import { t } from '../i18n';
import type { TraceSample } from '../sim/timing';
import type { TimeStore } from './timeStore';

export const GRAPH_WINDOW_MS = 40;

export interface TimeGraphProps {
  open: boolean;
  onOpen(open: boolean): void;
  relays: { id: string; label: string }[];
  relayId: string | null;
  onRelay(id: string): void;
  /** A relay's recent coil current, read when the graph redraws. */
  trace(relayId: string): TraceSample[];
  /** The clock: the open graph redraws as it moves on, the rest of the app does not. */
  time: TimeStore;
}

const W = 400;
const H = 150;
const L = 44; // left margin for labels
const B = 24; // bottom margin
const MAX_MA = 120;

export function TimeGraph(p: TimeGraphProps) {
  if (!p.open) {
    return (
      <section className="time-graph is-closed" aria-label={t('graph.aria')}>
        <button type="button" className="secondary" onClick={() => p.onOpen(true)}>
          {t('graph.show')}
        </button>
      </section>
    );
  }
  return <OpenTimeGraph {...p} />;
}

function OpenTimeGraph(p: TimeGraphProps) {
  const timeMs = useSyncExternalStore(p.time.subscribe, p.time.get, p.time.get);
  const trace = p.relayId === null ? [] : p.trace(p.relayId);
  const t1 = Math.max(GRAPH_WINDOW_MS, timeMs);
  const t0 = t1 - GRAPH_WINDOW_MS;
  const x = (t: number) => L + ((t - t0) / GRAPH_WINDOW_MS) * (W - L - 6);
  const y = (mA: number) => 6 + (1 - mA / MAX_MA) * (H - B - 6);
  // A step line: each value holds until the next sample.
  const pts: string[] = [];
  const samples = trace.filter((s) => s.t <= timeMs);
  let prev: TraceSample | undefined;
  for (const s of samples) {
    if (s.t < t0) {
      prev = s;
      continue;
    }
    if (!pts.length) pts.push(`${x(t0)},${y((prev?.currentA ?? 0) * 1000)}`);
    pts.push(`${x(s.t)},${y((prev?.currentA ?? s.currentA) * 1000)}`, `${x(s.t)},${y(s.currentA * 1000)}`);
    prev = s;
  }
  if (!pts.length) pts.push(`${x(t0)},${y((prev?.currentA ?? 0) * 1000)}`);
  pts.push(`${x(Math.min(timeMs, t1))},${y((prev?.currentA ?? 0) * 1000)}`);
  const ticks: number[] = [];
  for (let t = Math.ceil(t0 / 5) * 5; t <= t1; t += 5) ticks.push(t);

  return (
    <section className="time-graph" aria-labelledby="graph-title">
      <div className="time-graph-head">
        <h3 id="graph-title">{t('graph.title')}</h3>
        {p.relays.length > 1 && (
          <select id="graph-relay" name="graph-relay" value={p.relayId ?? ''} onChange={(e: ChangeEvent<HTMLSelectElement>) => p.onRelay(e.target.value)} aria-label={t('graph.which')}>
            {p.relays.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="plain" onClick={() => p.onOpen(false)}>
          {t('graph.hide')}
        </button>
      </div>
      {p.relayId === null ? (
        <p className="time-graph-note">{t('graph.none')}</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="time-graph-svg" role="img" aria-label={t('graph.svgAria', { relay: p.relays.find((r) => r.id === p.relayId)?.label ?? '', from: Math.round(t0), to: Math.round(t1) })}>
          {[0, 50, 100].map((mA) => (
            <g key={mA}>
              <line x1={L} x2={W - 6} y1={y(mA)} y2={y(mA)} className="grid" />
              <text x={L - 4} y={y(mA)} className="axis-label" textAnchor="end" dominantBaseline="central">
                {mA} mA
              </text>
            </g>
          ))}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={6} y2={H - B} className="grid" />
              <text x={x(t)} y={H - B + 12} className="axis-label" textAnchor="middle">
                {t}
              </text>
            </g>
          ))}
          <text x={W - 6} y={H - 2} className="axis-label" textAnchor="end">
            {t('graph.axis')}
          </text>
          <polyline points={pts.join(' ')} className="trace" />
        </svg>
      )}
    </section>
  );
}
