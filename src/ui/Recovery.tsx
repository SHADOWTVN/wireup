/**
 * The recovery screen: shown by the error boundary around the app (src/main.tsx) when the app stops
 * because of an error, instead of a blank page. It depends on nothing of the app's state: the
 * language comes from storage (English if that fails), and nothing here may throw.
 */
import { Component, useEffect, useRef, type ErrorInfo, type ReactNode } from 'react';
import { LANG_KEY, type Lang } from '../i18n';
import { el } from '../i18n/el';
import { en } from '../i18n/en';
import { keepUnrestorableAutosave, type KeyValueStore } from '../storage/store';
import { browserStore } from './boot';

const KEYS = ['recover.title', 'recover.body', 'recover.startEmpty', 'recover.reload', 'recover.details'] as const;
type RecoveryKey = (typeof KEYS)[number];
export type RecoveryTexts = Record<RecoveryKey, string>;

/** The language saved in `store` ('el' or 'en'); English if there is none or it cannot be read. */
export function savedLang(store: Pick<KeyValueStore, 'getItem'> | null): Lang {
  try {
    return store?.getItem(LANG_KEY) === 'el' ? 'el' : 'en';
  } catch {
    return 'en';
  }
}

/**
 * The screen's texts in `lang`, from the dictionaries. They are imported by this file, so they are there
 * whenever this screen is; the typecheck makes sure each text exists, in both languages.
 */
export function recoveryTexts(lang: Lang): RecoveryTexts {
  const dict = lang === 'el' ? el : en;
  const out = {} as RecoveryTexts;
  for (const k of KEYS) out[k] = dict[k];
  return out;
}

/** The error's message alone, for the details; never throws. */
export function errorMessage(error: unknown): string {
  try {
    if (error instanceof Error) return error.message || error.name;
    return String(error);
  } catch {
    return '?';
  }
}

/**
 * "Start with an empty board": move the autosave aside (kept under its own key, not deleted), then
 * reload. Without storage it still reloads; if the autosave could not be moved, the same board loads again.
 */
export function startEmptyBoard(store: KeyValueStore | null, reload: () => void): void {
  try {
    if (store) keepUnrestorableAutosave(store);
  } finally {
    reload();
  }
}

/** Reload the page; never throws. */
function reloadPage(): void {
  try {
    window.location.reload();
  } catch {
    // nothing more to do
  }
}

export interface RecoveryScreenProps {
  error: unknown;
  /** Storage for the language and the autosave; read from the browser when left out. */
  store?: KeyValueStore | null;
  reload?: () => void;
}

/** The screen itself: what happened, two ways on, and the error's message for bug reports. */
export function RecoveryScreen({ error, store, reload = reloadPage }: RecoveryScreenProps) {
  const st = store === undefined ? browserStore() : store;
  const lang = savedLang(st);
  const text = recoveryTexts(lang);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    try {
      titleRef.current?.focus();
    } catch {
      // focus is a convenience
    }
  }, []);
  return (
    <main className="recovery" lang={lang} data-recovery="">
      <h1 ref={titleRef} tabIndex={-1} className="recovery-title">
        {text['recover.title']}
      </h1>
      <p>{text['recover.body']}</p>
      <div className="recovery-actions">
        <button type="button" className="recovery-primary" onClick={() => startEmptyBoard(st, reload)}>
          {text['recover.startEmpty']}
        </button>
        <button type="button" className="recovery-secondary" onClick={() => reload()}>
          {text['recover.reload']}
        </button>
      </div>
      <details className="recovery-details">
        <summary>{text['recover.details']}</summary>
        <pre>{errorMessage(error)}</pre>
      </details>
    </main>
  );
}

/** Around the app: an error during rendering (or rethrown from the clock's frame loop) shows the recovery screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; error: unknown }> {
  state = { failed: false, error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    try {
      console.error('WireUp stopped because of an error:', error, info.componentStack);
    } catch {
      // logging is a convenience
    }
  }

  render() {
    return this.state.failed ? <RecoveryScreen error={this.state.error} /> : this.props.children;
  }
}
