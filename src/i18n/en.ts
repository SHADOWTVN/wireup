/** English screen text. */
import type { Occupancy } from '../board/breadboard';
import { ioSignalInfo, setupContents, type IoSetup, type IoSignalInfo } from '../board/ioboard';
import type { StepWhat } from '../circuit/history';
import type { PartRef } from '../circuit/labels';
import type { BodyKind, ComponentType, PinBit, PinRole } from '../components/catalog';
import type { Source } from '../explain/checks';
import type { Commentary, Fact, OnNet, PinThing } from '../explain/commentary';
import type { Driver } from '../sim/bench';
import type { StorageProblem } from '../storage/format';
import type { Fmt } from './types';

export const nativeName = 'EN';

type Role<R extends PinRole['role']> = Extract<PinRole, { role: R }>;
const bitNote = (bit?: 'lsb' | 'msb') => (bit === 'lsb' ? ', least significant' : bit === 'msb' ? ', most significant' : '');
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const whenOn = (off: boolean | undefined, now: string, later: string) => (off ? `With the power off: when you switch it on, ${later}` : now);
/** Pin words with a comma of their own get a closing comma before the verb. */
const closed = (s: string) => (/,[^)]*$/.test(s) ? `${s},` : s);
const bodyNoun = (body: BodyKind) => (body === 'chip' ? 'chip' : body === 'relay' ? 'relay' : 'push-button switch');
const setupName = (setup: IoSetup): string => (setup === 'three-cables' ? 'Keypad + hex display' : setup === 'computer-board' ? 'Simple computer board' : 'Switches + LEDs');
const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const setupDetail = (setup: IoSetup) => {
  const c = setupContents(setup === 'three-cables' || setup === 'computer-board' ? setup : 'two-cables');
  const items = [c.computerBoard ? 'the simple computer board’s control ribbon' : '', c.keypad ? (c.computerBoard ? 'the keypad, wired to the board’s ExtBus' : 'keypad') : '', `${c.switches} switches`, `${c.leds} LEDs`, c.segmentDisplay ? 'the 7-segment display' : '', c.hexDisplay ? 'the hex display' : ''];
  return `${c.cables} ribbon cables: ${andList(items.filter(Boolean))}`;
};
const stepText = (w: StepWhat, f: Fmt): string => {
  switch (w.kind) {
    case 'placed':
    case 'moved':
    case 'removed':
    case 'reshaped':
      return `${f.label(w.ref)} ${w.kind}`;
    case 'cleared':
      return 'board cleared';
    case 'loaded':
      return `“${w.name}” loaded`;
    case 'setup':
      return `setup changed to “${setupName(w.setup)}”`;
    case 'changed':
      return 'board changed';
  }
};
const CONTROL: Record<Role<'control'>['fn'], string> = {
  'output-enable': 'output enable, active low',
  'latch-enable': 'latch enable',
  clock: 'clock: loads on the rising edge',
  'lamp-test': 'lamp test, active low',
  blanking: 'blanking, active low',
  select: 'select: 0 takes the A inputs, 1 the B inputs',
  'chip-select': 'chip select, active low',
  'write-enable': 'write enable, active low',
  'latch-hold': 'latch enable: 1 holds the last code',
};

