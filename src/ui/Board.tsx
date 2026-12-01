/** The breadboard as an SVG drawing: how things look, never how they behave. */
import { memo, useRef, type MouseEvent, type PointerEvent } from 'react';
import type { Part } from '../components/catalog';
import type { BenchResult } from '../sim/bench';
import { bendTarget, type BendTarget } from './editor';
import { doubleClickAction } from './chipCardContent';
import { numbersOverRibbons, type ConnectorDrawing } from './ioLayout';
import type { Layout, Point } from './layout';
import { drawingOrder } from './order';
import { LED_COLORS, PartView, pointList, WIRE_COLORS, WireView } from './parts';

/** The board itself: bodies, printed lines, labels and holes. Drawn once. */
const StaticBoard = memo(function StaticBoard({ layout }: { layout: Layout }) {
  const P = layout.pitch;
  const s = 0.44 * P;
  return (
    <g className="layer-board">
      {layout.moduleBodies.map((b) => (
        <g key={`m${b.module}`}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={0.6 * P} className="bb-body" />
          <rect x={b.x} y={b.channelY} width={b.w} height={b.channelH} className="bb-channel" />
        </g>
      ))}
      {layout.railBodies.map((r) => (
        <g key={`r${r.module}`}>
          <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={0.5 * P} className="bb-body bb-rail" />
          {r.segments.map(([x1, x2], i) => (
            <g key={i}>
              <line x1={x1} x2={x2} y1={r.redLineY} y2={r.redLineY} className="rail-line rail-red" />
              <line x1={x1} x2={x2} y1={r.blueLineY} y2={r.blueLineY} className="rail-line rail-blue" />
            </g>
          ))}
          {r.signXs.map((sx, i) => (
            <g key={`s${i}`}>
              <text x={sx} y={r.plusY} className="rail-sign rail-sign-plus">+</text>
              <text x={sx} y={r.minusY} className="rail-sign rail-sign-minus">−</text>
            </g>
          ))}
        </g>
      ))}
      {layout.labels.map((l, i) => (
        <text key={i} x={l.x} y={l.y} className={`bb-label bb-label-${l.kind}`}>
          {l.text}
        </text>
      ))}
      {[...layout.hole].map(([id, p]) => (
        <rect key={id} x={p.x - s / 2} y={p.y - s / 2} width={s} height={s} rx={0.06 * P} className="hole" data-hole={id} />
      ))}
    </g>
  );
});

function Defs() {
  return (
    <defs>
      {Object.entries(LED_COLORS).map(([name, c]) => (
        <g key={name}>
          <radialGradient id={`led-glow-${name}`}>
            <stop offset="0%" stopColor={c.glowCore} stopOpacity={0.95} />
            <stop offset="45%" stopColor={c.glow} stopOpacity={0.55} />
            <stop offset="100%" stopColor={c.glow} stopOpacity={0} />
          </radialGradient>
          <radialGradient id={`led-dome-${name}`} cx="38%" cy="35%" r="70%">
            <stop offset="0%" stopColor={c.domeLight} />
            <stop offset="60%" stopColor={c.dome} />
            <stop offset="100%" stopColor={c.domeDark} />
          </radialGradient>
        </g>
      ))}
      <radialGradient id="led-glow-hot">
        <stop offset="0%" stopColor="#fff1e0" stopOpacity={1} />
        <stop offset="40%" stopColor="#ff6a2a" stopOpacity={0.7} />
        <stop offset="100%" stopColor="#ff3b1f" stopOpacity={0} />
      </radialGradient>
    </defs>
  );
}

/** What to draw while a part is being placed. */
export interface Preview {
  /** The first hole clicked. */
  from: string;
  /** Where the pointer is now, in board units. */
  to: Point | null;
  /** Holes that would be accepted as the next click (for switches). */
  options: string[];
  /** For wires: corners placed so far. */
  bends: string[];
  /** 'wire' draws a coloured line; other parts a thin grey lead. */
  kind: 'wire' | 'lead';
  color: string;
}

