/**
 * The app: a free-build sandbox. The circuit object changes in place; `version`
 * tells React to redraw. Each kind of behaviour lives in its own hook (ui/hooks).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBreadboard } from './board/breadboard';
import { attachIoBoard, DEFAULT_SETUP, setupHoles, type IoSetup } from './board/ioboard';
import { keypadSendingAfterSwitch } from './board/keypad';
import { secondClickOptions } from './components/catalog';
import { createTracker, type StepWhat } from './circuit/history';
import { snapshot } from './explain/commentary';
import { commentMsg, EL_NAME, EN_NAME, getLang, loadLang, msg, saveLang, setLang, t, type Lang, type Text } from './i18n';
import { Board, type Preview } from './ui/Board';
import { ChipCard } from './ui/ChipCard';
import { RelayCard } from './ui/RelayCard';
import { Guide } from './ui/Guide';
import { guideSeen, markGuideSeen } from './ui/guide';
import { HexCard } from './ui/HexCard';
import { loadCommentary, pushComment, saveCommentary, type CommentEntry } from './ui/commentary';
import { Connections } from './ui/Connections';
import { cardKeyAction, hasCard } from './ui/chipCardContent';
import { findings as listFindings } from './explain/warnings';
import { flaggedOf } from './ui/flagged';
import { historyShortcut } from './ui/historyKeys';
import { HINT_DELAY_MS, hintOffered, hintPlacement, type HintTarget } from './ui/hoverHint';
import { bootCircuit, browserStore } from './ui/boot';
import { describeHole, partLabel } from './ui/describe';
import { dragPath, nearestHole } from './ui/editor';
import { useClock } from './ui/hooks/useClock';
import { useEditor } from './ui/hooks/useEditor';
import { useGlobalInput } from './ui/hooks/useGlobalInput';
import { useIoSwitches } from './ui/hooks/useIoSwitches';
import { useSaves } from './ui/hooks/useSaves';
import { Inspector } from './ui/Inspector';
import { IoPanel } from './ui/IoPanel';
import { connectorDrawings } from './ui/ioLayout';
import { computeLayout } from './ui/layout';
import { PartsList } from './ui/PartsList';
import { PartsTray } from './ui/PartsTray';
import { PowerSupply } from './ui/PowerSupply';
import { SavePanel } from './ui/SavePanel';
import { ClockLine, TimeAdvanced } from './ui/TimeControls';
import { Fold } from './ui/Fold';
import { StatusLine } from './ui/StatusLine';
import { loadPanels, savePanels, type PanelId } from './ui/panels';
import { TimeGraph } from './ui/TimeGraph';
import { Warnings } from './ui/Warnings';

/** The browser's storage for the language choice, or null if this page may not use it. */
function langStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Use a language everywhere: the dictionary, <html lang>, and (if `remember`) the saved choice. */
function applyLang(lang: Lang, remember: boolean) {
  setLang(lang);
  document.documentElement.lang = lang;
  if (remember) saveLang(langStore(), lang);
}

