/** The trainer board panel: the cable setup, LEDs, 7-segment display, switches, hex display and keypad; dark without power. */
import type { KeyboardEvent, PointerEvent } from 'react';
import { connectedSwitches, display, IO_SETUPS, MEMORY_SWITCHES, setupConnects, SWITCHES, type IoSetup, type SwitchName, type SwitchValues } from '../board/ioboard';
import { hexDigits, hexScreen } from '../board/hexDisplay';
import { digitOfKey, KEYPAD_ROWS, keypadActionOfKey, keypadPress, type KeypadAction, type KeypadState } from '../board/keypad';
import { t } from '../i18n';
import { withEnterHint } from './hoverHint';
import type { IoReading } from '../sim/bench';

export interface IoPanelProps {
  reading: IoReading;
  values: SwitchValues;
  held: SwitchName[];
  onToggle(name: SwitchName): void;
  onPress(name: SwitchName): void;
  onRelease(): void;
  onToggleHold(name: SwitchName): void;
  /** How the trainer board is cabled, and a request to change it. */
  setup: IoSetup;
  onSetup(setup: IoSetup): void;
  keypad: KeypadState;
  onKeypad(action: KeypadAction): void;
  /** Double-click on the hex display: its info panel. */
  onOpenHexCard(): void;
  /** The pointer moved over the hex display (true) or left it (false), for the hover hint. */
  onHexHint(e: { clientX: number; clientY: number; buttons: number }, over: boolean): void;
}

/** The two setups, as a pair of buttons. */
function SetupPicker({ setup, onSetup }: { setup: IoSetup; onSetup(s: IoSetup): void }) {
  return (
    <div className="io-setup" role="group" aria-label={t('io.setup')}>
      <span className="io-setup-label" aria-hidden="true">
        {t('io.setup')}:
      </span>
      {/* The buttons sit side by side when they fit, one under the other when not; a label never breaks. */}
      <span className="io-setup-buttons">
        {IO_SETUPS.map((s) => (
          <button key={s} type="button" className="io-setup-button" data-io-setup={s} aria-pressed={setup === s} title={t('io.setupTitle', { setup: s })} aria-description={t('io.setupTitle', { setup: s })} onClick={() => onSetup(s)}>
            {t('io.setupName', { setup: s })}
          </button>
        ))}
      </span>
    </div>
  );
}

/**
 * The hex display: line 1 shows the circuit's 16 inputs as four hex digits (frozen while typing on
 * the keypad), line 2 what the keypad sends, once ENTER has been pressed. Dark without power.
 */
function HexView({ live, keypad, powered, connected, onOpen, onHint }: { live: string; keypad: KeypadState; powered: boolean; connected: boolean; onOpen(): void; onHint: IoPanelProps['onHexHint'] }) {
  const screen = hexScreen(keypad, live);
  const aria = !powered ? t('io.hexDark') : t('io.hexAria', { circuit: screen.circuit, keypad: screen.keypad?.trim() ? screen.keypad.trimEnd() : null });
  const line = (n: 0 | 1, label: string, chars: string) => (
    <div className="hex-line">
      <span className="hex-label">{label}</span>
      <span className="hex-digits">
        {[...chars, ' '].map((ch, i) => (
          <span key={i} className="hex-cell" data-hex-cell={`${n}:${i}`}>
            {ch}
            {screen.cursor.line === n && screen.cursor.index === i && <span className="hex-cursor" aria-hidden="true" />}
          </span>
        ))}
      </span>
    </div>
  );
  return (
    <div
      className={`hex-module${powered ? '' : ' is-dark'}${connected ? '' : ' is-unconnected'}`}
      role="img"
      aria-label={withEnterHint(connected ? aria : `${aria}. ${t('io.notInSetup')}`)}
      title={connected ? undefined : t('io.notInSetup')}
      tabIndex={0}
      onDoubleClick={onOpen}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'Enter') return;
        // The display's own key: keep it from the board's Enter (which opens a selected chip's card).
        e.preventDefault();
        e.stopPropagation();
        onOpen();
      }}
      onPointerMove={(e: PointerEvent) => onHint(e, true)}
      onPointerLeave={(e: PointerEvent) => onHint(e, false)}
      data-hex=""
    >
      <div className="hex-screen">
        {powered ? line(0, t('io.hexCircuit'), screen.circuit) : <div className="hex-line" />}
        {powered && screen.keypad !== null ? line(1, t('io.hexKeypad'), screen.keypad) : <div className="hex-line" />}
      </div>
    </div>
  );
}

