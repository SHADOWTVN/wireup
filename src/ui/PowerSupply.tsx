/** The bench power supply: rocker switch and red lamp. */
import { t } from '../i18n';
import type { SupplyInfo } from '../sim/engine';

export function PowerSupply({ powerOn, supply, onToggle }: { powerOn: boolean; supply: SupplyInfo; onToggle(): void }) {
  let status: string;
  if (supply.status === 'on') status = t('psu.on', { mA: supply.currentA * 1000 });
  else if (supply.status === 'overload') status = t(supply.trip === 'short' ? 'psu.short' : 'psu.overcurrent');
  else status = t('psu.off');
  return (
    <section className="psu" aria-label={t('psu.aria')}>
      <div className="psu-box">
        <span className="psu-vents" aria-hidden="true" />
        <button type="button" className="rocker" aria-pressed={powerOn} onClick={onToggle}>
          <span className="rocker-face" aria-hidden="true">
            <span>I</span>
            <span>O</span>
          </span>
          <span className="visually-hidden">{t('psu.switch')}</span>
        </button>
        <span className={`lamp${supply.status === 'on' ? ' is-on' : ''}`} aria-hidden="true" />
        <span className="psu-label">5 V DC</span>
      </div>
      <p className={`psu-status psu-${supply.status}`} aria-live="polite">
        {status}
      </p>
    </section>
  );
}
