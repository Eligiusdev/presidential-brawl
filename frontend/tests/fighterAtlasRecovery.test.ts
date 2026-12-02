import { afterEach, expect, test, vi } from 'vitest';
import { PRESIDENTS_DATA } from '../src/data/presidents';
import { fighterAtlasArt } from '../src/engine/fighterSprites';
import kennedyManifest from '../public/assets/fighters/kennedy/atlas.json';

const kennedy = PRESIDENTS_DATA.find(fighter => fighter.id === 'kennedy')!;
class TestImage {
  width = 8192;
  height = 8192;
  src = '';
  removeAttribute() { this.src = ''; }
  decode() { return Promise.resolve(); }
}
afterEach(() => vi.unstubAllGlobals());

test('loads Kennedy after a stale Pages response and preserves the asset revision', async () => {
  vi.stubGlobal('Image', TestImage);
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response('<html>Old Pages build</html>', { status: 404 }))
    .mockResolvedValueOnce(Response.json(kennedyManifest));
  vi.stubGlobal('fetch', fetch);
  const art = await fighterAtlasArt(kennedy);
  expect(art?.meta.image).toBe(kennedyManifest.image);
  expect(fetch).toHaveBeenCalledTimes(2);
  const first = new URL(fetch.mock.calls[0][0], 'https://pages.example/');
  const retry = new URL(fetch.mock.calls[1][0], first);
  expect(retry.pathname).toBe(first.pathname);
  expect(retry.searchParams.get('art')).toBe(first.searchParams.get('art'));
  expect(retry.searchParams.get('retry')).toBe('1');
});

test('a fighter with two unavailable responses is reported as unavailable, not an exception', async () => {
  vi.stubGlobal('Image', TestImage);
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response('not found', { status: 404 })));
  vi.stubGlobal('fetch', fetch);
  const fighter = PRESIDENTS_DATA.find(item => item.id === 'lincoln')!;
  expect(await fighterAtlasArt(fighter)).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(2);
  // A poll from the selection UI must not start another retry loop immediately.
  expect(await fighterAtlasArt(fighter)).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(2);
});
