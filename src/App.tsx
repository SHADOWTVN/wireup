/** The circuit changes in place, so `version` triggers redraws. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBreadboard } from './board/breadboard';
import type { IoSetup } from './board/ioboard';
import { keypadSendingAfterSwitch } from './board/keypad';
import { secondClickOptions } from './components/catalog';
import { createTracker, type StepWhat } from './circuit/history';
import { createWorkbench } from './circuit/workbench';
import { snapshot } from './explain/commentary';
import { commentMsg, EL_NAME, EN_NAME, getLang, loadLang, msg, saveLang, setLang, t, type Lang, type Text } from './i18n';
import { Board, type Preview } from './ui/Board';
import { DatapathBoard } from './ui/DatapathBoard';
import { MemoryEditor } from './ui/MemoryEditor';
import { useDatapath } from './ui/hooks/useDatapath';
import { memoriesFromSave, type Memories } from './storage/format';
import type { SwitchValues } from './board/ioboard';
import { ChipCard } from './ui/ChipCard';
import { RelayCard } from './ui/RelayCard';
import { PartCard } from './ui/PartCard';
import { hasSimpleCard } from './ui/partCardContent';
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

function langStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function applyLang(lang: Lang, remember: boolean) {
  setLang(lang);
  document.documentElement.lang = lang;
  if (remember) saveLang(langStore(), lang);
}

export function App() {
  // Set the language before anything is drawn.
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

  const [start] = useState(() => {
    const b = createBreadboard();
    const st = browserStore();
    const boot = bootCircuit(b, st);
    return { board: b, store: st, boot, bench: createWorkbench(boot.circuit, boot.setup) };
  });
  const { board, store, boot, bench } = start;
  const io = bench.io;
  const layout = useMemo(() => computeLayout(board), [board]);
  const connectors = useMemo(() => connectorDrawings(layout, io), [layout, io]);
  const circuit = boot.circuit;

  const [version, setVersion] = useState(0);
  const [history] = useState(() => createTracker(bench));
  const changed = (what?: StepWhat) => {
    history.note(what);
    setVersion((v) => v + 1);
  };
  const [message, setMessage] = useState<{ text: Text; warn: boolean }>(boot.message);
  const say = (text: Text, warn = false) => setMessage({ text, warn });
  const replaced = (what: StepWhat, text: Text) => {
    clock.forget();
    editor.reset();
    changed(what);
    say(text);
  };

  const [powerOn, setPowerOn] = useState(false);
  const [hoverHole, setHoverHole] = useState<string | null>(null);
  const [pinnedHole, setPinnedHole] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [graphOpen, setGraphOpen] = useState(false);
  const [graphRelay, setGraphRelay] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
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
  const [guideOpen, setGuideOpen] = useState(() => !guideSeen(langStore()));
  const closeGuide = () => {
    setGuideOpen(false);
    markGuideSeen(langStore());
  };
  const [hexCardOpen, setHexCardOpen] = useState(false);
  const closeHexCard = useCallback(() => setHexCardOpen(false), []);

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

  const [commentaryOn, setCommentaryOn] = useState(() => loadCommentary(langStore()));
  const [comments, setComments] = useState<CommentEntry[]>([]);
  const commentCount = useRef(0);
  const toggleCommentary = (on: boolean) => {
    setCommentaryOn(on);
    saveCommentary(langStore(), on);
  };

  const ioSwitches = useIoSwitches(say);
  // The simple computer board's outputs reach the bench as I/O board outputs.
  const [boardOutputs, setBoardOutputs] = useState<SwitchValues['board']>({});
  const ioValues = useMemo<SwitchValues>(() => ({ ...ioSwitches.values, board: boardOutputs }), [ioSwitches.values, boardOutputs]);
  const clock = useClock(circuit, io, { powerOn, ioValues, version });
  // Power off resets the keypad.
  const keypadAction = ioSwitches.keypadAction;
  useEffect(() => {
    if (!powerOn) keypadAction({ type: 'power-off' });
  }, [powerOn]);
  const result = clock.result;
  const datapath = useDatapath({ reading: result.io, active: io.setup === 'computer-board', keypad: ioSwitches.keypad.sent, initial: boot.memories, say });
  useEffect(() => setBoardOutputs(datapath.outputs), [datapath.outputs]);
  const boardWarning = datapath.warning;
  const findings = useMemo(
    () => listFindings(board, circuit.getParts(), boardWarning ? { ...result, allWarnings: [...result.allWarnings, boardWarning] } : result, powerOn, io),
    [board, circuit, result, powerOn, io, version, boardWarning],
  );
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
    memories: datapath.memories,
    say,
    onLoad: (save, name) => {
      bench.load(save);
      datapath.loadMemories(memoriesFromSave(save.datapath) as Memories);
      setPowerOn(false);
      replaced({ kind: 'loaded', name }, msg('app.loaded', { name }));
    },
  });
  const changeSetup = (setup: IoSetup) => {
    if (setup === io.setup) return;
    const r = bench.switchSetup(setup);
    if (!r.ok) return say(msg('io.setupBlocked', { setup, holes: r.inTheWay.slice(0, 4), more: Math.max(0, r.inTheWay.length - 4) }), true);
    if (setup === 'two-cables') setHexCardOpen(false);
    changed({ kind: 'setup', setup });
    say(msg('io.setupChanged', { setup, keypad: keypadSendingAfterSwitch(setup, ioSwitches.keypad.sent) }));
  };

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
      const action = cardKeyAction({ key: e.key, cardOpen: cardId !== null || hexCardOpen, selectedIsChip: hasCard(editor.selected), midPlacement: editor.midPlacement, focus });
      if (action !== 'close' && action !== 'swallow' && e.key === 'Escape' && flagged) {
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
    release: () => {
      editor.cancelBendDrag();
      editor.releaseSwitch();
      ioSwitches.release();
      datapath.release();
    },
  });

  const parts = circuit.getParts();
  const labels = Object.fromEntries(parts.map((p) => [p.id, partLabel(p, circuit)]));
  const selected = editor.selected;
  const cardPart = cardId ? circuit.getPart(cardId) ?? null : null;
  const closeCard = useCallback(() => setCardId(null), []);

  const hintMove = (e: { clientX: number; clientY: number; buttons: number }, key: string | null, target: HintTarget | null) => {
    const offered = hintOffered(target, { midPlacement: editor.midPlacement, dragging: !!editor.bendDrag || e.buttons !== 0, cardOpen: cardId !== null || hexCardOpen });
    if (!offered || key === null) return hideHint();
    if (hint && hintOn.current === key) return;
    window.clearTimeout(hintTimer.current);
    hintOn.current = key;
    setHint(null);
    const { clientX: x, clientY: y } = e;
    hintTimer.current = window.setTimeout(() => setHint({ x, y }), HINT_DELAY_MS);
  };

  const clearBoard = () => {
    if (parts.length === 0 || !window.confirm(t('app.confirmClear'))) return;
    circuit.clear();
    replaced({ kind: 'cleared' }, msg('app.cleared'));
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
          <p className="tray-note">{t('tray.cardNote')}</p>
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
              midPlacement={editor.midPlacement}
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
          {io.setup === 'computer-board' && (
            <>
              <DatapathBoard
                state={datapath.state}
                signals={datapath.signals}
                inverted={datapath.inverted}
                held={datapath.held}
                clkPressed={datapath.clkPressed}
                onPress={datapath.press}
                onRelease={datapath.release}
                onToggleHold={datapath.toggleHold}
                onReset={datapath.reset}
              />
              <MemoryEditor
                memories={datapath.memories}
                pc={datapath.signals ? datapath.state.pc : null}
                addr={datapath.signals ? datapath.signals.addr : null}
                onWrite={datapath.setWord}
                onClear={datapath.clearMemories}
                say={say}
              />
            </>
          )}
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
      {cardPart && hasSimpleCard(cardPart.type) && <PartCard part={cardPart} circuit={circuit} result={result} onClose={closeCard} />}
      {cardPart && cardPart.type !== 'relay' && !hasSimpleCard(cardPart.type) && <ChipCard part={cardPart} circuit={circuit} result={result} onClose={closeCard} />}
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