/** The keypad: 16 keys and ENTER. What it types shows on the hex display's second line. */
function KeypadView({ powered, connected, live, onKeypad }: { powered: boolean; connected: boolean; live: string; onKeypad(a: KeypadAction): void }) {
  const act = (a: KeypadAction) => {
    const press = keypadPress(powered, live, a);
    if (press) onKeypad(press);
  };
  const keyDown = (e: KeyboardEvent) => {
    const a = keypadActionOfKey(e.key);
    if (!a) return;
    // The keypad's own: keep it from the board's shortcuts (Enter, Delete...).
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) act(a);
  };
  return (
    <div
      className={`keypad-area${connected ? '' : ' is-unconnected'}`}
      role="group"
      aria-label={connected ? t('io.keypadAria') : `${t('io.keypadAria')} ${t('io.notInSetup')}`}
      title={connected ? undefined : t('io.notInSetup')}
      tabIndex={0}
      onKeyDown={keyDown}
      data-keypad=""
    >
      <div className="keypad">
        {KEYPAD_ROWS.flat().map((key) => (
          <button key={key} type="button" tabIndex={-1} className="keypad-key" data-keypad-key={key} aria-label={t('io.keyAria', { key, types: digitOfKey(key) })} onClick={() => act({ type: 'key', key })}>
            {key}
            {digitOfKey(key) !== key && <span className="keypad-alt">{digitOfKey(key)}</span>}
          </button>
        ))}
      </div>
      <button type="button" tabIndex={-1} className="keypad-enter" data-keypad-key="ENTER" onClick={() => act({ type: 'enter' })}>
        ENTER
      </button>
    </div>
  );
}

/** Segment layout: a top, b upper right, c lower right, d bottom, e lower left, f upper left, g middle. */
const SEGMENTS: { id: string; x: number; y: number; w: number; h: number }[] = [
  { id: 'a', x: 8, y: 2, w: 24, h: 5 },
  { id: 'b', x: 33, y: 7, w: 5, h: 24 },
  { id: 'c', x: 33, y: 37, w: 5, h: 24 },
  { id: 'd', x: 8, y: 61, w: 24, h: 5 },
  { id: 'e', x: 2, y: 37, w: 5, h: 24 },
  { id: 'f', x: 2, y: 7, w: 5, h: 24 },
  { id: 'g', x: 8, y: 31.5, w: 24, h: 5 },
];