export const en = {
  // The page
  'app.tagline': 'A breadboard and logic-chip practice bench. Place parts, wire them up, switch the power on and see what your circuit does.',
  'app.language': 'Language',
  'app.workspace': 'Breadboard',
  'app.boardAria': (p: { modules: number; columns: number }) => `Breadboard with ${p.modules} modules of ${p.columns} columns`,
  'app.hoverHint': 'Point at a hole, or click it in Select mode, to see which holes it is connected to.',
  'app.confirmClear': 'Remove all parts from the breadboard?',
  'app.cleared': 'Board cleared.',
  'app.loaded': (p: { name: string }) => `Loaded “${p.name}”. The power is off: switch it on to test.`,
  'app.powerOn': 'Power on.',
  'app.powerOff': 'Power off. Safe to change the circuit.',
  'app.clockReset': 'Clock reset to 0 ms. Nothing else changed.',
  // The recovery screen
  'recover.title': 'Something went wrong',
  'recover.body': 'WireUp stopped because of an error. Your board was kept.',
  'recover.startEmpty': 'Start with an empty board',
  'recover.reload': 'Reload',
  'recover.details': 'Technical details',
  'boot.start': 'Pick a part and click holes to place it.',
  'boot.restored': 'Your last board was restored. The power is off: switch it on to test.',
  'boot.unrestorable': (p: { problem: StorageProblem }, f: Fmt) =>
    `Your last board could not be loaded: ${f.storage(p.problem)} It was kept in the browser’s storage, but WireUp cannot open it. Only the last board that could not be loaded is kept. Starting with an empty board.`,

  // The parts tray
  'tray.aria': 'Parts and tools',
  'tray.cardNote': 'Double-click a part on the board for its info card.',
  'tray.colour': 'Colour',
  'tray.wireColour': 'Wire colour',
  'tray.ledColour': 'LED colour',
  'tray.remove': 'Remove selected',
  'tray.clear': 'Clear board',
  'tray.zoomOut': 'Zoom out',
  'tray.zoomIn': 'Zoom in',
  'tool.select': 'Select',
  'tool.wire': 'Wire',
  'tool.resistor': 'Resistor 220 Ω',
  'tool.led': 'LED',
  'tool.microswitch': 'Push-button switch',
  'tool.relay': 'Relay',
  'tool.ic7408': '74HC08 AND',
  'tool.ic7432': '74HC32 OR',
  'tool.ic7404': '74HC04 NOT',
  'tool.ic7486': '74HC86 XOR',
  'tool.ic7402': '74HC02 NOR',
  'tool.ic4511': '74HC4511 7-seg',
  'tool.ic74283': '74HC283 adder',
  'tool.ic74573': '74HC573 latch',
  'tool.ic74574': '74HC574 flip-flop',
  'tool.ic74257': '74HC257 mux',
  'tool.ic62256': '62256 RAM',
  'colour.red': 'red',
  'colour.black': 'black',
  'colour.yellow': 'yellow',
  'colour.orange': 'orange',

  // Part names and labels
  'part.wire': 'Wire',
  'part.resistor': 'Resistor 220 Ω',
  'part.led': 'LED',
  'part.microswitch': 'Push-button switch',
  'part.relay': 'Relay (two switches)',
  'part.ic7402': 'Chip 74HC02 (4 NOR gates)',
  'part.ic7404': 'Chip 74HC04 (6 inverters)',
  'part.ic7408': 'Chip 74HC08 (4 AND gates)',
  'part.ic7432': 'Chip 74HC32 (4 OR gates)',
  'part.ic7486': 'Chip 74HC86 (4 XOR gates)',
  'part.ic4511': 'Chip 74HC4511 (BCD to 7-segment decoder)',
  'part.ic74283': 'Chip 74HC283 (4-bit adder)',
  'part.ic74573': 'Chip 74HC573 (8 latches, tri-state outputs)',
  'part.ic74574': 'Chip 74HC574 (8 edge-triggered flip-flops, tri-state outputs)',
  'part.ic74257': 'Chip 74HC257 (4 two-to-one multiplexers, tri-state outputs)',
  'part.ic62256': 'Chip 62256-type (32K × 8 static RAM)',
  'label.part': (p: { ref: PartRef }) =>
    p.ref.chip ? `U${p.ref.n}` : `${({ wire: 'Wire', resistor: 'Resistor', led: 'LED', microswitch: 'Switch', relay: 'Relay' } as Partial<Record<ComponentType, string>>)[p.ref.type] ?? 'Part'} ${p.ref.n}`,

  // Pins
  'pin.chip': (p: { pin: string; role: string }) => `pin ${p.pin} (${p.role})`,
  'role.wire-end': (p: Role<'wire-end'>): string => (p.n === 1 ? 'first end' : 'second end'),
  'role.lead': (p: Role<'lead'>): string => (p.n === 1 ? 'first lead' : 'second lead'),
  'role.anode': 'long leg (+)',
  'role.cathode': 'short leg (−)',
  'role.switch-com': 'common pin COM',
  'role.switch-1': 'pin 1 (connected while pressed)',
  'role.switch-0': 'pin 0 (connected while released)',
  'role.relay-coil': (p: Role<'relay-coil'>) => `coil pin (row ${p.row})`,
  'role.relay-rest': (p: Role<'relay-rest'>) => `rest contact, switch in row ${p.row}`,
  'role.relay-pole': (p: Role<'relay-pole'>) => `pole, switch in row ${p.row}`,
  'role.relay-active': (p: Role<'relay-active'>) => `active contact, switch in row ${p.row}`,
  'role.power': 'power +',
  'role.ground': 'ground',
  'role.gate-in': (p: Role<'gate-in'>) => `gate ${p.gate} input`,
  'role.gate-out': (p: Role<'gate-out'>) => `gate ${p.gate} output`,
  'role.inverter-in': (p: Role<'inverter-in'>) => `inverter ${p.gate} input`,
  'role.inverter-out': (p: Role<'inverter-out'>) => `inverter ${p.gate} output`,
  'role.input': (p: Role<'input'>) => `input ${p.name}${bitNote(p.bit)}`,
  'role.output': (p: Role<'output'>) => `output ${p.name}${p.of ? ` (for input ${p.of})` : ''}${bitNote(p.bit)}`,
  'role.data': (p: Role<'data'>) => `data ${p.name}, input and output${bitNote(p.bit)}`,
  'role.address': (p: Role<'address'>) => `address ${p.name}${bitNote(p.bit)}`,
  'role.sum': (p: Role<'sum'>) => `sum ${p.name}${bitNote(p.bit)}`,
  'role.carry-in': (p: Role<'carry-in'>) => `carry in ${p.name}`,
  'role.carry-out': (p: Role<'carry-out'>) => `carry out ${p.name}`,
  'role.segment': (p: Role<'segment'>) => `segment ${p.seg}`,
  'role.mux-in': (p: Role<'mux-in'>) => `multiplexer ${p.mux}, input ${p.input}`,
  'role.mux-out': (p: Role<'mux-out'>) => `multiplexer ${p.mux}, output`,
  'role.control': (p: Role<'control'>) => `${p.name}, ${CONTROL[p.fn]}`,
  'logic.X': 'undefined',

  // Fixed equipment and drivers
  'occupant.bridge': 'one end of a pre-installed bridge wire',
  'occupant.io-pin': (p: Extract<Occupancy, { kind: 'io-pin' }>) => {
    const info = p.signal ? ioSignalInfo(p.signal) : null;
    if (info?.what === 'keypad') return `a pin of the keypad connector (K${info.bit}, bit ${info.bit})`;
    if (info?.what === 'hex') return `a pin of the hex display connector (L${info.bit}, bit ${info.bit})`;
    if (info?.what === 'board') return `a pin of the simple computer board’s control ribbon (signal ${info.pin})`;
    const which = p.connector === 'switches' ? 'switch connector' : p.connector === 'middle' ? 'middle connector' : 'LED connector';
    return `a pin of the I/O board’s ${which} (${p.signal ? `signal ${p.signal}` : 'unused position'})`;
  },
  'driver.io': (p: Extract<Driver, { kind: 'io' }>) => {
    const info = ioSignalInfo(p.signal);
    if (info.what === 'board') return `simple computer board output ${info.pin}`;
    return info.what === 'keypad' ? `keypad pin K${info.bit} (bit ${info.bit})` : `I/O board signal ${p.signal}`;
  },
  'driver.chip': (p: Extract<Driver, { kind: 'chip' }>) => `${p.chip} output pin ${p.pin}`,

  // Why a part cannot go somewhere
  'problem.dip-row': (p: { pin: number; upper: string; lower: string; wide: boolean; hole: string; row: string | null; columns: number; from: string; to: string }) =>
    p.wide
      ? `${p.row ? `Hole ${p.hole} is in row ${p.row}.` : `Hole ${p.hole} is on a power strip.`} This chip is wide: its upper-left pin (pin ${p.pin}) goes in row ${p.upper} and its lower pins in row ${p.lower}, across the central channel, so its body covers rows ${p.from} to ${p.to} over ${p.columns} columns.`
      : `Click the hole for the chip’s upper-left pin (pin ${p.pin}) in row ${p.upper}, just above the central channel, so the chip straddles it.`,
  'problem.dip-off-board': (p: { columns: number }) => `The chip would go off the board: it needs ${p.columns} columns from the clicked hole to the right.`,
  'problem.dip-mismatch': (p: { pin: number; upper: string; lower: string }) =>
    `The chip pins must straddle the central channel, notch on the left, pin ${p.pin} in row ${p.upper} and pin 1 straight below it in row ${p.lower}.`,
  'problem.relay-row': (p: { upper: string; lower: string }) =>
    `A relay sits in rows ${p.upper} and ${p.lower}, next to the central channel. Click the hole for its coil pin in one of those rows.`,
  'problem.relay-off-board': (p: { columns: number }) => `The relay would not fit: it needs ${p.columns} columns from its coil to the right.`,
  'problem.relay-mismatch': 'The relay pins must sit in rows E and F, coil on the left, contacts at +6, +8 and +10 columns.',
  'problem.pin-missing': (p: { type: ComponentType; pin: string }, f: Fmt) => `The ${f.pinName(p.type, p.pin)} has no hole yet.`,
  'problem.line-mismatch': (p: { type: ComponentType; spacing: number | null }, f: Fmt) =>
    p.spacing !== null
      ? `The pins of the ${f.partName(p.type).toLowerCase()} must sit in a straight line, ${p.spacing} holes apart.`
      : `The pins of the ${f.partName(p.type).toLowerCase()} must sit in a straight line.`,
  'problem.line-second': (p: { type: ComponentType; spacing: number | null }) =>
    p.spacing !== null
      ? `The second pin must be ${p.spacing} holes from the first, in a straight line, without crossing the central channel.`
      : 'The second pin must be in a straight line from the first, without crossing the central channel.',
  'problem.line-no-hole': (p: { type: ComponentType; pin: string }, f: Fmt) => `There is no hole for the ${f.pinName(p.type, p.pin)} in that direction.`,
  'problem.no-such-hole': (p: { hole: string }) => `There is no hole called ${p.hole}.`,
  'problem.same-hole': 'Both ends cannot go into the same hole.',
  'problem.hole-fixed': (p: { hole: string; occupant: Occupancy }, f: Fmt) => `Hole ${p.hole} holds ${f.occupant(p.occupant)}.`,
  'problem.hole-taken': (p: { hole: string }) => `Hole ${p.hole} already has a lead in it.`,
  'problem.under-body': (p: { hole: string; body: BodyKind; number: string }) => `Hole ${p.hole} is under the body of ${p.body === 'chip' ? `a ${p.number} chip` : p.body === 'relay' ? 'a relay' : 'a push-button switch'}.`,
  'problem.covers-fixed': (p: { hole: string; occupant: Occupancy; body: BodyKind }, f: Fmt) => `The ${bodyNoun(p.body)} would cover hole ${p.hole}, which holds ${f.occupant(p.occupant)}.`,
  'problem.covers-taken': (p: { hole: string; body: BodyKind }) => `The ${bodyNoun(p.body)} would cover hole ${p.hole}, which already has a lead in it.`,
  'problem.bends-not-list': 'A wire’s bends must be a list of hole positions.',
  'problem.bend-no-hole': (p: { hole: string }) => `A wire cannot bend at ${p.hole}: there is no such hole.`,
  'problem.no-such-part': (p: { id: string }) => `There is no part ${p.id}.`,

  // Bench warnings
  'warnings.title': 'Warnings',
  'warnings.count': (p: { n: number }) => (p.n === 0 ? 'no warnings' : p.n === 1 ? '1 warning' : `${p.n} warnings`),
  'warnings.none': 'No warnings right now.',
  'warnings.hint': 'Click a warning to outline what it is about on the board; click it again, or press Escape, to clear the outline.',
  'warnings.group.danger': 'Danger: can damage real parts',
  'warnings.group.warning': 'Warning: the circuit will not behave reliably',
  'warnings.group.note': 'Note: worth knowing',
  'warning.short-circuit': (p: { off?: boolean }) =>
    whenOn(
      p.off,
      'Short circuit: + and ground are joined directly, with nothing in between. The overload protection has cut the power; a real supply or its wires can overheat.',
      '+ and ground will be joined directly, with nothing in between: a short circuit. The overload protection will cut the power, and a real supply or its wires can overheat.',
    ),
  'warning.led-overloaded': (p: { mA: number }) => `An LED is carrying about ${p.mA} mA. A real LED would burn out.`,
  'warning.supply-overcurrent': (p: { limitA: number }) => `The circuit draws more than ${p.limitA} A, so the overload protection has cut the power. Real parts or wires carrying that much current can overheat.`,
  'warning.not-converged': 'The simulator could not settle on an answer for this circuit. Results may be wrong.',
  'warning.logic-unstable':
    'The circuit never settles: its chips or relays keep switching, so what you see may be wrong. This happens when outputs feed back to inputs in a loop that can never rest, such as a ring of inverters. The simulator gives gates no delay, so a loop made only of gates cannot oscillate here.',
  'warning.relay-weak-drive': (p: { signal?: string; mA: number; needMA: number }) =>
    p.signal
      ? `A relay coil is wired to the I/O board’s signal ${p.signal}. The I/O board’s switches cannot supply the current a relay coil needs, so the relay does not switch.`
      : `A relay coil gets only ${p.mA} mA, not enough to pull it in (about ${p.needMA} mA needed), so the relay does not switch reliably.`,
  'warning.chip-power-reversed': (p: { chip: string; number: string; vcc: string; gnd: string; off?: boolean }) =>
    whenOn(
      p.off,
      `${p.chip} (${p.number}) has its power the wrong way round: + on its ground pin ${p.gnd} and ground on its power pin ${p.vcc}. A real chip can be destroyed by this.`,
      `${p.chip} (${p.number}) will have its power the wrong way round: + on its ground pin ${p.gnd} and ground on its power pin ${p.vcc}. A real chip can be destroyed by this.`,
    ),
  'warning.chip-power-missing': (p: { chip: string; number: string; missing: 'vcc' | 'gnd' | 'both'; vcc: string; gnd: string; off?: boolean }) => {
    const which =
      p.missing === 'vcc'
        ? `its power pin ${p.vcc} is not on the red (+) line`
        : p.missing === 'gnd'
          ? `its ground pin ${p.gnd} is not on the blue (−) line`
          : `its power pin ${p.vcc} is not on the red (+) line and its ground pin ${p.gnd} is not on the blue (−) line`;
    const why =
      p.missing === 'both'
        ? 'A chip without power does nothing, and its outputs give no clear 0 or 1.'
        : 'With only one of its power pins on its line, a real chip can be fed through its inputs and behave unpredictably.';
    return whenOn(p.off, `${p.chip} (${p.number}) has no proper power: ${which}. ${why}`, `${p.chip} (${p.number}) will have no proper power: ${which}. ${why}`);
  },
  'warning.chip-no-power': (p: { chip: string; number: string; vcc: string; gnd: string }) =>
    `${p.chip} (${p.number}) has no power: there is no voltage between its power pin ${p.vcc} and its ground pin ${p.gnd}. A chip without power does nothing, and its outputs give no clear 0 or 1.`,
  'warning.input-floating': (p: { target: PinThing; alone: boolean; off?: boolean }, f: Fmt) => {
    const what = p.alone ? 'it touches nothing' : 'it touches nothing but other inputs';
    const why = 'A floating CMOS input can read as 0 or 1 at random.';
    return whenOn(p.off, `${cap(f.thing(p.target, true))} is floating: ${what}. ${why}`, `${f.thing(p.target, true)} will be floating: ${what}. ${why}`);
  },
  'warning.chip-input-undefined': (p: { chip: string; number: string; pin: string }) =>
    `${p.chip} (${p.number}) pin ${p.pin} is at neither a clear 0 nor a clear 1. A CMOS input at an in-between or floating level can read as 0 or 1 at random.`,
  'warning.output-to-rail': (p: { source: Source; polarity: '+' | '-'; off?: boolean }, f: Fmt) => {
    const line = p.polarity === '+' ? 'the red (+) line' : 'the blue (−) line';
    const opposite = p.polarity === '+' ? 0 : 1;
    return whenOn(
      p.off,
      `${cap(closed(f.thing(p.source, true)))} is an output joined straight to ${line}. Whenever it drives ${opposite}, a large current flows through it, and a real output can be destroyed.`,
      `${closed(f.thing(p.source, true))} will be an output joined straight to ${line}. Whenever it drives ${opposite}, a large current will flow through it, and a real output can be destroyed.`,
    );
  },
  'warning.output-overloaded': (p: { mA: number; driver: Driver }, f: Fmt) =>
    `Too much current (${p.mA} mA) flows through ${f.driver(p.driver)}. A real output can be destroyed by this much current.`,
  'warning.outputs-joined': (p: { a: Source; b: Source; off?: boolean }, f: Fmt) =>
    whenOn(
      p.off,
      `${cap(closed(f.thing(p.a, true)))} and ${closed(f.thing(p.b, true))} are two outputs joined together. Whenever both drive and disagree, a large current flows between them and they overheat.`,
      `${closed(f.thing(p.a, true))} and ${closed(f.thing(p.b, true))} will be two outputs joined together. Whenever both drive and disagree, a large current will flow between them and they overheat.`,
    ),
  'warning.outputs-fighting': (p: { a: Driver; b: Driver; more: number }, f: Fmt) =>
    `Two outputs joined together drive different levels: ${f.driver(p.a)} and ${f.driver(p.b)}${p.more > 0 ? ` (and ${p.more} more ${plural(p.more, 'pair', 'pairs')} between the same parts)` : ''}. A large current flows between them and they overheat.`,
  'warning.outputs-agree': (p: { a: Driver; b: Driver; more: number }, f: Fmt) =>
    `Two outputs joined together both drive the same level for now: ${f.driver(p.a)} and ${f.driver(p.b)}${p.more > 0 ? ` (and ${p.more} more ${plural(p.more, 'pair', 'pairs')} between the same parts)` : ''}. As soon as they disagree, a large current flows between them.`,
  'warning.io-switches-joined': (p: { a: string; b: string; off?: boolean }, f: Fmt) => {
    const [a, b] = [p.a, p.b].map((signal) => closed(f.thing({ kind: 'io', signal, dir: 'out' })));
    return whenOn(
      p.off,
      `${cap(a)} and ${b} are joined together. Whenever the two differ, the I/O board’s outputs drive against each other.`,
      `${a} and ${b} will be joined together. Whenever the two differ, the I/O board’s outputs will drive against each other.`,
    );
  },
  'warning.io-input-undefined': (p: { target: 'led' | 'segment' | 'hex' | 'board'; name: string }) =>
    p.target === 'board'
      ? `The simple computer board’s input ${p.name} gets neither a clear 0 nor a clear 1; the board reads it as 0.`
      : p.target === 'hex'
      ? `Bit ${p.name} of the I/O board’s hex display gets neither a clear 0 nor a clear 1, so its digit shows “?”.`
      : `The I/O board’s ${p.target === 'led' ? `LED ${p.name}` : `segment ${p.name}`} gets neither a clear 0 nor a clear 1, so it may light or not at random.`,
  'warning.board-bus-conflict': (p: { drivers: string[] }) =>
    `${p.drivers.length} drivers are on the simple computer board’s BUS at once (${andList(p.drivers)}), so its value is not defined: the BUS display shows changing values, and whatever loads from the BUS on a clock edge gets the value shown.`,
  'warning.outputs-off': (p: { chip: string; number: string; pin: string; name: string; fn: 'output-enable' | 'chip-select' }) =>
    `${p.chip} (${p.number}): pin ${p.pin} (${p.name}) is at 1, so ${
      p.fn === 'chip-select' ? 'the chip is not selected and gives no data out' : p.number === '62256' ? 'its data pins give no data out' : 'its outputs are turned off: they drive nothing'
    }.`,
  'warning.display-test': (p: { chip: string; pin: string }) => `${p.chip} (74HC4511): pin ${p.pin} (LT′) is at 0, so every segment output is on, whatever the code.`,
  'warning.display-blank': (p: { chip: string; pin: string }) => `${p.chip} (74HC4511): pin ${p.pin} (BL′) is at 0, so every segment output is off: the display is blank.`,

  // The power supply
  'psu.aria': 'Power supply',
  'psu.switch': 'Power switch',
  'psu.on': (p: { mA: number }, f: Fmt) => `On, 5 V. The circuit draws ${f.num(p.mA, 1)} mA.`,
  'psu.off': 'Off. You can change the circuit safely.',
  'psu.short': 'Short circuit: the overload protection has cut the power. It comes back once the short is gone.',
  'psu.overcurrent': 'The circuit draws too much current, so the overload protection has cut the power.',

  // The clock and the time graph
  'time.title': 'Clock',
  'time.speed': 'Speed',
  'time.speedAria': 'Simulation speed',
  'speed.1': 'Real time',
  'speed.0.1': '10× slower',
  'speed.0.01': '100× slower',
  'speed.0.001': '1000× slower',
  'time.run': 'Run',
  'time.pause': 'Pause',
  'time.step': 'Step 1 ms',
  'time.reset': 'Reset clock',
  'time.note': 'Relays take a few milliseconds to move. Slow the clock down to watch them; while paused, nothing moves. To use Step 1 ms, pause the clock first.',
  'adv.title': 'Advanced',
  'adv.note': 'The clock’s speed and the coil-current graph matter only when you watch relays move, over a few milliseconds.',
  'graph.aria': 'Time graph',
  'graph.show': 'Show the time graph',
  'graph.title': 'Coil current over time',
  'graph.which': 'Which relay',
  'graph.hide': 'Hide',
  'graph.none': 'Place a relay to see its coil current here.',
  'graph.svgAria': (p: { relay: string; from: number; to: number }) => `Coil current of ${p.relay} from ${p.from} to ${p.to} ms`,
  'graph.axis': 'time (ms)',

  // The I/O board panel
  'io.title': 'I/O board',
  'io.noPower': ' (no power)',
  'io.ledsAria': 'Red LEDs 0 to 7',
  'io.ledAria': (p: { n: string; on: boolean }) => `LED ${p.n} ${p.on ? 'on' : 'off'}`,
  'io.displayOn': (p: { segments: string }) => `Display: segments ${p.segments} on`,
  'io.displayOff': 'Display: all segments off',
  'io.switchesAria': 'Switches',
  'io.switchAria': (p: { name: string; memory: boolean; value: number; held: boolean }) =>
    `Switch ${p.name}, ${p.memory ? 'keeps its value' : 'push button'}, now ${p.value}${p.held ? ', held down' : ''}`,
  'io.note': 'Q, M and N keep their value: each press flips it. A to E are 1 only while held down; Shift+click keeps one held.',
  'io.switchNow': (p: { name: string; value: number }) => `Switch ${p.name} is now ${p.value}.`,
  'io.held': (p: { name: string }) => `Switch ${p.name} is held down. Click it again to let go.`,
  'io.letGo': (p: { name: string }) => `Switch ${p.name} let go.`,
  'hint.cardInfo': 'Double-click for info',
  'hint.cardEnter': ', press Enter for info',
  'io.keypadAria': 'Keypad. With it focused, the computer keys 0–9, A–F, * and #, and Enter work too.',
  'io.keyAria': (p: { key: string; types: string }) => (p.key === p.types ? `Key ${p.key}` : `Key ${p.key}, types ${p.types}`),
  'io.setup': 'Setup',
  'io.setupName': (p: { setup: IoSetup }) => setupName(p.setup),
  'io.setupTitle': (p: { setup: IoSetup }) => setupDetail(p.setup),
  'io.setupChanged': (p: { setup: IoSetup; keypad?: string | null }) =>
    `Setup: ${setupName(p.setup)} (${setupDetail(p.setup)}). Every wire and part stays where it is.${p.keypad ? ` The keypad is already sending ${p.keypad}.` : ''}`,
  'io.setupBlocked': (p: { setup: IoSetup; holes: string[]; more: number }) =>
    `The connectors for “${setupName(p.setup)}” need holes that hold parts: ${p.holes.join(', ')}${p.more > 0 ? ` and ${p.more} more` : ''}. Move those parts first; the setup stays as it was.`,
  'io.notInSetup': 'Not connected in this setup.',
  'io.hexDark': 'Hex display: dark (no power)',
  'io.hexAria': (p: { circuit: string; keypad: string | null }) => `Hex display. Circuit: ${p.circuit}.${p.keypad === null ? '' : ` Keypad: ${p.keypad}.`}`,
  'io.hexCircuit': 'Circuit:',
  'io.hexKeypad': 'Keypad:',
  'io.keypadNote': 'Keypad: ENTER moves the cursor to the display’s second line, and the first line stops following the circuit. Type up to four hex digits (they replace the number from the left), then ENTER again sends it on pins K15–K0. * types E and # types F. Switching the power off resets it to 0000.',
  'cb.title': 'Simple computer board',
  'cb.ribbonNote': 'Control ribbon: the order of the signals is not verified',
  'cb.aria': 'Simple computer board: displays, LEDs and push-buttons',
  'cb.display': (p: { name: string; value: string | null }) => (p.value === null ? `${p.name} display: dark` : `${p.name} display: ${p.value}`),
  'cb.cycle': 'Cycle',
  'cb.busUndefined': 'BUS value not defined',
  'cb.extBus': 'ExtBus: keypad bits 7–0',
  'cb.ledAria': (p: { name: string; on: boolean }) => `LED ${p.name} ${p.on ? 'on' : 'off'}`,
  'cb.invertAria': (p: { name: string; value: number; held: boolean }) => `Push-button that inverts ${p.name} while held; ${p.name} now reads ${p.value}${p.held ? ', held down' : ''}`,
  'cb.clkAria': (p: { ck: number }) => `CLK push-button: pressing it gives a rising clock edge (ck is now ${p.ck}).`,
  'cb.reset': 'Reset',
  'cb.resetAria': 'Reset push-button: PC and Cycle go to 0; the memories are kept.',
  'cb.resetDone': 'Reset: PC and Cycle are 0. The memories are kept.',
  'cb.held': (p: { name: string }) => `The ${p.name} push-button is held down. Click it again to let go.`,
  'cb.letGo': (p: { name: string }) => `The ${p.name} push-button let go.`,
  'cb.note': 'Hold a push-button to invert its control input; Shift+click keeps it held. CLK, or a 1 on the ribbon’s clock2P input, gives a rising clock edge. Reset sets PC and Cycle to 0. Unconnected control inputs read 0. The control ribbon’s order and the connector columns are not verified.',
  'mem.title': 'Memories of the simple computer board',
  'mem.which': 'Memory',
  'mem.imem': 'IMEM: 256 words, 3 hex digits each',
  'mem.dm': 'DM: 256 bytes, 2 hex digits each',
  'mem.cellAria': (p: { mem: string; addr: string }) => `${p.mem} address ${p.addr}`,
  'mem.clear': 'Clear memories',
  'mem.confirmClear': 'Set every word of IMEM and DM to 0?',
  'mem.cleared': 'IMEM and DM are now all 0.',
  'mem.written': (p: { mem: string; addr: string; value: string }) => `${p.mem} address ${p.addr} is now ${p.value}.`,
  'mem.bad': (p: { digits: number }) => `Type up to ${p.digits} hex digits (0–9, A–F). The word keeps its value.`,
  'mem.note': 'Type hex digits, then press Enter or Tab. The outlined word is the one the board reads now: IMEM at PC, DM at ADDR. The memories are saved with your circuit, and switching the power on keeps them; the board itself changes DM when it writes.',
  'kp.typing': 'Keypad: typing. Its pins keep the number last sent until the next ENTER.',
  'kp.sent': (p: { value: string }) => `Keypad: now sending ${p.value}.`,
  'hex.title': 'Hex display (16 inputs, four hex digits)',
  'hex.does':
    'The first line shows the 16 inputs L15–L0 as four hex digits, L15 first, with leading zeros. A digit with an input between the logic thresholds shows “?”. An input with nothing on it reads 0 (a weak pull-down). While you type on the keypad the first line keeps the value it had at the first ENTER; the second line shows what the keypad sends. Without power the display is dark.',
  // The relay's info card
  'rcard.does': 'A relay with one coil and two switches. Current through the coil pulls the relay in; each switch has a pole that touches either its rest contact or its active contact.',
  'rcard.pinsTitle': 'Pins',
  'rcard.col.role': 'What it is',
  'rcard.factsTitle': 'How it works',
  'rcard.fact.coil': (p: { pullIn: number; dropOut: number }, f: Fmt) =>
    `Current through the coil, in either direction, pulls the relay in once it reaches ${f.num(p.pullIn)} mA. Below ${f.num(p.dropOut)} mA it drops out; in between, it stays as it was.`,
  'rcard.fact.contacts': 'Released, each pole touches its rest contact; pulled in, it touches its active contact. Both switches move together.',
  'rcard.fact.separate': 'The coil and the two switches are electrically separate: no current flows from one to the other.',
  'rcard.fact.delay': (p: { pullIn: number; dropOut: number }, f: Fmt) =>
    `The relay takes ${f.num(p.pullIn)} ms to pull in once the coil current is high enough, and ${f.num(p.dropOut)} ms to drop out once it is low enough. If the current changes back sooner, it does not move.`,
  'rcard.valuesTitle': 'Example values',
  'rcard.valuesNote': 'Illustrative values, not from a datasheet: a real relay’s values differ.',
  'rcard.value.coil': 'Coil resistance',
  'rcard.value.pullIn': 'Pull-in current',
  'rcard.value.dropOut': 'Drop-out current',
  'rcard.value.pullInDelay': 'Pull-in delay',
  'rcard.value.dropOutDelay': 'Drop-out delay',
  'rcard.nowTitle': 'Now',
  // The LED, push-button switch and resistor cards
  'pcard.pinsTitle': 'Pins',
  'pcard.col.role': 'What it is',
  'pcard.factsTitle': 'How it works',
  'pcard.exampleValues': 'Example values',
  'pcard.valueTitle': 'Value',
  'pcard.nowTitle': 'Now',
  'pcard.off': 'The power supply is off.',
  'pcard.led.does': 'A light-emitting diode: it lights when enough current flows through it, from the anode to the cathode.',
  'pcard.led.anode': 'anode (+)',
  'pcard.led.cathode': 'cathode (−)',
  'pcard.led.fact.direction': 'Current flows through it only from the anode to the cathode. The other way round, none flows and it stays off.',
  'pcard.led.value.lights': 'Lights from',
  'pcard.led.value.overloaded': 'Overloaded above',
  'pcard.led.valuesNote': 'Illustrative values, not from a datasheet: a real LED’s values differ.',
  'pcard.sw.does': 'A push-button switch with three pins. It changes over when it is pressed.',
  'pcard.sw.fact.contacts': 'Released, COM is connected to pin 0. Pressed, COM is connected to pin 1.',
  'pcard.sw.fact.held': 'It is pressed only while it is held down. Shift+click keeps it held down until it is clicked again.',
  'pcard.sw.now.released': 'Released: COM is connected to pin 0.',
  'pcard.sw.now.pressed': 'Pressed: COM is connected to pin 1.',
  'pcard.sw.now.held': 'Held down (taped): COM is connected to pin 1.',
  'pcard.res.does': 'A resistor with two leads. It limits the current that flows through it.',
  'pcard.res.fact.direction': 'It has no direction: the current through it is the same whichever way it flows.',
  'pcard.res.fact.oneValue': (p: { ohms: number }, f: Fmt) => `WireUp has one resistor value: ${f.num(p.ohms)} Ω.`,
  'pcard.res.value.resistance': 'Resistance',
  'pcard.res.now': (p: { mA: number }, f: Fmt) => `Current: ${f.num(p.mA, 1)} mA.`,
  'pcard.res.noCurrent': 'No current flows through it.',
  'hex.pinsTitle': 'Inputs',
  'hex.col.hole': 'Breadboard',
  'hex.col.role': 'What it does',
  'hex.role': (p: { bit: number }) => `Bit ${p.bit}${p.bit === 15 ? ' (most significant)' : p.bit === 0 ? ' (least significant)' : ''}; with nothing on it, it reads 0.`,
  'hex.note': 'The connector’s columns are approximate.',
  // The inspector
  'insp.pin': 'Pin',
  'insp.hole': 'Hole',
  'insp.voltage': 'Voltage',
  'insp.logic': 'Logic',
  'insp.notConnected': 'not connected',
  'insp.wireBent': (p: { bends: string }) => `Bent at ${p.bends}. The corners are only its shape: a wire connects at its two ends.`,
  'insp.wireStraight': 'Straight. To bend it, use Move and Shift+click the holes where it should turn.',
  'insp.switchHeld': 'Held down (taped). Click it, or use the button below, to let go.',
  'insp.switchPressed': 'Pressed.',
  'insp.switchReleased': 'Released.',
  'insp.relayOff': 'The power supply is off, so the relay is released.',
  'insp.relayOn': (p: { mA: number }, f: Fmt) => `Energized: the coil carries ${f.num(p.mA, 1)} mA, so both poles touch their active contacts.`,
  'insp.relayReleased': (p: { mA: number | null }, f: Fmt) =>
    `Released: ${p.mA !== null ? `the coil carries only ${f.num(p.mA, 1)} mA, so ` : ''}both poles touch their rest contacts.`,
  'insp.chipOff': 'The power supply is off.',
  'insp.chipUnused': 'Not connected yet.',
  'insp.chipOk': (p: { vcc: string; gnd: string }) => `Powered: pin ${p.vcc} is at +5 V and pin ${p.gnd} at ground.`,
  'insp.chipReversed': 'Power is the wrong way round. A real chip can be destroyed by this.',
  'insp.chipNoPower': (p: { chip: string; number: string; vcc: string; gnd: string }) =>
    `${p.chip} (${p.number}) has no power. Its power pins are ${p.vcc} (+) and ${p.gnd} (ground).`,
  'insp.ledOverloaded': (p: { mA: number }, f: Fmt) => `Overloaded: ${f.num(p.mA, 1)} mA. A real LED would burn out.`,
  'insp.ledLit': (p: { mA: number }, f: Fmt) => `Lit: ${f.num(p.mA, 1)} mA.`,
  'insp.ledReversed': 'Off: it is the wrong way round.',
  'insp.ledOff': 'Off: no current flows through it.',
  'insp.move': 'Move',
  'insp.straighten': 'Straighten',
  'insp.letGo': 'Let go',
  'insp.holdDown': 'Hold down',
  'insp.remove': 'Remove',

  // Describing holes and parts
  'hole.none': (p: { hole: string }) => `There is no hole called ${p.hole}.`,
  'hole.terminal': (p: { hole: string; module: number; col: number; top: boolean }) =>
    `Hole ${p.hole} is in module ${p.module}, column ${p.col}, rows ${p.top ? 'A to E' : 'F to J'}. The highlighted five holes are connected.`,
  'hole.rail': (p: { hole: string; module: number; plus: boolean; left: boolean }) =>
    `Hole ${p.hole} is on power strip ${p.module}, ${p.plus ? 'red (+)' : 'blue (−)'} line, ${p.left ? 'left' : 'right'} half. ` +
    `The highlighted holes of this half are connected; a short bridge wire joins the two halves, and pre-installed wires connect the line to ${p.plus ? '+5 V.' : 'ground (0 V).'}`,
  'hole.holds': (p: { occupant: Occupancy }, f: Fmt) => `It holds ${f.occupant(p.occupant)}.`,
  'hole.ioOut': (p: { signal: string; switchName: string; inverted: boolean }) =>
    `This group carries the I/O board’s signal ${p.signal}: switch ${p.switchName}${p.inverted ? ', inverted' : ''}.`,
  'hole.ioIn': (p: { led: boolean; name: string }) => `This group goes to the I/O board’s ${p.led ? `red LED ${p.name}` : `display segment ${p.name}`}.`,
  'hole.keypad': (p: { bit: number }) => `This group carries keypad bit ${p.bit} (bit 15 is the most significant): the keypad drives the number last sent with ENTER.`,
  'hole.hex': (p: { bit: number }) => `This group goes to bit ${p.bit} of the I/O board’s hex display (bit 15 is the most significant). With nothing on it, it reads 0.`,
  'hole.board': (p: { pin: string; dir: 'in' | 'out' }) =>
    p.dir === 'in'
      ? `This group goes to the simple computer board’s input ${p.pin}, on its control ribbon (the ribbon’s order is not verified). With nothing on it, it reads 0.`
      : `This group carries the simple computer board’s output ${p.pin}, from its control ribbon (the ribbon’s order is not verified).`,
  'hole.partPin': (p: { type: ComponentType; pin: string; ref: PartRef }, f: Fmt) =>
    p.ref.chip ? `It holds ${f.pinName(p.type, p.pin)} of ${f.label(p.ref)}.` : `It holds the ${f.pinName(p.type, p.pin)} of ${f.label(p.ref)}.`,
  'hole.notConnected': (p: { logic: string | null }) => `It is not connected to the supply${p.logic !== null ? ` (logic ${p.logic})` : ''}.`,
  'hole.at': (p: { volts: number; logic: string | null }, f: Fmt) => `It is at ${f.num(p.volts, 2)} V${p.logic !== null ? ` (logic ${p.logic})` : ''}.`,
  'dp.relay': (p: { ref: PartRef; coilE: string; coilF: string; from: number; to: number }, f: Fmt) =>
    `${f.label(p.ref)}: coil in ${p.coilE} and ${p.coilF}, switches at columns ${p.from}–${p.to}.`,
  'dp.energized': 'Energized.',
  'dp.released': 'Released.',
  'dp.chip': (p: { ref: PartRef; number: string; pin1: string }, f: Fmt) => `${f.label(p.ref)} (${p.number}): pin 1 in ${p.pin1}, notch on the left.`,
  'dp.powered': 'Powered.',
  'dp.reversed': 'Power reversed!',
  'dp.noPower': 'No power.',
  'dp.part': (p: { ref: PartRef; colour: string | null; where: string }, f: Fmt) => `${f.label(p.ref)}${p.colour ? ` (${p.colour})` : ''}: ${p.where}.`,
  'dp.pinIn': (p: { type: ComponentType; pin: string; hole: string }, f: Fmt) => `${f.pinName(p.type, p.pin)} in ${p.hole}`,
  'dp.bent': (p: { bends: string }) => `Bent at ${p.bends}.`,
  'dp.held': 'Held down.',
  'dp.pressed': 'Pressed.',
  'dp.overloaded': (p: { mA: number }, f: Fmt) => `Overloaded, ${f.num(p.mA, 1)} mA.`,
  'dp.lit': (p: { mA: number }, f: Fmt) => `Lit, ${f.num(p.mA, 1)} mA.`,
  'dp.offReversed': 'Off (reversed).',
  'dp.off': 'Off.',
  'dp.current': (p: { mA: number }, f: Fmt) => `${f.num(p.mA, 1)} mA.`,

  // The parts list
  'parts.title': 'Parts on the board',
  'parts.empty': 'The board is empty. Pick a part from the tray to start.',

  // Editing
  'ed.selectHint': 'Click a part to select it. Press Delete to remove it. Hold the mouse button on a switch to press it; Shift+click a switch to keep it held down.',
  'ed.chipFirst': (p: { pin: number; row: string; columns: number }) =>
    `Click the hole for the chip’s upper-left pin (pin ${p.pin}, next to the notch) in row ${p.row}. The chip fills ${p.columns} columns to the right, and its lower row goes across the central channel. Press Escape to cancel.`,
  'ed.relayFirst': 'Click the hole for the relay’s coil pin, in row E or F next to the central channel. The relay covers 11 columns to the right, coil on the left. Press Escape to cancel.',
  'ed.partFirst': (p: { type: ComponentType; pin: string }, f: Fmt) => `${f.partName(p.type)}: click a hole for its ${f.pinName(p.type, p.pin)}. Press Escape to cancel.`,
  'ed.moveChip': (p: { ref: PartRef; pin: number; row: string }, f: Fmt) =>
    `Moving ${f.label(p.ref)}. Click the new hole for its upper-left pin (pin ${p.pin}, in row ${p.row}). Press Escape to leave it where it is.`,
  'ed.moveRelay': (p: { ref: PartRef }, f: Fmt) => `Moving ${f.label(p.ref)}. Click the new hole for its coil pin (in row E or F, next to the channel). Press Escape to leave it where it is.`,
  'ed.movePart': (p: { ref: PartRef; type: ComponentType; pin: string }, f: Fmt) =>
    `Moving ${f.label(p.ref)}. Click the new hole for its ${f.pinName(p.type, p.pin)}. Press Escape to leave it where it is.`,
  'ed.cornerRemoved': (p: { left: number }) => (p.left ? `Corner removed. ${p.left} ${plural(p.left, 'corner', 'corners')} left.` : 'Corner removed. The wire has no corners now.'),
  'ed.cornerDuplicate': 'That corner is already there. Shift+click a different hole, or click the end hole.',
  'ed.cornerAt': (p: { n: number; hole: string }) => `Corner ${p.n} at ${p.hole}. Shift+click more corners, or click the hole for the second end. Backspace removes the last corner.`,
  'ed.pickEmpty': 'Pick an empty hole.',
  'ed.pickDifferent': (p: { type: ComponentType; pin: string }, f: Fmt) => `Pick a different hole for the ${f.pinName(p.type, p.pin)}.`,
  'ed.firstGoesIn': (p: { type: ComponentType; pin: string; hole: string; next: string; spacing: number | null; wire: boolean }, f: Fmt) => {
    const first = f.pinName(p.type, p.pin);
    return (
      `${first.charAt(0).toUpperCase()}${first.slice(1)} goes in ${p.hole}. Now click a hole for the ${f.pinName(p.type, p.next)}` +
      (p.spacing !== null ? `: ${p.spacing} holes away in a straight line (marked).` : '.') +
      (p.wire ? ' To bend the wire on the way, Shift+click the holes where it should turn.' : '')
    );
  },
  'ed.corners': (p: { n: number }) => (p.n === 0 ? 'It is straight now.' : `Its shape has ${p.n} ${plural(p.n, 'corner', 'corners')}.`),
  'ed.reshaped': (p: { ref: PartRef }, f: Fmt) => `${f.label(p.ref)} reshaped; its ends stay in the same holes.`,
  'ed.sameHoles': (p: { ref: PartRef }, f: Fmt) => `${f.label(p.ref)} is back in the same holes; nothing changed.`,
  'ed.moved': (p: { ref: PartRef; type: ComponentType; changes: { pin: string; from: string; to: string }[] }, f: Fmt) =>
    `${f.label(p.ref)} moved: ${p.changes.map((c) => `${f.pinName(p.type, c.pin)} ${c.from} → ${c.to}`).join('; ')}. Its connections now follow the new holes.`,
  'ed.movedChip': (p: { ref: PartRef; pin: number; from: string; to: string }, f: Fmt) =>
    `${f.label(p.ref)} moved: pin ${p.pin} ${p.from} → ${p.to}. Its connections now follow the new holes.`,
  'ed.movedRelay': (p: { ref: PartRef; from: string; to: string }, f: Fmt) =>
    `${f.label(p.ref)} moved: coil ${p.from} → ${p.to}. Its connections now follow the new holes.`,
  'ed.placed': (p: { ref: PartRef }, f: Fmt) => `${f.label(p.ref)} placed.`,
  'ed.placeMore': 'Click to place another, or press Escape to stop.',
  'ed.unchanged': (p: { ref: PartRef | null }, f: Fmt) => `${p.ref ? f.label(p.ref) : 'The wire'} is unchanged.`,
  'ed.cornerUseless': (p: { end: boolean }) => `That hole is ${p.end ? 'one of its ends' : 'the next corner'}, so a corner there would do nothing.`,
  'ed.cornerAdded': (p: { hole: string }) => `Corner added at ${p.hole}; the ends stay in the same holes.`,
  'ed.cornerMoved': (p: { hole: string }) => `Corner moved to ${p.hole}; the ends stay in the same holes.`,
  'ed.noCorner': 'There is no corner there.',
  'ed.cornerRemovedAt': (p: { hole: string }) => `Corner at ${p.hole} removed; the ends stay in the same holes.`,
  'ed.powerTip': 'Allowed in the simulator; on a real bench, power off first.',
  'ed.moveCancelled': 'Move cancelled. The part stays where it was.',
  'ed.placeCancelled': 'Placement cancelled.',
  'ed.removed': (p: { ref: PartRef }, f: Fmt) => `${f.label(p.ref)} removed.`,
  'ed.held': (p: { ref: PartRef }, f: Fmt) => `${f.label(p.ref)} is held down. Click it again to let go.`,
  'ed.letGo': (p: { ref: PartRef }, f: Fmt) => `${f.label(p.ref)} let go.`,
  'ed.straightened': (p: { ref: PartRef }, f: Fmt) => `${f.label(p.ref)} straightened. Its ends stay in the same holes.`,
  'ed.reshaping': (p: { ref: PartRef | null }, f: Fmt) =>
    `Reshaping ${p.ref ? f.label(p.ref) : 'the wire'}: let go over the hole where the corner should be. Escape, or letting go off the board, cancels.`,

  // Undo and redo
  'hist.undo': 'Undo',
  'hist.redo': 'Redo',
  'hist.undoWhat': (p: { what: StepWhat }, f: Fmt) => `Undo: ${stepText(p.what, f)} (Ctrl+Z)`,
  'hist.redoWhat': (p: { what: StepWhat }, f: Fmt) => `Redo: ${stepText(p.what, f)} (Ctrl+Y)`,
  'hist.nothingToUndo': 'Nothing to undo',
  'hist.nothingToRedo': 'Nothing to redo',
  'hist.undone': (p: { what: StepWhat }, f: Fmt) => `Undone: ${stepText(p.what, f)}.`,
  'hist.redone': (p: { what: StepWhat }, f: Fmt) => `Redone: ${stepText(p.what, f)}.`,


  // The guide and the "?" button
  'help.open': 'Help: how WireUp works',
  'guide.title': 'How WireUp works',
  'guide.step': (p: { n: number; total: number }) => `step ${p.n} of ${p.total}`,
  'guide.back': 'Back',
  'guide.next': 'Next',
  'guide.done': 'Start building',
  'guide.channel': 'channel',
  'guide.diagramAria': 'A piece of the breadboard: in column 3, holes A to E are connected (amber); in column 6, holes F to J are connected (green); along the power strip, the red (+) line is connected (red).',
  'guide.start.title': 'Place parts',
  'guide.start.1': 'Pick a part in the tray above the board, then click holes to place it. A wire, a resistor or an LED takes two clicks; a chip takes one, on the hole for its upper-left pin.',
  'guide.start.2': 'Click a part to select it: Delete removes it. A title with its name (such as “U1”) appears under Connections: click it to show Move, which puts the part in other holes. Ctrl+Z undoes and Ctrl+Y redoes.',
  'guide.start.3': 'There are no tasks: build anything you like. WireUp tells you what your circuit does and warns you about mistakes.',
  'guide.breadboard.title': 'How the breadboard connects',
  'guide.breadboard.1': (p: { modules: number; columns: number }) =>
    `The breadboard has ${p.modules} modules of ${p.columns} columns. In each column, the five holes A to E are connected to each other, and so are the five holes F to J (amber and green above). The channel in the middle keeps them apart: a chip sits across it, so each of its pins gets a column of its own.`,
  'guide.breadboard.2': (p: { split: number }) =>
    `Below each module is a power strip: a red (+) line at +5 V and a blue (−) line at ground (0 V). The holes of a line are connected along the board. Each line is split after column ${p.split}, and a short bridge wire joins the two halves.`,
  'guide.breadboard.3': 'Holes are named by module, row and column: M2.C35 is module 2, row C, column 35, and R2.+10 is power strip 2, red (+) line, column 10. Point at any hole to see which holes it is connected to.',
  'guide.power.title': 'Power and the I/O board',
  'guide.power.1': 'Switch the power on with the power supply’s switch. LEDs light, chips work and the displays show what your circuit does. In WireUp you can keep building with the power on; on a real bench, switch it off first. The clock’s speed, stepping and the relay graph are under Advanced, below the board.',
  'guide.power.2': 'The I/O board brings switches, LEDs, a keypad and displays to the top rows of module 1 through ribbon cables. Choose its setup on the I/O board: “Switches + LEDs” (8 switches, 8 LEDs and the 7-segment display), “Keypad + hex display” (keypad, switches M to D, LEDs 0–7 and the hex display), or “Simple computer board” (the board’s control ribbon, switches M to D and LEDs 0–7; the keypad drives the board’s ExtBus). Point at a setup’s button to see what it brings.',
  'guide.more.title': 'When you need more',
  'guide.more.1': 'Warnings lists electrical mistakes, the most serious first, and shows how many there are on its title; click one to outline its parts. Connections says, after each change, what a wire or part now touches. Click a title, such as Connections, to open or close it.',
  'guide.more.2': 'Double-click a chip, a relay, an LED, a push-button switch or a resistor on the board, with any tool, or press Enter on a selected one, for its card: what it does, its pins, and what is happening now. The hex display opens the same way.',
  'guide.more.3': 'Your board is saved in this browser as you work. Press ? at the top of the page to see this guide again.',
  // The chip card
  'card.close': 'Close',
  'card.title': (p: { label: string; name: string }) => `${p.label} · ${p.name}`,
  'card.doesTitle': 'What it does',
  'card.pinout': 'Pinout (top view, notch on the left)',
  'card.legend': 'Pin colours',
  'kind.input': 'Input',
  'kind.output': 'Output',
  'kind.inout': 'Input and output',
  'kind.control': 'Control',
  'kind.power': 'Power (+)',
  'kind.ground': 'Ground',
  'card.gates': 'Gates',
  'card.inverters': 'Inverters',
  'card.gate': (p: { n: number; inputs: string; output: string }) => `Gate ${p.n}: inputs ${p.inputs} → output ${p.output}`,
  'card.inverter': (p: { n: number; input: string; output: string }) => `Inverter ${p.n}: input ${p.input} → output ${p.output}`,
  'card.table': 'Function table',
  'card.scope.gate': 'Each gate.',
  'card.scope.inverter': 'Each inverter.',
  'card.scope.latch': 'Each latch.',
  'card.scope.flip-flop': 'Each flip-flop.',
  'card.scope.multiplexer': 'Each multiplexer.',
  'card.scope.chip': 'The whole chip.',
  'card.inputs': 'Inputs',
  'card.outputs': 'Output',
  'card.mode': 'Mode',
  'mode.standby': 'Standby',
  'mode.output-disable': 'Output disable',
  'mode.read': 'Read',
  'mode.write': 'Write',
  'sym.HorL': 'H or L',
  'sym.H': 'H = high level',
  'sym.L': 'L = low level',
  'sym.X': 'X = either level',
  'sym.rise': '↑ = rising edge (low to high)',
  'sym.Z': (p: { symbol: string }) => `${p.symbol} = output off (high impedance)`,
  'sym.Q0': 'Q0 = the level Q had before',
  'sym.DOUT': 'DOUT = the stored word appears on the data pins',
  'sym.DIN': 'DIN = the word on the data pins is stored',
  'card.levels': 'Pins now',
  'card.col.pin': 'Pin',
  'card.col.name': 'Name',
  'card.col.kind': 'Kind',
  'card.col.level': 'Level',
  'card.powerOff': 'The power is off, so the pins have no levels.',
  'card.levelKey': '0 or 1 beside a pin: its level now; ? = undefined.',
  'card.source': (p: { maker: string; part: string; doc: string; date: string }) => `Source: ${p.maker} ${p.part} datasheet, ${p.doc} (revised ${p.date}).`,
  'card.pending': 'Pin numbers not yet checked against a datasheet',
  'card.name.ic7408': '74HC08 (4 AND gates)',
  'card.name.ic7432': '74HC32 (4 OR gates)',
  'card.name.ic7404': '74HC04 (6 inverters)',
  'card.name.ic7486': '74HC86 (4 XOR gates)',
  'card.name.ic7402': '74HC02 (4 NOR gates)',
  'card.name.ic4511': '74HC4511 (BCD to 7-segment decoder)',
  'card.name.ic74283': '74HC283 (4-bit adder)',
  'card.name.ic74573': '74HC573 (8 latches, tri-state outputs)',
  'card.name.ic74574': '74HC574 (8 edge-triggered flip-flops, tri-state outputs)',
  'card.name.ic74257': '74HC257 (4 two-to-one multiplexers, tri-state outputs)',
  'card.name.ic62256': '62256 (32K × 8 static RAM)',
  'card.does.ic7408': 'Four independent 2-input AND gates. Each output Y is 1 only when both of its inputs, A and B, are 1.',
  'card.does.ic7432': 'Four independent 2-input OR gates. Each output Y is 1 when input A or input B, or both, is 1.',
  'card.does.ic7404': 'Six independent inverters (NOT gates). Each output Y is the opposite of its input A.',
  'card.does.ic7486': 'Four independent 2-input XOR (exclusive-OR) gates. Each output Y is 1 when exactly one of its inputs, A and B, is 1.',
  'card.does.ic7402': 'Four independent 2-input NOR gates. Each output Y is 1 only when both of its inputs, A and B, are 0.',
  'card.does.ic4511': 'A BCD-to-7-segment latch, decoder and driver: it turns the 4-bit code on D0–D3 into the segment outputs a–g, and codes above 9 give a blank display. LT′ low lights every segment, BL′ low blanks the display, and LE′ high holds the code that was there before.',
  'card.does.ic74283': 'A 4-bit binary full adder: it adds the 4-bit numbers on A0–A3 and B0–B3 and the carry-in CIN, giving the 4-bit sum on S0–S3 and a carry-out on COUT when the total exceeds 15.',
  'card.does.ic74573': 'Eight transparent D-type latches with 3-state outputs: while LE is high, each Q output follows its D input, and when LE goes low it keeps the last value. OE′ high turns all outputs off (high impedance).',
  'card.does.ic74574': 'Eight edge-triggered D-type flip-flops with 3-state outputs: on each rising edge of CLK, every Q output takes the value of its D input. OE′ high turns all outputs off (high impedance).',
  'card.does.ic74257': 'Four 2-to-1 data selectors (multiplexers) with 3-state outputs, sharing one select input A̅/B and one strobe input G′: with A̅/B low each output Y takes its A input, with A̅/B high its B input. G′ high turns all outputs off (high impedance).',
  'card.does.ic62256': 'A static RAM of 32,768 words of 8 bits: A0–A14 choose the word, and DQ0–DQ7 carry the data in and out. With CE′ low, WE′ low writes the word on DQ0–DQ7, and OE′ low with WE′ high reads it out.',

  // Saved circuits
  'saves.title': 'Saved circuits',
  'saves.unavailable': 'This browser does not allow saving on this page, so circuits cannot be saved here.',
  'saves.note': 'Your board is also saved automatically after every change, and comes back when you reopen WireUp.',
  'saves.nameLabel': 'Name for this save',
  'saves.placeholder': 'Name, e.g. My first circuit',
  'saves.save': 'Save',
  'saves.empty': 'No saved circuits yet.',
  'saves.parts': (p: { n: number }) => `${p.n} ${plural(p.n, 'part', 'parts')}`,
  'saves.load': 'Load',
  'saves.delete': 'Delete',
  'saves.loadAria': (p: { name: string }) => `Load ${p.name}`,
  'saves.deleteAria': (p: { name: string }) => `Delete ${p.name}`,
  'saves.damaged': (p: { name: string }) => `“${p.name}” is damaged and cannot be loaded.`,
  'saves.export': 'Export all to a file',
  'saves.import': 'Import from a file',
  'saves.importAria': 'Choose a saved-circuits file to import',
  'saves.autosaveFailed': (p: { problem: StorageProblem }, f: Fmt) => `Autosave failed: ${f.storage(p.problem)}`,
  'saves.confirmReplace': (p: { name: string }) => `A save called “${p.name}” already exists. Replace it with the current board?`,
  'saves.saved': (p: { name: string }) => `Saved as “${p.name}”.`,
  'saves.confirmLoad': (p: { name: string }) => `Replace the parts on the board with “${p.name}”?`,
  'saves.confirmDelete': (p: { name: string }) => `Delete the save “${p.name}”? This cannot be undone.`,
  'saves.deleted': (p: { name: string }) => `Deleted “${p.name}”.`,
  'saves.exported': (p: { n: number }) => `Exported ${p.n} saved ${plural(p.n, 'circuit', 'circuits')} to a file in your Downloads folder.`,
  'saves.imported': (p: { n: number }) => `Imported ${p.n} saved ${plural(p.n, 'circuit', 'circuits')}.`,
  'saves.renamed': (p: { from: string; to: string }) => `“${p.from}” already existed, so it was imported as “${p.to}”.`,
  'saves.skipped': (p: { name: string; problem: StorageProblem }, f: Fmt) => `Skipped “${p.name}”: ${f.storage(p.problem)}`,
  'storage.not-ours': (p: { what: 'circuit' | 'file'; format?: string }) =>
    p.format !== undefined
      ? `This ${p.what === 'circuit' ? 'saved circuit' : 'saved-circuits file'} was not made by WireUp: its format is “${p.format}”. WireUp opens only its own saves.`
      : `This is not a WireUp ${p.what === 'circuit' ? 'saved circuit' : 'saved-circuits file'}.`,
  'storage.no-version': 'The save has no valid version number.',
  'storage.newer-version': (p: { version: number }) => `This save was made by a newer version of WireUp (save format ${p.version}). Update WireUp to open it.`,
  'storage.no-name': 'The save has no name.',
  'storage.no-parts': (p: { name: string }) => `“${p.name}” has no list of parts.`,
  'storage.part-damaged': (p: { name: string; index: number }) => `Part ${p.index} of “${p.name}” is damaged.`,
  'storage.part-unknown': (p: { name: string; index: number; type: string }) =>
    `Part ${p.index} of “${p.name}” is a “${p.type}”, which this version of WireUp does not know. It may come from a newer version.`,
  'storage.pins-damaged': (p: { name: string; index: number }) => `Part ${p.index} of “${p.name}” has damaged pin positions.`,
  'storage.position-damaged': (p: { name: string; index: number }) => `Part ${p.index} of “${p.name}” has a damaged position.`,
  'storage.settings-damaged': (p: { name: string; index: number }) => `Part ${p.index} of “${p.name}” has damaged settings.`,
  'storage.cannot-place': (p: Extract<StorageProblem, { code: 'cannot-place' }>, f: Fmt) => `“${p.name}” cannot be placed on the board: ${f.placement(p.problem)}`,
  'storage.memory-damaged': (p: Extract<StorageProblem, { code: 'memory-damaged' }>) => `“${p.name}” has damaged memory contents for the simple computer board.`,
  'storage.setup-unknown': (p: Extract<StorageProblem, { code: 'setup-unknown' }>) => `“${p.name}” is for an I/O board setup this version does not know (${p.setup}).`,
  'storage.read-refused': (p: { detail: string }) => `The browser does not allow reading saved circuits here. (${p.detail})`,
  'storage.list-damaged': 'The list of saved circuits is damaged and cannot be read.',
  'storage.write-refused': (p: { detail: string }) => `The browser refused to save. Its storage may be full, or turned off for this page. (${p.detail})`,
  'storage.autosave-read-refused': (p: { detail: string }) => `The browser does not allow reading the autosave here. (${p.detail})`,
  'storage.autosave-damaged': 'The autosaved board is damaged and cannot be restored.',
  'storage.name-empty': 'Type a name for the save first.',
  'storage.name-too-long': (p: { max: number }) => `Keep the name under ${p.max} characters.`,
  'storage.name-exists': (p: { name: string }) => `A save called “${p.name}” already exists.`,
  'storage.no-such-save': (p: { name: string }) => `There is no save called “${p.name}”.`,
  'storage.file-unreadable': 'That file is not a saved-circuits file: it cannot be read.',

  // Connection comments
  'cm.title': 'Connections',
  'cm.toggle': 'Explain connections',
  'cm.clear': 'Clear',
  'cm.clearAria': 'Clear the list of connection comments',
  'cm.empty': 'Comments on the connections you make appear here.',
  'cm.off': 'Connection comments are off.',
  'cm.rail': (p: { polarity: '+' | '-'; volts: number }, f: Fmt) => (p.polarity === '+' ? `the red (+) line, +${f.num(p.volts)} V` : 'the blue (−) line, ground'),
  'cm.io': (p: IoSignalInfo) =>
    p.what === 'switch'
      ? `I/O board switch ${p.name}${p.inverted ? ', inverted' : ''}`
      : p.what === 'led'
        ? `I/O board LED ${p.name}`
        : p.what === 'segment'
          ? `I/O board display segment ${p.name}`
          : p.what === 'keypad'
            ? `keypad pin K${p.bit} (bit ${p.bit})`
            : p.what === 'board'
              ? `simple computer board ${p.dir === 'in' ? 'input' : 'output'} ${p.pin}`
              : `hex display bit L${p.bit}`,
  'cm.bit': (p: PinBit) => `bit ${p.bit} of ${p.group === 'named' ? p.bus : p.group === 'address' ? 'the address' : p.group === 'data' ? 'the data' : 'the sum'}`,
  'cm.chipPin': (p: { label: string; pin: string; role: string; bit: string | null; number: string }) => `${p.label} pin ${p.pin} (${p.role}${p.bit ? `, ${p.bit}` : ''}, ${p.number})`,
  'cm.chipPinShort': (p: { label: string; pin: string; name: string; bit: string | null }) => `${p.label} pin ${p.pin}${p.bit ? ` (${p.name}, ${p.bit})` : ''}`,
  'cm.partPin': (p: { label: string; type: ComponentType; pin: string; role: string }) =>
    p.type === 'resistor' ? p.label : p.type === 'microswitch' ? (p.pin === 'COM' ? `${p.label} COM` : `${p.label} pin ${p.pin}`) : `${p.label} ${p.role}`,
  'cm.fact.power': (p: Extract<Fact, { kind: 'power' }>, f: Fmt) => `${f.label(p.chip)} now has + on its power pin ${p.pin}.`,
  'cm.fact.ground': (p: Extract<Fact, { kind: 'ground' }>, f: Fmt) => `${f.label(p.chip)}’s ground pin ${p.pin} is now on ground.`,
  'cm.fact.fixed': (p: Extract<Fact, { kind: 'fixed' }>, f: Fmt) => `${f.thing(p.target, true)} is now fixed at ${p.level}.`,
  'cm.fact.follows': (p: Extract<Fact, { kind: 'follows' }>, f: Fmt) => `${f.thing(p.target, true)} now follows ${f.thing(p.source, true)}.`,
  'cm.fact.follows-io': (p: Extract<Fact, { kind: 'follows-io' }>, f: Fmt) => `${cap(f.thing(p.target, true))} now follows ${f.thing({ kind: 'io', signal: p.signal, dir: 'out' })}.`,
  'cm.fact.drives-io': (p: Extract<Fact, { kind: 'drives-io' }>, f: Fmt) => `${f.thing(p.source, true)} now drives ${f.thing({ kind: 'io', signal: p.signal, dir: 'in' })}.`,
  'cm.fact.disconnected': (p: Extract<Fact, { kind: 'disconnected' }>, f: Fmt) => cap(`${closed(f.thing(p.a, true))} and ${closed(f.thing(p.b, true))} are no longer connected.`),
  'cm.comment': (p: { c: Commentary }, f: Fmt): string => {
    const c = p.c;
    const list = (on: OnNet) => [...on.things.map((t) => f.thing(t)), ...(on.more ? [`and ${on.more} more`] : [])].join('; ');
    const head = `${f.label(c.subject)} ${c.action}.`;
    const facts = [...c.facts.map((x) => f.fact(x)), ...(c.moreFacts ? [`And ${c.moreFacts} more.`] : [])];
    const out = [head];
    const gone = c.action === 'removed';
    if (gone && facts.length) return [head, ...facts].join(' ');
    if (c.form === 'wire' && c.sameNet) {
      out.push(`Both ends ${gone ? 'touched' : 'touch'}: ${list(c.ends[0].on)}.`, gone ? 'They are still joined another way.' : 'They were already joined.');
    } else if (c.form === 'wire') {
      const ends = [...c.ends].sort((a, b) => Number(!a.on.things.length) - Number(!b.on.things.length));
      const [a, b] = ends.map((e) => e.on.things.length > 0);
      if (!a) out.push(gone ? 'Neither end touched anything.' : 'Neither end touches anything yet.');
      else {
        out.push(`One end ${gone ? 'touched' : 'touches'}: ${list(ends[0].on)}.`);
        out.push(b ? `The other end ${gone ? 'touched' : 'touches'}: ${list(ends[1].on)}.` : gone ? 'The other end touched nothing.' : 'The other end touches nothing yet.');
      }
    } else if (c.form === 'part') {
      if (gone) out.push('It touched nothing.');
      else for (const e of c.ends) out.push(e.on.things.length ? `${cap(closed(f.pinName(c.type, e.pin)))} touches: ${list(e.on)}.` : `${cap(closed(f.pinName(c.type, e.pin)))} touches nothing yet.`);
    } else if (!c.ends.length || gone) out.push(gone ? 'None of its pins touched anything.' : 'None of its pins touches anything yet.');
    else {
      for (const e of c.ends) out.push(`${cap(closed(f.pinName(c.type, e.pin)))} touches: ${list(e.on)}.`);
      if (c.moreEnds) out.push(`${c.moreEnds} more ${plural(c.moreEnds, 'pin touches', 'pins touch')} something.`);
    }
    return [...out, ...facts].join(' ');
  },
};
