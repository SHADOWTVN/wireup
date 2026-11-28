/** How each part looks; no electrical decisions here. */
import { getType, type Part } from '../components/catalog';
import type { ElementState, LedState } from '../sim/engine';
import type { Layout, Point } from './layout';

export const WIRE_COLORS: Record<string, string> = { red: '#c8312b', black: '#26292b', yellow: '#e3b505', orange: '#e8742a' };
const BAND_COLORS: Record<string, string> = { red: '#b8322a', brown: '#6e4224', gold: '#c9a227', black: '#1d1d1d' };

export const LED_COLORS = {
  yellow: { domeLight: '#fffbe6', dome: '#f1dd78', domeDark: '#c9b14a', rim: '#d8c35a', edge: '#a8913a', litFill: '#ffe14d', glow: '#ffd23f', glowCore: '#fff6c2', hotFill: '#ff7a35' },
  red: { domeLight: '#ffd9dc', dome: '#e0646f', domeDark: '#a3333f', rim: '#c94a55', edge: '#8e2a33', litFill: '#ff3d6e', glow: '#ff2d55', glowCore: '#ffe0e8', hotFill: '#fff0f3' },
} as const;
type LedColor = keyof typeof LED_COLORS;

const angleOf = (a: Point, b: Point) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function LeadTip({ p, r }: { p: Point; r: number }) {
  return <circle cx={p.x} cy={p.y} r={r} className="lead-tip" />;
}

