const scope = new URL(self.registration.scope);
const prefix = `pbrawl-mobile-${scope.pathname}-`;
const index = new URL('index.html', scope).href;
// Vite embeds the actual release. An older installed registration may still
// fetch this code at sw.js?v=OLD; that URL must not dictate the new shell.
const buildVersion = '';
let activeKey;

async function isGamePage(response) {
  if (!response?.ok || !response.headers.get('content-type')?.includes('text/html')) return false;
  return (await response.clone().text()).includes('<meta name="pbrawl-app" content="1"');
}

function shellKeys() { return caches.keys().then(keys => keys.filter(key => key.startsWith(prefix))); }

async function shellCache() {
  const key = buildVersion ? prefix + buildVersion : activeKey ?? (await shellKeys()).at(-1);
  return key ? caches.open(key) : undefined;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(new URL('pwa-shell.json', scope), { cache: 'reload' });
    if (!response.ok) throw new Error('Game shell unavailable');
    const { version, files, optionalArt = [] } = await response.json();
    if (!version || !Array.isArray(files)) throw new Error('Invalid game shell');
    if (buildVersion && version !== buildVersion) throw new Error('Incomplete game release');
    const key = prefix + version;
    const request = file => new Request(new URL(file, scope), { cache: 'reload' });
    const page = await fetch(request('index.html'));
    if (!await isGamePage(page)) throw new Error('Pages has not published the game entry point');
    const html = await page.clone().text();
    const code = files.filter(file => file.startsWith('assets/') && /\.(js|css)$/.test(file));
    if (!code.some(file => file.endsWith('.js') && html.includes(file))) {
      throw new Error('The game entry point belongs to another release');
    }
    const cache = await caches.open(key);
    const hits = await Promise.all(code.map(async file => {
      const req = request(file);
      const res = await fetch(req);
      if (!res.ok || res.headers.get('content-type')?.includes('text/html')) {
        throw new Error('Incomplete game assets');
      }
      return [req, res];
    }));
    await Promise.all(hits.map(([req, res]) => cache.put(req, res)));
    await cache.put(index, page);
    // Warm the default alphabet for offline menus; other scripts cache on use.
    const optional = [...files.filter(file => file.startsWith('sim/') ||
      /^assets\/[^/]+-latin-[\w-]{8}\.woff2$/.test(file)), ...optionalArt];
    await Promise.allSettled(optional.map(file =>
      cache.add(new Request(new URL(file, scope), { cache: 'reload', signal: AbortSignal.timeout(6000) }))));
    activeKey = key;
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const current = buildVersion ? prefix + buildVersion : activeKey;
    if (current) {
      const older = (await shellKeys()).filter(key => key !== current);
      // Keep one previous release so tabs already open can load their hashed chunks.
      await Promise.all(older.slice(0, -1).map(key => caches.delete(key)));
    }
    await self.clients.claim();
  })());
});

function retryPage() {
  return new Response(
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PBrawl</title><body style="margin:2rem;background:#10131c;color:white;font:1rem system-ui"><h1>PBrawl</h1><p>Conéctate a Internet para descargar el juego.</p><a style="color:#ffdc65" href="">Reintentar</a></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
}

async function navigate(request) {
  try {
    const response = await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(3500) });
    // When the branch publisher temporarily serves documentation/404, use the
    // last complete release. This includes all legacy installed launch URLs.
    if (await isGamePage(response)) return response;
  } catch { /* Use cached shell. */ }
  const cached = await shellCache().then(cache => cache?.match(index)).catch(() => undefined);
  return await isGamePage(cached) ? cached : retryPage();
}

async function asset(request, path) {
  const cache = await shellCache().catch(() => undefined);
  const cached = await cache?.match(request, { ignoreVary: true });
  if (cached) return cached;
  // Never search earlier releases for mutable art at shared URLs.
  if (/^assets\/[^/]+-[\w-]{8}\.(?:js|css|woff2)$/.test(path)) {
    const keys = await shellKeys().catch(() => []);
    const current = buildVersion ? prefix + buildVersion : activeKey;
    for (const key of keys.reverse()) {
      if (key === current) continue;
      const prior = await caches.open(key).then(c => c.match(request, { ignoreVary: true })).catch(() => undefined);
      if (prior) return prior;
    }
  }
  const response = await fetch(request, { cache: 'no-cache' });
  const type = response.headers.get('content-type') ?? '';
  if (cache && response.ok && !type.includes('text/html')) {
    try { await cache.put(request, response.clone()); } catch { /* storage unavailable */ }
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (path.startsWith('api/') || path === 'api' || path === 'pwa-shell.json') return;
  if (request.mode === 'navigate') {
    if (/\.[a-z0-9]+$/i.test(path) && path !== 'index.html' && path !== 'launch.html') return;
    event.respondWith(navigate(request));
    return;
  }
  if (path.startsWith('assets/') || path.startsWith('sim/')) event.respondWith(asset(request, path));
});
