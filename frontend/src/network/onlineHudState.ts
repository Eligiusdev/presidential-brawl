import type { MatchSnapshot } from './matchState';

/** Only application-visible state belongs on React's path; positions update in the renderer. */
export function shouldPublishOnlineHud(previous: MatchSnapshot | null | undefined, next: MatchSnapshot) {
  return !previous ||
    previous.stage !== next.stage ||
    Math.floor(previous.tick / 60) !== Math.floor(next.tick / 60) ||
    previous.world.hzPhase !== next.world.hzPhase ||
    Boolean(previous.world.stageNightStart) !== Boolean(next.world.stageNightStart) ||
    previous.world.winnerPi !== next.world.winnerPi ||
    previous.players.length !== next.players.length ||
    next.players.some((player, index) => {
      const before = previous.players[index];
      return before.slot !== player.slot || before.fighterId !== player.fighterId ||
        Math.floor(before.damage) !== Math.floor(player.damage) || before.stocks !== player.stocks ||
        Math.floor(before.ultCharge) !== Math.floor(player.ultCharge) ||
        Boolean(before.hitFlash) !== Boolean(player.hitFlash) ||
        (before.stun > 0) !== (player.stun > 0) || Boolean(before.floating) !== Boolean(player.floating) ||
        (before.dashCD > 0) !== (player.dashCD > 0) ||
        (before.combo >= 2 ? before.combo : 0) !== (player.combo >= 2 ? player.combo : 0) ||
        before.wk !== player.wk;
    });
}
