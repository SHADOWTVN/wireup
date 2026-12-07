/** The simple computer board's logic, against our own test vectors. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTROL_INPUTS, INVERT_BUTTONS, type ControlName } from '../src/components/datapath';
import type { Level } from '../src/components/types';
import { aluResult, busNoise, clearMemories, datapathSignals, datapathStep, powerOnDatapath, resetDatapath, type DatapathInputs, type DatapathState } from '../src/sim/datapath';

interface Vectors {
  imem_hex_12bit: Record<string, string>;
  dmem_hex: Record<string, string>;
  extBus: string;
  steps: {
    controls_on: Record<string, number | string>;
    before_edge: Record<string, string>;
    after_edge: { PC: string; ACC: string; cycle: number; accSign: number; accZero: number; DM: Record<string, string> };
  }[];
}

const vectors = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'datapath-vectors.json'), 'utf8')) as Vectors;
const hex = (s: string) => parseInt(s, 16);
const bin = (s: string) => parseInt(s, 2);

function loaded(): DatapathState {
  const st = powerOnDatapath();
  for (const [a, v] of Object.entries(vectors.imem_hex_12bit)) st.imem[hex(a)] = hex(v);
  for (const [a, v] of Object.entries(vectors.dmem_hex)) st.dm[hex(a)] = hex(v);
  return st;
}

/** Listed controls on; everything else left unconnected. */
function controlsOf(on: Record<string, number | string>): Partial<Record<ControlName, Level>> {
  const out: Partial<Record<ControlName, Level>> = {};
  for (const [name, v] of Object.entries(on)) {
    if (name === 'aluMd') {
      const md = bin(String(v));
      out.aluMd2 = ((md >> 2) & 1) as 0 | 1;
      out.aluMd1 = ((md >> 1) & 1) as 0 | 1;
      out.aluMd0 = (md & 1) as 0 | 1;
    } else {
      out[name as ControlName] = Number(v) as 0 | 1;
    }
  }
  return out;
}

/** One press of the CLK button. */
function clockPulse(st: DatapathState, inputs: DatapathInputs) {
  const up = datapathStep(st, { ...inputs, clkButton: true });
  const down = datapathStep(up.state, { ...inputs, clkButton: false });
  return { edge: up.edge, state: down.state };
}

describe('datapath: test vectors', () => {
  it('runs every step, checking before and after each clock edge', () => {
    let st = loaded();
    const extBus = hex(vectors.extBus);
    vectors.steps.forEach((step, i) => {
      const inputs: DatapathInputs = { controls: controlsOf(step.controls_on), extBus };
      const s = datapathSignals(st, inputs);
      const b = step.before_edge;
      const where = `step ${i + 1}`;
      expect(st.pc, `${where} pc`).toBe(hex(b.pc));
      expect(s.instr, `${where} instr`).toBe(hex(b.instr));
      expect(s.opcode, `${where} opcode`).toBe(bin(b.opcode));
      expect(s.iaddr, `${where} iaddr`).toBe(hex(b.iaddr));
      expect(s.addr, `${where} ADDR`).toBe(hex(b.ADDR));
      expect(s.busUndefined, `${where} BUS defined`).toBe(false);
      expect(s.bus, `${where} BUS`).toBe(hex(b.BUS));
      expect(s.alu, `${where} alu`).toBe(hex(b.alu));
      expect(s.nxtPC, `${where} nxtPC`).toBe(hex(b.nxtPC));

      const r = clockPulse(st, inputs);
      expect(r.edge, `${where} edge`).toBe(true);
      st = r.state;
      const a = step.after_edge;
      const after = datapathSignals(st, inputs);
      expect(st.pc, `${where} PC`).toBe(hex(a.PC));
      expect(st.acc, `${where} ACC`).toBe(hex(a.ACC));
      expect(st.cycle, `${where} cycle`).toBe(a.cycle);
      expect(after.accSign, `${where} accSign`).toBe(a.accSign);
      expect(after.accZero, `${where} accZero`).toBe(a.accZero);
      expect(st.tmp, `${where} TMP loads the BUS on every edge`).toBe(hex(b.BUS));
      const dm = Object.fromEntries(Object.entries(a.DM).map(([k, v]) => [hex(k), hex(v)]));
      st.dm.forEach((v, addr) => expect(v, `${where} DM[${addr.toString(16)}]`).toBe(dm[addr] ?? 0));
      // IMEM is read-only while running.
      for (const [addr, v] of Object.entries(vectors.imem_hex_12bit)) expect(st.imem[hex(addr)]).toBe(hex(v));
    });
  });

  it('loads only on the rising edge of ck', () => {
    const st = loaded();
    const inputs: DatapathInputs = { controls: controlsOf(vectors.steps[0].controls_on), extBus: 0x5a };
    const up = datapathStep(st, { ...inputs, clock2P: 1 });
    expect(up.edge).toBe(true);
    // Held high: no more edges, also with the button pressed too.
    const held = datapathStep(up.state, { ...inputs, clock2P: 1, clkButton: true });
    expect(held.edge).toBe(false);
    expect(held.state.pc).toBe(1);
    const down = datapathStep(held.state, inputs);
    expect(down.edge).toBe(false);
    expect(down.state.ck).toBe(0);
    expect(datapathStep(down.state, { ...inputs, clkButton: true }).state.pc).toBe(2);
  });

  it('computes every ALU mode mod 256', () => {
    expect(aluResult(0b000, 0xf0, 0x20)).toBe(0x10);
    expect(aluResult(0b001, 0x00, 0x01)).toBe(0xff);
    expect(aluResult(0b010, 0xf0, 0x3c)).toBe(0x30);
    expect(aluResult(0b011, 0xf0, 0x0c)).toBe(0x03);
    for (const md of [0b100, 0b101, 0b110, 0b111]) expect(aluResult(md, 0x12, 0x34)).toBe(0x34);
  });
});

