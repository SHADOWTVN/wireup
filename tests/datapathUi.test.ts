/** The simple computer board's screen helpers: hex digits on 7 segments, and typed memory words. */
import { describe, expect, it } from 'vitest';
import { parseWord } from '../src/ui/memoryWords';
import { hex2, segmentsOf } from '../src/ui/sevenSeg';

describe('hex digits on a 7-segment display', () => {
  it('show A b c d E F; the 6 has its top bar, the b has none', () => {
    expect(segmentsOf('6')).toContain('a');
    expect(segmentsOf('B')).not.toContain('a');
    expect(segmentsOf('b')).toBe(segmentsOf('B'));
    expect(segmentsOf('C')).toBe('deg');
    expect(segmentsOf('D')).toBe('bcdeg');
    expect(segmentsOf('A')).toBe('abcefg');
    expect(segmentsOf('E')).toBe('adefg');
    expect(segmentsOf('F')).toBe('aefg');
    for (const d of '0123456789ABCDEF') expect(segmentsOf(d).length, d).toBeGreaterThan(1);
  });

  it('two digits, with a leading zero', () => {
    expect(hex2(0x5)).toBe('05');
    expect(hex2(0xcb)).toBe('CB');
  });
});

describe('typed memory words', () => {
  it('take 1 to `digits` hex digits, either case', () => {
    expect(parseWord('fa5', 3)).toBe(0xfa5);
    expect(parseWord(' 7 ', 2)).toBe(7);
    expect(parseWord('3C', 2)).toBe(0x3c);
  });

  it('refuse empty, too long or non-hex text', () => {
    expect(parseWord('', 3)).toBeNull();
    expect(parseWord('1234', 3)).toBeNull();
    expect(parseWord('100', 2)).toBeNull();
    expect(parseWord('XYZ', 3)).toBeNull();
  });
});
