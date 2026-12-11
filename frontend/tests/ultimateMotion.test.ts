import { describe, expect, it } from 'vitest';
import { PRESIDENT_ULTIMATES } from '../src/data/presidentUltimates';
import {
  sampleUltimateFrame, ultimateArtRegion, ultimateArtSource, ultimateOutgoingAlpha, ultimatePreviewCursor,
  ultimateSpriteCursor, ultimateVisualBlend,
} from '../src/engine/ultimateSprites';

describe('ultimate atlas animation', () => {
  it('loads every roster ultimate as a twelve-cel atlas', () => {
    const ids = Object.values(PRESIDENT_ULTIMATES).flatMap(spec => spec ? [spec.id] : []);
    expect(new Set(ids).size).toBe(73);
    for (const id of ids) expect(ultimateArtSource(id)?.frames, id).toBe(12);
    expect(ultimateArtSource('ult_xijinping')?.url).toMatch(/\.svg/);
    expect(ultimateArtSource('ult_kimjongun')?.url).toMatch(/\.svg/);
    expect(ultimateArtSource('ult_aquiles', false)?.frames).toBe(1);
  });

  it('joins anticipation to execution without skipping the start of the atlas', () => {
    expect(ultimatePreviewCursor(30, 30)).toBe(3);
    for (const opening of [0, .03, .38, .65]) {
      const cells = Array.from({ length: 101 }, (_, age) => ultimateSpriteCursor(age, 100, true, opening));
      expect(cells[0]).toBe(3);
      expect(cells[100]).toBeCloseTo(11, 10);
      expect(cells.slice(1).every((value, i) => value > cells[i] && value - cells[i] < .31)).toBe(true);
    }
  });

  it('blends adjacent cells, caps the last cell and handles invalid inputs', () => {
    expect(sampleUltimateFrame(4.25)).toEqual({ first: 4, next: 5, blend: .25 });
    expect(sampleUltimateFrame(15)).toEqual({ first: 11, next: 11, blend: 0 });
    expect(sampleUltimateFrame(NaN)).toEqual({ first: 0, next: 1, blend: 0 });
    expect(ultimateArtRegion(11)).toEqual([768, 512, 256, 256]);
  });

  it('keeps overlap opacity stable while the two cels crossfade', () => {
    for (const opacity of [.44, .78, .98, 1]) {
      for (const mix of [0, .2, .5, .9, 1]) {
        const incoming = opacity * mix;
        const outgoing = ultimateOutgoingAlpha(opacity, mix);
        expect(incoming + outgoing * (1 - incoming)).toBeCloseTo(opacity, 8);
      }
    }
  });

  it('only interpolates neighboring effects on the same timeline', () => {
    expect(ultimateVisualBlend(5, 8, .4)).toBe(.4);
    expect(ultimateVisualBlend(8, 0, .4)).toBe(1);
    expect(ultimateVisualBlend(1, 50, .4)).toBe(1);
    expect(ultimateVisualBlend(-1, 0, .4)).toBe(1);
  });
});