export function App() {
  // The language first: everything below is drawn in it.
  const [lang, setLangState] = useState<Lang>(() => {
    const l = loadLang(langStore(), navigator.language);
    applyLang(l, false);
    return l;
  });
  const chooseLang = (l: Lang) => {
    if (l === getLang()) return;
    applyLang(l, true);
    setLangState(l);
  };

  // The board restored from the last visit, with the I/O board attached in its setup.
  const [start] = useState(() => {
    const b = createBreadboard();
    const st = browserStore();
    const boot = bootCircuit(b, st);
    /** The I/O board now: replaced when the setup changes. */
    const bench = { io: attachIoBoard(b, boot.setup) };
    return { board: b, store: st, boot, bench };
  });
  const { board, store, boot, bench } = start;
  const io = bench.io;
  /** Take the I/O board off and put it back in `setup` (the parts must already fit). */
  const reattach = (setup: IoSetup) => {
    bench.io.detach();
    bench.io = attachIoBoard(board, setup);
  };
  const layout = useMemo(() => computeLayout(board), [board]);
  const connectors = useMemo(() => connectorDrawings(layout, io), [layout, io]);
  const circuit = boot.circuit;

  const [version, setVersion] = useState(0);
  /** Undo and redo; the history starts empty on each visit. */
  const [history] = useState(() =>
    createTracker({
      state: () => ({ ...circuit.state(), setup: bench.io.setup }),
      restore: (s) => {
        bench.io.detach();
        circuit.restore(s);
        bench.io = attachIoBoard(board, s.setup ?? DEFAULT_SETUP);
      },
    }),
  );
  /** After any change to the circuit: record it for undo (named by `what`, or by what changed), and redraw. */
  const changed = (what?: StepWhat) => {
    history.note(what);
    setVersion((v) => v + 1);
  };
  const [message, setMessage] = useState<{ text: Text; warn: boolean }>(boot.message);
  const say = (text: Text, warn = false) => setMessage({ text, warn });

  const [powerOn, setPowerOn] = useState(false);
  const [hoverHole, setHoverHole] = useState<string | null>(null);
  const [pinnedHole, setPinnedHole] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [graphOpen, setGraphOpen] = useState(false);
  const [graphRelay, setGraphRelay] = useState<string | null>(null);
  /** The chip whose card is open, if any. */
  const [cardId, setCardId] = useState<string | null>(null);
  /** Which panels are open; remembered in the browser. */
  const [panels, setPanels] = useState(() => loadPanels(langStore()));
  const fold = (id: PanelId) => ({
    open: panels[id],
    onToggle: () =>
      setPanels((p) => {
        const next = { ...p, [id]: !p[id] };
        savePanels(langStore(), next);
        return next;
      }),
  });
  /** The guide: opens by itself on the first visit; the "?" button opens it again. */
  const [guideOpen, setGuideOpen] = useState(() => !guideSeen(langStore()));
  const closeGuide = () => {
    setGuideOpen(false);
    markGuideSeen(langStore());
  };
  /** The hex display's info panel. */
  const [hexCardOpen, setHexCardOpen] = useState(false);
  const closeHexCard = useCallback(() => setHexCardOpen(false), []);

  // "Double-click for info": shown once the pointer rests on a chip or the hex display for HINT_DELAY_MS.
  const [hint, setHint] = useState<{ x: number; y: number } | null>(null);
  const hintTimer = useRef<number | undefined>(undefined);
  const hintOn = useRef<string | null>(null);
  const hideHint = useCallback(() => {
    window.clearTimeout(hintTimer.current);
    hintOn.current = null;
    setHint(null);
  }, []);
  useEffect(() => {
    const hide = () => hideHint();
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('keydown', hide, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    return () => {
      document.removeEventListener('pointerdown', hide, true);
      document.removeEventListener('keydown', hide, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
    };
  }, [hideHint]);

  // Connection comments: on unless turned off on an earlier visit; the last ten, newest first.
  const [commentaryOn, setCommentaryOn] = useState(() => loadCommentary(langStore()));
  const [comments, setComments] = useState<CommentEntry[]>([]);
  const commentCount = useRef(0);
  const toggleCommentary = (on: boolean) => {
    setCommentaryOn(on);
    saveCommentary(langStore(), on);
  };

  const ioSwitches = useIoSwitches(say);
  const clock = useClock(circuit, io, { powerOn, ioValues: ioSwitches.values, version });
  // Switching the power off resets the keypad: it sends 0000 again.
  const keypadAction = ioSwitches.keypadAction;
  useEffect(() => {
    if (!powerOn) keypadAction({ type: 'power-off' });
  }, [powerOn]);
  const result = clock.result;
  /** The warnings, and the one whose parts are outlined on the board. */
  const findings = useMemo(() => listFindings(board, circuit.getParts(), result, powerOn, io), [board, circuit, result, powerOn, io, version]);
  const [shownWarning, setShownWarning] = useState<string | null>(null);
  const flagged = flaggedOf(findings, shownWarning, circuit.getParts());
  const editor = useEditor({
    circuit,
    powerOn,
    changed,
    say,
    io,
    comment: (c) => {
      if (!commentaryOn) return false;
      commentCount.current += 1;
      const id = commentCount.current;
      setComments((list) => pushComment(list, { id, msg: commentMsg(c) }));
      return true;
    },
  });
  const saves = useSaves({
    store,
    board,
    circuit,
    version,
    setup: io.setup,
    say,
    onLoad: (save, name) => {
      bench.io.detach();
      circuit.load(save.parts);
      bench.io = attachIoBoard(board, save.setup ?? DEFAULT_SETUP);
      clock.forget();
      editor.reset();
      setPowerOn(false);
      changed({ kind: 'loaded', name });
      say(msg('app.loaded', { name }));
    },
  });
  /** Switch the I/O board's cables. Every part stays; refused if a part is in a hole the new connectors need. */
  const changeSetup = (setup: IoSetup) => {
    if (setup === io.setup) return;
    const inTheWay = setupHoles(setup).filter((h) => circuit.occupantOf(h)?.kind === 'part');
    if (inTheWay.length > 0) return say(msg('io.setupBlocked', { setup, holes: inTheWay.slice(0, 4), more: Math.max(0, inTheWay.length - 4) }), true);
    reattach(setup);
    if (setup === 'two-cables') setHexCardOpen(false);
    changed({ kind: 'setup', setup });
    say(msg('io.setupChanged', { setup, keypad: keypadSendingAfterSwitch(setup, ioSwitches.keypad.sent) }));
  };

  /** Undo or redo one step: the board goes back, the simulation and the autosave follow. */
  const stepHistory = (dir: 'undo' | 'redo') => {
    const before = snapshot(circuit.getParts());
    const what = dir === 'undo' ? history.undo() : history.redo();
    if (!what) return;
    if (what.kind === 'cleared' || what.kind === 'loaded') clock.forget();
    if (bench.io.setup === 'two-cables') setHexCardOpen(false);
    editor.reset();
    setVersion((v) => v + 1);
    editor.reportRestore(before, msg(dir === 'undo' ? 'hist.undone' : 'hist.redone', { what }));
  };
  useGlobalInput({
    keyDown: (e: KeyboardEvent) => {
      // While the guide is open, its own keys apply and the board's shortcuts wait.
      if (guideOpen) return;
      const shortcut = historyShortcut({ key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey, target: e.target as HTMLElement | null });
      if (shortcut) {
        e.preventDefault();
        stepHistory(shortcut);
        return;
      }
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase() ?? '';
      const focus = el?.closest?.('.part-row') ? 'part-row' : tag === 'button' ? 'button' : tag === 'input' || tag === 'select' || tag === 'textarea' ? 'text' : 'other';
      const action = cardKeyAction({ key: e.key, cardOpen: cardId !== null || hexCardOpen, selectedIsChip: hasCard(editor.selected), focus });
      if (action !== 'close' && action !== 'swallow' && e.key === 'Escape' && flagged) {
        // Escape first clears the warning outline, then means what it always meant.
        e.preventDefault();
        setShownWarning(null);
        return;
      }
      if (action === 'close') {
        e.preventDefault();
        setCardId(null);
        setHexCardOpen(false);
      } else if (action === 'open' && editor.selected) {
        e.preventDefault();
        setCardId(editor.selected.id);
      } else if (action !== 'swallow') {
        editor.keyDown(e);
      }
    },
    keyUp: editor.keyUp,
    // Letting go of the mouse releases a pressed breadboard switch and a pressed I/O board switch.
    release: () => {
      editor.cancelBendDrag();
      editor.releaseSwitch();
      ioSwitches.release();
    },
  });

  const parts = circuit.getParts();
  const labels = Object.fromEntries(parts.map((p) => [p.id, partLabel(p, circuit)]));
  const selected = editor.selected;
  const cardPart = cardId ? circuit.getPart(cardId) ?? null : null;
  const closeCard = useCallback(() => setCardId(null), []);

  /** The pointer moved over `target` (null: over nothing that has a card): start, keep or hide the hint. */
  const hintMove = (e: { clientX: number; clientY: number; buttons: number }, key: string | null, target: HintTarget | null) => {
    const offered = hintOffered(target, { placing: editor.placing, dragging: !!editor.bendDrag || e.buttons !== 0, cardOpen: cardId !== null || hexCardOpen });
    if (!offered || key === null) return hideHint();
    if (hint && hintOn.current === key) return; // already showing on this one: it stays put
    window.clearTimeout(hintTimer.current);
    hintOn.current = key;
    setHint(null);
    const { clientX: x, clientY: y } = e;
    hintTimer.current = window.setTimeout(() => setHint({ x, y }), HINT_DELAY_MS);
  };

  const clearBoard = () => {
    if (parts.length === 0 || !window.confirm(t('app.confirmClear'))) return;
    circuit.clear();
    clock.forget();
    editor.reset();
    changed({ kind: 'cleared' });
    say(msg('app.cleared'));
  };

  const nextUndo = history.nextUndo();
  const nextRedo = history.nextRedo();

  const inspected = hoverHole ?? pinnedHole;
  const highlight = inspected ? board.getNode(board.nodeOfHole(inspected) as string)?.holeIds ?? [] : [];

  const pending = editor.pending;
  const preview: Preview | null =
    pending && pending.clicks.length > 0
      ? {
          from: pending.clicks[0],
          to: editor.pointer,
          options: pending.clicks.length === 1 ? secondClickOptions(pending.type, pending.clicks[0], board) : [],
          bends: pending.bends ?? [],
          kind: pending.type === 'wire' ? 'wire' : 'lead',
          color: editor.wireColor,
        }
      : null;

  const relayParts = parts.filter((p) => p.type === 'relay');
  const graphShows = relayParts.find((p) => p.id === graphRelay)?.id ?? relayParts[0]?.id ?? null;
  const cfg = board.config;

  return (
    <>
      <header className="masthead">
        <div className="masthead-row">
          {/* The wordmark: the W is the wire from the icon; screen readers hear "WireUp". */}
          <h1 className="wordmark" aria-label="WireUp">
            <svg className="wordmark-w" viewBox="-2.5 -1 62.5 57.5" aria-hidden="true" focusable="false">
              <polyline points="4,14 14,52 26,28 38,52 52,6" fill="none" stroke="#f59e0b" strokeWidth="8.75" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="44,8 53,3 56,13" fill="none" stroke="#22c55e" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="4" cy="14" r="6" fill="#9ca3af" />
            </svg>
            <span aria-hidden="true">ire</span>
            <span className="wordmark-up" aria-hidden="true">
              Up
            </span>
          </h1>
          <div className="masthead-tools">
          <button type="button" className="help-button" aria-label={t('help.open')} title={t('help.open')} aria-haspopup="dialog" onClick={() => setGuideOpen(true)} data-help="">
            ?
          </button>
          <div className="lang-switch" role="group" aria-label={t('app.language')}>
            <button type="button" lang="en" aria-pressed={lang === 'en'} onClick={() => chooseLang('en')}>
              {EN_NAME}
            </button>
            <span aria-hidden="true">|</span>
            <button type="button" lang="el" aria-pressed={lang === 'el'} onClick={() => chooseLang('el')}>
              {EL_NAME}
            </button>
          </div>
          </div>
        </div>
        <p>{t('app.tagline')}</p>
      </header>
      <main className="bench">
        <section className="workspace" aria-label={t('app.workspace')}>
          <PartsTray
            tool={editor.tool}
            onTool={editor.chooseTool}
            wireColor={editor.wireColor}
            onWireColor={editor.setWireColor}
            ledColor={editor.ledColor}
            onLedColor={editor.setLedColor}
            canRemove={!!selected}
            onRemove={() => selected && editor.removePart(selected.id)}
            canClear={parts.length > 0}
            onClear={clearBoard}
            undoTitle={nextUndo ? t('hist.undoWhat', { what: nextUndo }) : null}
            redoTitle={nextRedo ? t('hist.redoWhat', { what: nextRedo }) : null}
            onUndo={() => stepHistory('undo')}
            onRedo={() => stepHistory('redo')}
            zoom={zoom}
            onZoom={setZoom}
          />
          <StatusLine text={message.text} warn={message.warn} />
          <div className="board-scroll">
            <Board
              layout={layout}
              parts={parts}
              result={result}
              highlight={highlight}
              flagged={flagged}
              labels={labels}
              connectors={connectors}
              selectedId={editor.selectedId}
              zoom={zoom}
              placing={editor.placing}
              preview={preview}
              onHoverHole={setHoverHole}
              onPointerMoveBoard={editor.setPointer}
              onClickHole={(id, shiftKey) => {
                if (editor.swallowClick()) return;
                if (editor.clickHole(id, shiftKey)) return;
                setPinnedHole(id);
                const occ = circuit.occupantOf(id);
                editor.setSelectedId(occ?.kind === 'part' ? occ.partId : null);
              }}
              onClickPart={(id) => {
                if (!editor.swallowClick()) editor.setSelectedId(id);
              }}
              onPointerDownPart={editor.pointerDownPart}
              bendDrag={editor.bendDrag ? { partId: editor.bendDrag.partId, path: dragPath(circuit, editor.bendDrag, (h) => layout.hole.get(h)) } : null}
              onPointerDownBoard={editor.pointerDownBoard}
              onDragMove={editor.dragMove}
              onPointerUpBoard={(p) => editor.dropBendDrag(nearestHole(layout.hole, p, 2 * layout.pitch))}
              onDoubleClickCorner={editor.removeCornerAt}
              onHintMove={(e, id) => {
                const part = id ? circuit.getPart(id) : undefined;
                hintMove(e, part ? part.id : null, part ? { kind: 'part', type: part.type } : null);
              }}
              onDoubleClickCard={(id) => {
                editor.setSelectedId(id);
                setCardId(id);
              }}
              ariaLabel={t('app.boardAria', { modules: cfg.modules, columns: cfg.columns })}
            />
          </div>
          <p className="hover-info" id="hover-info">
            {inspected ? describeHole(inspected, board, circuit, result, io) : t('app.hoverHint')}
          </p>
          <Fold id="advanced" className="advanced" title={t('adv.title')} level={2} open={panels.advanced} onToggle={fold('advanced').onToggle}>
            <p className="advanced-note">{t('adv.note')}</p>
            <TimeAdvanced
              speed={clock.speed}
              paused={clock.paused}
              onSpeed={clock.setSpeed}
              onStep={clock.step}
              onResetClock={() => {
                clock.resetClock();
                say(msg('app.clockReset'));
              }}
            />
            <TimeGraph
              open={graphOpen}
              onOpen={setGraphOpen}
              relays={relayParts.map((p) => ({ id: p.id, label: labels[p.id] }))}
              relayId={graphShows}
              onRelay={setGraphRelay}
              trace={clock.trace}
              time={clock.time}
            />
          </Fold>
        </section>
        <aside className="side">
          <PowerSupply
            powerOn={powerOn}
            supply={result.supply}
            onToggle={() => {
              setPowerOn((p) => !p);
              say(msg(powerOn ? 'app.powerOff' : 'app.powerOn'));
            }}
          />
          <ClockLine time={clock.time} paused={clock.paused} onPause={clock.setPaused} />
          {result.io && (
            <IoPanel
              reading={result.io}
              values={ioSwitches.values}
              held={ioSwitches.held}
              onToggle={ioSwitches.toggle}
              onPress={ioSwitches.press}
              onRelease={ioSwitches.release}
              onToggleHold={ioSwitches.toggleHold}
              setup={io.setup}
              onSetup={changeSetup}
              keypad={ioSwitches.keypad}
              onKeypad={ioSwitches.keypadAction}
              onHexHint={(e, over) => hintMove(e, over ? 'hex' : null, over ? { kind: 'hex' } : null)}
              onOpenHexCard={() => {
                setCardId(null);
                setHexCardOpen(true);
              }}
            />
          )}
          <Warnings findings={findings} shownKey={flagged ? shownWarning : null} onShow={setShownWarning} fold={fold('warnings')} />
          <Connections on={commentaryOn} onToggle={toggleCommentary} comments={comments} onClear={() => setComments([])} fold={fold('connections')} />
          {selected && (
            <Inspector
              part={selected}
              circuit={circuit}
              result={result}
              onMove={() => editor.startMoving(selected)}
              onRemove={() => editor.removePart(selected.id)}
              onToggleHold={() => editor.toggleHold(selected)}
              onStraighten={() => editor.straighten(selected)}
              fold={fold('inspector')}
            />
          )}
          <SavePanel
            available={saves.available}
            saves={saves.saves}
            damaged={saves.damaged}
            problem={saves.problem}
            onSave={saves.saveAs}
            onLoad={saves.load}
            onDelete={saves.remove}
            onExport={saves.exportFile}
            onImport={(f) => void saves.importFile(f)}
            fold={fold('saves')}
          />
          <PartsList circuit={circuit} result={result} selectedId={editor.selectedId} onSelect={editor.setSelectedId} fold={fold('parts')} />
        </aside>
      {cardPart && cardPart.type === 'relay' && <RelayCard part={cardPart} circuit={circuit} result={result} onClose={closeCard} />}
      {cardPart && cardPart.type !== 'relay' && <ChipCard part={cardPart} circuit={circuit} result={result} onClose={closeCard} />}
      {hexCardOpen && !cardPart && <HexCard onClose={closeHexCard} />}
      {guideOpen && <Guide config={board.config} lang={lang} onLang={chooseLang} langNames={{ en: EN_NAME, el: EL_NAME }} onClose={closeGuide} />}
      {hint &&
        (() => {
          const at = hintPlacement(hint.x, hint.y, { width: window.innerWidth, height: window.innerHeight });
          return (
            <div className={`hover-hint${at.flipX ? ' flip-x' : ''}${at.flipY ? ' flip-y' : ''}`} style={{ left: at.left, top: at.top }} aria-hidden="true" data-hover-hint="">
              {t('hint.cardInfo')}
            </div>
          );
        })()}
      </main>
    </>
  );
}