/** "x1,y1 x2,y2 ..." for an SVG polyline. */
export const pointList = (pts: Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');

/** A jumper wire through `points` (ends first and last, corners in between). */
export function WireView({ points, color, pitch: P }: { points: Point[]; color: string; pitch: number }) {
  const list = pointList(points);
  return (
    <>
      <polyline points={list} className="wire-shadow" strokeWidth={0.62 * P} />
      <polyline points={list} className="wire-body" stroke={WIRE_COLORS[color] ?? WIRE_COLORS.red} strokeWidth={0.46 * P} />
      <polyline points={list} className="wire-sheen" strokeWidth={0.12 * P} />
      <LeadTip p={points[0]} r={0.2 * P} />
      <LeadTip p={points[points.length - 1]} r={0.2 * P} />
    </>
  );
}

function ResistorView({ a, b, bands, P }: { a: Point; b: Point; bands: string[]; P: number }) {
  const m = mid(a, b);
  const xs = [-0.8, -0.4, 0.0, 0.75];
  return (
    <>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="lead" strokeWidth={0.14 * P} />
      <LeadTip p={a} r={0.16 * P} />
      <LeadTip p={b} r={0.16 * P} />
      <g transform={`translate(${m.x} ${m.y}) rotate(${angleOf(a, b)})`}>
        <rect x={-1.3 * P} y={-0.42 * P} width={2.6 * P} height={0.84 * P} rx={0.38 * P} className="resistor-body" />
        {bands.map((c, i) => (
          <rect key={i} x={xs[i] * P - 0.09 * P} y={-0.42 * P} width={0.18 * P} height={0.84 * P} fill={BAND_COLORS[c] ?? '#000'} />
        ))}
        <rect x={-1.2 * P} y={-0.34 * P} width={2.4 * P} height={0.16 * P} rx={0.08 * P} className="resistor-sheen" />
      </g>
    </>
  );
}

/** a = anode (long leg), b = cathode (short leg). */
function LedView({ a, b, color, sim, P }: { a: Point; b: Point; color: string; sim?: LedState; P: number }) {
  const m = mid(a, b);
  const state = sim?.state ?? 'off';
  const name: LedColor = color in LED_COLORS ? (color as LedColor) : 'red';
  const C = LED_COLORS[name];
  const r = P;
  const strength = state === 'overloaded' ? 1 : Math.max(0.25, sim?.brightness ?? 0);
  return (
    <>
      <line x1={a.x} y1={a.y} x2={m.x} y2={m.y} className="lead" strokeWidth={0.13 * P} />
      <line x1={b.x} y1={b.y} x2={m.x} y2={m.y} className="lead" strokeWidth={0.13 * P} />
      <LeadTip p={a} r={0.16 * P} />
      <LeadTip p={b} r={0.16 * P} />
      <text x={a.x + 0.55 * P} y={a.y - 0.45 * P} className="led-plus">+</text>
      {state !== 'off' && (
        <circle
          cx={m.x}
          cy={m.y}
          r={r * (1.6 + 2.2 * strength)}
          fill={state === 'overloaded' ? 'url(#led-glow-hot)' : `url(#led-glow-${name})`}
          opacity={0.35 + 0.65 * strength}
          className="led-halo"
        />
      )}
      {/* Flat rim on the cathode side, as on a real 5 mm LED. Circle of radius 1.15r cut at x = 0.9r. */}
      <g transform={`translate(${m.x} ${m.y}) rotate(${angleOf(a, b)})`}>
        <path d={`M ${0.9 * r} ${-0.716 * r} A ${1.15 * r} ${1.15 * r} 0 1 0 ${0.9 * r} ${0.716 * r} Z`} className="led-rim" fill={C.rim} stroke={C.edge} />
      </g>
      <circle
        cx={m.x}
        cy={m.y}
        r={r}
        className={`led-dome led-${state}`}
        stroke={C.edge}
        fill={state === 'off' ? `url(#led-dome-${name})` : state === 'overloaded' ? C.hotFill : C.litFill}
      />
      <ellipse cx={m.x - 0.32 * r} cy={m.y - 0.38 * r} rx={0.32 * r} ry={0.2 * r} className="led-sheen" />
      {state === 'overloaded' && <circle cx={m.x} cy={m.y} r={r * 1.45} className="led-warning-ring" />}
    </>
  );
}

/** A push-button switch: black body over three pins, metal lever on top. */
function SwitchView({ pts, pressed, held, P }: { pts: Point[]; pressed: boolean; held: boolean; P: number }) {
  const a = pts[0];
  const c = pts[pts.length - 1];
  const m = mid(a, c);
  const span = Math.hypot(c.x - a.x, c.y - a.y);
  const half = span / 2 + 1.2 * P;
  const lift = pressed ? 0.05 * P : 0.75 * P;
  const names = getType('microswitch').pins;
  return (
    <>
      {pts.map((p, i) => (
        <LeadTip key={i} p={p} r={0.2 * P} />
      ))}
      <g transform={`translate(${m.x} ${m.y}) rotate(${angleOf(a, c)})`}>
        <rect x={-half} y={-1.1 * P} width={2 * half} height={2.2 * P} rx={0.3 * P} className={`switch-body${pressed ? ' is-pressed' : ''}`} />
        <rect x={-half + 0.3 * P} y={-0.95 * P} width={2 * half - 0.6 * P} height={0.5 * P} rx={0.15 * P} className="switch-top" />
        <path d={`M ${-half + 0.5 * P} ${-1.05 * P} L ${half - 0.4 * P} ${-1.05 * P - lift}`} className="switch-lever" />
        <circle cx={half - 0.4 * P} cy={-1.05 * P - lift} r={0.28 * P} className="switch-roller" />
        <circle cx={0} cy={0.15 * P} r={0.32 * P} className={`switch-button${pressed ? ' is-pressed' : ''}`} />
        {held && <rect x={-0.9 * P} y={-1.9 * P} width={1.8 * P} height={3.8 * P} rx={0.12 * P} transform="rotate(-12)" className="switch-tape" />}
        {pts.map((_, i) => (
          <text key={i} x={(i - (pts.length - 1) / 2) * (span / (pts.length - 1))} y={0.72 * P} className="switch-pin-label">
            {names[i]}
          </text>
        ))}
      </g>
    </>
  );
}

/** A DIP chip across the channel, notch on the left. pts = pins 1..n. */
function ChipView({ pts, number, label, selected, P }: { pts: Point[]; number: string; label: string; selected: boolean; P: number }) {
  const n = pts.length / 2;
  const p1 = pts[0];
  const pLast = pts[n - 1];
  const pTop = pts[pts.length - 1];
  const x0 = p1.x - 0.55 * P;
  const x1 = pLast.x + 0.55 * P;
  const yTop = pTop.y + 0.45 * P;
  const yBot = p1.y - 0.45 * P;
  const midY = (yTop + yBot) / 2;
  const r = 0.55 * P;
  return (
    <>
      {selected && <rect x={x0 - 0.5 * P} y={pTop.y - 0.6 * P} width={x1 - x0 + P} height={p1.y - pTop.y + 1.2 * P} rx={0.4 * P} className="selection-box" />}
      {pts.map((p, i) => (
        <g key={i}>
          <rect x={p.x - 0.18 * P} y={Math.min(p.y, i < n ? yBot : yTop)} width={0.36 * P} height={Math.abs(p.y - (i < n ? yBot : yTop))} className="chip-leg" />
          <LeadTip p={p} r={0.18 * P} />
        </g>
      ))}
      <path
        d={`M ${x0} ${yTop} H ${x1} V ${yBot} H ${x0} V ${midY + r} A ${r} ${r} 0 0 0 ${x0} ${midY - r} Z`}
        className="chip-body"
      />
      <circle cx={x0 + 0.55 * P} cy={yBot - 0.45 * P} r={0.16 * P} className="chip-dot" />
      <text x={(x0 + x1) / 2} y={midY - 0.15 * P} className="chip-marking">
        {number}
      </text>
      <text x={(x0 + x1) / 2} y={midY + 0.65 * P} className="chip-label">
        {label}
      </text>
    </>
  );
}

/**
 * A relay across the channel: coil at the left, a switch in each
 * row at the right. Each switch is drawn on its contacts, so you can see the
 * pole move: on its rest contact when released, its active contact when
 * energized. The body's look is approximate.
 */
function RelayView({ pts, energized, label, selected, P }: { pts: Point[]; energized: boolean; label: string; selected: boolean; P: number }) {
  const [coilE, coilF, restE, poleE, activeE, restF, poleF, activeF] = pts;
  const x0 = coilE.x - 0.7 * P;
  const x1 = activeE.x + 0.7 * P;
  const y0 = coilE.y - 0.95 * P;
  const y1 = coilF.y + 0.95 * P;
  const contact = (rest: Point, pole: Point, active: Point) => {
    const to = energized ? active : rest;
    return (
      <g className="relay-switch">
        <line x1={pole.x} y1={pole.y} x2={to.x} y2={to.y} className="relay-blade" />
        {[rest, pole, active].map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={0.28 * P} className={`relay-contact${p === to || p === pole ? ' is-closed' : ''}`} />
        ))}
      </g>
    );
  };
  return (
    <>
      {selected && <rect x={x0 - 0.5 * P} y={y0 - 0.5 * P} width={x1 - x0 + P} height={y1 - y0 + P} rx={0.4 * P} className="selection-box" />}
      {pts.map((p, i) => (
        <LeadTip key={i} p={p} r={0.18 * P} />
      ))}
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={0.4 * P} className="relay-body" />
      {/* The coil: a winding between the two coil pins. */}
      <rect x={coilE.x + 0.6 * P} y={coilE.y - 0.2 * P} width={2.6 * P} height={coilF.y - coilE.y + 0.4 * P} rx={0.5 * P} className={`relay-coil${energized ? ' is-energized' : ''}`} />
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={coilE.x + 0.6 * P} x2={coilE.x + 3.2 * P} y1={coilE.y + f * (coilF.y - coilE.y)} y2={coilE.y + f * (coilF.y - coilE.y)} className="relay-winding" />
      ))}
      {contact(restE, poleE, activeE)}
      {contact(restF, poleF, activeF)}
      <text x={(coilE.x + 3.4 * P + restE.x) / 2} y={(coilE.y + coilF.y) / 2} className="relay-label">
        {label}
      </text>
    </>
  );
}

