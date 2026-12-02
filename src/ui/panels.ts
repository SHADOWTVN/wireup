/** Which panels are open, remembered in the browser. */

/** Versioned, so old data is never misread. */
export const PANELS_KEY = 'wireup.panels.v1';

export const PANEL_IDS = ['warnings', 'connections', 'inspector', 'saves', 'parts', 'advanced'] as const;
export type PanelId = (typeof PANEL_IDS)[number];
export type PanelState = Record<PanelId, boolean>;

export const DEFAULT_PANELS: PanelState = { warnings: true, connections: true, inspector: false, saves: false, parts: false, advanced: false };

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

export function savePanels(store: Pick<Storage, 'setItem'> | null, state: PanelState): boolean {
  try {
    store?.setItem(PANELS_KEY, JSON.stringify(state));
    return !!store;
  } catch {
    return false;
  }
}
