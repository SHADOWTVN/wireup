/** Editing the board in React. */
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
  changed(): void;
  say(text: Text, warn?: boolean): void;
  io?: IoBoard;
  /** Returns true if kept. */
  comment?(c: Commentary): boolean;
}

export function useEditor({ circuit, powerOn, changed, say, io, comment }: EditorOptions) {
  const [tool, setTool] = useState<Tool>('select');
  const [pending, setPending] = useState<Pending | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [wireColor, setWireColor] = useState('red');
  const [ledColor, setLedColor] = useState('red');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pressedRef = useRef<string | null>(null);
  const wirePressRef = useRef<{ partId: string; target: BendTarget; screen: Point } | null>(null);
  /** Also a ref, so a release right after a move sees it. */
  const dragRef = useRef<BendDrag | null>(null);
  const [bendDrag, setBendDragState] = useState<BendDrag | null>(null);
  /** The click after a drag must not select anything. */
  const swallowClickRef = useRef(false);

  const selected = selectedId ? circuit.getPart(selectedId) ?? null : null;
  const placing = pending !== null || tool !== 'select';
  /** A first click or a move is under way. */
  const midPlacement = pending !== null;
  // The real-bench reminder.
  const reminderRef = useRef<PowerReminder>(powerReminder());
  useEffect(() => reminderRef.current.power(powerOn), [powerOn]);
  const powerTip = (text: Text) => {
    const due = reminderRef.current.due();
    say(due ? [...(Array.isArray(text) ? text : [text as Msg]), msg('ed.powerTip')] : text, due);
  };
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
      // A new part leaves its tool chosen: say how to go on or stop.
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
    // A held (taped) switch stays down.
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
    midPlacement,
    chooseTool,
    removePart,
    toggleHold,
    releaseSwitch,

    clickHole: (holeId: string, shift: boolean): boolean => {
      if (!placing) return false;
      placeOrMoveAt(holeId, shift);
      return true;
    },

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

    pointerDownBoard: (press: { partId: string; target: BendTarget } | null, screen: Point) => {
      swallowClickRef.current = false;
      wirePressRef.current = press && !placing ? { ...press, screen } : null;
    },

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

    dropBendDrag: (holeId: string | null) => {
      const d = dragRef.current;
      wirePressRef.current = null;
      if (d) endBendDrag(finishBendDrag(circuit, d, holeId));
    },

    /** Also when the window lost focus. */
    cancelBendDrag: () => {
      const d = dragRef.current;
      wirePressRef.current = null;
      if (d) endBendDrag(cancelBendDrag(circuit, d));
    },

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

    reportRestore: (before: ReturnType<typeof snapshot>, text: Text) => {
      const c = explainChange(circuit.breadboard, before, circuit.getParts(), io);
      if (c) comment?.(c);
      powerTip(text);
    },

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