export function IoPanel({ reading, values, held, onToggle, onPress, onRelease, onToggleHold, setup, onSetup, keypad, onKeypad, onOpenHexCard, onHexHint }: IoPanelProps) {
  const on = (st?: string) => reading.powered && st === 'on';
  const connects = setupConnects(setup);
  const segmentsLit = [...SEGMENTS.map((s) => s.id), 'DP'].filter((id) => on(reading.segments[id]));
  const isMemory = (n: SwitchName) => MEMORY_SWITCHES.includes(n);
  const wired = (n: SwitchName) => connectedSwitches(setup).includes(n);
  const live = hexDigits(reading.hex);

  const keyDown = (name: SwitchName) => (e: KeyboardEvent) => {
    if (isMemory(name) || (e.key !== ' ' && e.key !== 'Enter')) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (e.shiftKey || held.includes(name)) onToggleHold(name);
    else onPress(name);
  };
  const keyUp = (name: SwitchName) => (e: KeyboardEvent) => {
    if (isMemory(name) || (e.key !== ' ' && e.key !== 'Enter')) return;
    e.preventDefault();
    e.stopPropagation();
    onRelease();
  };

  return (
    <section className={`io-board${reading.powered ? '' : ' is-dark'}`} aria-labelledby="io-title">
      <div className="io-head">
        <h2 id="io-title" className="io-title">
          {t('io.title')}
          {reading.powered ? '' : t('io.noPower')}
        </h2>
        <SetupPicker setup={setup} onSetup={onSetup} />
      </div>
      <div className="io-outputs">
        <div className="io-leds" role="group" aria-label={t('io.ledsAria')}>
          {['0', '1', '2', '3', '4', '5', '6', '7'].map((n) => (
            <span key={n} className="io-led-cell">
              <span className={`io-led io-red${on(reading.leds[n]) ? ' is-on' : ''}`} data-io-led={n} aria-label={t('io.ledAria', { n, on: on(reading.leds[n]) })} role="img" />
              <span className="io-led-label">{n}</span>
            </span>
          ))}
        </div>
        <svg
          className={`io-seg${connects.segments ? '' : ' is-unconnected'}`}
          viewBox="0 0 46 70"
          role="img"
          aria-label={`${segmentsLit.length ? t('io.displayOn', { segments: segmentsLit.join(', ') }) : t('io.displayOff')}${connects.segments ? '' : `. ${t('io.notInSetup')}`}`}
        >
          {!connects.segments && <title>{t('io.notInSetup')}</title>}
          <rect x={0} y={0} width={46} height={70} rx={3} className="io-seg-face" />
          {SEGMENTS.map((s) => (
            <rect key={s.id} x={s.x} y={s.y} width={s.w} height={s.h} rx={2} className={`io-seg-bar${on(reading.segments[s.id]) ? ' is-on' : ''}`} data-seg={s.id} />
          ))}
          <circle cx={41.5} cy={64} r={2.6} className={`io-seg-bar${on(reading.segments.DP) ? ' is-on' : ''}`} data-seg="DP" />
        </svg>
      </div>
      <div className="io-switches" role="group" aria-label={t('io.switchesAria')}>
        {SWITCHES.map((name) => {
          const v = values[name];
          const isHeld = held.includes(name);
          return (
            <div key={name} className={`io-switch${wired(name) ? '' : ' is-unconnected'}`} title={wired(name) ? undefined : t('io.notInSetup')} data-io-switch-cell={name}>
              <span className="io-status">
                <span className={`io-led io-green${reading.powered && v === 1 ? ' is-on' : ''}`} aria-hidden="true" />
                <span className="io-led-label">{name}</span>
              </span>
              <span className="io-status">
                <span className={`io-led io-yellow${reading.powered && v === 0 ? ' is-on' : ''}`} aria-hidden="true" />
                <span className="io-led-label">{display(`${name}'`)}</span>
              </span>
              <button
                type="button"
                className={`io-button${isHeld ? ' is-held' : ''}`}
                data-io-switch={name}
                aria-pressed={v === 1}
                aria-label={`${t('io.switchAria', { name, memory: isMemory(name), value: v, held: isHeld })}${wired(name) ? '' : `. ${t('io.notInSetup')}`}`}
                onClick={isMemory(name) ? () => onToggle(name) : undefined}
                onPointerDown={
                  isMemory(name)
                    ? undefined
                    : (e: PointerEvent) => {
                        if (e.button !== 0) return;
                        if (e.shiftKey || isHeld) onToggleHold(name);
                        else onPress(name);
                      }
                }
                onKeyDown={keyDown(name)}
                onKeyUp={keyUp(name)}
              >
                {isHeld && <span className="io-tape" aria-hidden="true" />}
              </button>
            </div>
          );
        })}
      </div>
      <p className="io-note">{t('io.note')}</p>
      <div className="io-hex-keypad">
        <HexView live={live} keypad={keypad} powered={reading.powered} connected={connects.hexDisplay} onOpen={onOpenHexCard} onHint={onHexHint} />
        <KeypadView powered={reading.powered} connected={connects.keypad} live={live} onKeypad={onKeypad} />
      </div>
      <p className="io-note">{t('io.keypadNote')}</p>
    </section>
  );
}
