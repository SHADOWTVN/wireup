/** The few Node.js APIs the tests use, declared here so no extra type package is needed. */
declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function readdirSync(path: string): string[];
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readFileSync(path: string): Buffer;
  export function statSync(path: string): { isDirectory(): boolean };
}
declare module 'node:path' {
  export function join(...parts: string[]): string;
  export function relative(from: string, to: string): string;
  export const sep: string;
}
declare const __dirname: string;
declare const process: { env: Record<string, string | undefined> };
/** The parts of Node's Buffer the tests use (the scan test reads images as bytes). */
interface Buffer {
  readonly length: number;
  includes(value: number): boolean;
  subarray(start: number, end?: number): Buffer;
  equals(other: Buffer): boolean;
  readUInt32BE(offset: number): number;
  toString(encoding: 'latin1' | 'utf8', start?: number, end?: number): string;
}
declare const Buffer: { from(bytes: number[]): Buffer };
