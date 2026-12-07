/** The simple computer board, drawn in 2D after its block diagram: displays, LEDs and push-buttons. */
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { INVERT_BUTTONS, type ControlName, type DatapathDisplay } from '../components/datapath';
import { t } from '../i18n';
import type { DatapathSignals, DatapathState } from '../sim/datapath';
import { hex2, segmentsOf } from './sevenSeg';

export interface DatapathBoardProps {
  state: DatapathState;
  /** Null without power. */
  signals: DatapathSignals | null;
  inverted: readonly ControlName[];
  held: readonly ControlName[];
  clkPressed: boolean;
  onPress(name: ControlName | 'CLK'): void;
  onRelease(): void;
  onToggleHold(name: ControlName): void;
  onReset(): void;
}

const W = 1510;
const H = 620;
const BUS_Y = 500;

/** Where each control input comes in from the top edge. */
const INPUT_X: Record<ControlName | 'aluMd', number> = {
  pcMd: 90,
  pcLd: 245,
  im2bus: 600,
  addrMd: 760,
  dmWr: 915,
  dmRd: 990,
  aluMd2: 1150,
  aluMd1: 1150,
  aluMd0: 1150,
  aluMd: 1150,
  accLd: 1300,
  acc2bus: 1375,
  ext2bus: 1470,
};

const SEG: Record<string, (x: number, y: number) => string> = {
  a: (x, y) => `M${x + 5} ${y + 3}h18l-3 4h-12z`,
  b: (x, y) => `M${x + 24} ${y + 4}v17l-4 3v-16z`,
  c: (x, y) => `M${x + 24} ${y + 26}v17l-4-4v-16z`,
  d: (x, y) => `M${x + 5} ${y + 44}h18l-3-4h-12z`,
  e: (x, y) => `M${x + 4} ${y + 26}v17l4-4v-16z`,
  f: (x, y) => `M${x + 4} ${y + 4}v17l4 3v-16z`,
  g: (x, y) => `M${x + 6} ${y + 23.5}l3-2.5h10l3 2.5l-3 2.5h-10z`,
};

function Digit({ x, y, ch }: { x: number; y: number; ch: string | null }) {
  const lit = ch === null ? '' : segmentsOf(ch);
  return (
    <g>
      {Object.entries(SEG).map(([s, d]) => (
        <path key={s} d={d(x, y)} className={`cb-seg${lit.includes(s) ? ' is-on' : ''}`} />
      ))}
    </g>
  );
}

function Display({ x, y, name, value, label, labelBelow = true }: { x: number; y: number; name: DatapathDisplay; value: number | null; label?: string; labelBelow?: boolean }) {
  const text = value === null ? null : hex2(value);
  return (
    <g className="cb-display" data-cb-display={name} role="img" aria-label={t('cb.display', { name: label ?? name, value: text })}>
      <rect x={x} y={y} width={66} height={52} rx={3} className="cb-display-face" />
      <Digit x={x + 4} y={y + 2} ch={text?.[0] ?? null} />
      <Digit x={x + 33} y={y + 2} ch={text?.[1] ?? null} />
      <text x={x + 33} y={labelBelow ? y + 68 : y - 8} className="cb-label">
        {label ?? name}
      </text>
    </g>
  );
}

type LedColour = 'red' | 'yellow' | 'green';

function Led({ x, y, colour, on, name, label }: { x: number; y: number; colour: LedColour; on: boolean; name: string; label?: string }) {
  return (
    <g data-cb-led={name}>
      <circle cx={x} cy={y} r={6.5} className={`cb-led cb-${colour}${on ? ' is-on' : ''}`} role="img" aria-label={t('cb.ledAria', { name, on })} />
      {label && (
        <text x={x} y={y + 18} className="cb-small">
          {label}
        </text>
      )}
    </g>
  );
}

