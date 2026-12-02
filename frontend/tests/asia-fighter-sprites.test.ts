import { describe, expect, it } from 'vitest';
import { fighterAsset, frameAt, spriteAction } from '../src/engine/fighterSprites';
import xi from '../public/assets/fighters/xijinping/atlas.json';
import kim from '../public/assets/fighters/kimjongun/atlas.json';

describe.each([xi, kim])('Asian fighter animation parity', meta => {
  it('supplies complete locomotion and victory clips with valid anchor-preserving frames', () => {
    expect(meta.sequencedAttacks).toBe(true);
    expect(Object.keys(meta.poses)).toHaveLength(37);
    for (const clip of Object.values(meta.animations)) for (const f of clip.frames) {
      expect(meta.poses).toHaveProperty(f.pose);
      expect(f.ticks).toBeGreaterThan(0);
    }
    for (const action of ['guard', 'walk', 'jump', 'fall', 'land', 'dash', 'hurt', 'victory'] as const) {
      expect(new Set(meta.animations[action].frames.map(f => f.pose)).size).toBeGreaterThanOrEqual(2);
    }
    expect(frameAt(meta.animations.victory, 60)).toBe('victory');
  });
  it('uses the respective action and a dedicated dash only where available', () => {
    const grounded = { on: true, dashT: 12, vx: 10 } as Parameters<typeof spriteAction>[0];
    expect(spriteAction(grounded, 100, true)).toEqual(['dash', 0]);
    expect(spriteAction({ ...grounded, dashT: 2 }, 100, true)).toEqual(['dash', 10]);
    expect(spriteAction(grounded, 100)).toEqual(['walk', 200]);
  });
});

it('pairs the cache revision of each manifest and atlas independently of its portrait', () => {
  for (const fighter of ['kimjongun', 'xijinping', 'bolivar']) {
    const path = '/assets/fighters/' + fighter + '/';
    const revision = (file: string) => new URL(fighterAsset(path, file), 'https://example.test').searchParams.get('art');
    expect(revision('atlas.json')).toMatch(/^[a-f0-9]{12}$/);
    expect(revision('atlas.json')).toBe(revision('atlas-anime.webp'));
    expect(revision('portrait.png')).not.toBe(revision('atlas.json'));
  }
});
