import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { CUMBRE_BETA_FIGHTERS, CUMBRE_BETA_STAGES, betaMovesFor } from '../src/data/cumbreBeta';
import { fighterArtPath } from '../src/engine/fighterSprites';
import { stageArtUrl } from '../src/engine/stageAtmosphere';

describe('arte compartido de Cumbre', () => {
  it('resuelve los ocho luchadores originales a sus propios atlas y conserva los tiempos de ataque', async () => {
    const seen = new Set<string>();
    expect(CUMBRE_BETA_FIGHTERS).toHaveLength(8);
    for (const fighter of CUMBRE_BETA_FIGHTERS) {
      expect(fighterArtPath(fighter)).toMatch(new RegExp(`/assets/fighters/${fighter.id}/$`));
      const path = new URL(`../public/assets/fighters/${fighter.id}/`, import.meta.url);
      const atlas = JSON.parse(readFileSync(new URL('atlas.json', path), 'utf8'));
      expect(atlas.source).toBe('cumbre-apex-illustrated');
      expect(atlas.sequencedAttacks).toBe(true);
      expect(atlas.image).toBe('atlas-anime.webp');
      const bytes = readFileSync(new URL(atlas.image, path));
      expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
      seen.add(createHash('sha256').update(bytes).digest('hex'));
      const metadata = await sharp(bytes).metadata();
      expect(metadata.hasAlpha).toBe(true);
      const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (const pose of Object.values(atlas.poses) as { region: [number, number, number, number]; anchor: [number, number] }[]) {
        const [x, y, w, h] = pose.region;
        expect(x + w).toBeLessThanOrEqual(info.width);
        expect(y + h).toBeLessThanOrEqual(info.height);
        expect(pose.anchor).toEqual([93, 165]);
        let solid = 0;
        for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
          const alpha = data[((y + py) * info.width + x + px) * 4 + 3];
          if (px === 0 || px === w - 1 || py === 0 || py === h - 1) {
            if (alpha > 90) throw Error(`Sprite touches its cell boundary: ${fighter.id}`);
          }
          if (alpha > 90) solid++;
        }
        expect(solid).toBeGreaterThan(900);
      }
      const portrait = await sharp(readFileSync(new URL(atlas.portrait, path))).metadata();
      expect([portrait.width, portrait.height]).toEqual([96, 96]);

      const fighterMoves = betaMovesFor(fighter.id)!;
      for (const [clip, move] of [
        ['jab', fighterMoves.neutralAttack()], ['slash', fighterMoves.specialNeutral()],
        ['up', fighterMoves.specialUp()], ['down', fighterMoves.specialDown()],
      ] as const) {
        const frames: { pose: string; ticks: number }[] = atlas.animations[clip].frames;
        expect(frames.reduce((sum, frame) => sum + frame.ticks, 0)).toBe(move.dur);
        expect(new Set(frames.map(frame => frame.pose)).size).toBeGreaterThan(1);
      }
      expect(Object.keys(atlas.poses)).toHaveLength(19);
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
