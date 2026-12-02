/**
 * Content scan: no course material or attribution text in src/, tests/, root files and dist/ (after a build).
 * Greek letters only in src/i18n/el.ts (and in dist/, which contains it). Patterns are built from fragments,
 * so this file can scan itself. A second, private list of identifiers is checked too (see below).
 *
 * Where it runs: the workflow sets WIREUP_SCAN_CONTEXT. In a trusted run (this repository) the build and
 * the private list are required, and a missing one fails; a pull request from a fork gets no secrets, so
 * there the list is skipped. Locally both are optional; `npm run scan:private` requires the list anywhere.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const j = (...parts: string[]) => parts.join('');
/** The only file allowed to contain Greek letters. */
const GREEK_FILE = 'src/i18n/el.ts';
const isGreekFile = (name: string) => name === GREEK_FILE;

/** Words and patterns that must never appear (case-insensitive). */
const BANNED: { name: string; re: RegExp }[] = [
  { name: j('P', 'DF'), re: new RegExp(j('p', 'df'), 'i') },
  { name: j('"La', 'b " + digit'), re: new RegExp(j('\\bla', 'b\\s+\\d'), 'i') },
  { name: j('"Ex', 'p" + digit'), re: new RegExp(j('\\bex', 'p\\.?\\s?\\d'), 'i') },
  { name: j('hand', 'out'), re: new RegExp(j('hand', 'out'), 'i') },
  { name: j('pho', 'to'), re: new RegExp(j('pho', 'to'), 'i') },
  { name: j('gra', 'ded'), re: new RegExp(j('gra', 'ded'), 'i') },
  { name: j('reference ', 'build'), re: new RegExp(j('reference\\s+', 'build'), 'i') },
  // Not inside a longer word (TypeScript's "moduleResolution" option is fine).
  { name: j('solu', 'tion'), re: new RegExp(j('(?<![a-z])solu', 'tion'), 'i') },
  { name: j('experi', 'ment'), re: new RegExp(j('experi', 'ment'), 'i') },
  { name: j('Clau', 'de'), re: new RegExp(j('clau', 'de'), 'i') },
  { name: j('Anthro', 'pic'), re: new RegExp(j('anthro', 'pic'), 'i') },
  { name: j('Co-Auth', 'ored-By'), re: new RegExp(j('co-auth', 'ored-by'), 'i') },
  { name: j('Univ', 'ersity'), re: new RegExp(j('univ', 'ersit'), 'i') },
  { name: j('gener', 'ated'), re: new RegExp(j('gener', 'ated'), 'i') },
  { name: j('A', 'I'), re: new RegExp(j('\\bA', 'I\\b')) },
  // The same words in Greek (they also apply to el.ts and dist/).
  { name: j('Greek: univ', 'ersity'), re: new RegExp('\u03C0\u03B1\u03BD\u03B5\u03C0\u03B9\u03C3\u03C4[\u03B7\u03AE]\u03BC', 'iu') },
  { name: j('Greek: hand', 'out'), re: new RegExp('\u03C6\u03C5\u03BB\u03BB[\u03B1\u03AC]\u03B4', 'iu') },
  { name: j('Greek: experi', 'ment'), re: new RegExp('\u03C0\u03B5[\u03B9\u03AF]\u03C1\u03B1\u03BC', 'iu') },
  { name: j('Greek: solu', 'tion'), re: new RegExp('(?<![\\p{L}])\u03BB[\u03C5\u03CD]\u03C3(\u03B7|\u03B5\u03B9\u03C2|\u03B5\u03C9\u03BD)(?![\\p{L}])', 'iu') },
  { name: j('Greek: la', 'b'), re: new RegExp('\u03B5\u03C1\u03B3\u03B1\u03C3\u03C4[\u03B7\u03AE]\u03C1', 'iu') },
  { name: j('Greek: gra', 'ded'), re: new RegExp('\u03B2\u03B1\u03B8\u03BC\u03BF\u03BB\u03BF\u03B3', 'iu') },
  { name: j('Greek: pho', 'to'), re: new RegExp('\u03C6\u03C9\u03C4\u03BF\u03B3\u03C1[\u03B1\u03AC]\u03C6', 'iu') },
];

/** Any Greek letter, except omega (U+03A9) and mu (U+03BC) as unit symbols. */
const GREEK_LETTER = { name: 'a Greek letter', re: /[\u0370-\u03A8\u03AA-\u03BB\u03BD-\u03FF\u1F00-\u1FFF]/ };

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

