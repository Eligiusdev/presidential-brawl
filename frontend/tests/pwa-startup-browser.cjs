// Real-browser smoke for a built PWA. Run with PB_CHROME and PB_PLAYWRIGHT.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createReadStream, statSync } = require('node:fs');
const { resolve, sep, extname } = require('node:path');
const { once } = require('node:events');
const { chromium, devices } = require(process.env.PB_PLAYWRIGHT || 'playwright-core');

const dist = resolve(process.env.PB_DIST || 'frontend/dist');
const base = process.env.PB_BASE || '/presidential-brawl/';
const diagnosis = process.env.PB_REPORT_BASELINE === '1';
assert(base.startsWith('/') && base.endsWith('/'));
const contentTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png' };
let releaseCover;
let holdTitleArt = true;
const delayedCover = new Promise(resolve => { releaseCover = resolve; });

const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (!pathname.startsWith(base)) return res.writeHead(404).end();
  const relative = pathname.slice(base.length);
  if (relative === 'assets/stages/narino-night.webp' && holdTitleArt) await delayedCover;
  const file = resolve(dist, relative && extname(relative) ? relative : 'index.html');
  if (!file.startsWith(dist + sep)) return res.writeHead(400).end();
  try {
    const stats = statSync(file);
    res.writeHead(200, {
      'Content-Type': contentTypes[extname(file)] || 'application/octet-stream',
      'Content-Length': stats.size,
      'Cache-Control': extname(file) === '.html' || relative === 'sw.js' ? 'no-cache' : 'max-age=600',
    });
    const stream = createReadStream(file);
    res.once('close', () => stream.destroy());
    stream.pipe(res);
  } catch { res.writeHead(404).end(); }
});

async function coverState(page) {
  return page.evaluate(() => {
    const cover = document.querySelector('.apex-title');
    const canvas = document.querySelector('.apex-frame > .apex-arena');
    return {
      color: getComputedStyle(cover).backgroundColor,
      canvasDisplay: getComputedStyle(canvas).display,
      canvasDraws: window.pbCanvasDraws,
      path: location.pathname,
    };
  });
}

async function checkedCover(page, label) {
  const result = await coverState(page);
  assert.equal(result.color, 'rgb(11, 14, 23)', label);
  assert.equal(result.canvasDisplay, 'none', label);
  console.log(label, JSON.stringify(result));
  return result;
}

(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const start = new URL(base, `http://127.0.0.1:${server.address().port}`);
  const browser = await chromium.launch({ executablePath: process.env.PB_CHROME,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const mobile = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 844, height: 390 } });
    await mobile.addInitScript(() => {
      window.pbCanvasDraws = 0;
      const drawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (...args) {
        if (this.canvas.matches('.apex-frame > .apex-arena')) window.pbCanvasDraws++;
        return drawImage.apply(this, args);
      };
    });
    const page = await mobile.newPage();
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on('pageerror', exception => errors.push(exception.message));
    const artRequest = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/narino-night.webp'));
    await page.goto(start.href, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Pantalla de título').waitFor();
    await artRequest;
    if (diagnosis) {
      await page.waitForFunction(() => window.pbCanvasDraws > 0);
      const baseline = await coverState(page);
      assert.equal(baseline.color, 'rgba(0, 0, 0, 0)');
      assert.notEqual(baseline.canvasDisplay, 'none');
      console.log('baseline title with delayed art', JSON.stringify(baseline));
      return;
    }
    const cold = await checkedCover(page, 'cold title with delayed art');
    assert.equal(cold.canvasDraws, 0);
    holdTitleArt = false;
    releaseCover();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
      }
      const old = await caches.open(`pbrawl-mobile-${location.pathname}-obsolete-e2e`);
      await old.put(new URL('index.html', location.href), new Response(
        '<meta name="pbrawl-app" content="1"><h1>Build obsoleta</h1>',
        { headers: { 'Content-Type': 'text/html' } },
      ));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByLabel('Pantalla de título').waitFor();
    await checkedCover(page, 'warm reload with an older cache present');

    await page.getByRole('menuitem', { name: /Combate/ }).click();
    await page.getByRole('menu', { name: 'Modos de combate' }).waitFor();
    await checkedCover(page, 'combat menu');
    // Enter a real local fight and use browser Back to exercise the retained
    // GameLayout canvas. The client must hide that canvas on the cover route.
    await page.getByRole('menuitem', { name: /Combate local/ }).click();
    await page.getByRole('button', { name: /Elegir escenario/ }).click();
    await page.getByRole('button', { name: /pelear/i }).click();
    await page.waitForFunction(() => {
      const el = document.querySelector('.apex-frame > .apex-arena');
      return location.pathname.endsWith('/play') && getComputedStyle(el).display !== 'none';
    });
    await page.evaluate((root) => {
      history.pushState(history.state, '', root);
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    }, base);
    await page.getByLabel('Pantalla de título').waitFor();
    await page.waitForFunction(root => location.pathname === root && document.querySelector('[data-static-cover] .apex-title'), base);
    await checkedCover(page, 'returned to home from an active local fight');

    await mobile.setOffline(true);
    await page.goto(new URL('launch.html', start).href, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Pantalla de título').waitFor();
    const offline = await checkedCover(page, 'offline legacy install URL');
    assert.equal(offline.path, base, 'legacy icon URL resolves to canonical home');
    assert.deepEqual(errors, []);
  } finally {
    releaseCover();
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  releaseCover();
  server.close();
});
