import type { PresidentData } from '../types/game';
import { preloadArmedFighter } from './fighterSprites';
import { preloadUltimateSprite } from './ultimateSprites';
import { preloadStageArt } from './stageAtmosphere';

export async function preloadMatchArt(fighters: readonly PresidentData[], stageId?: string) {
  const distinct = new Map(fighters.map(fighter => [fighter.id, fighter]));
  await Promise.allSettled([stageId ? preloadStageArt(stageId) : undefined, ...[...distinct.values()].map(async fighter => {
    await preloadArmedFighter(fighter);
    if (fighter.ultimateId) void preloadUltimateSprite(fighter.ultimateId);
  })]);
}