/** A path relative to the project, with forward slashes on every system. */
const rel = (file: string) => relative(ROOT, file).split(sep).join('/');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** An image or other binary file (a NUL byte, as in every PNG): not read as text. Images are checked by pngTextChunks. */
const isBinary = (file: string) => readFileSync(file).includes(0);

/** The names of a PNG's text chunks (tEXt, zTXt, iTXt): words hidden in an image. Throws if the file is not a PNG. */
function pngTextChunks(file: string): string[] {
  const data = readFileSync(file);
  if (!data.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error(`${file} is not a PNG`);
  const found: string[] = [];
  for (let at = 8; at + 8 <= data.length; ) {
    const length = data.readUInt32BE(at);
    const type = data.toString('latin1', at + 4, at + 8);
    if (['tEXt', 'zTXt', 'iTXt'].includes(type)) found.push(type);
    at += 12 + length;
  }
  return found;
}

/** Every banned match in a set of files, as "file:line: what (text)". `greekAllowed` says where Greek letters may appear. Binary files are skipped. */
function scan(files: string[], greekAllowed: (file: string) => boolean): string[] {
  const hits: string[] = [];
  for (const file of files) {
    if (isBinary(file)) continue;
    const name = rel(file);
    const rules = greekAllowed(name) ? BANNED : [...BANNED, GREEK_LETTER];
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const { name: rule, re } of rules) {
        const m = line.match(re);
        if (m) hits.push(`${name}:${i + 1}: ${rule} (“${line.slice(Math.max(0, (m.index ?? 0) - 20), (m.index ?? 0) + 40).trim()}”)`);
      }
    });
  }
  return hits;
}

/** Every file that is published with the source, except package-lock.json (third-party data, see below). */
const ROOT_FILES = ['index.html', 'package.json', 'README.md', 'LICENSE', '.gitignore', 'tsconfig.json', 'vite.config.ts', 'vitest.config.ts', '.github/workflows/deploy.yml'];
const sourceFiles = () => [
  ...filesUnder(join(ROOT, 'src')),
  ...filesUnder(join(ROOT, 'tests')),
  ...filesUnder(join(ROOT, 'public')),
  ...ROOT_FILES.map((f) => join(ROOT, f)).filter((f) => existsSync(f)),
];

/**
 * A second list of identifiers that must not appear (a course code, abbreviations of a place and an institution,
 * picture numbers, initials printed on a board, example numbers) is kept out of this public file. It is
 * one line of JSON, [{ "re": "...", "flags": "..." }, ...], read from WIREUP_SCAN_PATTERNS (in CI) or from
 * scan-private.json at the project root (locally; not in Git). Messages never quote it, nor what it matched.
 */
const PRIVATE_FILE = join(ROOT, 'scan-private.json');
/** "trusted" or "fork", set by the workflow; absent means a local run. */
const CONTEXT = process.env.WIREUP_SCAN_CONTEXT || undefined;

type PrivatePlan = { action: 'run'; patterns: RegExp[] } | { action: 'skip' | 'fail'; reason: string };

/** The list's patterns. Throws on anything invalid, with a message that does not quote the list. */
function parsePatterns(text: string): RegExp[] {
  let list: unknown;
  try {
    list = JSON.parse(text);
  } catch {
    throw new Error('identifier list is not valid JSON');
  }
  if (!Array.isArray(list) || list.length === 0) throw new Error('identifier list must be a non-empty array');
  return list.map((entry, i) => {
    const { re, flags = '' } = (entry ?? {}) as { re?: unknown; flags?: unknown };
    try {
      if (typeof re !== 'string' || typeof flags !== 'string') throw new Error();
      return new RegExp(re, flags);
    } catch {
      throw new Error(`identifier pattern ${i + 1} is not valid`);
    }
  });
}

/**
 * Whether the private scan runs, is skipped or fails, from the context and the list's text (null when
 * there is none). `required` (npm run scan:private) fails without a list in any context.
 */