export function PartView({
  part,
  layout,
  sim,
  selected,
  label,
  energized,
  shape,
}: {
  part: Part;
  layout: Layout;
  sim?: ElementState;
  selected: boolean;
  label: string;
  energized?: boolean;
  /** For a wire being reshaped: the path to draw instead of its stored corners. */
  shape?: Point[];
}) {
  const P = layout.pitch;
  const def = getType(part.type);
  const pts = def.pins.map((pin) => layout.hole.get(part.pins[pin]) as Point);
  // A wire's path: first end, its corners (if any), second end.
  const bends = part.type === 'wire' ? ((part.props.bends as string[] | undefined) ?? []) : [];
  const path = part.type === 'wire' ? shape ?? [pts[0], ...bends.map((h) => layout.hole.get(h) as Point), pts[1]] : [pts[0], pts[pts.length - 1]];
  if (def.relay) {
    return (
      <g className={`part part-${part.type}${selected ? ' is-selected' : ''}`} data-part={part.id}>
        <RelayView pts={pts} energized={!!energized} label={label} selected={selected} P={P} />
      </g>
    );
  }
  if (def.chip) {
    return (
      <g className={`part part-${part.type}${selected ? ' is-selected' : ''}`} data-part={part.id}>
        <ChipView pts={pts} number={def.chip.number} label={label} selected={selected} P={P} />
      </g>
    );
  }
  const a = pts[0];
  const b = pts[pts.length - 1];
  const wide = part.type === 'microswitch';
  return (
    <g className={`part part-${part.type}${selected ? ' is-selected' : ''}`} data-part={part.id}>
      {selected && <polyline points={pointList(path)} className="selection-glow" strokeWidth={(wide ? 3.2 : 1.4) * P} />}
      {part.type === 'wire' && <WireView points={path} color={String(part.props.color)} pitch={P} />}
      {part.type === 'resistor' && <ResistorView a={a} b={b} bands={(part.props.bands as string[]) ?? []} P={P} />}
      {part.type === 'led' && <LedView a={a} b={b} color={String(part.props.color)} sim={sim?.kind === 'led' ? sim : undefined} P={P} />}
      {part.type === 'microswitch' && <SwitchView pts={pts} pressed={!!part.props.pressed} held={!!part.props.held} P={P} />}
      {/* Wide invisible line so thin parts are easy to click. */}
      <polyline points={pointList(path)} className="hit-area" strokeWidth={(wide ? 2.4 : 1.2) * P} />
    </g>
  );
}
