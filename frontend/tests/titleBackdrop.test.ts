import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOME_BACKDROP_REVISION, titleBackdropUrl } from '../src/components/titleBackdrop';

describe('title backdrop revision', () => {
  it('keys the title URL on the WebP bytes without changing the arena path', () => {
    const bytes = readFileSync(new URL('../public/assets/stages/narino-night.webp', import.meta.url));
    expect(HOME_BACKDROP_REVISION).toMatch(/^[a-f0-9]{12}$/);
    expect(HOME_BACKDROP_REVISION).toBe(createHash('sha256').update(bytes).digest('hex').slice(0, 12));
    const url = new URL(titleBackdropUrl(), 'https://example.test');
    expect(url.pathname.endsWith('/assets/stages/narino-night.webp')).toBe(true);
    expect(url.searchParams.get('art')).toBe(HOME_BACKDROP_REVISION);
  });
});
