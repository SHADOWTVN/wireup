/** The simple computer board's memory editor: IMEM (3 hex digits a word) and DM (2), as 16 × 16 grids. */
import { useState, type FocusEvent, type KeyboardEvent } from 'react';
import { msg, t, type Text } from '../i18n';
import type { Memories } from '../storage/format';
import { parseWord } from './memoryWords';

export interface MemoryEditorProps {
  memories: Memories;
  /** The addresses the board reads now, or null without power. */
  pc: number | null;
  addr: number | null;
  onWrite(mem: 'imem' | 'dm', addr: number, value: number): void;
  onClear(): void;
  say(text: Text, warn?: boolean): void;
}

const MEMS = { imem: { name: 'IMEM', digits: 3 }, dm: { name: 'DM', digits: 2 } } as const;
const hex = (n: number, digits: number) => n.toString(16).toUpperCase().padStart(digits, '0');

export function MemoryEditor({ memories, pc, addr, onWrite, onClear, say }: MemoryEditorProps) {
  const [mem, setMem] = useState<'imem' | 'dm'>('imem');
  const { name, digits } = MEMS[mem];
  const words = memories[mem];
  const current = mem === 'imem' ? pc : addr;

  const commit = (a: number, input: HTMLInputElement) => {
    const value = parseWord(input.value, digits);
    if (value === null) {
      input.value = hex(words[a], digits);
      say(msg('mem.bad', { digits }), true);
      return;
    }
    input.value = hex(value, digits);
    if (value === words[a]) return;
    onWrite(mem, a, value);
    say(msg('mem.written', { mem: name, addr: hex(a, 2), value: hex(value, digits) }));
  };

  return (
    <section className="mem-editor" aria-labelledby="mem-title" data-mem-editor="">
      <div className="mem-head">
        <h2 id="mem-title" className="mem-title">
          {t('mem.title')}
        </h2>
        <div className="mem-tabs" role="group" aria-label={t('mem.which')}>
          {(['imem', 'dm'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mem === m} data-mem-tab={m} onClick={() => setMem(m)}>
              {t(m === 'imem' ? 'mem.imem' : 'mem.dm')}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="mem-clear"
          data-mem-clear=""
          onClick={() => {
            if (!window.confirm(t('mem.confirmClear'))) return;
            onClear();
            say(msg('mem.cleared'));
          }}
        >
          {t('mem.clear')}
        </button>
      </div>
      <table className={`mem-grid mem-${mem}`}>
        <thead>
          <tr>
            <th />
            {Array.from({ length: 16 }, (_, col) => (
              <th key={col} scope="col">
                {hex(col, 1)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 16 }, (_, row) => (
            <tr key={row}>
              <th scope="row">{hex(row * 16, 2)}</th>
              {Array.from({ length: 16 }, (_, col) => {
                const a = row * 16 + col;
                return (
                  <td key={col} className={a === current ? 'is-current' : undefined}>
                    <input
                      // A new key when the board changes the word, so the field shows it.
                      key={`${mem}-${a}-${words[a]}`}
                      defaultValue={hex(words[a], digits)}
                      maxLength={digits}
                      spellCheck={false}
                      autoComplete="off"
                      aria-label={t('mem.cellAria', { mem: name, addr: hex(a, 2) })}
                      data-mem-cell={`${mem}:${a}`}
                      onFocus={(e: FocusEvent<HTMLInputElement>) => e.currentTarget.select()}
                      onBlur={(e: FocusEvent<HTMLInputElement>) => commit(a, e.currentTarget)}
                      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                        // Keep typing from the board's shortcuts.
                        e.stopPropagation();
                        if (e.key === 'Enter') commit(a, e.currentTarget);
                      }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mem-note">{t('mem.note')}</p>
    </section>
  );
}