function PushButton({ x, y, name, held, pressed, ariaLabel, onPress, onRelease, onToggleHold }: { x: number; y: number; name: string; held: boolean; pressed: boolean; ariaLabel: string; onPress(): void; onRelease(): void; onToggleHold?(): void }) {
  const keyDown = (e: KeyboardEvent) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (onToggleHold && (e.shiftKey || held)) onToggleHold();
    else onPress();
  };
  const keyUp = (e: KeyboardEvent) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    onRelease();
  };
  return (
    <g
      className={`cb-button${held ? ' is-held' : ''}${pressed ? ' is-pressed' : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={pressed || held}
      aria-label={ariaLabel}
      data-cb-button={name}
      onPointerDown={(e: PointerEvent) => {
        if (e.button !== 0) return;
        if (onToggleHold && (e.shiftKey || held)) onToggleHold();
        else onPress();
      }}
      onKeyDown={keyDown}
      onKeyUp={keyUp}
    >
      <rect x={x - 11} y={y - 11} width={22} height={22} rx={3} className="cb-button-body" />
      <circle cx={x} cy={y} r={6.5} className="cb-button-cap" />
      {held && <rect x={x - 12} y={y - 3} width={24} height={6} className="cb-tape" />}
    </g>
  );
}

const line = (points: [number, number][], key: string, cls = 'cb-wire') => <polyline key={key} points={points.map((p) => p.join(',')).join(' ')} className={cls} />;

/** A tri-state driver: a triangle pointing at the BUS. */
function Driver({ x, y, dir, name, on }: { x: number; y: number; dir: 'down' | 'left'; name: string; on: boolean }) {
  const pts = dir === 'down' ? `${x - 13},${y} ${x + 13},${y} ${x},${y + 22}` : `${x + 22},${y - 13} ${x + 22},${y + 13} ${x},${y}`;
  return (
    <g>
      <polygon points={pts} className="cb-block" />
      <Led x={dir === 'down' ? x : x + 13} y={dir === 'down' ? y + 8 : y} colour="red" on={on} name={name} />
    </g>
  );
}

export function DatapathBoard(props: DatapathBoardProps) {
  const { state, signals: s, inverted, held, clkPressed } = props;
  const on = !!s;
  const c = s?.controls;
  const lit = (n: ControlName) => on && c?.[n] === 1;
  const val = (v: number | undefined) => (on && v !== undefined ? v : null);

  const inputLabels: ReactNode[] = [];
  const top = (name: string, x: number, bottom: number) => {
    inputLabels.push(
      <g key={name}>
        <text x={x} y={16} className="cb-signal">
          {name}
        </text>
        {line([[x, 52], [x, bottom]], `w-${name}`)}
      </g>,
    );
  };
  top('pcMd', INPUT_X.pcMd, 280);
  top('pcLd', INPUT_X.pcLd, 262);
  top('im2bus', INPUT_X.im2bus, 460);
  top('addrMd', INPUT_X.addrMd, 300);
  top('dmWr', INPUT_X.dmWr, 200);
  top('dmRd', INPUT_X.dmRd, 200);
  top('aluMd', INPUT_X.aluMd, 230);
  top('accLd', INPUT_X.accLd, 262);
  top('acc2bus', INPUT_X.acc2bus, 436);
  top('ext2bus', INPUT_X.ext2bus, 484);

  const buttons = INVERT_BUTTONS.map((n) => {
    const value = c?.[n] ?? 0;
    return (
      <PushButton
        key={n}
        x={INPUT_X[n]}
        y={38}
        name={n}
        held={held.includes(n)}
        pressed={inverted.includes(n) && !held.includes(n)}
        ariaLabel={t('cb.invertAria', { name: n, value, held: held.includes(n) })}
        onPress={() => props.onPress(n)}
        onRelease={props.onRelease}
        onToggleHold={() => props.onToggleHold(n)}
      />
    );
  });

  const opBits = [3, 2, 1, 0];
  const aluBits: ControlName[] = ['aluMd2', 'aluMd1', 'aluMd0'];

  return (
    <section className={`cb-board${on ? '' : ' is-dark'}`} aria-labelledby="cb-title" data-cb-board="">
      <h2 id="cb-title" className="cb-title">
        {t('cb.title')}
        {on ? '' : t('io.noPower')}
      </h2>
      <svg className="cb-svg" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t('cb.aria')}>
        <rect x={0} y={0} width={W} height={H} rx={12} className="cb-pcb" />
        {inputLabels}

        {/* BUS */}
        {line([[20, BUS_Y], [W - 60, BUS_Y]], 'bus', 'cb-bus')}
        <text x={680} y={BUS_Y - 10} className="cb-signal cb-bus-label">
          BUS
        </text>

        {/* PC side: +1, nxtPC mux, PC */}
        <rect x={110} y={170} width={56} height={40} rx={4} className="cb-block" />
        <text x={138} y={196} className="cb-label">
          +1
        </text>
        {line([[110, 190], [30, 190], [30, 310], [50, 310]], 'w-inc')}
        {line([[320, 350], [320, 225], [166, 225], [166, 210]], 'w-pc-inc')}
        {line([[30, BUS_Y], [30, 370], [50, 370]], 'w-bus-pc')}
        <polygon points="50,280 80,300 80,380 50,400" className="cb-block" />
        <text x={58} y={318} className="cb-small">0</text>
        <text x={58} y={378} className="cb-small">1</text>
        <Led x={68} y={298} colour="yellow" on={on && c?.pcMd === 0} name="pcMd 0" />
        <Led x={68} y={392} colour="yellow" on={lit('pcMd')} name="pcMd 1" />
        {line([[80, 340], [215, 340]], 'w-nxtpc')}
        <Display x={110} y={270} name="nxtPC" value={val(s?.nxtPC)} labelBelow={false} />
        <rect x={215} y={270} width={30} height={150} className="cb-block" />
        <polygon points="222,420 230,408 238,420" className="cb-clock" />
        <Led x={230} y={262} colour="yellow" on={lit('pcLd')} name="pcLd" />
        {line([[245, 350], [390, 350]], 'w-pc')}
        <Display x={265} y={270} name="PC" value={val(state.pc)} labelBelow={false} />

        {/* IMEM */}
        <rect x={390} y={200} width={140} height={180} className="cb-block" />
        <text x={460} y={290} className="cb-label cb-big">
          IMEM
        </text>
        {line([[460, 380], [460, 400], [440, 410], [440, 560]], 'w-op')}
        {line([[460, 400], [480, 410], [480, 420], [600, 420], [600, 460]], 'w-iaddr')}
        {line([[630, 420], [690, 420], [690, 330], [700, 330]], 'w-iaddr-mux')}
        {opBits.map((b, i) => (
          <Led key={b} x={380 + i * 22} y={555} colour="green" on={!!s && ((s.opcode >> b) & 1) === 1} name={`opcode ${b}`} label={String(b)} />
        ))}
        <text x={415} y={598} className="cb-signal">
          opcode
        </text>
        <Display x={505} y={420} name="iaddr" value={val(s?.iaddr)} labelBelow={false} />
        <Driver x={600} y={462} dir="down" name="im2bus" on={lit('im2bus')} />
        {line([[600, 484], [600, BUS_Y]], 'w-im2bus')}

        {/* ADDR mux, TMP */}
        <polygon points="700,300 730,320 730,400 700,420" className="cb-block" />
        <text x={708} y={338} className="cb-small">0</text>
        <text x={708} y={398} className="cb-small">1</text>
        <Led x={718} y={318} colour="yellow" on={on && c?.addrMd === 0} name="addrMd 0" />
        <Led x={718} y={412} colour="yellow" on={lit('addrMd')} name="addrMd 1" />
        {line([[730, 360], [880, 360]], 'w-addr')}
        <Display x={745} y={290} name="ADDR" value={val(s?.addr)} labelBelow={false} />
        {line([[690, 390], [700, 390]], 'w-tmp-mux')}
        {line([[835, 430], [690, 430], [690, 390]], 'w-tmp')}
        <rect x={835} y={380} width={26} height={100} className="cb-block" />
        <polygon points="841,480 848,468 855,480" className="cb-clock" />
        {line([[848, 380], [848, 370]], 'w-tmp-up')}
        {line([[861, 440], [870, 440], [870, BUS_Y]], 'w-bus-tmp')}
        <Display x={750} y={420} name="TMP" value={val(state.tmp)} labelBelow={false} />

        {/* DM */}
        <rect x={880} y={200} width={140} height={180} className="cb-block" />
        <text x={950} y={290} className="cb-label cb-big">
          DM
        </text>
        <Led x={915} y={212} colour="yellow" on={lit('dmWr')} name="dmWr" />
        <Led x={990} y={212} colour="red" on={lit('dmRd')} name="dmRd" />
        {line([[950, 380], [950, BUS_Y]], 'w-dm-bus')}
        <Display x={965} y={410} name="BUS" value={val(s?.bus)} />
        {s?.busUndefined && (
          <text x={1000} y={BUS_Y + 20} className="cb-flag" data-cb-bus-undefined="">
            {t('cb.busUndefined')}
          </text>
        )}

        {/* ALU, ACC */}
        {line([[1080, BUS_Y], [1080, 380], [1100, 380]], 'w-bus-alu')}
        {line([[1340, 330], [1340, 240], [1080, 240], [1080, 270], [1100, 270]], 'w-acc-alu')}
        <polygon points="1100,230 1180,270 1180,390 1100,430 1100,345 1112,330 1100,315" className="cb-block" />
        <text x={1110} y={274} className="cb-small">A</text>
        <text x={1110} y={394} className="cb-small">B</text>
        <text x={1150} y={336} className="cb-label">
          ALU
        </text>
        {aluBits.map((b, i) => (
          <Led key={b} x={1130 + i * 20} y={232} colour="yellow" on={lit(b)} name={b} />
        ))}
        {line([[1180, 330], [1285, 330]], 'w-alu')}
        <Display x={1195} y={270} name="alu" value={val(s?.alu)} labelBelow={false} />
        <rect x={1285} y={260} width={30} height={140} className="cb-block" />
        <polygon points="1292,400 1300,388 1308,400" className="cb-clock" />
        <Led x={1300} y={252} colour="yellow" on={lit('accLd')} name="accLd" />
        {line([[1315, 330], [1375, 330], [1375, 436]], 'w-acc')}
        <Display x={1320} y={270} name="ACC" value={val(state.acc)} labelBelow={false} />
        <rect x={1230} y={420} width={110} height={50} rx={3} className="cb-block" />
        {line([[1340, 400], [1340, 420]], 'w-signzero')}
        <Led x={1255} y={555} colour="green" on={s?.accSign === 1} name="accSign" />
        <Led x={1315} y={555} colour="green" on={s?.accZero === 1} name="accZero" />
        {line([[1255, 470], [1255, 548]], 'w-sign')}
        {line([[1315, 470], [1315, 548]], 'w-zero')}
        <text x={1255} y={590} className="cb-signal">
          accSign
        </text>
        <text x={1325} y={598} className="cb-signal">
          accZero
        </text>
        <Driver x={1375} y={438} dir="down" name="acc2bus" on={lit('acc2bus')} />
        {line([[1375, 460], [1375, BUS_Y]], 'w-acc2bus')}

        {/* ExtBus */}
        <Driver x={W - 60} y={BUS_Y} dir="left" name="ext2bus" on={lit('ext2bus')} />
        {line([[W - 38, BUS_Y], [W - 20, BUS_Y]], 'w-ext')}
        <text x={W - 26} y={BUS_Y - 30} transform={`rotate(-90 ${W - 26} ${BUS_Y - 30})`} className="cb-signal">
          ExtBus
        </text>
        <text x={W - 150} y={BUS_Y + 38} className="cb-small cb-ext-note">
          {t('cb.extBus')}
        </text>

        {/* Reset, CLK, Cycle */}
        <PushButton x={70} y={560} name="reset" held={false} pressed={false} ariaLabel={t('cb.resetAria')} onPress={props.onReset} onRelease={() => {}} />
        <text x={70} y={598} className="cb-label">
          {t('cb.reset')}
        </text>
        <Led x={700} y={530} colour="red" on={s?.ck === 1} name="ck" />
        <PushButton x={700} y={562} name="CLK" held={false} pressed={clkPressed} ariaLabel={t('cb.clkAria', { ck: s?.ck ?? 0 })} onPress={() => props.onPress('CLK')} onRelease={props.onRelease} />
        <text x={700} y={600} className="cb-label">
          CLK
        </text>
        <Display x={760} y={530} name="Cycle" label={t('cb.cycle')} value={val(state.cycle)} labelBelow={false} />
        {line([[826, 556], [880, 556], [880, BUS_Y + 30]], 'w-ck')}
        <text x={892} y={BUS_Y + 40} className="cb-signal">
          ck
        </text>
        {buttons}
      </svg>
      <p className="cb-note">{t('cb.note')}</p>
    </section>
  );
}
