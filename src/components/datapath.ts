/** The simple computer board: its signals, displays and LEDs. Equipment only. */

/** Board inputs, with weak pull-downs. */
export const CONTROL_INPUTS = ['pcMd', 'pcLd', 'im2bus', 'addrMd', 'dmWr', 'dmRd', 'aluMd2', 'aluMd1', 'aluMd0', 'accLd', 'acc2bus', 'ext2bus'] as const;
export type ControlName = (typeof CONTROL_INPUTS)[number];

/** Every control input except aluMd has a push-button that inverts it while held. */
export const INVERT_BUTTONS: readonly ControlName[] = CONTROL_INPUTS.filter((n) => !n.startsWith('aluMd'));

/** The BUS's tri-state drivers, each named after its enable. */
export const BUS_DRIVERS = ['dmRd', 'acc2bus', 'ext2bus', 'im2bus'] as const satisfies readonly ControlName[];
export type BusDriver = (typeof BUS_DRIVERS)[number];

/** Two-digit hex displays. */
export const DATAPATH_DISPLAYS = ['nxtPC', 'PC', 'iaddr', 'ADDR', 'TMP', 'BUS', 'alu', 'ACC', 'Cycle'] as const;
export type DatapathDisplay = (typeof DATAPATH_DISPLAYS)[number];

/** Board outputs to the breadboard. */
export const DATAPATH_OUTPUTS = ['opcode3', 'opcode2', 'opcode1', 'opcode0', 'accSign', 'accZero'] as const;
export type DatapathOutput = (typeof DATAPATH_OUTPUTS)[number];

export const IMEM_WORDS = 256;
export const IMEM_BITS = 12;
export const DM_WORDS = 256;
export const DM_BITS = 8;

/**
 * The control ribbon, from the left. The order is not verified.
 * `signal` is the board-side name; clock2P is the clock input.
 */
export const CONTROL_RIBBON: readonly { pin: string; signal: ControlName | DatapathOutput | 'clock2P' }[] = [
  { pin: 'pc_Ld', signal: 'pcLd' },
  { pin: 'pc_Md', signal: 'pcMd' },
  { pin: 'im2bus', signal: 'im2bus' },
  { pin: 'addr_Md', signal: 'addrMd' },
  { pin: 'dmRd', signal: 'dmRd' },
  { pin: 'dmWr', signal: 'dmWr' },
  { pin: 'aluMd_2', signal: 'aluMd2' },
  { pin: 'aluMd_1', signal: 'aluMd1' },
  { pin: 'aluMd_0', signal: 'aluMd0' },
  { pin: 'accLd', signal: 'accLd' },
  { pin: 'acc2bus', signal: 'acc2bus' },
  { pin: 'ext2bus', signal: 'ext2bus' },
  { pin: 'opcode_3', signal: 'opcode3' },
  { pin: 'opcode_2', signal: 'opcode2' },
  { pin: 'opcode_1', signal: 'opcode1' },
  { pin: 'opcode_0', signal: 'opcode0' },
  { pin: 'accSign', signal: 'accSign' },
  { pin: 'accZero', signal: 'accZero' },
  { pin: 'clock2P', signal: 'clock2P' },
];

export const isDatapathOutput = (s: string): s is DatapathOutput => (DATAPATH_OUTPUTS as readonly string[]).includes(s);

/** The BUS display's pseudo-random value changes this often while undefined. */
export const BUS_NOISE_MS = 500;
