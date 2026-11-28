/** The part inspector: what the selected part is, where its pins are, what it is doing. */
import { Fold } from './Fold';
import type { Circuit } from '../circuit/circuit';
import { getType, type Part } from '../components/catalog';
import { levelOf, type BenchResult } from '../sim/bench';
import type { LedState } from '../sim/engine';
import { num, partLabel, t, words } from '../i18n';

export interface InspectorProps {
  part: Part;
  circuit: Circuit;
  result: BenchResult;
  onMove(): void;
  onRemove(): void;
  onToggleHold(): void;
  onStraighten(): void;
  /** Whether the panel is open, and the click on its title. */
  fold: { open: boolean; onToggle(): void };
}

export function Inspector({ part, circuit, result, onMove, onRemove, onToggleHold, onStraighten, fold }: InspectorProps) {
  const def = getType(part.type);
  const board = circuit.breadboard;
  const powered = result.supply.status === 'on';
  let state: string | null = null;
  const bends = part.type === 'wire' ? ((part.props.bends as string[] | undefined) ?? []) : [];
  if (part.type === 'wire') {
    state = bends.length ? t('insp.wireBent', { bends: bends.join(', ') }) : t('insp.wireStraight');
  } else if (part.type === 'microswitch') state = t(part.props.held ? 'insp.switchHeld' : part.props.pressed ? 'insp.switchPressed' : 'insp.switchReleased');
  else if (def.relay) {
    const st = result.relays[part.id];
    if (!powered) state = t('insp.relayOff');
    else if (st?.energized) state = t('insp.relayOn', { mA: st.coilCurrentA * 1000 });
    else state = t('insp.relayReleased', { mA: st && st.coilCurrentA > 0.0005 ? st.coilCurrentA * 1000 : null });
  } else if (def.chip) {
    const st = result.chips[part.id];
    const { vcc, gnd } = def.chip.power;
    if (!powered) state = t('insp.chipOff');
    else if (st?.power === 'ok') state = t('insp.chipOk', { vcc, gnd });
    else if (st?.power === 'reversed') state = t('insp.chipReversed');
    else state = t('insp.chipNoPower', { chip: partLabel(part, circuit), number: def.chip.number, vcc, gnd });
  } else if (part.type === 'led' && powered) {
    const s = result.element(part.id) as LedState | undefined;
    if (s) state = s.state === 'overloaded' ? t('insp.ledOverloaded', { mA: s.currentA * 1000 }) : s.state === 'lit' ? t('insp.ledLit', { mA: s.currentA * 1000 }) : t(s.reverseBiased ? 'insp.ledReversed' : 'insp.ledOff');
  }
  return (
    <Fold
      id="inspector"
      className="inspector"
      title={`${partLabel(part, circuit)}: ${t(`part.${part.type}`)}${part.type === 'led' || part.type === 'wire' ? ` (${t(`colour.${String(part.props.color)}` as 'colour.red')})` : ''}`}
      open={fold.open}
      onToggle={fold.onToggle}
    >
      <table className="pin-table">
        <thead>
          <tr>
            <th scope="col">{t('insp.pin')}</th>
            <th scope="col">{t('insp.hole')}</th>
            <th scope="col">{t('insp.voltage')}</th>
            {def.chip && <th scope="col">{t('insp.logic')}</th>}
          </tr>
        </thead>
        <tbody>
          {def.pins.map((pin) => {
            const v = powered ? result.voltageOf(board.nodeOfHole(part.pins[pin]) as string) : null;
            return (
              <tr key={pin}>
                <td>{words().pinName(part.type, pin)}</td>
                <td>{part.pins[pin]}</td>
                <td>{!powered ? '—' : v === null ? t('insp.notConnected') : `${num(v, 2)} V`}</td>
                {def.chip && <td className="level">{!powered ? '—' : words().logic(levelOf(v))}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {state && <p className="inspector-state">{state}</p>}
      <div className="inspector-actions">
        <button type="button" className="secondary" onClick={onMove}>
          {t('insp.move')}
        </button>
        {bends.length > 0 && (
          <button type="button" className="secondary" onClick={onStraighten}>
            {t('insp.straighten')}
          </button>
        )}
        {part.type === 'microswitch' && (
          <button type="button" className="secondary" onClick={onToggleHold}>
            {t(part.props.held ? 'insp.letGo' : 'insp.holdDown')}
          </button>
        )}
        <button type="button" className="secondary" onClick={onRemove}>
          {t('insp.remove')}
        </button>
      </div>
    </Fold>
  );
}