function privatePlan(context: string | undefined, text: string | null, required = false): PrivatePlan {
  if (context !== undefined && context !== 'trusted' && context !== 'fork') return { action: 'fail', reason: 'WIREUP_SCAN_CONTEXT must be trusted or fork' };
  if (!text) {
    if (required || context === 'trusted') return { action: 'fail', reason: 'identifier list not configured' };
    return { action: 'skip', reason: context === 'fork' ? 'identifier list not available to forks' : 'identifier list not found (no scan-private.json)' };
  }
  try {
    return { action: 'run', patterns: parsePatterns(text) };
  } catch (e) {
    return { action: 'fail', reason: (e as Error).message };
  }
}

/** Private matches in one file, as "pattern N: file:line" only: never the pattern or the text it matched. */
function privateHits(name: string, text: string, patterns: RegExp[]): string[] {
  const hits: string[] = [];
  text.split('\n').forEach((line, i) => {
    patterns.forEach((re, k) => {
      if (line.search(re) >= 0) hits.push(`pattern ${k + 1}: ${name}:${i + 1}`);
    });
  });
  return hits;
}

const PLAN = privatePlan(
  CONTEXT,
  process.env.WIREUP_SCAN_PATTERNS || (existsSync(PRIVATE_FILE) ? readFileSync(PRIVATE_FILE, 'utf8') : null),
  process.env.WIREUP_SCAN_REQUIRED === '1',
);
/** dist/ checks may skip without a build only locally or in a fork: in a trusted run the build comes first. */
const HAS_DIST = existsSync(join(ROOT, 'dist'));
const SKIP_DIST = !HAS_DIST && CONTEXT !== 'trusted';
const NO_DIST = SKIP_DIST ? ' (skipped: no dist/ build)' : '';

