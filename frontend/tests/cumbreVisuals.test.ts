import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CUMBRE_BETA_FIGHTERS, CUMBRE_BETA_STAGES, betaMovesFor } from '../src/data/cumbreBeta';
import { fighterArtPath } from '../src/engine/fighterSprites';
import { stageArtUrl } from '../src/engine/stageAtmosphere';

describe('arte compartido de Cumbre', () => {
  it('resuelve los ocho luchadores originales a sus propios atlas y conserva los tiempos de ataque', () => {
    const seen = new Set<string>();
    expect(CUMBRE_BETA_FIGHTERS).toHaveLength(8);
    for (const fighter of CUMBRE_BETA_FIGHTERS) {
      expect(fighterArtPath(fighter)).toMatch(new RegExp(`/assets/fighters/${fighter.id}/$`));
      const path = new URL(`../public/assets/fighters/${fighter.id}/`, import.meta.url);
      const atlas = JSON.parse(readFileSync(new URL('atlas.json', path), 'utf8'));
      expect(atlas.source).toBe('cumbre-anatomy-baked');
      expect(atlas.sequencedAttacks).toBe(true);
      expect(atlas.image).toBe('atlas-anime.webp');
      const bytes = readFileSync(new URL(atlas.image, path));
      expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
      seen.add(createHash('sha256').update(bytes).digest('hex'));
      const fighterMoves = betaMovesFor(fighter.id)!;
      for (const [clip, move] of [
        ['jab', fighterMoves.neutralAttack()], ['slash', fighterMoves.specialNeutral()],
        ['up', fighterMoves.specialUp()], ['down', fighterMoves.specialDown()],
      ] as const) {
        const frames: { pose: string; ticks: number }[] = atlas.animations[clip].frames;
        expect(frames.reduce((sum, frame) => sum + frame.ticks, 0)).toBe(move.dur);
        expect(new Set(frames.map(frame => frame.pose)).size).toBeGreaterThan(1);
      }
      expect(Object.keys(atlas.poses).length).toBeLessThan(120);
    }
    expect(seen.size).toBe(8);
  });

  it('resuelve las arenas originales a la misma ruta para el menú y el renderer', () => {
    expect(CUMBRE_BETA_STAGES).toHaveLength(2);
    for (const stage of CUMBRE_BETA_STAGES) {
      for (const time of ['day', 'night'] as const) {
        const asset = new URL(stageArtUrl(stage.id, time), 'https://example.test').pathname.split('/').pop();
        expect(asset).toBe(`${stage.id}-${time}.svg`);
        expect(readFileSync(new URL(`../public/assets/stages/${asset}`, import.meta.url), 'utf8')).toMatch(/<svg\s/);
      }
    }
  });
});
