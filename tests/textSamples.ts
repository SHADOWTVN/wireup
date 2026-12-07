/** Realistic sample values for every screen text that takes values, so each one can be rendered in both languages. */
import { dateText, render, type Lang } from '../src/i18n';

// ---- Building blocks
const U1 = { type: 'ic7408', n: 1, chip: true };
const U2 = { type: 'ic74283', n: 2, chip: true };
const LED1 = { type: 'led', n: 1, chip: false };
const WIRE3 = { type: 'wire', n: 3, chip: false };
const RES1 = { type: 'resistor', n: 1, chip: false };
const SW1 = { type: 'microswitch', n: 1, chip: false };
const REL1 = { type: 'relay', n: 1, chip: false };
const pinT = (ref: object, type: string, pin: string, bit: object | null = null) => ({ kind: 'pin', ref, type, pin, bit });
const RAILP = { kind: 'rail', polarity: '+', volts: 5 };
const RAILM = { kind: 'rail', polarity: '-', volts: 0 };
const ioOut = (signal: string) => ({ kind: 'io', signal, dir: 'out' });
const U1p1 = pinT(U1, 'ic7408', '1');
const U1p3 = pinT(U1, 'ic7408', '3');
const U1p14 = pinT(U1, 'ic7408', '14');
const U2a0 = pinT(U2, 'ic74283', '5', { group: 'named', bus: 'A', bit: 0 });
const LEDa = pinT(LED1, 'led', 'anode');
const both = (o: object) => [{ ...o, off: false }, { ...o, off: true }];
const STORAGE_PROBLEM = { code: 'newer-version', version: 3 };
const PLACEMENT_PROBLEM = { code: 'hole-taken', hole: 'M3.C12' };
/** A value the app translates before passing it in: rendered in the same language as the entry. */
const T = (key: string, params?: object) => ({ __t: key, params });
/** A datasheet date, written in the entry's language. */
const D = (iso: string) => ({ __d: iso });
const on = (things: object[], more = 0) => ({ things, more });

const COMMENTS = [
  { action: 'placed', subject: WIRE3, type: 'wire', form: 'wire', ends: [{ pin: 'end1', on: on([U1p14]) }, { pin: 'end2', on: on([RAILP]) }], moreEnds: 0, sameNet: false, facts: [{ kind: 'power', chip: U1, pin: '14' }], moreFacts: 0 },
  { action: 'placed', subject: WIRE3, type: 'wire', form: 'wire', ends: [{ pin: 'end1', on: on([ioOut('M')]) }, { pin: 'end2', on: on([U1p1]) }], moreEnds: 0, sameNet: false, facts: [{ kind: 'follows-io', target: U1p1, signal: 'M' }], moreFacts: 0 },
  { action: 'placed', subject: WIRE3, type: 'wire', form: 'wire', ends: [{ pin: 'end1', on: on([RAILP]) }, { pin: 'end2', on: on([]) }], moreEnds: 0, sameNet: false, facts: [], moreFacts: 0 },
  { action: 'placed', subject: WIRE3, type: 'wire', form: 'wire', ends: [{ pin: 'end1', on: on([]) }, { pin: 'end2', on: on([]) }], moreEnds: 0, sameNet: false, facts: [], moreFacts: 0 },
  { action: 'placed', subject: WIRE3, type: 'wire', form: 'wire', ends: [{ pin: 'end1', on: on([RAILP, U1p1, RES1 && pinT(RES1, 'resistor', 'lead1'), U1p14, LEDa, LEDa], 2) }, { pin: 'end2', on: on([RAILP, U1p1, pinT(RES1, 'resistor', 'lead1'), U1p14], 2) }], moreEnds: 0, sameNet: true, facts: [], moreFacts: 0 },
  { action: 'placed', subject: LED1, type: 'led', form: 'part', ends: [{ pin: 'anode', on: on([U1p3]) }, { pin: 'cathode', on: on([]) }], moreEnds: 0, sameNet: false, facts: [], moreFacts: 0 },
  { action: 'placed', subject: U1, type: 'ic7408', form: 'chip', ends: [{ pin: '7', on: on([RAILM]) }, { pin: '14', on: on([RAILP]) }], moreEnds: 3, sameNet: false, facts: [{ kind: 'power', chip: U1, pin: '14' }, { kind: 'ground', chip: U1, pin: '7' }], moreFacts: 0 },
  { action: 'placed', subject: U1, type: 'ic7408', form: 'chip', ends: [], moreEnds: 0, sameNet: false, facts: [], moreFacts: 0 },
  { action: 'moved', subject: WIRE3, type: 'wire', form: 'wire', ends: [{ pin: 'end1', on: on([pinT(U1, 'ic7408', '2')]) }, { pin: 'end2', on: on([RAILP]) }], moreEnds: 0, sameNet: false, facts: [{ kind: 'fixed', target: pinT(U1, 'ic7408', '2'), level: 1 }, { kind: 'disconnected', a: U1p1, b: RAILP }], moreFacts: 0 },
  { action: 'removed', subject: WIRE3, type: 'wire', form: 'wire', ends: [{ pin: 'end1', on: on([U1p3]) }, { pin: 'end2', on: on([LEDa]) }], moreEnds: 0, sameNet: false, facts: [{ kind: 'disconnected', a: U1p3, b: LEDa }], moreFacts: 0 },
  { action: 'removed', subject: LED1, type: 'led', form: 'part', ends: [{ pin: 'anode', on: on([]) }, { pin: 'cathode', on: on([]) }], moreEnds: 0, sameNet: false, facts: [], moreFacts: 0 },
  { action: 'removed', subject: U1, type: 'ic7408', form: 'chip', ends: [{ pin: '14', on: on([RAILP]) }], moreEnds: 0, sameNet: false, facts: [{ kind: 'disconnected', a: U1p14, b: RAILP }, { kind: 'disconnected', a: pinT(U1, 'ic7408', '7'), b: RAILM }], moreFacts: 5 },
];

