/** The push-button switch: placement and behaviour. */
import { describe, expect, it } from 'vitest';
import { createBreadboard } from '../src/board/breadboard';
import { pinsFromClicks } from '../src/components/catalog';
import { freshCircuit, simulate } from './helpers';

describe('push-button switch', () => {
  it('lets stepHole move along a row and within a half, never across the channel', () => {
    const bb = createBreadboard();
    expect(bb.stepHole('M2.C20', 0, 2)).toBe('M2.C22');
    expect(bb.stepHole('M2.A20', 2, 0)).toBe('M2.C20');
    expect(bb.stepHole('M2.D20', 2, 0)).toBeUndefined(); // D to F would cross the channel
    expect(bb.stepHole('M2.C63', 0, 2)).toBeUndefined(); // column 65 does not exist
    expect(bb.stepHole('R1.+3', 0, 2)).toBe('R1.+5');
    expect(bb.stepHole('R1.+3', 1, 0)).toBeUndefined(); // cannot step off a power-strip line
  });

  it('can be placed in a row with COM, 1, 0 every other hole, either way round', () => {
    const c = freshCircuit();
    expect(c.checkPlacement('microswitch', { COM: 'M2.C20', '1': 'M2.C22', '0': 'M2.C24' }).ok).toBe(true);
    expect(c.checkPlacement('microswitch', { COM: 'M2.C24', '1': 'M2.C22', '0': 'M2.C20' }).ok).toBe(true);
  });

  it('rejects wrong spacing or wrong pin order', () => {
    const c = freshCircuit();
    expect(c.checkPlacement('microswitch', { COM: 'M2.C20', '1': 'M2.C21', '0': 'M2.C22' }).ok).toBe(false);
    expect(c.checkPlacement('microswitch', { COM: 'M2.C20', '1': 'M2.C24', '0': 'M2.C22' }).ok).toBe(false);
  });

  it('works out pin 0 from clicks on COM then pin 1, and refuses clicks across the channel', () => {
    const bb = createBreadboard();
    const r = pinsFromClicks('microswitch', ['M2.C20', 'M2.C22'], bb);
    expect(r.status === 'ok' && r.pins['0']).toBe('M2.C24');
    expect(pinsFromClicks('microswitch', ['M2.D20', 'M2.F20'], bb).status).toBe('error');
    expect(pinsFromClicks('microswitch', ['M2.C62', 'M2.C64'], bb).status).toBe('error'); // no hole for pin 0
    expect(pinsFromClicks('microswitch', ['M2.C20'], bb).status).toBe('need-more');
  });

  it('connects COM to 0 when released and COM to 1 when pressed', () => {
    const c = freshCircuit();
    const sw = c.addPart('microswitch', { COM: 'M1.C10', '1': 'M1.C12', '0': 'M1.C14' });
    const released = simulate(c, true, { [sw.id]: { pressed: false } });
    expect(released.sameGroup('M1.top.10', 'M1.top.14')).toBe(true);
    expect(released.sameGroup('M1.top.10', 'M1.top.12')).toBe(false);
    const pressed = simulate(c, true, { [sw.id]: { pressed: true } });
    expect(pressed.sameGroup('M1.top.10', 'M1.top.12')).toBe(true);
    expect(pressed.sameGroup('M1.top.10', 'M1.top.14')).toBe(false);
  });

  it('does not save the pressed state with the circuit', () => {
    const c = freshCircuit();
    const sw = c.addPart('microswitch', { COM: 'M1.C10', '1': 'M1.C12', '0': 'M1.C14' });
    c.setProp(sw.id, 'pressed', true);
    expect(c.serialize()[0].props?.pressed).toBeUndefined();
  });

  it('makes LEDs red by default and allows yellow', () => {
    const c = freshCircuit();
    expect(c.addPart('led', { anode: 'M1.A1', cathode: 'M1.A3' }).props.color).toBe('red');
    expect(c.addPart('led', { anode: 'M1.A5', cathode: 'M1.A7' }, { color: 'yellow' }).props.color).toBe('yellow');
  });
});
