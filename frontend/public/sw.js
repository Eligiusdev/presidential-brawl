const scope = new URL(self.registration.scope);
const prefix = `pbrawl-mobile-${scope.pathname}-`;
const index = new URL('index.html', scope).href;
const launch = new URL('launch.html', scope).href;
let activeCache;
let activeKey;

async function isGamePage(response) {
  if (!response?.ok || !response.headers.get('content-type')?.includes('text/html')) return false;
  return (await response.clone().text()).includes('<meta name="pbrawl-app" content="1"');
}

async function shellCache() {
  if (activeCache) return activeCache;
  const version = new URL(self.location.href).searchParams.get('v');
  if (version) return caches.open(prefix + version);
  const keys = await caches.keys();
  const key = keys.filter(name => name.startsWith(prefix)).at(-1);
  return key ? caches.open(key) : undefined;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(new URL('pwa-shell.json', scope), { cache: 'reload' });
    if (!response.ok) throw new Error('Game shell unavailable');
    const { version, files } = await response.json();
    const expected = new URL(self.location.href).searchParams.get('v');
    if (!version || !Array.isArray(files)) throw new Error('Invalid game shell');
    if (expected && version !== expected) throw new Error('Incomplete game release');
    activeKey = prefix + version;
    const cache = await caches.open(activeKey);
    const request = file => new Request(new URL(file, scope), { cache: 'reload' });
    const page = await fetch(request('index.html'));
    if (!await isGamePage(page)) throw new Error('Pages has not published the game entry point');
    const html = await page.clone().text();
    if (!files.some(file => file.endsWith('.js') && file.startsWith('assets/') && html.includes(file))) {
      throw new Error('The game entry point belongs to another release');
    }
    await cache.addAll(files.filter(file => file.startsWith('assets/') && /\.(js|css)$/.test(file)).map(request));
    await cache.put(index, page);
    await cache.add(request('launch.html'));
    activeCache = cache;
    await Promise.allSettled(files.filter(file => file.startsWith('sim/')).map(file =>
      cache.add(new Request(new URL(file, scope), { cache: 'reload', signal: AbortSignal.timeout(6000) }))));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    if (activeKey) {
      const keys = await caches.keys();
      await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== activeKey).map(key => caches.delete(key)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (path.startsWith('api/') || path === 'api' || path === 'pwa-shell.json') return;
  if (request.mode === 'navigate') {
    if (path === 'launch.html') {
      event.respondWith((async () => {
        const cached = await shellCache().then(cache => cache?.match(launch)).catch(() => undefined);
        if (cached) return cached;
        return fetch(request);
      })());
      return;
    }
    if (/\.[a-z0-9]+$/i.test(path) && path !== 'index.html') return;
    event.respondWith((async () => {
      try {
        const response = await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(3500) });
        if (await isGamePage(response)) return response;
      } catch { /* Use the saved application shell. */ }
      const cached = await shellCache().then(cache => cache?.match(index)).catch(() => undefined);
      if (await isGamePage(cached)) return cached;
      return new Response(
        '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PBrawl</title><body style="margin:2rem;background:#10131c;color:white;font:1rem system-ui"><h1>PBrawl</h1><p>Conéctate a Internet para descargar el juego.</p><a style="color:#ffdc65" href="">Reintentar</a></body></html>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      );
    })());
    return;
  }
  if (!path.startsWith('assets/') && !path.startsWith('sim/')) return;
  event.respondWith((async () => {
    const cache = await shellCache();
    const cached = await cache?.match(request, { ignoreVary: true });
    if (cached) return cached;
    const response = await fetch(request);
    const type = response.headers.get('content-type') ?? '';
    if (cache && response.ok && !type.includes('text/html')) {
      try { await cache.put(request, response.clone()); } catch { /* storage unavailable */ }
    }
    return response;
  })());
});
