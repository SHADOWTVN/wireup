/** Editing the board: tools, placing, moving, removing, switches, wire corners and keys (rules in ui/editor.ts). */
import { useEffect, useRef, useState } from 'react';
import type { IoBoard } from '../../board/ioboard';
import type { Circuit } from '../../circuit/circuit';
import type { ComponentType, Part, PartProps } from '../../components/catalog';
import { partRef } from '../../circuit/labels';
import { explainChange, snapshot, type Commentary } from '../../explain/commentary';
import { commentMsg, msg, type Msg, type Text } from '../../i18n';
import {
  cancelBendDrag,
  clickHole,
  finishBendDrag,
  firstInstruction,
  movedEnough,
  pendingAfterRemove,
  removeCorner,
  removeLastBend,
  startBendDrag,
  startMove,
  type BendDrag,
  type BendOutcome,
  type BendTarget,
  type Pending,
  type Tool,
} from '../editor';
import type { Point } from '../layout';
import { powerReminder, type PowerReminder } from '../powerReminder';

export interface EditorOptions {
  circuit: Circuit;
  powerOn: boolean;
  /** Call after changing the circuit, so the screen redraws. */
  changed(): void;
  say(text: Text, warn?: boolean): void;
  /** The I/O board, so comments can name its switches and LEDs. */
  io?: IoBoard;
  /** A part was placed, moved or removed: its comment. Returns true if kept, and the status line shows it. */
  comment?(c: Commentary): boolean;
}

