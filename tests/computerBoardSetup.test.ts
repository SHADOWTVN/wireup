/** The "Simple computer board" cable setup: the control ribbon, the middle connector and the board's I/O. */
import { afterEach, describe, expect, it } from 'vitest';
import { CONNECTOR_TABLE, connectedSwitches, setupConnects, type IoBoard } from '../src/board/ioboard';
import type { Circuit } from '../src/circuit/circuit';
import { createWorkbench } from '../src/circuit/workbench';
import { CONTROL_RIBBON } from '../src/components/datapath';
import { findings } from '../src/explain/warnings';
import { render, setLang } from '../src/i18n';
import { simulateBench } from '../src/sim/bench';
import { datapathInputsOf, datapathStep, powerOnDatapath } from '../src/sim/datapath';
import { makeSave, memoriesFromSave, parseSave } from '../src/storage/format';
import { describeHole } from '../src/ui/describe';
import { addWire, freeRailHole, freshCircuit, ioBench } from './helpers';

afterEach(() => setLang('en'));

/** Row C of module 1, under ribbon position `n` (1-based). */
const RIBBON = (n: number) => `M1.C${2 + n}`;
const ribbonCol = (pin: string) => CONTROL_RIBBON.findIndex((r) => r.pin === pin) + 1;
const SWITCH_A = 'M1.C27';

const read = (c: Circuit, io: IoBoard, ioValues = {}) => simulateBench(c, { powerOn: true, io, ioValues: { Q: 0, M: 0, N: 0, A: 0, B: 0, C: 0, D: 0, E: 0, ...ioValues } });

