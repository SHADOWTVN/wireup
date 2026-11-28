/** What the board outlines for the chosen warning: its parts, and the holes of its pins. */
import type { Part } from '../components/catalog';
import type { Finding } from '../explain/warnings';

export function flaggedOf(findings: readonly Finding[], key: string | null, parts: readonly Part[]): { parts: string[]; holes: string[] } | null {
  const f = key ? findings.find((x) => x.key === key) : undefined;
  if (!f) return null;
  const holes = f.pins.map((p) => parts.find((x) => x.id === p.partId)?.pins[p.pin]).filter((h): h is string => !!h);
  const ids = f.parts.filter((id) => parts.some((p) => p.id === id));
  return ids.length || holes.length ? { parts: ids, holes } : null;
}