export function useEditor({ circuit, powerOn, changed, say, io, comment }: EditorOptions) {
  const [tool, setTool] = useState<Tool>('select');
  const [pending, setPending] = useState<Pending | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [wireColor, setWireColor] = useState('red');
  const [ledColor, setLedColor] = useState('red');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** The switch held by the mouse or Space right now (momentary press). */
  const pressedRef = useRef<string | null>(null);
  /** The mouse pressed on the selected wire, not yet moved far enough to drag. */
  const wirePressRef = useRef<{ partId: string; target: BendTarget; screen: Point } | null>(null);
  /** The corner being dragged. Kept in a ref too, so a release right after a move sees it. */
  const dragRef = useRef<BendDrag | null>(null);
  const [bendDrag, setBendDragState] = useState<BendDrag | null>(null);
  /** A drag just ended: the click that follows the release must not select anything. */
  const swallowClickRef = useRef(false);

  const selected = selectedId ? circuit.getPart(selectedId) ?? null : null;
  const placing = pending !== null || tool !== 'select';
  // The real-bench reminder: with the first change after each power-on only.
  const reminderRef = useRef<PowerReminder>(powerReminder());
  useEffect(() => reminderRef.current.power(powerOn), [powerOn]);
  const powerTip = (text: Text) => {
    const due = reminderRef.current.due();
    say(due ? [...(Array.isArray(text) ? text : [text as Msg]), msg('ed.powerTip')] : text, due);
  };
  /** After a finished change: the comment on what it joins (if comments are on), else `fallback`; then `after`, if given. */
  const report = (before: ReturnType<typeof snapshot>, fallback: Text, after?: Msg) => {
    const c = explainChange(circuit.breadboard, before, circuit.getParts(), io);
    const text = c && comment?.(c) ? commentMsg(c) : fallback;
    powerTip(after ? [...(Array.isArray(text) ? text : [text as Msg]), after] : text);
  };

  const chooseTool = (t: Tool) => {
    setTool(t);
    setPending(null);
    setPointer(null);
    say(t === 'select' ? msg('ed.selectHint') : firstInstruction(t));
  };

  const cancelPending = () => {
    say(msg(pending?.movingId ? 'ed.moveCancelled' : 'ed.placeCancelled'));
    setPending(null);
    setPointer(null);
  };

  const placeOrMoveAt = (holeId: string, shift: boolean) => {
    const type = (pending?.type ?? tool) as ComponentType;
    const props: PartProps = type === 'wire' ? { color: wireColor } : type === 'led' ? { color: ledColor } : {};
    const before = snapshot(circuit.getParts());
    const o = clickHole(circuit, pending, type, holeId, props, { shift });
    if (o.kind === 'pending') {
      setPending(o.pending);
      say(o.message);
    } else if (o.kind === 'refused') {
      setPending(o.pending);
      say(o.message, true);
    } else {
      setPending(null);
      setPointer(null);
      if (o.kind === 'moved') setSelectedId(o.partId);
      changed();
      // A new part leaves its tool chosen (only a move goes back to selecting): say how to go on or stop.
      report(before, o.message, o.kind === 'placed' ? msg('ed.placeMore') : undefined);
    }
  };

  const setBendDrag = (d: BendDrag | null) => {
    dragRef.current = d;
    setBendDragState(d);
  };

  const endBendDrag = (o: BendOutcome) => {
    wirePressRef.current = null;
    setBendDrag(null);
    swallowClickRef.current = true;
    if (o.changed) changed();
    say(o.message);
  };

  const removePart = (partId: string) => {
    const part = circuit.getPart(partId);
    if (!part) return;
    const ref = partRef(part, circuit);
    if (pressedRef.current === partId) pressedRef.current = null;
    const before = snapshot(circuit.getParts());
    circuit.removePart(partId);
    // Removing the part being moved cancels the move (Delete or Remove during a move).
    if (pendingAfterRemove(pending, partId) !== pending) {
      setPending(null);
      setPointer(null);
    }
    setSelectedId(null);
    changed();
    report(before, msg('ed.removed', { ref }));
  };

  const toggleHold = (part: Part) => {
    const hold = !part.props.held;
    circuit.setProp(part.id, 'held', hold);
    circuit.setProp(part.id, 'pressed', hold);
    changed();
    say(msg(hold ? 'ed.held' : 'ed.letGo', { ref: partRef(part, circuit) }));
  };

  const pressSwitch = (part: Part) => {
    pressedRef.current = part.id;
    circuit.setProp(part.id, 'pressed', true);
    changed();
  };

  const releaseSwitch = () => {
    const id = pressedRef.current;
    if (!id) return;
    pressedRef.current = null;
    const part = circuit.getPart(id);
    // A held (taped) switch stays down when the mouse or Space is released.
    if (part && !part.props.held) circuit.setProp(id, 'pressed', false);
    changed();
  };

  return {
    tool,
    pending,
    pointer,
    setPointer,
    wireColor,
    setWireColor,
    ledColor,
    setLedColor,
    selected,
    selectedId,
    setSelectedId,
    placing,
    chooseTool,
    removePart,
    toggleHold,
    releaseSwitch,

    /** A click on a hole: place or move while placing; otherwise select what is there. Returns false if not placing. */
    clickHole: (holeId: string, shift: boolean): boolean => {
      if (!placing) return false;
      placeOrMoveAt(holeId, shift);
      return true;
    },

    /** The mouse pressed on a part: presses (or, with Shift, holds) a push-button switch. */
    pointerDownPart: (id: string, shift: boolean) => {
      const part = circuit.getPart(id);
      if (part?.type !== 'microswitch') return;
      setSelectedId(id);
      if (shift || part.props.held) toggleHold(part);
      else pressSwitch(part);
    },

    startMoving: (part: Part) => {
      const s = startMove(circuit, part.id);
      if (!s) return;
      setTool('select');
      setPending(s.pending);
      say(s.message);
    },

    straighten: (part: Part) => {
      circuit.setProp(part.id, 'bends', []);
      changed();
      say(msg('ed.straightened', { ref: partRef(part, circuit) }));
    },

    bendDrag,

    /** The mouse pressed on the board: on the selected wire, `press` says what it grabbed. */
    pointerDownBoard: (press: { partId: string; target: BendTarget } | null, screen: Point) => {
      swallowClickRef.current = false;
      wirePressRef.current = press && !placing ? { ...press, screen } : null;
    },

    /** The mouse moved with the button down: start dragging after a few pixels, then follow it. */
    dragMove: (at: Point, screen: Point) => {
      const d = dragRef.current;
      if (d) return setBendDrag({ ...d, at });
      const press = wirePressRef.current;
      if (!press || !movedEnough(press.screen, screen)) return;
      const started = startBendDrag(circuit, press.partId, press.target, at);
      wirePressRef.current = null;
      if (!started) return;
      setBendDrag(started);
      const part = circuit.getPart(press.partId);
      say(msg('ed.reshaping', { ref: part ? partRef(part, circuit) : null }));
    },

    /** Let go over the board: the corner snaps to `holeId` (null if no hole is near). */
    dropBendDrag: (holeId: string | null) => {
      const d = dragRef.current;
      wirePressRef.current = null;
      if (d) endBendDrag(finishBendDrag(circuit, d, holeId));
    },

    /** Let go anywhere else, or the window lost focus: the wire stays as it was. */
    cancelBendDrag: () => {
      const d = dragRef.current;
      wirePressRef.current = null;
      if (d) endBendDrag(cancelBendDrag(circuit, d));
    },

    /** True once, for the click that follows a drag. */
    swallowClick: (): boolean => {
      const s = swallowClickRef.current;
      swallowClickRef.current = false;
      return s;
    },

    removeCornerAt: (partId: string, index: number) => {
      const o = removeCorner(circuit, partId, index);
      if (o.changed) changed();
      say(o.message);
    },

    /** After undo or redo put the board back: the comment on what that joins or parts, and `text` on the status line. */
    reportRestore: (before: ReturnType<typeof snapshot>, text: Text) => {
      const c = explainChange(circuit.breadboard, before, circuit.getParts(), io);
      if (c) comment?.(c);
      powerTip(text);
    },

    /** Forget any placement in progress and any selection (after loading a board). */
    reset: () => {
      pressedRef.current = null;
      wirePressRef.current = null;
      setBendDrag(null);
      setSelectedId(null);
      setPending(null);
    },

    keyDown: (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragRef.current) {
        endBendDrag(cancelBendDrag(circuit, dragRef.current));
      } else if (e.key === ' ' && selected?.type === 'microswitch') {
        e.preventDefault();
        if (e.repeat) return;
        if (e.shiftKey || selected.props.held) toggleHold(selected);
        else pressSwitch(selected);
      } else if (e.key === 'Backspace' && pending?.bends?.length) {
        e.preventDefault();
        const back = removeLastBend(pending);
        if (back) {
          setPending(back.pending);
          say(back.message);
        }
      } else if (e.key === 'Escape') {
        if (pending) cancelPending();
        else if (tool !== 'select') chooseTool('select');
        else setSelectedId(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        e.preventDefault();
        removePart(selected.id);
      }
    },

    keyUp: (e: KeyboardEvent) => {
      if (e.key === ' ' && pressedRef.current) {
        e.preventDefault();
        releaseSwitch();
      }
    },
  };
}

export type Editor = ReturnType<typeof useEditor>;
