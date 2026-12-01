/** Start-up: restoring the autosaved board in its own I/O board setup, or explaining why it cannot be restored. */
import { describe, expect, it } from 'vitest';
import { createBreadboard } from '../src/board/breadboard';
import { attachIoBoard } from '../src/board/ioboard';
import { createCircuit } from '../src/circuit/circuit';
import { makeSave } from '../src/storage/format';
import { AUTOSAVE_KEY, UNRESTORABLE_KEY } from '../src/storage/store';
import { bootCircuit } from '../src/ui/boot';
import { addWire, ioBench, say } from './helpers';

/** A store in memory, like the browser's localStorage. */
function memoryStore(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const T = new Date('2026-12-01T10:00:00Z');

/** Start the app's way: restore onto a bare breadboard, then attach the I/O board in the setup it returns. */
function start(store: ReturnType<typeof memoryStore> | null) {
  const board = createBreadboard();
  const boot = bootCircuit(board, store);
  attachIoBoard(board, boot.setup);
  return { ...boot, text: say(boot.message.text) };
}

describe('a valid autosave', () => {
  it('comes back in its own setup, with its parts, and says so', () => {
    // M1.A19 is free with 3 cables but holds switch E's complement with 2, so this board only fits its own setup.
    const { c } = ioBench('three-cables');
    addWire(c, 'M1.A19', 'M3.A19');
    addWire(c, 'M2.C10', 'M2.H20');
    const saved = makeSave(c, 'Autosave', T, 'three-cables');
    const store = memoryStore({ [AUTOSAVE_KEY]: JSON.stringify(saved) });

    const boot = start(store);
    expect(boot.setup).toBe('three-cables');
    expect(boot.circuit.state().parts.map((p) => [p.type, p.pins])).toEqual(saved.parts.map((p) => [p.type, p.pins]));
    // With the I/O board attached as the app does, the wire still owns its hole: no connector sits on it.
    expect(boot.circuit.occupantOf('M1.A19')?.kind).toBe('part');
    expect(boot.text).toBe('Your last board was restored. The power is off: switch it on to test.');
    expect(boot.message.warn).toBe(false);
    // Nothing is set aside.
    expect(store.data.get(AUTOSAVE_KEY)).toBe(JSON.stringify(saved));
    expect(store.data.has(UNRESTORABLE_KEY)).toBe(false);
  });
});

describe('an autosave that cannot be restored', () => {
  it('a damaged one is moved aside, and the board starts empty with a warning', () => {
    const store = memoryStore({ [AUTOSAVE_KEY]: '{not json', 'wireup.lang': 'en' });
    const boot = start(store);
    expect(store.data.get(UNRESTORABLE_KEY)).toBe('{not json');
    expect(store.data.has(AUTOSAVE_KEY)).toBe(false);
    expect(store.data.get('wireup.lang')).toBe('en');
    expect(boot.circuit.getParts()).toEqual([]);
    expect(boot.setup).toBe('two-cables');
    expect(boot.message.warn).toBe(true);
    expect(boot.text).toBe(
      'Your last board could not be loaded: The autosaved board is damaged and cannot be restored. It was kept in the browser’s storage, but WireUp cannot open it. Only the last board that could not be loaded is kept. Starting with an empty board.',
    );
  });

  it('a readable one whose parts do not fit its setup is moved aside too, naming the problem', () => {
    // A wire on M1.A10, where the switch connector sits with 2 cables.
    const plain = createCircuit(createBreadboard());
    addWire(plain, 'M1.A10', 'M3.A10');
    const text = JSON.stringify(makeSave(plain, 'Autosave', T, 'two-cables'));
    const store = memoryStore({ [AUTOSAVE_KEY]: text });
    const boot = start(store);
    expect(store.data.get(UNRESTORABLE_KEY)).toBe(text);
    expect(store.data.has(AUTOSAVE_KEY)).toBe(false);
    expect(boot.circuit.getParts()).toEqual([]);
    expect(boot.message.warn).toBe(true);
    expect(boot.text).toMatch(/^Your last board could not be loaded: “Autosave” cannot be placed on the board: .*M1\.A10.* Starting with an empty board\.$/);
  });
});

describe('nothing to restore', () => {
  it('without storage, or with no autosave: an empty board, 2 cables and the start message', () => {
    for (const store of [null, memoryStore()]) {
      const boot = start(store);
      expect(boot.circuit.getParts()).toEqual([]);
      expect(boot.setup).toBe('two-cables');
      expect(boot.text).toBe('Pick a part and click holes to place it.');
      expect(boot.message.warn).toBe(false);
    }
  });

  it('an autosave of an empty board: the start message, in the setup it was saved in, and nothing set aside', () => {
    const empty = JSON.stringify(makeSave(ioBench('three-cables').c, 'Autosave', T, 'three-cables'));
    const store = memoryStore({ [AUTOSAVE_KEY]: empty });
    const boot = start(store);
    expect(boot.circuit.getParts()).toEqual([]);
    expect(boot.setup).toBe('three-cables');
    expect(boot.text).toBe('Pick a part and click holes to place it.');
    expect(boot.message.warn).toBe(false);
    expect(store.data.get(AUTOSAVE_KEY)).toBe(empty);
    expect(store.data.has(UNRESTORABLE_KEY)).toBe(false);
  });
});
