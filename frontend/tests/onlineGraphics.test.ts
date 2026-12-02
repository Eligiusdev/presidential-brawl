import { expect, test } from 'vitest';
import { DEFAULT_CONFIG } from '../src/config/defaultConfig';
import { AdaptiveRenderQuality, fullQuality, onlineRenderSize } from '../src/engine/renderPerformance';

test('automatic graphics keep the mobile combat buffer and give desktop a 720p buffer', () => {
  const mobileTier = new AdaptiveRenderQuality(true, 1).quality;
  expect(onlineRenderSize(DEFAULT_CONFIG.video, true, mobileTier)).toEqual({ width: 512, height: 288 });
  expect(onlineRenderSize(DEFAULT_CONFIG.video, false, fullQuality)).toEqual({ width: 1280, height: 720 });
});

test('mobile HD degrades resolution and particles when rendering misses the budget', () => {
  const quality = new AdaptiveRenderQuality(true);
  const video = { ...DEFAULT_CONFIG.video, onlineGraphics: 'hd' as const };
  expect(onlineRenderSize(video, true, quality.quality)).toEqual({ width: 960, height: 540 });
  for (let frame = 0; frame < 90; frame++) quality.record(34, 19);
  expect(quality.quality.particleStep).toBe(3);
  expect(onlineRenderSize(video, true, quality.quality)).toEqual({ width: 416, height: 234 });
});

test('arcade keeps the configured pixel buffer on PC', () => {
  const video = { ...DEFAULT_CONFIG.video, onlineGraphics: 'arcade' as const, pixelPreset: 'retro' as const };
  expect(onlineRenderSize(video, false, fullQuality)).toEqual({ width: 480, height: 270 });
});
