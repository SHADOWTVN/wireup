/** Hex digits on a 7-segment display: A b c d E F; the 6 has its top bar and the b has none. */
export const HEX_SEGMENTS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  A: 'abcefg',
  B: 'cdefg',
  C: 'deg',
  D: 'bcdeg',
  E: 'adefg',
  F: 'aefg',
};

export const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');

export function segmentsOf(digit: string): string {
  return HEX_SEGMENTS[digit.toUpperCase()] ?? '';
}
