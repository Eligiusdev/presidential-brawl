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
    caches: { keys: async () => ['pbrawl-mobile-/presidential-brawl/-mobile'], open: async () => ({ match: async () => cached }) },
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


test('keeps the installed URL and app identity stable', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'));
  expect(new URL(manifest.id, scope).href).toBe(scope);
  expect(new URL(manifest.start_url, scope).href).toBe(scope + 'launch.html');
  expect(manifest.display).toBe('fullscreen');
  expect(manifest.orientation).toBe('landscape');
});

test('old icons at launch.html get the current game, or the shared shell offline', async () => {
  const live = gamePage();
  expect(await navigate(async () => live, gamePage(), 'launch.html?from=icon')).toBe(live);
  const offline = await navigate(async () => { throw new Error('offline'); }, gamePage(), 'launch.html');
  expect(await offline.text()).toContain('pbrawl-app');
});

async function install(atURL: string, published: string, assetIsHtml = false) {
  const handlers = new Map<string, (event: object) => void>();
  const stored = new Map();
  let skips = 0;
  const path = 'assets/index-abcdef12.js';
  runInNewContext(worker.replace("const buildVersion = '';", "const buildVersion = 'release-new';"), {
    URL, Response, Request, AbortSignal,
    fetch: async (ref: Request | URL) => {
      const url = ref instanceof Request ? ref.url : ref.href;
      if (url.endsWith('/pwa-shell.json')) return Response.json({ version: published, files: [path] });
      if (url.endsWith('/index.html')) return new Response('<meta name="pbrawl-app" content="1">' + path, {
        headers: { 'Content-Type': 'text/html' },
      });
      return new Response('bundle', { headers: { 'Content-Type': assetIsHtml ? 'text/html' : 'text/javascript' } });
    },
    caches: { open: async () => ({ put: async (key: Request | string, val: Response) => { stored.set(key instanceof Request ? key.url : key, val); } }) },
    self: { registration: { scope }, location: { href: atURL }, skipWaiting: async () => { skips++; },
      addEventListener: (type: string, handler: (event: object) => void) => handlers.set(type, handler) },
  });
  await new Promise<void>(resolve => handlers.get('install')!({ waitUntil: resolve }));
  return { stored, skips };
}

test('a legacy SW URL can install the current build once its shell is coherent', async () => {
  const result = await install(scope + 'sw.js?v=old', 'release-new');
  expect(result.skips).toBe(1);
  expect(result.stored.has(scope + 'index.html')).toBe(true);
});

test('never takes control when Pages mixes release files or serves HTML for a bundle', async () => {
  await expect(install(scope + 'sw.js?v=old', 'release-old')).rejects.toThrow('Incomplete game release');
  await expect(install(scope + 'sw.js', 'release-new', true)).rejects.toThrow('Incomplete game assets');
});