describe('the computer-board setup', () => {
  it('has the 19-signal control ribbon at columns 3-21 and the middle connector at 23-42, rows A-B', () => {
    const io = ioBench('computer-board').io;
    expect(io.connectors.map((c) => [c.id, c.firstCol, c.firstCol + c.labels.length - 1, c.rows.join('')])).toEqual([
      ['control', 3, 21, 'AB'],
      ['middle', 23, 42, 'AB'],
    ]);
    expect(io.connectors[0].labels).toEqual(CONTROL_RIBBON.map((r) => r.pin));
    expect(io.connectors[0].labels).toEqual(['pc_Ld', 'pc_Md', 'im2bus', 'addr_Md', 'dmRd', 'dmWr', 'aluMd_2', 'aluMd_1', 'aluMd_0', 'accLd', 'acc2bus', 'ext2bus', 'opcode_3', 'opcode_2', 'opcode_1', 'opcode_0', 'accSign', 'accZero', 'clock2P']);
    expect(CONNECTOR_TABLE['computer-board'][1].list).toEqual(CONNECTOR_TABLE['three-cables'][1].list);
  });

  it('keeps switches M, N, A-D and the keypad; greys the 7-segment display and the hex display circuit line', () => {
    expect(connectedSwitches('computer-board')).toEqual(['M', 'N', 'A', 'B', 'C', 'D']);
    expect(setupConnects('computer-board')).toEqual({ segments: false, keypad: true, hexDisplay: true, hexCircuit: false, computerBoard: true });
    const kinds = Object.fromEntries(ioBench('computer-board').io.signals.map((s) => [s.name, s.kind]));
    expect(kinds.pc_Ld).toBe('in');
    expect(kinds.clock2P).toBe('in');
    expect(kinds.opcode_3).toBe('out');
    expect(kinds.accZero).toBe('out');
    expect(kinds.K0).toBeUndefined();
  });

  it('an unconnected control input reads 0 (pull-down); one wired to + reads 1', () => {
    const { c, io } = ioBench('computer-board');
    addWire(c, RIBBON(ribbonCol('pc_Ld')), freeRailHole(c, '+', 1));
    const r = read(c, io);
    expect(r.io?.board.pcLd).toBe('on');
    expect(r.io?.board.dmRd).toBe('off');
    expect(r.io?.board.clock2P).toBe('off');
    const inputs = datapathInputsOf(r.io!.board);
    expect(inputs.controls?.pcLd).toBe(1);
    expect(inputs.controls?.dmRd).toBe(0);
  });

  it('the board outputs drive the breadboard: opcode, accSign and accZero', () => {
    const { c, io } = ioBench('computer-board');
    addWire(c, RIBBON(ribbonCol('accZero')), SWITCH_A.replace('27', '50'));
    const r = read(c, io, { board: { accZero: 1, opcode3: 1 } });
    expect(r.voltageOf(c.breadboard.nodeOfHole('M1.C50') as string)).toBeGreaterThan(4.5);
    expect(r.voltageOf(c.breadboard.nodeOfHole(RIBBON(ribbonCol('opcode_3'))) as string)).toBeGreaterThan(4.5);
    expect(r.voltageOf(c.breadboard.nodeOfHole(RIBBON(ribbonCol('opcode_2'))) as string)).toBeLessThan(0.5);
  });

  it('switch A wired to clock2P clocks the board', () => {
    const { c, io } = ioBench('computer-board');
    addWire(c, SWITCH_A, RIBBON(ribbonCol('clock2P')));
    addWire(c, RIBBON(ribbonCol('pc_Ld')), freeRailHole(c, '+', 1));
    let st = powerOnDatapath();
    for (const A of [0, 1, 0, 1, 1, 0] as const) st = datapathStep(st, datapathInputsOf(read(c, io, { A }).io!.board)).state;
    expect(st.pc).toBe(2);
    expect(st.cycle).toBe(2);
  });

  it('hover text names the ribbon pin and says its order is not verified', () => {
    const { c, io } = ioBench('computer-board');
    const r = simulateBench(c, { powerOn: false, io });
    expect(describeHole(RIBBON(1), c.breadboard, c, r, io)).toContain('the simple computer board’s input pc_Ld, on its control ribbon (the ribbon’s order is not verified)');
    expect(describeHole('M1.A3', c.breadboard, c, r, io)).toContain('a pin of the simple computer board’s control ribbon (signal pc_Ld)');
  });

  it('switching to it is refused if a part sits on the ribbon, and keeps every part otherwise', () => {
    const bench = createWorkbench(freshCircuit(), 'three-cables');
    addWire(bench.circuit, 'M1.C10', 'M3.A10');
    expect(bench.switchSetup('computer-board')).toEqual({ ok: true });
    expect(bench.circuit.getParts()).toHaveLength(1);
    const two = createWorkbench(freshCircuit(), 'two-cables');
    addWire(two.circuit, 'M1.A21', 'M3.A21');
    expect(two.switchSetup('computer-board')).toEqual({ ok: false, inTheWay: ['M1.A21'] });
  });

  it('the BUS conflict is a plain warning that says nothing about damage', () => {
    const { c, io } = ioBench('computer-board');
    const r = simulateBench(c, { powerOn: true, io });
    const list = findings(c.breadboard, c.getParts(), { ...r, allWarnings: [...r.allWarnings, { code: 'board-bus-conflict', drivers: ['dmRd', 'acc2bus'] }] }, true, io);
    const f = list.find((x) => x.warning.code === 'board-bus-conflict');
    expect(f?.severity).toBe('warning');
    for (const lang of ['en', 'el'] as const) {
      const text = render({ key: 'warning.board-bus-conflict', params: f!.warning }, lang);
      expect(text).toContain('dmRd');
      expect(text).not.toMatch(new RegExp('damag|destroy|\\u03B6\\u03B7\\u03BC\\u03B9|\\u03BA\\u03B1\\u03C4\\u03B1\\u03C3\\u03C4\\u03C1', 'iu'));
    }
  });
});

describe('the memories in a save', () => {
  it('are saved as hex text, read back the same, and left out when all 0', () => {
    const c = freshCircuit();
    const m = { imem: new Array(256).fill(0), dm: new Array(256).fill(0) };
    expect(makeSave(c, 'S', new Date(0), 'computer-board', m).datapath).toBeUndefined();
    m.imem[4] = 0xfa5;
    m.dm[255] = 0x3c;
    const save = makeSave(c, 'S', new Date(0), 'computer-board', m);
    expect(save.datapath?.imem).toHaveLength(768);
    expect(save.datapath?.imem.slice(12, 15)).toBe('FA5');
    expect(save.datapath?.dm.slice(-2)).toBe('3C');
    const parsed = parseSave(JSON.parse(JSON.stringify(save)), c.breadboard);
    expect(parsed.ok && memoriesFromSave(parsed.value.datapath)).toEqual(m);
  });

  it('a save without memories gives all 0; damaged memories are refused', () => {
    const c = freshCircuit();
    expect(memoriesFromSave(undefined)?.imem.every((v) => v === 0)).toBe(true);
    const save = { ...makeSave(c, 'S', new Date(0), 'computer-board'), datapath: { imem: 'XYZ', dm: '' } };
    const r = parseSave(save, c.breadboard);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toEqual({ code: 'memory-damaged', name: 'S' });
  });
});
