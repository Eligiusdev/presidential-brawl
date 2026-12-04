import { expect, test } from 'vitest';
import { isStaticCoverPath } from '../src/game/staticCoverPath';

test('covers the title and battle menu even before the previous combat state resets', () => {
  for (const path of ['/', '/combat', '/combat/', '/room/AB123', '/room/AB123/']) {
    expect(isStaticCoverPath(path)).toBe(true);
  }
});

test('keeps combat, results, selection, online and replay canvases unchanged', () => {
  for (const path of ['/play', '/tag', '/online', '/select', '/config', '/replay', '/result/champion', '/beta', '/room/invalid-room']) {
    expect(isStaticCoverPath(path)).toBe(false);
  }
});
