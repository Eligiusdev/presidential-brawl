import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';

const worker = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/presidential-brawl/';

function navigate(network: () => Promise<Response>, cached?: Response, path = '') {
  const handlers = new Map<string, (event: object) => void>();
  runInNewContext(worker, {
    URL,
    Response,
    AbortSignal,
    fetch: network,
    caches: { open: async () => ({ match: async () => cached }) },
    self: {
      registration: { scope },
      location: { href: scope + 'sw.js?v=mobile' },
      addEventListener: (type: string, handler: (event: object) => void) => handlers.set(type, handler),
    },
  });
  return new Promise<Response>(resolve => handlers.get('fetch')!({
    request: { url: scope + path, method: 'GET', mode: 'navigate' },
    respondWith: resolve,
  }));
}

function gamePage() {
  return new Response('<meta name="pbrawl-app" content="1"><div id="root"></div>', {
    headers: { 'Content-Type': 'text/html' },
  });
}

test('serves the installed start page from the network when available', async () => {
  const live = gamePage();
  expect(await navigate(async () => live, gamePage())).toBe(live);
});

test('uses the saved shell when the server is unavailable or responds with 503', async () => {
  for (const network of [
    async () => { throw new Error('offline'); },
    async () => new Response('unavailable', { status: 503 }),
    async () => new Response('wiki', { headers: { 'Content-Type': 'text/html' } }),
  ]) {
    const response = await navigate(network, gamePage());
    expect(await response.text()).toContain('pbrawl-app');
  }
});

test('shows a retry page if no saved shell exists', async () => {
  const response = await navigate(async () => { throw new Error('offline'); });
  expect(response.status).toBe(503);
  expect(await response.text()).toContain('Reintentar');
});

test('reopens the direct game entry when its network response is documentation', async () => {
  const response = await navigate(
    async () => new Response('<h1>Wiki</h1>', { headers: { 'Content-Type': 'text/html' } }),
    gamePage(),
    'index.html',
  );
  expect(await response.text()).toContain('pbrawl-app');
});

test('keeps the manifest launcher available offline without changing install identity', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'));
  const launchPath = new URL(manifest.start_url, scope).pathname.slice(new URL(scope).pathname.length);
  expect(new URL(manifest.id, scope).href).toBe(scope);
  expect(manifest.display).toBe('fullscreen');
  expect(manifest.orientation).toBe('landscape');
  const launcher = readFileSync(new URL('../public/launch.html', import.meta.url), 'utf8');
  const response = await navigate(async () => { throw new Error('offline'); }, new Response(launcher), launchPath);
  expect(await response.text()).toContain('href="./index.html"');
});