describe('datapath: undefined BUS', () => {
  it('two drivers (dmRd and acc2bus) set the undefined flag and the BUS reads the noise', () => {
    const st = loaded();
    const s = datapathSignals(st, { controls: { dmRd: 1, acc2bus: 1 }, noise: 0x77 });
    expect(s.busUndefined).toBe(true);
    expect(s.busDrivers).toEqual(['dmRd', 'acc2bus']);
    expect(s.bus).toBe(0x77);
  });

  it('no driver sets the undefined flag the same way', () => {
    const s = datapathSignals(loaded(), { noise: 0x21 });
    expect(s.busUndefined).toBe(true);
    expect(s.busDrivers).toEqual([]);
    expect(s.bus).toBe(0x21);
  });

  it('the noise changes about every 0.5 s', () => {
    expect(busNoise(0)).toBe(busNoise(499));
    const values = new Set(Array.from({ length: 20 }, (_, k) => busNoise(k * 500)));
    expect(values.size).toBeGreaterThan(10);
  });

  it('loads from an undefined BUS take the value it shows', () => {
    const st = loaded();
    const r = clockPulse(st, { controls: { pcMd: 1, pcLd: 1, accLd: 1, aluMd2: 1, dmWr: 1 }, noise: 0x6b });
    expect(r.state.pc).toBe(0x6b);
    expect(r.state.acc).toBe(0x6b);
    expect(r.state.tmp).toBe(0x6b);
    expect(r.state.dm[0]).toBe(0x6b);
  });
});

describe('datapath: board inputs', () => {
  it('an unconnected control input reads 0 (pull-down)', () => {
    const s = datapathSignals(loaded(), {});
    for (const n of CONTROL_INPUTS) expect(s.controls[n], n).toBe(0);
    expect(s.ck).toBe(0);
    expect(datapathSignals(loaded(), { controls: { pcLd: 'X' } }).controls.pcLd).toBe(0);
  });

  it('an invert button flips its input while held, also when a wire drives it', () => {
    const st = loaded();
    expect(datapathSignals(st, { inverted: ['pcLd'] }).controls.pcLd).toBe(1);
    expect(datapathSignals(st, { controls: { pcLd: 1 }, inverted: ['pcLd'] }).controls.pcLd).toBe(0);
    expect(datapathSignals(st, { controls: { pcLd: 1 } }).controls.pcLd).toBe(1);
    for (const n of INVERT_BUTTONS) {
      expect(datapathSignals(st, { inverted: [n] }).controls[n], n).toBe(1);
      expect(datapathSignals(st, { controls: { [n]: 1 }, inverted: [n] }).controls[n], n).toBe(0);
    }
    // A held button changes what the edge does.
    const r = clockPulse(st, { controls: { pcLd: 1 }, inverted: ['pcLd'] });
    expect(r.state.pc).toBe(0);
  });

  it('aluMd has no invert buttons', () => {
    expect(INVERT_BUTTONS.some((n) => n.startsWith('aluMd'))).toBe(false);
    expect(datapathSignals(loaded(), { inverted: ['aluMd2'] }).aluMd).toBe(0);
  });
});

describe('datapath: reset and power on', () => {
  it('Reset sets PC and Cycle to 0 and keeps the memories', () => {
    let st = loaded();
    for (let k = 0; k < 3; k++) st = clockPulse(st, { controls: { pcLd: 1, dmRd: 1, accLd: 1, aluMd2: 1 } }).state;
    expect(st.pc).toBe(3);
    const r = resetDatapath(st);
    expect(r.pc).toBe(0);
    expect(r.cycle).toBe(0);
    expect(r.acc).toBe(st.acc);
    expect(r.imem).toEqual(loaded().imem);
    expect(r.dm).toEqual(loaded().dm);
  });

  it('a new board starts with everything at 0 and memories all 00', () => {
    const st = powerOnDatapath();
    expect([st.pc, st.acc, st.tmp, st.cycle]).toEqual([0, 0, 0, 0]);
    expect(st.imem).toHaveLength(256);
    expect(st.dm).toHaveLength(256);
    expect(st.imem.every((v) => v === 0) && st.dm.every((v) => v === 0)).toBe(true);
  });

  it('power on keeps the memories it is given; Clear memories empties them', () => {
    const st = powerOnDatapath(loaded());
    expect(st.imem[4]).toBe(0xfa5);
    const cleared = clearMemories(st);
    expect(cleared.imem.every((v) => v === 0) && cleared.dm.every((v) => v === 0)).toBe(true);
  });
});
