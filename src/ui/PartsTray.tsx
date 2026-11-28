/** The parts tray: choose a part to place, its colour, and board tools. */
import type { ChangeEvent } from 'react';
import { catalog, type ComponentType } from '../components/catalog';
import { t } from '../i18n';
import type { Tool } from './editor';

export interface PartsTrayProps {
  tool: Tool;
  onTool(tool: Tool): void;
  wireColor: string;
  onWireColor(color: string): void;
  ledColor: string;
  onLedColor(color: string): void;
  canRemove: boolean;
  onRemove(): void;
  canClear: boolean;
  onClear(): void;
  /** What undo and redo would do, as tooltips; null when there is nothing to undo or redo. */
  undoTitle: string | null;
  redoTitle: string | null;
  onUndo(): void;
  onRedo(): void;
  zoom: number;
  onZoom(zoom: number): void;
}

/** The tray's buttons, in order; each label is the dictionary entry tool.<name>. */
const TOOLS: Tool[] = ['select', 'wire', 'resistor', 'led', 'microswitch', 'ic7408', 'ic7432', 'ic7404', 'ic7486', 'ic7402', 'ic4511', 'ic74283', 'ic74573', 'ic74574', 'ic74257', 'ic62256', 'relay'];

const colourName = (c: string) => {
  const name = t(`colour.${c}` as 'colour.red');
  return name.charAt(0).toUpperCase() + name.slice(1);
};

function ColourPicker({ type, value, onChange }: { type: ComponentType; value: string; onChange(c: string): void }) {
  return (
    <label className="wire-color" htmlFor={`colour-${type}`}>
      {t('tray.colour')}
      <select id={`colour-${type}`} name={`colour-${type}`} value={value} onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange(e.target.value)} aria-label={t(type === 'wire' ? 'tray.wireColour' : 'tray.ledColour')}>
        {(catalog[type].colors ?? []).map((c) => (
          <option key={c} value={c}>
            {colourName(c)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PartsTray(p: PartsTrayProps) {
  return (
    <div className="tray" role="toolbar" aria-label={t('tray.aria')}>
      <div className="tray-group">
        {TOOLS.map((tool) => {
          // Chip buttons show a short label; their full name is the tooltip and the accessible name.
          const fullName = tool !== 'select' && catalog[tool].chip ? t(`part.${tool}`) : undefined;
          return (
          <span key={tool} className="tray-item">
            <button type="button" className="tool" data-tool={tool} aria-pressed={p.tool === tool} title={fullName} aria-label={fullName} onClick={() => p.onTool(tool)}>
              {t(`tool.${tool}`)}
            </button>
            {tool === 'wire' && <ColourPicker type="wire" value={p.wireColor} onChange={p.onWireColor} />}
            {tool === 'led' && <ColourPicker type="led" value={p.ledColor} onChange={p.onLedColor} />}
          </span>
          );
        })}
      </div>
      <div className="tray-group">
        <button type="button" className="plain" data-history="undo" onClick={p.onUndo} disabled={!p.undoTitle} title={p.undoTitle ?? t('hist.nothingToUndo')} aria-keyshortcuts="Control+Z">
          <span aria-hidden="true">↶ </span>
          {t('hist.undo')}
        </button>
        <button type="button" className="plain" data-history="redo" onClick={p.onRedo} disabled={!p.redoTitle} title={p.redoTitle ?? t('hist.nothingToRedo')} aria-keyshortcuts="Control+Y Control+Shift+Z">
          <span aria-hidden="true">↷ </span>
          {t('hist.redo')}
        </button>
        <button type="button" className="plain" onClick={p.onRemove} disabled={!p.canRemove}>
          {t('tray.remove')}
        </button>
        <button type="button" className="plain" onClick={p.onClear} disabled={!p.canClear}>
          {t('tray.clear')}
        </button>
        <span className="zoom">
          <button type="button" className="plain" aria-label={t('tray.zoomOut')} onClick={() => p.onZoom(Math.max(1, p.zoom - 0.25))}>
            −
          </button>
          <span aria-live="polite">{Math.round(p.zoom * 100)}%</span>
          <button type="button" className="plain" aria-label={t('tray.zoomIn')} onClick={() => p.onZoom(Math.min(2.5, p.zoom + 0.25))}>
            +
          </button>
        </span>
      </div>
    </div>
  );
}
