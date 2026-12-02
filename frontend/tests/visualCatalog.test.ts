import { describe, expect, it } from 'vitest';
import { PRESIDENTS_DATA } from '../src/data/presidents';
import { STAGES_DATA } from '../src/data/stages';
import { atlasPose, fighterArtPath, fighterAsset, frameAt, resolveCombatSprite, type FighterAtlasArt, type FighterMotionState } from '../src/engine/fighterSprites';
import { stageArtUrl, stageNightMix, STAGE_LIGHT_PERIOD } from '../src/engine/stageAtmosphere';
import petro from '../public/assets/fighters/petro/atlas.json';

describe('shared visual contract', () => {
  it('resolves every official fighter and stage from the canonical catalog', () => {
    for (const fighter of PRESIDENTS_DATA) {
      const path = fighterArtPath(fighter);
      expect(path, fighter.id).toBeDefined();
      expect(fighterAsset(path!, 'atlas.json')).toMatch(/\/atlas\.json\?art=[a-f0-9]{12}$/);
    }
    for (const { id } of STAGES_DATA) for (const time of ['day', 'night'] as const) {
      expect(stageArtUrl(id, time)).toMatch(new RegExp(`/${id}-${time}\\.webp\\?art=[a-f0-9]{12}$`));
    }
  });

  it('resolves every authored attack frame for a fighter outside the old pilot roster', () => {
    const atlas = {} as HTMLImageElement;
    const art = { atlas, meta: petro, path: '' } as unknown as FighterAtlasArt;
    const idle = { on: true, vx: 0, stun: 0, dashT: 0, wpn: 0 } as FighterMotionState;
    expect(resolveCombatSprite(art, idle, 0, 1).name).toBe(petro.animations.guard.frames[0].pose);
    const poses = new Set<string>();
    for (let t = 0; t < 30; t++) {
      const attack = { ...idle, atk: { t, spec: { k: 'l', individual: true, moveKind: 'jab', ph: [], dur: 30 } } } as unknown as FighterMotionState;
      const resolved = resolveCombatSprite(art, attack, t, 1);
      expect(resolved.clip).toBe('jab');
    expect(resolved.name).toBe(frameAt(petro.animations.jab, t));
      expect(resolved.source).toBe(atlas);
      expect(resolved.pose.anchor).toHaveLength(2);
      poses.add(resolved.name);
    }
    expect(poses.size).toBeGreaterThan(1);
    expect(atlasPose(art, 'dash', 0).source).toBe(atlas);
  });

  it('uses the same chosen time and cycle rules as local combat', () => {
    expect(stageNightMix('day', 40, true)).toBe(0);
    expect(stageNightMix('night', 40, false)).toBe(1);
    expect(stageNightMix('cycle', STAGE_LIGHT_PERIOD + 180, false)).toBe(.5);
  });
});