describe('content scan', () => {
  it('finds no banned words in the source, tests, page, package, README and LICENSE; Greek letters only in el.ts', () => {
    // The published files must exist and be among those scanned: a missing one would pass unnoticed.
    const scanned = sourceFiles().map(rel);
    for (const f of ['README.md', 'index.html', 'package.json', 'LICENSE', GREEK_FILE]) {
      expect(existsSync(join(ROOT, f)), f).toBe(true);
      expect(scanned, f).toContain(f);
    }
    expect(scan(sourceFiles(), isGreekFile)).toEqual([]);
  });

  it('images: the preview PNG is a real 1200×630 PNG under 300 KB, skipped as text, with no text chunks (in public/ and dist/)', () => {
    const png = join(ROOT, 'public', 'og-image.png');
    expect(existsSync(png)).toBe(true);
    const data = readFileSync(png);
    expect([data.readUInt32BE(16), data.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(data.length).toBeLessThan(300 * 1024);
    expect(isBinary(png)).toBe(true);
    const images = [...filesUnder(join(ROOT, 'public')), ...filesUnder(join(ROOT, 'dist'))].filter((f) => f.endsWith('.png'));
    for (const f of images) expect(pngTextChunks(f), rel(f)).toEqual([]);
    expect(scan(images, () => false)).toEqual([]);
  });

  it('catches each banned word (the scanner itself works)', () => {
    const samples = [
      j('P', 'DF'), j('La', 'b 3'), j('Ex', 'p 2.1'), j('hand', 'out'),
      j('pho', 'tos'), j('up', 'gra', 'ded'), j('reference ', 'build'), j('solu', 'tion'), j('experi', 'ments'), j('Clau', 'de'), j('Anthro', 'pic'),
      j('Co-Auth', 'ored-By'), j('Univ', 'ersity of'), j('gener', 'ated by'), j('built with A', 'I'),
      '\u03BB\u03CD\u03C3\u03B7', '\u03C0\u03B5\u03AF\u03C1\u03B1\u03BC\u03B1', '\u03A0\u03B1\u03BD\u03B5\u03C0\u03B9\u03C3\u03C4\u03AE\u03BC\u03B9\u03BF',
    ];
    for (const s of samples) expect(BANNED.some(({ re }) => re.test(s)), s).toBe(true);
    for (const ok of ['220 \u03A9', '10 \u03BCs', 'label 3', 'expect(2)', 'phone', '\u03B4\u03B9\u03AC\u03BB\u03C5\u03C3\u03B7', 'maintain', 'said']) expect(BANNED.some(({ re }) => re.test(ok)), ok).toBe(false);
    expect(GREEK_LETTER.re.test('\u03B1')).toBe(true);
    expect(GREEK_LETTER.re.test('220 \u03A9, 10 \u03BCs')).toBe(false);
  });

  it('allows Greek letters in el.ts only, and still bans course words there', () => {
    expect(GREEK_LETTER.re.test(readFileSync(join(ROOT, GREEK_FILE), 'utf8'))).toBe(true);
    const others = sourceFiles().filter((f) => !isGreekFile(rel(f)) && !isBinary(f));
    expect(others.filter((f) => GREEK_LETTER.re.test(readFileSync(f, 'utf8'))).map(rel)).toEqual([]);
  });

  it.skipIf(SKIP_DIST)(`finds no banned words in the build (dist/); Greek letters are expected there${NO_DIST}`, () => {
    expect(HAS_DIST, 'dist/ is missing: the build must run before the tests').toBe(true);
    expect(scan(filesUnder(join(ROOT, 'dist')), () => true)).toEqual([]);
  });

  it.skipIf(SKIP_DIST)(`publishes no source maps${NO_DIST}`, () => {
    expect(HAS_DIST, 'dist/ is missing: the build must run before the tests').toBe(true);
    expect(filesUnder(join(ROOT, 'dist')).filter((f) => f.endsWith('.map'))).toEqual([]);
    for (const f of filesUnder(join(ROOT, 'dist')).filter((x) => x.endsWith('.js') || x.endsWith('.css'))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/sourceMappingURL/);
  });

  it('package-lock.json: third-party names only (one maintainer is called "ai" on npm; nothing else)', () => {
    const lock = join(ROOT, 'package-lock.json');
    if (!existsSync(lock)) return;
    const hits = scan([lock], () => true).filter((h) => !/sponsors\/ai\b/.test(h));
    expect(hits).toEqual([]);
  });
});

describe('private identifier scan', () => {
  it.skipIf(PLAN.action === 'skip')(`private identifier scan of the source, tests and dist/${PLAN.action === 'skip' ? ` (skipped: ${PLAN.reason})` : ''}`, () => {
    if (PLAN.action === 'fail') throw new Error(PLAN.reason);
    if (PLAN.action !== 'run') return;
    const files = [...sourceFiles(), ...filesUnder(join(ROOT, 'dist'))].filter((f) => !isBinary(f));
    expect(files.flatMap((f) => privateHits(rel(f), readFileSync(f, 'utf8'), PLAN.patterns))).toEqual([]);
  });

  it('decides from the context and the list: trusted without a list fails, a fork or a local run skips, an invalid list always fails', () => {
    const list = JSON.stringify([{ re: 'zebra', flags: 'i' }]);
    expect(privatePlan('trusted', null)).toEqual({ action: 'fail', reason: 'identifier list not configured' });
    expect(privatePlan('fork', null)).toEqual({ action: 'skip', reason: 'identifier list not available to forks' });
    expect(privatePlan(undefined, null)).toEqual({ action: 'skip', reason: 'identifier list not found (no scan-private.json)' });
    for (const context of ['trusted', 'fork', undefined]) {
      expect(privatePlan(context, 'not json'), String(context)).toEqual({ action: 'fail', reason: 'identifier list is not valid JSON' });
      expect(privatePlan(context, '[{"re":"ok"},{"re":"("}]'), String(context)).toEqual({ action: 'fail', reason: 'identifier pattern 2 is not valid' });
      expect(privatePlan(context, '[]'), String(context)).toEqual({ action: 'fail', reason: 'identifier list must be a non-empty array' });
      const run = privatePlan(context, list);
      expect(run.action === 'run' && run.patterns.map(String), String(context)).toEqual(['/zebra/i']);
    }
    expect(privatePlan('other', list).action).toBe('fail');
  });

  it('npm run scan:private never skips: without a list it fails in every context', () => {
    for (const context of ['trusted', 'fork', undefined]) expect(privatePlan(context, null, true), String(context)).toEqual({ action: 'fail', reason: 'identifier list not configured' });
  });

  it('failures name the pattern number, file and line only, never the pattern or the matched text', () => {
    const hits = privateHits('src/x.ts', 'fine\nthe Zebra Crossing here\nfine', [/nothing/, /zebra crossing/i]);
    expect(hits).toEqual(['pattern 2: src/x.ts:2']);
    expect(hits.join(' ')).not.toMatch(/zebra|crossing/i);
    const broken = privatePlan(undefined, '{"re": "secret-word"');
    expect(broken.action).toBe('fail');
    expect(broken.action === 'fail' ? broken.reason : '').not.toMatch(/secret/);
  });
});