/** One or more sample value sets for every entry that takes values. */
export const SAMPLES: Record<string, object[]> = {
  'app.boardAria': [{ modules: 4, columns: 64 }],
  'app.loaded': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'boot.unrestorable': [{ problem: STORAGE_PROBLEM }],
  'label.part': [U1, LED1, WIRE3, RES1, SW1, REL1].map((ref) => ({ ref })),
  'pin.chip': [{ pin: '3', role: T('role.gate-out', { gate: 1 }) }],
  'role.wire-end': [{ n: 1 }, { n: 2 }],
  'role.lead': [{ n: 1 }, { n: 2 }],
  'role.relay-coil': [{ row: 'E' }],
  'role.relay-rest': [{ row: 'E' }],
  'role.relay-pole': [{ row: 'F' }],
  'role.relay-active': [{ row: 'F' }],
  'role.gate-in': [{ gate: 1 }],
  'role.gate-out': [{ gate: 1 }],
  'role.inverter-in': [{ gate: 2 }],
  'role.inverter-out': [{ gate: 2 }],
  'role.input': [{ name: 'A0', bit: 'lsb' }, { name: 'B2' }, { name: 'D3', bit: 'msb' }],
  'role.output': [{ name: '1Q', of: '1D' }, { name: 'Y' }],
  'role.data': [{ name: 'DQ0', bit: 'lsb' }, { name: 'DQ4' }],
  'role.address': [{ name: 'A0', bit: 'lsb' }, { name: 'A14', bit: 'msb' }],
  'role.sum': [{ name: 'S0', bit: 'lsb' }, { name: 'S3', bit: 'msb' }],
  'role.carry-in': [{ name: 'CIN' }],
  'role.carry-out': [{ name: 'COUT' }],
  'role.segment': [{ seg: 'a' }],
  'role.mux-in': [{ mux: 1, input: 'A' }, { mux: 1, input: 'B' }],
  'role.mux-out': [{ mux: 1 }],
  'role.control': ['output-enable', 'latch-enable', 'latch-hold', 'clock', 'lamp-test', 'blanking', 'select', 'chip-select', 'write-enable'].map((fn) => ({ name: { 'output-enable': 'OE′', 'latch-enable': 'LE', 'latch-hold': 'LE′', clock: 'CLK', 'lamp-test': 'LT′', blanking: 'BL′', select: 'A̅/B', 'chip-select': 'CE′', 'write-enable': 'WE′' }[fn], fn })),
  'occupant.io-pin': [{ kind: 'io-pin', connector: 'switches', signal: 'A' }, { kind: 'io-pin', connector: 'leds', signal: null }, { kind: 'io-pin', connector: 'keypad', signal: 'K13' }, { kind: 'io-pin', connector: 'hex', signal: 'L15' }, { kind: 'io-pin', connector: 'control', signal: 'pc_Ld' }],
  'driver.io': [{ kind: 'io', signal: 'A' }, { kind: 'io', signal: 'K5' }, { kind: 'io', signal: 'opcode_3' }],
  'driver.chip': [{ kind: 'chip', chip: 'U1', pin: '3', partId: 'x' }],
  'problem.dip-row': [
    { pin: 14, upper: 'E', lower: 'F', wide: false, hole: 'M2.D30', row: 'D', columns: 7, from: 'E', to: 'E' },
    { pin: 28, upper: 'D', lower: 'H', wide: true, hole: 'M2.E20', row: 'E', columns: 14, from: 'E', to: 'G' },
    { pin: 28, upper: 'D', lower: 'H', wide: true, hole: 'R2.+20', row: null, columns: 14, from: 'E', to: 'G' },
  ],
  'problem.dip-off-board': [{ columns: 7 }],
  'problem.dip-mismatch': [{ pin: 14, upper: 'E', lower: 'F' }],
  'problem.relay-row': [{ upper: 'E', lower: 'F' }],
  'problem.relay-off-board': [{ columns: 11 }],
  'problem.pin-missing': [{ type: 'led', pin: 'cathode' }],
  'problem.line-mismatch': [{ type: 'microswitch', spacing: 2 }],
  'problem.line-second': [{ type: 'microswitch', spacing: 2 }, { type: 'led', spacing: null }],
  'problem.line-no-hole': [{ type: 'microswitch', pin: '0' }],
  'problem.no-such-hole': [{ hole: 'M5.A1' }],
  'problem.hole-fixed': [{ hole: 'M1.A10', occupant: { kind: 'io-pin', connector: 'switches', signal: 'A' } }, { hole: 'R1.+31', occupant: { kind: 'bridge' } }],
  'problem.hole-taken': [{ hole: 'M3.C12' }],
  'problem.under-body': [{ hole: 'M2.F25', body: 'chip', number: '62256' }, { hole: 'M4.E33', body: 'relay', number: '' }, { hole: 'M4.B31', body: 'switch', number: '' }],
  'problem.covers-fixed': [{ hole: 'M1.A47', occupant: { kind: 'io-pin', connector: 'hex', signal: 'L15' }, body: 'chip' }, { hole: 'M1.A47', occupant: { kind: 'io-pin', connector: 'hex', signal: 'L15' }, body: 'switch' }],
  'problem.covers-taken': [{ hole: 'M2.G25', body: 'chip' }, { hole: 'M4.F33', body: 'relay' }, { hole: 'M4.B31', body: 'switch' }],
  'problem.bend-no-hole': [{ hole: 'M9.Z1' }],
  'problem.no-such-part': [{ id: 'p7' }],
  'warning.short-circuit': both({}),
  'warning.led-overloaded': [{ mA: 157 }],
  'warning.supply-overcurrent': [{ limitA: 3 }],
  'warning.relay-weak-drive': [{ signal: 'A', mA: 40, needMA: 75 }, { mA: 40, needMA: 75 }],
  'warning.chip-power-reversed': both({ chip: 'U1', number: '74HC08', vcc: '14', gnd: '7' }),
  'warning.chip-power-missing': [...both({ chip: 'U1', number: '74HC32', missing: 'gnd', vcc: '14', gnd: '7' }), { chip: 'U2', number: '74HC04', missing: 'vcc', vcc: '14', gnd: '7', off: false }, ...both({ chip: 'U1', number: '74HC86', missing: 'both', vcc: '14', gnd: '7' })],
  'warning.chip-no-power': [{ chip: 'U1', number: '74HC08', vcc: '14', gnd: '7' }],
  'warning.input-floating': [...both({ target: pinT(U1, 'ic7408', '2'), alone: true }), { target: pinT(U1, 'ic7408', '2'), alone: false, off: false }, { target: U2a0, alone: true, off: false }],
  'warning.chip-input-undefined': [{ chip: 'U1', number: '74HC32', pin: '2' }],
  'warning.output-to-rail': [...both({ source: pinT(U1, 'ic7408', '3'), polarity: '-' }), { source: pinT(U1, 'ic7408', '3'), polarity: '+', off: false }, { source: ioOut("N'"), polarity: '-', off: false }, { source: ioOut('K0'), polarity: '+', off: false }],
  'warning.output-overloaded': [{ mA: 27, driver: { kind: 'chip', chip: 'U1', pin: '2', partId: 'x' } }, { mA: 48, driver: { kind: 'io', signal: 'A' } }],
  'warning.outputs-joined': [...both({ a: pinT(U1, 'ic7408', '3'), b: pinT({ type: 'ic7404', n: 2, chip: true }, 'ic7404', '2') }), { a: ioOut('A'), b: U1p3, off: false }],
  'warning.outputs-fighting': [{ a: { kind: 'chip', chip: 'U1', pin: '3', partId: 'x' }, b: { kind: 'chip', chip: 'U2', pin: '2', partId: 'y' }, more: 0 }, { a: { kind: 'chip', chip: 'U1', pin: '19', partId: 'x' }, b: { kind: 'chip', chip: 'U2', pin: '11', partId: 'y' }, more: 7 }, { a: { kind: 'io', signal: 'A' }, b: { kind: 'chip', chip: 'U1', pin: '3', partId: 'x' }, more: 0 }],
  'warning.outputs-agree': [{ a: { kind: 'chip', chip: 'U1', pin: '3', partId: 'x' }, b: { kind: 'chip', chip: 'U2', pin: '2', partId: 'y' }, more: 0 }, { a: { kind: 'chip', chip: 'U1', pin: '19', partId: 'x' }, b: { kind: 'chip', chip: 'U2', pin: '11', partId: 'y' }, more: 1 }],
  'warning.io-switches-joined': [...both({ a: 'A', b: "B'" }), { a: 'A', b: 'K5', off: false }],
  'warning.io-input-undefined': [{ target: 'led', name: '3' }, { target: 'segment', name: 'd' }, { target: 'hex', name: '12' }, { target: 'board', name: 'dmRd' }],
  'warning.board-bus-conflict': [{ drivers: ['dmRd', 'acc2bus'] }, { drivers: ['dmRd', 'acc2bus', 'ext2bus', 'im2bus'] }],
  'warning.outputs-off': [{ chip: 'U1', number: '74HC573', pin: '1', name: 'OE′', fn: 'output-enable' }, { chip: 'U1', number: '74HC257', pin: '15', name: 'G′', fn: 'output-enable' }, { chip: 'U2', number: '62256', pin: '20', name: 'CE′', fn: 'chip-select' }, { chip: 'U2', number: '62256', pin: '22', name: 'OE′', fn: 'output-enable' }],
  'warning.display-test': [{ chip: 'U1', pin: '3' }],
  'warning.display-blank': [{ chip: 'U1', pin: '4' }],
  'psu.on': [{ mA: 14.2 }],
  'graph.svgAria': [{ relay: T('label.part', { ref: REL1 }), from: 0, to: 40 }],
  'io.ledAria': [{ n: '2', on: true }, { n: '2', on: false }],
  'io.displayOn': [{ segments: 'a, b, c' }],
  'io.switchAria': [{ name: 'Q', memory: true, value: 1, held: false }, { name: 'A', memory: false, value: 0, held: false }, { name: 'A', memory: false, value: 1, held: true }],
  'io.switchNow': [{ name: 'M', value: 1 }],
  'io.held': [{ name: 'B' }],
  'io.letGo': [{ name: 'B' }],
  'io.hexAria': [{ circuit: '1B2C', keypad: '0D7E' }, { circuit: '1B2C', keypad: null }],
  'io.setupName': [{ setup: 'two-cables' }, { setup: 'three-cables' }, { setup: 'computer-board' }],
  'io.setupTitle': [{ setup: 'two-cables' }, { setup: 'three-cables' }, { setup: 'computer-board' }],
  'io.setupChanged': [{ setup: 'two-cables' }, { setup: 'three-cables' }, { setup: 'three-cables', keypad: '4200' }, { setup: 'computer-board', keypad: '005A' }],
  'io.setupBlocked': [{ setup: 'three-cables', holes: ['M1.A30'], more: 0 }, { setup: 'three-cables', holes: ['M1.A30', 'M1.B30', 'M1.A31', 'M1.B31'], more: 2 }, { setup: 'two-cables', holes: ['M1.A19'], more: 0 }],
  'hex.role': [{ bit: 15 }, { bit: 7 }, { bit: 0 }],
  'rcard.fact.coil': [{ pullIn: 75, dropOut: 10 }, { pullIn: 37.5, dropOut: 2.5 }],
  'rcard.fact.delay': [{ pullIn: 5, dropOut: 3 }],
  'pcard.res.fact.oneValue': [{ ohms: 220 }],
  'pcard.res.now': [{ mA: 14.2 }, { mA: 0.8 }],
  'hole.hex': [{ bit: 15 }, { bit: 0 }],
  'hole.board': [{ pin: 'pc_Ld', dir: 'in' }, { pin: 'accZero', dir: 'out' }],
  'storage.memory-damaged': [{ code: 'memory-damaged', name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 3' }],
  'cb.display': [{ name: 'BUS', value: '3C' }, { name: 'PC', value: null }],
  'cb.ledAria': [{ name: 'accZero', on: true }, { name: 'dmWr', on: false }],
  'cb.invertAria': [{ name: 'pcLd', value: 1, held: false }, { name: 'acc2bus', value: 0, held: true }],
  'cb.clkAria': [{ ck: 0 }, { ck: 1 }],
  'cb.held': [{ name: 'dmRd' }],
  'cb.letGo': [{ name: 'dmRd' }],
  'mem.cellAria': [{ mem: 'IMEM', addr: '0A' }],
  'mem.written': [{ mem: 'DM', addr: '07', value: '5A' }],
  'mem.bad': [{ digits: 3 }, { digits: 2 }],
  'storage.setup-unknown': [{ code: 'setup-unknown', name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 2', setup: 'v9' }],  'io.keyAria': [{ key: '7', types: '7' }, { key: '*', types: 'E' }],
  'kp.sent': [{ value: '3C51' }],
  'insp.wireBent': [{ bends: 'M2.C20, M2.C25' }],
  'insp.relayOn': [{ mA: 100 }],
  'insp.relayReleased': [{ mA: 12.5 }, { mA: null }],
  'insp.chipOk': [{ vcc: '14', gnd: '7' }],
  'insp.chipNoPower': [{ chip: 'U1', number: '74HC08', vcc: '14', gnd: '7' }],
  'insp.ledOverloaded': [{ mA: 157 }],
  'insp.ledLit': [{ mA: 14.2 }],
  'hole.none': [{ hole: 'M5.A1' }],
  'hole.terminal': [{ hole: 'M2.C35', module: 2, col: 35, top: true }, { hole: 'M2.H35', module: 2, col: 35, top: false }],
  'hole.rail': [{ hole: 'R2.+10', module: 2, plus: true, left: true }, { hole: 'R2.-50', module: 2, plus: false, left: false }],
  'hole.holds': [{ occupant: { kind: 'bridge' } }, { occupant: { kind: 'io-pin', connector: 'switches', signal: "A'" } }],
  'hole.ioOut': [{ signal: 'A', switchName: 'A', inverted: false }, { signal: 'A̅', switchName: 'A', inverted: true }],
  'hole.ioIn': [{ led: true, name: '2' }, { led: false, name: 'd' }],
  'hole.keypad': [{ bit: 15 }, { bit: 0 }],
  'hole.partPin': [{ type: 'ic7408', pin: '3', ref: U1 }, { type: 'led', pin: 'anode', ref: LED1 }],
  'hole.notConnected': [{ logic: null }, { logic: T('logic.X') }],
  'hole.at': [{ volts: 4.98, logic: null }, { volts: 4.98, logic: '1' }, { volts: 2.5, logic: T('logic.X') }],
  'dp.relay': [{ ref: REL1, coilE: 'M2.E10', coilF: 'M2.F10', from: 10, to: 20 }],
  'dp.chip': [{ ref: U1, number: '74HC08', pin1: 'M3.F20' }],
  'dp.part': [{ ref: LED1, colour: T('colour.red'), where: [T('dp.pinIn', { type: 'led', pin: 'anode', hole: 'M3.D12' }), T('dp.pinIn', { type: 'led', pin: 'cathode', hole: 'R3.-15' })] }, { ref: RES1, colour: null, where: [T('dp.pinIn', { type: 'resistor', pin: 'lead1', hole: 'R2.+10' }), T('dp.pinIn', { type: 'resistor', pin: 'lead2', hole: 'M3.C12' })] }],
  'dp.pinIn': [{ type: 'led', pin: 'anode', hole: 'M3.D12' }, { type: 'ic7408', pin: '1', hole: 'M3.F20' }],
  'dp.bent': [{ bends: 'M2.C20' }],
  'dp.overloaded': [{ mA: 157 }],
  'dp.lit': [{ mA: 14.2 }],
  'dp.current': [{ mA: 14.2 }],
  'ed.chipFirst': [{ pin: 14, row: 'E', columns: 7 }, { pin: 28, row: 'D', columns: 14 }],
  'ed.partFirst': [{ type: 'led', pin: 'anode' }, { type: 'wire', pin: 'end1' }],
  'ed.moveChip': [{ ref: U1, pin: 14, row: 'E' }],
  'ed.moveRelay': [{ ref: REL1 }],
  'ed.movePart': [{ ref: LED1, type: 'led', pin: 'anode' }],
  'ed.cornerRemoved': [{ left: 0 }, { left: 1 }, { left: 3 }],
  'ed.cornerAt': [{ n: 1, hole: 'M2.C20' }],
  'ed.pickDifferent': [{ type: 'led', pin: 'cathode' }],
  'ed.firstGoesIn': [{ type: 'led', pin: 'anode', hole: 'M3.D12', next: 'cathode', spacing: null, wire: false }, { type: 'wire', pin: 'end1', hole: 'M2.A20', next: 'end2', spacing: null, wire: true }, { type: 'microswitch', pin: 'COM', hole: 'M3.B14', next: '1', spacing: 2, wire: false }],
  'ed.corners': [{ n: 0 }, { n: 1 }, { n: 3 }],
  'ed.reshaped': [{ ref: WIRE3 }],
  'ed.sameHoles': [{ ref: LED1 }],
  'ed.moved': [{ ref: LED1, type: 'led', changes: [{ pin: 'anode', from: 'M3.D12', to: 'M3.D14' }] }, { ref: LED1, type: 'led', changes: [{ pin: 'anode', from: 'M3.D12', to: 'M3.D14' }, { pin: 'cathode', from: 'R3.-15', to: 'R3.-17' }] }],
  'ed.movedChip': [{ ref: U1, pin: 14, from: 'M3.E20', to: 'M3.E30' }],
  'ed.movedRelay': [{ ref: REL1, from: 'M2.E10', to: 'M2.E30' }],
  'ed.placed': [{ ref: LED1 }, { ref: U1 }],
  'ed.unchanged': [{ ref: LED1 }, { ref: null }],
  'ed.cornerUseless': [{ end: true }, { end: false }],
  'ed.cornerAdded': [{ hole: 'M2.C25' }],
  'ed.cornerMoved': [{ hole: 'M2.C30' }],
  'ed.cornerRemovedAt': [{ hole: 'M2.C25' }],
  'ed.removed': [{ ref: LED1 }],
  'ed.held': [{ ref: SW1 }],
  'ed.letGo': [{ ref: SW1 }],
  'ed.straightened': [{ ref: WIRE3 }],
  'ed.reshaping': [{ ref: WIRE3 }, { ref: null }],
  'card.title': [{ label: 'U1', name: T('card.name.ic7408') }],
  'card.gate': [{ n: 1, inputs: '1, 2', output: '3' }],
  'card.inverter': [{ n: 1, input: '1', output: '2' }],
  'sym.Z': [{ symbol: 'Z' }, { symbol: 'High-Z' }],
  'card.source': [{ maker: 'Texas Instruments', part: 'SN74HC08', doc: 'SCLS081J', date: D('2025-02') }],
  'saves.parts': [{ n: 1 }, { n: 8 }],
  'saves.loadAria': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'saves.deleteAria': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'saves.damaged': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 2' }],
  'saves.autosaveFailed': [{ problem: { code: 'write-refused', detail: 'QuotaExceededError' } }],
  'saves.confirmReplace': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'saves.saved': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'saves.confirmLoad': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'saves.confirmDelete': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'saves.deleted': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'saves.exported': [{ n: 1 }, { n: 3 }],
  'saves.imported': [{ n: 1 }, { n: 3 }],
  'saves.renamed': [{ from: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1', to: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1 (2)' }],
  'saves.skipped': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 2', problem: STORAGE_PROBLEM }],
  'storage.not-ours': [{ what: 'circuit', format: '\u03AC\u03BB\u03BB\u03B7-\u03BC\u03BF\u03C1\u03C6\u03AE' }, { what: 'file' }],
  'storage.newer-version': [{ version: 3 }],
  'storage.no-parts': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 3' }],
  'storage.part-damaged': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 2', index: 2 }],
  'storage.part-unknown': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 2', index: 2, type: '\u03AC\u03B3\u03BD\u03C9\u03C3\u03C4\u03BF' }],
  'storage.pins-damaged': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 2', index: 2 }],
  'storage.position-damaged': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 2', index: 2 }],
  'storage.settings-damaged': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 2', index: 2 }],
  'storage.cannot-place': [{ code: 'cannot-place', name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 2', problem: PLACEMENT_PROBLEM }],
  'storage.read-refused': [{ detail: 'SecurityError' }],
  'storage.write-refused': [{ detail: 'QuotaExceededError' }],
  'storage.autosave-read-refused': [{ detail: 'SecurityError' }],
  'storage.name-too-long': [{ max: 60 }],
  'storage.name-exists': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'storage.no-such-save': [{ name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' }],
  'cm.rail': [{ polarity: '+', volts: 5 }, { polarity: '-', volts: 0 }],
  'cm.io': [{ what: 'switch', name: 'M', inverted: false }, { what: 'switch', name: 'N', inverted: true }, { what: 'led', name: '2' }, { what: 'segment', name: 'a' }, { what: 'keypad', bit: 3 }, { what: 'hex', bit: 12 }, { what: 'board', pin: 'dmRd', signal: 'dmRd', dir: 'in' }, { what: 'board', pin: 'accSign', signal: 'accSign', dir: 'out' }],
  'cm.bit': [{ group: 'named', bus: 'A', bit: 0 }, { group: 'address', bus: 'A', bit: 2 }, { group: 'data', bus: 'DQ', bit: 3 }, { group: 'sum', bus: 'S', bit: 2 }],
  'cm.chipPin': [{ label: 'U1', pin: '3', role: T('role.gate-out', { gate: 1 }), bit: null, number: '74HC08' }, { label: 'U2', pin: '5', role: T('role.input', { name: 'A0', bit: 'lsb' }), bit: T('cm.bit', { group: 'named', bus: 'A', bit: 0 }), number: '74HC283' }],
  'cm.chipPinShort': [{ label: 'U1', pin: '3', name: '1Y', bit: null }, { label: 'U2', pin: '5', name: 'A0', bit: T('cm.bit', { group: 'named', bus: 'A', bit: 0 }) }],
  'cm.partPin': [{ label: T('label.part', { ref: RES1 }), type: 'resistor', pin: 'lead1', role: T('role.lead', { n: 1 }) }, { label: T('label.part', { ref: SW1 }), type: 'microswitch', pin: 'COM', role: T('role.switch-com') }, { label: T('label.part', { ref: SW1 }), type: 'microswitch', pin: '1', role: T('role.switch-1') }, { label: T('label.part', { ref: LED1 }), type: 'led', pin: 'anode', role: T('role.anode') }],
  'cm.fact.power': [{ kind: 'power', chip: U1, pin: '14' }],
  'cm.fact.ground': [{ kind: 'ground', chip: U1, pin: '7' }],
  'cm.fact.fixed': [{ kind: 'fixed', target: U1p1, level: 1 }, { kind: 'fixed', target: U2a0, level: 0 }],
  'cm.fact.follows': [{ kind: 'follows', target: pinT({ type: 'ic7408', n: 2, chip: true }, 'ic7408', '1'), source: pinT(U1, 'ic7404', '2') }],
  'cm.fact.follows-io': [{ kind: 'follows-io', target: U1p1, signal: 'M' }, { kind: 'follows-io', target: U1p1, signal: 'K3' }],
  'cm.fact.drives-io': [{ kind: 'drives-io', source: U1p3, signal: '2' }, { kind: 'drives-io', source: U1p3, signal: 'a' }, { kind: 'drives-io', source: U1p3, signal: 'L15' }],
  'cm.fact.disconnected': [{ kind: 'disconnected', a: U1p3, b: LEDa }, { kind: 'disconnected', a: RAILM, b: pinT(U1, 'ic7408', '7') }, { kind: 'disconnected', a: ioOut("N'"), b: U1p1 }],
  'cm.comment': COMMENTS.map((c) => ({ c })),
  'hist.undoWhat': [WIRE3, RES1, LED1, SW1, REL1, U1].map((ref) => ({ what: { kind: 'placed', ref } })).concat([{ what: { kind: 'cleared' } } as never]),
  'hist.redoWhat': [{ what: { kind: 'reshaped', ref: WIRE3 } }, { what: { kind: 'loaded', name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' } }],
  'hist.undone': ['placed', 'moved', 'removed', 'reshaped'].map((kind) => ({ what: { kind, ref: LED1 } })).concat([{ what: { kind: 'cleared' } } as never, { what: { kind: 'changed' } } as never]),
  'warnings.count': [{ n: 0 }, { n: 1 }, { n: 3 }],
  'guide.step': [{ n: 1, total: 4 }, { n: 4, total: 4 }],
  'guide.breadboard.1': [{ modules: 4, columns: 64 }],
  'guide.breadboard.2': [{ split: 32 }],
  'hist.redone': [{ what: { kind: 'setup', setup: 'three-cables' } }, { what: { kind: 'placed', ref: U1 } }, { what: { kind: 'loaded', name: '\u039A\u03CD\u03BA\u03BB\u03C9\u03BC\u03B1 1' } }],
};

const resolve = (v: unknown, lang: Lang): unknown => {
  if (Array.isArray(v)) return v.length && v.every((x) => x && typeof x === 'object' && '__t' in x) ? v.map((x) => resolve(x, lang)).join(', ') : v.map((x) => resolve(x, lang));
  if (v && typeof v === 'object') {
    if ('__d' in v) return dateText((v as { __d: string }).__d, lang);
    if ('__t' in v) {
      const m = v as { __t: string; params?: object };
      return render({ key: m.__t, params: resolve(m.params, lang) } as never, lang);
    }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x, lang)]));
  }
  return v;
};

/** Every rendering of `key` in `lang`: one per sample, or the plain text. */
export function renderAll(key: string, dict: Record<string, unknown>, lang: Lang): string[] {
  if (typeof dict[key] === 'string') return [render({ key } as never, lang)];
  const samples = SAMPLES[key];
  if (!samples) throw new Error(`no sample values for ${key}`);
  return samples.map((p) => render({ key, params: resolve(p, lang) } as never, lang));
}
