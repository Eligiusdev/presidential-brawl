import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';

const worker = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/presidential-brawl/';

function navigate(network: () => Promise<Response>, cached?: Response) {
  const handlers = new Map<string, (event: object) => void>();
  runInNewContext(worker, {
    URL,
    Response,
    fetch: network,
    caches: { open: async () => ({ match: async () => cached }) },
    self: {
      registration: { scope },
      location: { href: scope + 'sw.js?v=mobile' },
      addEventListener: (type: string, handler: (event: object) => void) => handlers.set(type, handler),
    },
  });
  return new Promise<Response>(resolve => handlers.get('fetch')!({
    request: { url: scope, method: 'GET', mode: 'navigate' },
    respondWith: resolve,
  }));
}

test('serves the installed start page from the network when available', async () => {
  const live = new Response('versión nueva');
  expect(await navigate(async () => live, new Response('versión guardada'))).toBe(live);
});

test('uses the saved shell when the server is unavailable or responds with 503', async () => {
  for (const network of [
    async () => { throw new Error('offline'); },
    async () => new Response('unavailable', { status: 503 }),
  ]) {
    const response = await navigate(network, new Response('versión guardada'));
    expect(await response.text()).toBe('versión guardada');
  }
});

test('shows a retry page if no saved shell exists', async () => {
  const response = await navigate(async () => { throw new Error('offline'); });
  expect(response.status).toBe(503);
  expect(await response.text()).toContain('Reintentar');
});
