import { describe, expect, it } from 'vitest';
import type { MatchSnapshot } from '../src/network/matchState';
import { shouldPublishOnlineHud } from '../src/network/onlineHudState';

const snapshot = (player: Partial<MatchSnapshot['players'][number]> = {}, patches: Partial<MatchSnapshot> = {}) => ({
  tick: 110, stage: 0, frame: 100, type: 'snapshot', ack: [0],
  world: { hzPhase: 0, winnerPi: null, stageNightStart: false },
  players: [{ slot: 0, fighterId: 'aquiles', x: 50, damage: 10.25, stocks: 3, ultCharge: 99.1, hitFlash: 0, combo: 0, stun: 0, dashCD: 0, ...player }],
  ...patches,
} as MatchSnapshot);

describe('authoritative online HUD publication', () => {
  it('does not send movement, input confirmation, or invisible decimal changes through React', () => {
    expect(shouldPublishOnlineHud(snapshot(), snapshot({ x: 51, damage: 10.75, ultCharge: 99.9 }, { ack: [12], frame: 102 }))).toBe(false);
  });

  it.each([{ damage: 11 }, { stocks: 2 }, { ultCharge: 100 }, { hitFlash: 1 }, { stun: 3 }, { dashCD: 2 }, { combo: 2 }, { wk: 'mg' }] as const)(
    'publishes a confirmed fighter change immediately: %o', patch => {
      expect(shouldPublishOnlineHud(snapshot(), snapshot(patch))).toBe(true);
    },
  );

  it('publishes first state, the next clock second, danger and winner', () => {
    const first = snapshot();
    expect(shouldPublishOnlineHud(undefined, first)).toBe(true);
    expect(shouldPublishOnlineHud(first, snapshot({}, { tick: 120 }))).toBe(true);
    expect(shouldPublishOnlineHud(first, snapshot({}, { world: { ...first.world, hzPhase: 1 } }))).toBe(true);
    expect(shouldPublishOnlineHud(first, snapshot({}, { world: { ...first.world, winnerPi: 0 } }))).toBe(true);
  });
});
