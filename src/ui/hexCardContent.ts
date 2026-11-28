/** The hex display's info panel content in the current language; no React, so it can be tested. */
import { CONNECTOR_TABLE, IO_PLACEMENT } from '../board/ioboard';
import { t } from '../i18n';

export interface HexCardPin {
  /** The label strip's name, 15 to 0. */
  bit: number;
  /** The first breadboard hole of its column, e.g. M1.A47. */
  hole: string;
  role: string;
}

export interface HexCard {
  title: string;
  does: string;
  pins: HexCardPin[];
  note: string;
}

export function hexCard(): HexCard {
  const conn = CONNECTOR_TABLE['three-cables'].find((c) => c.id === 'hex');
  if (!conn) throw new Error('no hex display connector');
  return {
    title: t('hex.title'),
    does: t('hex.does'),
    pins: conn.list.map((_, i) => {
      const bit = 15 - i;
      return { bit, hole: `M${IO_PLACEMENT.module}.${IO_PLACEMENT.rows[0]}${conn.firstCol + i}`, role: t('hex.role', { bit }) };
    }),
    note: t('hex.note'),
  };
}
