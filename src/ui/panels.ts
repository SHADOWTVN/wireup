/** Which panels are open: the defaults, and the choice remembered in the browser. No React, so it can be tested. */

/** Versioned, so a future change of panels can start over without misreading old data. */
export const PANELS_KEY = 'wireup.panels.v1';

export const PANEL_IDS = ['warnings', 'connections', 'inspector', 'saves', 'parts', 'advanced'] as const;
export type PanelId = (typeof PANEL_IDS)[number];
export type PanelState = Record<PanelId, boolean>;

/** Warnings and Connections start open; the others start closed. */
export const DEFAULT_PANELS: PanelState = { warnings: true, connections: true, inspector: false, saves: false, parts: false, advanced: false };

/** The remembered state, panel by panel; anything missing or damaged falls back to the default. Never throws. */
export function loadPanels(store: Pick<Storage, 'getItem'> | null): PanelState {
  const state = { ...DEFAULT_PANELS };
  try {
    const raw: unknown = JSON.parse(store?.getItem(PANELS_KEY) ?? 'null');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const id of PANEL_IDS) {
        const v = (raw as Record<string, unknown>)[id];
        if (typeof v === 'boolean') state[id] = v;
      }
    }
  } catch {
    // Unreadable or blocked: the defaults.
  }
  return state;
}

/** Remember the state. Returns false if the browser does not allow it. */
export function savePanels(store: Pick<Storage, 'setItem'> | null, state: PanelState): boolean {
  try {
    store?.setItem(PANELS_KEY, JSON.stringify(state));
    return !!store;
  } catch {
    return false;
  }
}
