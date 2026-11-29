/**
 * The 4511 BCD to 7-segment decoder. Source: Texas Instruments CD74HC4511, SCHS279E (August 2022): pins
 * from "Pin Configuration and Functions", behaviour from Table 7-1: LT′ low lights all, else BL′ low blanks;
 * LE′ high holds the code; codes above 9 are blank. Its table is long, so the card shows none.
 */
import type { BlockMemory, ChipInfo, ComponentDef, Level } from '../types';
import { chipElements, chipPinRoles, EXAMPLE_OUTPUT_OHMS } from './common';

/** Segments lit for each BCD code (CD74HC4511 function table); 10-15 blank; 6 has no top, 9 no bottom segment. */
export const BCD_SEGMENTS: Record<number, string> = {
  0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'cdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcfg',
};

// Pin 16 VCC, pin 8 GND; inputs D0 pin 7 (least significant), D1 pin 1,
// D2 pin 2, D3 pin 6; LT′ pin 3, BL′ pin 4, LE′ pin 5; outputs a 13, b 12,
// c 11, d 10, e 9, f 15, g 14.
const IC4511_OUT = ['13', '12', '11', '10', '9', '15', '14']; // a, b, c, d, e, f, g
/**
 * The BCD code after the latch, D3 first: LE′ low passes the inputs through; LE′ high keeps the code
 * applied while it was low (Table 7-1, last row); LE′ undefined keeps a bit only where both agree.
 */
function latched(le: Level, d: Level[], memory?: BlockMemory): Level[] {
  const held = ((memory?.code as Level[] | undefined) ?? ['X', 'X', 'X', 'X']) as Level[];
  if (le === 0) return d;
  if (le === 1) return held;
  return d.map((v, k) => (v === held[k] ? v : 'X'));
}

const IC4511: ChipInfo = {
  number: '74HC4511',
  pinNames: {
    '1': 'D1', '2': 'D2', '3': 'LT′', '4': 'BL′', '5': 'LE′', '6': 'D3', '7': 'D0', '8': 'GND',
    '9': 'e', '10': 'd', '11': 'c', '12': 'b', '13': 'a', '14': 'g', '15': 'f', '16': 'VCC',
  },
  datasheet: { maker: 'Texas Instruments', part: 'CD74HC4511', doc: 'SCHS279E', revised: '2022-08' },
  power: { vcc: '16', gnd: '8' },
  outputOhms: EXAMPLE_OUTPUT_OHMS, // example value, see common.ts
  pinRoles: {
    '1': { role: 'input', name: 'D1' }, '2': { role: 'input', name: 'D2' },
    '3': { role: 'control', name: 'LT′', fn: 'lamp-test' }, '4': { role: 'control', name: 'BL′', fn: 'blanking' },
    '5': { role: 'control', name: 'LE′', fn: 'latch-hold' },
    '6': { role: 'input', name: 'D3', bit: 'msb' }, '7': { role: 'input', name: 'D0', bit: 'lsb' },
    '9': { role: 'segment', seg: 'e' }, '10': { role: 'segment', seg: 'd' }, '11': { role: 'segment', seg: 'c' }, '12': { role: 'segment', seg: 'b' },
    '13': { role: 'segment', seg: 'a' }, '14': { role: 'segment', seg: 'g' }, '15': { role: 'segment', seg: 'f' },
  },
  blocks: [
    {
      inputs: ['3', '4', '5', '6', '2', '1', '7'], // LT', BL', LE', D3, D2, D1, D0
      outputs: IC4511_OUT,
      // The latch holds the BCD code, before the decoder (Figure 7-1): it wakes up holding a random code.
      power: (random) => ({ code: [0, 1, 2, 3].map(() => (random() < 0.5 ? 0 : 1)) }),
      evaluate: ([lt, bl, le, d3, d2, d1, d0], _previous, memory) => {
        const all = (v: Level) => IC4511_OUT.map(() => v);
        if (lt === 0) return all(1); // lamp test: every segment on
        if (lt === 'X') return all('X');
        if (bl === 0) return all(0); // blanking
        if (bl === 'X') return all('X');
        const code = latched(le, [d3, d2, d1, d0], memory);
        if (code.includes('X')) return all('X');
        const n = 8 * (code[0] as number) + 4 * (code[1] as number) + 2 * (code[2] as number) + (code[3] as number);
        const lit = BCD_SEGMENTS[n] ?? '';
        return ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((s) => (lit.includes(s) ? 1 : 0));
      },
      remember: ([, , le, d3, d2, d1, d0], memory) => ({ code: latched(le, [d3, d2, d1, d0], memory) }),
    },
  ],
};

export const ic4511Chip = {
  ic4511: {
    type: 'ic4511',
    pins: Array.from({ length: 16 }, (_, i) => String(i + 1)),
    pinRoles: chipPinRoles(IC4511),
    footprint: { kind: 'dip', pinsPerSide: 8 },
    defaults: {},
    chip: IC4511,
    toElements: (part, nodeOf, ctx) => chipElements(IC4511, part, nodeOf, ctx),
  },
} satisfies Record<string, ComponentDef>;