export interface BoardProps {
  layout: Layout;
  parts: Part[];
  result: BenchResult;
  /** Holes to outline as one connected group. */
  highlight: string[];
  /** What the chosen warning is about: parts and pin holes, outlined (no text). */
  flagged?: { parts: string[]; holes: string[] } | null;
  /** Display names, e.g. { 'ic7408-3': 'U1' }. */
  labels: Record<string, string>;
  /** The I/O board's ribbon connectors, if attached. */
  connectors: ConnectorDrawing[];
  selectedId: string | null;
  zoom: number;
  /** True while placing or moving a part: clicks go to holes, not parts. */
  placing: boolean;
  preview: Preview | null;
  onHoverHole(holeId: string | null): void;
  onClickHole(holeId: string, shiftKey: boolean): void;
  onClickPart(partId: string): void;
  /** Pointer pressed on a part (used to press switches). */
  onPointerDownPart(partId: string, shiftKey: boolean): void;
  onPointerMoveBoard(point: Point): void;
  /** A wire being reshaped: its path while the drag lasts. */
  bendDrag: { partId: string; path: Point[] } | null;
  /** Pointer pressed anywhere on the board; `press` is set when it grabbed the selected wire. */
  onPointerDownBoard(press: { partId: string; target: BendTarget } | null, screen: Point): void;
  /** Pointer moved with the button down. */
  onDragMove(point: Point, screen: Point): void;
  onPointerUpBoard(point: Point): void;
  onDoubleClickCorner(partId: string, index: number): void;
  /** A chip was double-clicked (not while placing): open its card. */
  onDoubleClickCard(partId: string): void;
  /** The pointer moved over the board: the part under it (null if none), for the hover hint. */
  onHintMove(e: { clientX: number; clientY: number; buttons: number }, partId: string | null): void;
  ariaLabel: string;
}

