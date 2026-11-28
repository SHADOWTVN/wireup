/**
 * Content scan: no course material or attribution text in src/, tests/, root files and dist/ (after a build).
 * Greek letters only in src/i18n/el.ts (and in dist/, which contains it). Patterns are built from fragments,
 * so this file can scan itself.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const j = (...parts: string[]) => parts.join('');
/** The only file allowed to contain Greek letters. */
const GREEK_FILE = join('src', 'i18n', 'el.ts');

/** Words and patterns that must never appear (case-insensitive). */
const BANNED: { name: string; re: RegExp }[] = [
  { name: j('HY', '120'), re: new RegExp(j('hy', '-?', '120'), 'i') },
  { name: j('Cre', 'te'), re: new RegExp(j('cre', 'te'), 'i') },
  { name: j('u', 'oc'), re: new RegExp(j('\\b', 'u', 'oc', '\\b'), 'i') },
  { name: j('c', 'sd'), re: new RegExp(j('\\b', 'c', 'sd', '\\b'), 'i') },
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
  // Picture numbers that must not appear.
  ...[j('45', '07'), j('45', '23'), j('45', '24')].map((n) => ({ name: `picture number ${n}`, re: new RegExp(`(?<![0-9])${n}(?![0-9])`) })),
  // Initials printed on the lab's own board.
  { name: j('M', 'K, G', 'K'), re: new RegExp(j('\\bM', 'K\\s*,\\s*G', 'K\\b')) },
  { name: j('G', 'K, M', 'L'), re: new RegExp(j('\\bG', 'K\\s*,\\s*M', 'L\\b')) },
  // Example numbers from the lab's keypad and LCD pages: none may appear.
  ...[j('0A', '40'), j('FF', '01'), j('78', '01'), j('78', '9A'), j('0E', '00'), j('86', '00')].map((n) => ({ name: `example number ${n}`, re: new RegExp(`(?<![0-9A-Za-z])${n}(?![0-9A-Za-z])`, 'i') })),
  // The same course words in Greek (they also apply to el.ts and dist/).
  { name: 'Greek course code', re: new RegExp('\u03B7\u03C5\\s?-?\\s?120', 'iu') },
  { name: j('Greek: Cre', 'te'), re: new RegExp('\u03BA\u03C1[\u03B7\u03AE]\u03C4', 'iu') },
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
    const rel = relative(ROOT, file);
    const rules = greekAllowed(rel) ? BANNED : [...BANNED, GREEK_LETTER];
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const { name, re } of rules) {
        const m = line.match(re);
        if (m) hits.push(`${rel}:${i + 1}: ${name} (“${line.slice(Math.max(0, (m.index ?? 0) - 20), (m.index ?? 0) + 40).trim()}”)`);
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

describe('content scan', () => {
  it('finds no banned words in the source, tests, page, package and README; Greek letters only in el.ts', () => {
    for (const f of ['index.html', 'package.json', 'README.md', GREEK_FILE]) expect(existsSync(join(ROOT, f)), f).toBe(true);
    expect(scan(sourceFiles(), (rel) => rel === GREEK_FILE || rel.split(sep).join('/') === 'src/i18n/el.ts')).toEqual([]);
  });

  it('scans README.md, index.html, package.json and LICENSE with the same rules: each must exist, none may be skipped', () => {
    const published = ['README.md', 'index.html', 'package.json', 'LICENSE'];
    const scanned = sourceFiles().map((f) => relative(ROOT, f).split(sep).join('/'));
    for (const f of published) {
      expect(existsSync(join(ROOT, f)), f).toBe(true);
      expect(scanned, f).toContain(f);
    }
    expect(scan(published.map((f) => join(ROOT, f)), () => false)).toEqual([]);
  });

  it('images: the preview PNG is a real 1200×630 PNG under 300 KB, skipped as text, with no text chunks (in public/ and dist/)', () => {
    const png = join(ROOT, 'public', 'og-image.png');
    expect(existsSync(png)).toBe(true);
    const data = readFileSync(png);
    expect([data.readUInt32BE(16), data.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(data.length).toBeLessThan(300 * 1024);
    expect(isBinary(png)).toBe(true);
    const images = [...filesUnder(join(ROOT, 'public')), ...filesUnder(join(ROOT, 'dist'))].filter((f) => f.endsWith('.png'));
    for (const f of images) expect(pngTextChunks(f), relative(ROOT, f)).toEqual([]);
    expect(() => scan(images, () => false)).not.toThrow();
    expect(scan(images, () => false)).toEqual([]);
  });

  it('catches each banned word (the scanner itself works)', () => {
    const samples = [
      j('HY', '120'), j('Cre', 'te'), j('see ', 'u', 'oc', '.gr'), j('c', 'sd'), j('P', 'DF'), j('La', 'b 3'), j('Ex', 'p 2.1'), j('hand', 'out'),
      j('pho', 'tos'), j('up', 'gra', 'ded'), j('reference ', 'build'), j('solu', 'tion'), j('experi', 'ments'), j('Clau', 'de'), j('Anthro', 'pic'),
      j('Co-Auth', 'ored-By'), j('Univ', 'ersity of'), j('gener', 'ated by'), j('built with A', 'I'), j('IMG_45', '23'),
      '\u0397\u03A5120', '\u039A\u03C1\u03AE\u03C4\u03B7', '\u03BB\u03CD\u03C3\u03B7', '\u03C0\u03B5\u03AF\u03C1\u03B1\u03BC\u03B1', '\u03A0\u03B1\u03BD\u03B5\u03C0\u03B9\u03C3\u03C4\u03AE\u03BC\u03B9\u03BF',
    ];
    for (const s of samples) expect(BANNED.some(({ re }) => re.test(s)), s).toBe(true);
    for (const ok of ['220 \u03A9', '10 \u03BCs', 'label 3', 'expect(2)', 'phone', '\u03B4\u03B9\u03AC\u03BB\u03C5\u03C3\u03B7', 'maintain', 'said', '14523']) expect(BANNED.some(({ re }) => re.test(ok)), ok).toBe(false);
    expect(GREEK_LETTER.re.test('\u03B1')).toBe(true);
    expect(GREEK_LETTER.re.test('220 \u03A9, 10 \u03BCs')).toBe(false);
  });

  it('allows Greek letters in el.ts only, and still bans course words there', () => {
    const el = readFileSync(join(ROOT, GREEK_FILE), 'utf8');
    expect(GREEK_LETTER.re.test(el)).toBe(true);
    const others = sourceFiles().filter((f) => relative(ROOT, f).split(sep).join('/') !== 'src/i18n/el.ts');
    expect(others.filter((f) => !isBinary(f) && GREEK_LETTER.re.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f))).toEqual([]);
  });

  it.runIf(existsSync(join(ROOT, 'dist')))('finds no banned words in the build (dist/); Greek letters are expected there', () => {
    expect(scan(filesUnder(join(ROOT, 'dist')), () => true)).toEqual([]);
  });

  it.runIf(existsSync(join(ROOT, 'dist')))('publishes no source maps', () => {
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
