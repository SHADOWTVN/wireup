/** A memory word typed in hex: 1 to `digits` hex digits; empty is refused. Null if not valid. */
export function parseWord(text: string, digits: number): number | null {
  const s = text.trim();
  if (s.length === 0 || s.length > digits || !/^[0-9A-Fa-f]+$/.test(s)) return null;
  return parseInt(s, 16);
}