export function Board(props: BoardProps) {
  const { layout, parts, result, highlight, selectedId, zoom, placing, preview, ariaLabel } = props;
  const P = layout.pitch;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const target = (e: MouseEvent | PointerEvent) => e.target as Element;

  // Convert screen coordinates to board units.
  const toBoard = (e: MouseEvent): Point | null => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };

  let previewDrawing = null;
  if (preview) {
    const a = layout.hole.get(preview.from);
    if (a) {
      previewDrawing = (
        <>
          <circle cx={a.x} cy={a.y} r={0.45 * P} className="preview-start" />
          {preview.options.map((id) => {
            const o = layout.hole.get(id);
            return o ? <circle key={id} cx={o.x} cy={o.y} r={0.45 * P} className="preview-option" /> : null;
          })}
          {(() => {
            const corners = preview.bends.map((id) => layout.hole.get(id)).filter((p): p is Point => !!p);
            const path = [a, ...corners, ...(preview.to ? [preview.to] : [])];
            return (
              <>
                {path.length > 1 && (
                  <polyline
                    points={pointList(path)}
                    stroke={preview.kind === 'wire' ? WIRE_COLORS[preview.color] ?? WIRE_COLORS.red : '#7d8a8c'}
                    strokeWidth={(preview.kind === 'wire' ? 0.42 : 0.16) * P}
                    className="preview-line"
                  />
                )}
                {corners.map((c, i) => (
                  <circle key={i} cx={c.x} cy={c.y} r={0.3 * P} className="preview-corner" />
                ))}
              </>
            );
          })()}
        </>
      );
    }
  }

  // The selected wire's corners, as handles to drag (not while placing).
  const selectedWire = !placing ? parts.find((p) => p.id === selectedId && p.type === 'wire') : undefined;
  const wirePath = (part: Part): Point[] =>
    [part.pins.end1, ...((part.props.bends as string[] | undefined) ?? []), part.pins.end2].map((h) => layout.hole.get(h) as Point);
  const handlePath = selectedWire ? props.bendDrag?.path ?? wirePath(selectedWire) : null;

  let outline = null;
  if (highlight.length > 0) {
    const pts = highlight.map((id) => layout.hole.get(id)).filter((p) => !!p) as { x: number; y: number }[];
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const pad = 0.48 * P;
    outline = (
      <rect
        x={Math.min(...xs) - pad}
        y={Math.min(...ys) - pad}
        width={Math.max(...xs) - Math.min(...xs) + 2 * pad}
        height={Math.max(...ys) - Math.min(...ys) + 2 * pad}
        rx={0.4 * P}
        className="strip-highlight"
      />
    );
  }

  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      ref={svgRef}
      className={`board-svg${placing ? ' is-placing' : ''}`}
      style={{ width: `${zoom * 100}%` }}
      role="img"
      aria-label={ariaLabel}
      // Focusable, so that after a click on the board the keyboard (Enter, Delete, Space) talks to the board, not to the last button clicked.
      tabIndex={0}
      onMouseOver={(e: MouseEvent) => {
        const id = target(e).getAttribute('data-hole');
        if (id) props.onHoverHole(id);
      }}
      onMouseLeave={() => props.onHoverHole(null)}
      onPointerLeave={(e: PointerEvent) => props.onHintMove(e, null)}
      onMouseMove={(e: MouseEvent) => {
        if (!preview) return;
        const p = toBoard(e);
        if (p) props.onPointerMoveBoard(p);
      }}
      onPointerDown={(e: PointerEvent) => {
        svgRef.current?.focus({ preventScroll: true });
        if (e.button !== 0 || placing) return;
        const screen = { x: e.clientX, y: e.clientY };
        const corner = target(e).closest('[data-corner]');
        const partEl = target(e).closest('[data-part]');
        const p = toBoard(e);
        let press: { partId: string; target: BendTarget } | null = null;
        if (selectedWire && corner) press = { partId: selectedWire.id, target: { kind: 'corner', index: Number(corner.getAttribute('data-corner')) } };
        else if (selectedWire && p && partEl?.getAttribute('data-part') === selectedWire.id) {
          const t = bendTarget(wirePath(selectedWire), p, 0.6 * P);
          if (t) press = { partId: selectedWire.id, target: t };
        }
        props.onPointerDownBoard(press, screen);
        if (partEl) props.onPointerDownPart(partEl.getAttribute('data-part') as string, e.shiftKey);
      }}
      onPointerMove={(e: PointerEvent) => {
        props.onHintMove(e, target(e).closest('[data-part]')?.getAttribute('data-part') ?? null);
        if (!(e.buttons & 1) || placing) return;
        const p = toBoard(e);
        if (p) props.onDragMove(p, { x: e.clientX, y: e.clientY });
      }}
      onPointerUp={(e: PointerEvent) => {
        if (e.button !== 0) return;
        const p = toBoard(e);
        if (p) props.onPointerUpBoard(p);
      }}
      onDoubleClick={(e: MouseEvent) => {
        const corner = target(e).closest('[data-corner]');
        const partId = target(e).closest('[data-part]')?.getAttribute('data-part') ?? null;
        const partType = partId ? parts.find((p) => p.id === partId)?.type ?? null : null;
        const action = doubleClickAction({ onCorner: !!(corner && selectedWire), partType, placing });
        if (action === 'remove-corner' && corner && selectedWire) props.onDoubleClickCorner(selectedWire.id, Number(corner.getAttribute('data-corner')));
        else if (action === 'open-card' && partId) props.onDoubleClickCard(partId);
      }}
      onClick={(e: MouseEvent) => {
        const partEl = placing ? null : target(e).closest('[data-part]');
        if (partEl) return props.onClickPart(partEl.getAttribute('data-part') as string);
        const id = target(e).getAttribute('data-hole');
        if (id) props.onClickHole(id, e.shiftKey);
      }}
    >
      <Defs />
      <StaticBoard layout={layout} />
      <g className="layer-highlight">{outline}</g>
      <g className="layer-fixed">
        {props.connectors.map((c) => (
          <g key={c.id} className="io-connector">
            <rect x={c.x0 + 0.4 * P} y={0} width={c.x1 - c.x0 - 0.8 * P} height={c.yTop} className="ribbon" />
            <rect x={c.x0} y={c.yTop} width={c.x1 - c.x0} height={c.yBottom - c.yTop} rx={0.25 * P} className="connector-body" />
            <rect x={c.x0 + 0.12 * P} y={c.yTop + 0.12 * P} width={c.x1 - c.x0 - 0.24 * P} height={c.yBottom - c.yTop - 0.24 * P} rx={0.12 * P} className="connector-label" />
            {c.labels.map((l, i) => {
              // A complement ("A̅"): the letter with a real bar over it, which stays visible when small.
              const bar = l.text.endsWith('\u0305');
              const text = bar ? l.text.slice(0, -1) : l.text;
              const mid = (c.yTop + c.yBottom) / 2;
              return (
                <g key={i}>
                  <text x={l.x} y={mid} className={`connector-text${text.length > 2 ? ' is-long' : text.length > 1 ? ' is-two' : ''}`}>
                    {text}
                  </text>
                  {bar && <line x1={l.x - 0.24 * P} x2={l.x + 0.24 * P} y1={mid - 0.42 * P} y2={mid - 0.42 * P} className="connector-bar" />}
                </g>
              );
            })}
          </g>
        ))}
        {/* The column numbers under the ribbons, drawn again on top so the cables never hide them. */}
        {numbersOverRibbons(layout, props.connectors).map((l) => (
          <text key={`n${l.x}`} x={l.x} y={l.y} className="bb-label bb-label-col is-over-ribbon">
            {l.text}
          </text>
        ))}
        {layout.fixedWires.map((w) => (
          <g key={w.id} className="fixed-wire">
            <WireView points={[w.a, w.b]} color={w.color} pitch={P} />
          </g>
        ))}
      </g>
      <g className="layer-parts">
        {drawingOrder(parts).map((part) => (
          <PartView
            key={part.id}
            part={part}
            layout={layout}
            sim={result.element(part.id)}
            selected={part.id === selectedId}
            label={props.labels[part.id] ?? ''}
            energized={props.result.relays?.[part.id]?.energized}
            shape={props.bendDrag?.partId === part.id ? props.bendDrag.path : undefined}
          />
        ))}
      </g>
      {handlePath && (
        <g className="layer-handles">
          {handlePath.slice(1, -1).map((c, i) => (
            <circle key={i} cx={c.x} cy={c.y} r={0.38 * P} className="bend-handle" data-corner={i} />
          ))}
        </g>
      )}
      {props.flagged && (
        <g className="layer-flagged" data-flagged="">
          {props.flagged.parts.map((id) => {
            const part = parts.find((p) => p.id === id);
            if (!part) return null;
            if (part.type === 'wire') {
              const pts = wirePath(part);
              return <polyline key={id} points={pts.map((q) => `${q.x},${q.y}`).join(' ')} className="flag-wire" style={{ strokeWidth: 0.9 * P }} data-flag-part={id} />;
            }
            const pts = Object.values(part.pins).map((h) => layout.hole.get(h)).filter((q): q is Point => !!q);
            const xs = pts.map((q) => q.x);
            const ys = pts.map((q) => q.y);
            const pad = 0.7 * P;
            return (
              <rect
                key={id}
                x={Math.min(...xs) - pad}
                y={Math.min(...ys) - pad}
                width={Math.max(...xs) - Math.min(...xs) + 2 * pad}
                height={Math.max(...ys) - Math.min(...ys) + 2 * pad}
                rx={0.4 * P}
                className="flag-outline"
                data-flag-part={id}
              />
            );
          })}
          {props.flagged.holes.map((h) => {
            const q = layout.hole.get(h);
            return q ? <circle key={h} cx={q.x} cy={q.y} r={0.55 * P} className="flag-pin" data-flag-hole={h} /> : null;
          })}
        </g>
      )}
      <g className="layer-preview">{previewDrawing}</g>
    </svg>
  );
}
