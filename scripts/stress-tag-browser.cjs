// Build the client and Wasm first. Run with PB_CHROME, PB_PLAYWRIGHT and PB_URL set.
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { writeFileSync } = require('node:fs');
const { chromium, devices } = require(process.env.PB_PLAYWRIGHT || 'playwright-core');
const workers = Number(process.env.PB_WORKERS || 3);
const perCase = Number(process.env.PB_RUNS_PER_CASE || 20);
const url = process.env.PB_URL || 'http://127.0.0.1:8290/presidential-brawl/';
const scenarios = (process.env.PB_SCENARIOS || 'touch,rotation,gamepad,keyboard,atlas').split(',');
const firstVariant = Number(process.env.PB_FIRST_VARIANT || 0);
const seedTrace = () => {
  window.__tagTrace = [];
  const add = value => {
    window.__tagTrace.push([Math.round(performance.now()), value]);
    if (window.__tagTrace.length > 150) window.__tagTrace.shift();
  };
  for (const type of ['pointerdown', 'pointerup', 'pointercancel']) document.addEventListener(type, event => {
    const target = event.target?.closest?.('.tag-duel-assist');
    if (target) add(type + ':' + target.getAttribute('aria-label'));
  }, true);
  const last = new WeakMap();
  new MutationObserver(records => {
    for (const {target, attributeName} of records) {
      const value = target.getAttribute(attributeName);
      const label = attributeName + ':' + value;
      if (value != null && last.get(target) !== label) { last.set(target, label); add(label); }
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-atlas-actors', 'data-gesture'] });
};
const results = [];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PB_CHROME, args: [
    '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'
  ] });
  let job = 0;
  async function run() {
    // Reuse the HTTP cache per worker but allocate a new page/match every time.
    const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 844, height: 390 }, serviceWorkers: 'block' });
    while (job < scenarios.length * perCase) {
      const n = job++, scenario = scenarios[n % scenarios.length], variant = firstVariant + Math.floor(n / scenarios.length);
      const start = performance.now();
      const page = await ctx.newPage();
      const row = { id: n + 1, scenario, variant, startupMs: null, responseMs: null, frames: null, errors: [], signals: [] };
      results.push(row);
      page.setDefaultTimeout(9000);
      const at = stage => { row.stage = stage; };
      page.on('pageerror', e => row.errors.push(e.message));
      try {
        await page.addInitScript(seedTrace);
        if (process.env.PB_TOUCH_STALL_MS || process.env.PB_PAD_STALL_MS) await page.addInitScript(() => {
          const raf = window.requestAnimationFrame.bind(window);
          const cancel = window.cancelAnimationFrame.bind(window);
          let id = 0;
          const handles = new Map();
          window.requestAnimationFrame = fn => {
            const key = ++id;
            const gated = t => {
              if (performance.now() < (window.__tagStallUntil || 0)) handles.set(key, raf(gated));
              else { handles.delete(key); fn(t); }
            };
            handles.set(key, raf(gated));
            return key;
          };
          window.cancelAnimationFrame = key => { const handle = handles.get(key); handles.delete(key); if (handle !== undefined) cancel(handle); };
        });
        if (scenario === 'gamepad') await page.addInitScript(() => {
          window.__pads = [0, 1].map(index => ({ index, mapping: 'standard', connected: true,
            axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }));
          Object.defineProperty(navigator, 'getGamepads', { value: () => window.__pads });
          // Some parallel headless tabs are not OS-focused. This simulates a
          // foreground game for controller cases, not real device discovery.
          Object.defineProperty(document, 'hasFocus', { value: () => true });
        });
        await page.addInitScript(({ scenario }) => {
          // Reloads within one test keep edits; separate scenarios start from
          // known settings, even when their worker shares an HTTP cache.
          if (sessionStorage.getItem('pb-tag-test-ready')) return;
          const key = 'presidential_brawl_apex_config_v2';
          if (scenario === 'keyboard') localStorage.setItem(key, JSON.stringify({controls: {p1: {light: ['KeyT']}}}));
          else localStorage.removeItem(key);
          sessionStorage.setItem('pb-tag-test-ready', '1');
        }, { scenario });
        if (scenario === 'atlas') {
          let requests = 0;
          const mode = variant % 4;
          if (mode === 0 || mode === 1) await page.route('**/fighters/kennedy/atlas.json*', async route => {
            requests++;
            if (mode === 0 && requests > 1) { await route.continue(); return; }
            await route.fulfill({status: 404, contentType: 'text/html', body: '<h1>Asset unavailable</h1>'});
          });
          if (mode === 2) await page.route('**/fighters/kennedy/atlas-anime.webp*', route =>
            route.fulfill({status: 200, contentType: 'image/webp', body: 'invalid encoded image'}));
          row.signals.push(['transient', 'missing', 'corrupt', 'normal'][mode]);
        }
        at('menus');
        const entry = new URL(url);
        entry.searchParams.set('perf', '1');
        entry.searchParams.set('perfDetail', '1');
        await page.goto(entry.href);
        await page.getByRole('menuitem', { name: /^Combate/ }).click();
        await page.getByRole('menuitem', { name: /Duelo 3v3/ }).click();
        const selects = page.locator('.tag-duel-selection select');
        await selects.nth(7).selectOption('local');
        if (scenario === 'atlas') await selects.nth(0).selectOption('kennedy');
        const open = page.getByRole('button', { name: 'Empezar duelo' });
        await open.scrollIntoViewIfNeeded();
        at('start');
        const startup = performance.now();
        await open.click();
        const canvas = page.getByLabel('Arena Duelo 3v3');
        await canvas.waitFor({ timeout: 15000 });
        row.startupMs = Math.round(performance.now() - startup);
        const actor = (str, timeout = 4500) => page.waitForFunction(str => document.querySelector('canvas[aria-label="Arena Duelo 3v3"]')
          ?.dataset.atlasActors?.includes(str), str, { timeout });
        const completedGesture = async (seat, action) => {
          await page.waitForFunction(([s, a]) => window.pbTagDiagnostics?.().some(event =>
            event.kind === 'draw' && event.seat === s && event.action === a && event.detail === 'submitted'), [seat, action], { timeout: 6000 });
        };
        const flag = () => canvas.getAttribute('data-atlas-actors');
        const a = slot => page.getByRole('button', { name: new RegExp(`^A${slot}: asistencia o relevo`) });
        const pause = page.getByRole('button', { name: 'Pausa', exact: true });
        const cdp = (scenario === 'touch' || scenario === 'rotation') ? await ctx.newCDPSession(page) : null;
        const touch = (type, touchPoints = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
        const point = async (loc, id) => {
          const r = await loc.boundingBox(); assert(r);
          return { x: r.x + r.width / 2, y: r.y + r.height / 2, id };
        };
        const measure = async (action, check) => {
          const then = performance.now();
          await action();
          await check();
          row.responseMs = Math.round(performance.now() - then);
        };
        await actor(scenario === 'atlas' ? '0:kennedy:' : '0:bolivar:');
        if (scenario === 'touch') {
          at('touch assist');
          const btn = variant % 2 + 1, who = btn === 1 ? 'lincoln' : 'aquiles';
          const hit = await point(a(btn), 1);
          if (process.env.PB_TOUCH_STALL_MS) await page.evaluate(ms => {
            window.addEventListener('pointerup', () => { window.__tagStallUntil = performance.now() + ms; }, { once: true });
          }, Number(process.env.PB_TOUCH_STALL_MS));
          await measure(() => Promise.all([touch('touchStart', [hit]), touch('touchEnd')]), () => completedGesture(0, `assistTap${btn}`));
          row.expectedAssist = who;
          assert((await flag()).includes('0:bolivar:'));
          await a(btn).getByText(/Asist\. [1-4] s/).waitFor();
          at('touch hold');
          await page.waitForFunction(() => !document.querySelector('canvas[aria-label="Arena Duelo 3v3"]')?.dataset.atlasActors?.includes('2:'));
          const other = btn === 1 ? 2 : 1;
          await touch('touchStart', [await point(a(other), 2)]);
          await completedGesture(0, `tagSwap${other}`);
          await actor(`0:${other === 1 ? 'lincoln' : 'aquiles'}:`);
          await touch('touchEnd');
          await page.waitForTimeout(90);
          assert(!(await flag()).includes('2:'));
        } else if (scenario === 'rotation') {
          at('pause and configure');
          await pause.tap();
          await page.getByText('Editar cruceta', { exact: true }).tap();
          const x = 24 + variant % 7, y = 30 + variant % 5, scale = 1.15;
          for (const [label, value] of [['Posición horizontal', x], ['Altura', y], ['Tamaño', scale]]) {
            const control = page.getByRole('slider', { name: new RegExp(label) });
            await control.evaluate((el, next) => {
              Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(next));
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            }, value);
          }
          await page.getByRole('button', { name: 'Continuar', exact: true }).tap();
          const dpad = page.locator('.touch-deck .touch-dpad-custom');
          await dpad.waitFor();
          at('rotate while held');
          await touch('touchStart', [await point(a(1), 1)]);
          await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
          await page.setViewportSize({ width: 390, height: 844 });
          await page.waitForTimeout(350);
          await touch('touchEnd');
          assert((await flag()).includes('0:bolivar:'));
          assert(!(await flag()).includes('2:'));
          const pos = await dpad.evaluate(el => {
            const n = el.getBoundingClientRect(), root = el.parentElement.getBoundingClientRect();
            return { x: el.style.getPropertyValue('--dpad-x'), y: el.style.getPropertyValue('--dpad-y'),
              scale: el.style.getPropertyValue('--dpad-scale'), fits: n.left >= root.left && n.right <= root.right && n.top >= root.top && n.bottom <= root.bottom };
          });
          assert.deepEqual(pos, { x: x + '%', y: y + '%', scale: String(scale), fits: true });
        } else if (scenario === 'gamepad') {
          const press = (seat, bit, value) => page.evaluate(([i, j, pressed]) => { window.__pads[i].buttons[j].pressed = pressed; }, [seat, bit, value]);
          at('gamepad fight');
          await measure(() => press(0, 2, true), () => actor('0:bolivar:jab:'));
          await press(0, 2, false);
          await actor('0:bolivar:guard:');
          const assistButton = variant % 2 === 0 ? 4 : 5;
          at('gamepad p2 assist');
          row.padPulseMs = await page.evaluate(([bit, delay]) => new Promise(resolve => {
            if (delay > 0) window.__tagStallUntil = performance.now() + delay;
            const started = performance.now();
            const button = window.__pads[1].buttons[bit];
            button.pressed = true;
            setTimeout(() => { button.pressed = false; resolve(Math.round(performance.now() - started)); }, 100);
          }), [assistButton, Number(process.env.PB_PAD_STALL_MS || 0)]);
          await completedGesture(1, `assistTap${assistButton - 3}`);
          at('gamepad pause');
          await press(0, 9, true);
          await page.getByRole('heading', { name: 'Duelo en pausa' }).waitFor();
          await press(0, 9, false);
          await page.waitForTimeout(120);
          await press(0, 9, true);
          await page.getByRole('heading', { name: 'Duelo en pausa' }).waitFor({ state: 'hidden' });
          await press(0, 9, false);
        } else if (scenario === 'keyboard') {
          at('remapped keyboard after pause');
          await pause.click();
          await page.getByRole('button', { name: 'Continuar', exact: true }).click();
          await measure(() => page.keyboard.down('KeyT'), () => actor('0:bolivar:jab:'));
          await page.keyboard.up('KeyT');
        } else {
          at('atlas recovery');
          const fallback = variant % 4 === 1 || variant % 4 === 2;
          assert.equal((await flag()).includes('0:kennedy:fallback:'), fallback);
          if (!fallback) await actor('0:kennedy:guard:');
          await page.keyboard.down('KeyJ');
          await actor(fallback ? '0:kennedy:fallback:sig' : '0:kennedy:jab:');
          await page.keyboard.up('KeyJ');
        }
        at('frame sample');
        row.frames = await page.evaluate(() => new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('render cadence sample timed out')), 5500);
          let prior;
          const times = [];
          const frame = t => {
            if (prior !== undefined) times.push(t - prior);
            prior = t;
            if (times.length >= 15) { clearTimeout(timer); resolve(times); } else requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        }));
        assert.deepEqual(row.errors, []);
        row.status = 'pass';
      } catch (error) {
        row.status = 'fail';
        row.failure = String(error.message).slice(0, 650);
        row.trace = await page.evaluate(() => window.__tagTrace?.slice(-100)).catch(() => undefined);
      }
      row.diagnostics = await page.evaluate(() => window.pbTagDiagnostics?.()).catch(() => undefined);
      row.durationMs = Math.round(performance.now() - start);
      console.log(JSON.stringify({ ...row, diagnostics: row.diagnostics?.filter(item => ['input','sim','draw','drop'].includes(item.kind)), trace: row.trace?.slice(-4), frames: row.frames?.length ?? 0 }));
      writeFileSync(process.env.PB_REPORT || '/tmp/pb-tag-stress.json', JSON.stringify(results, null, 2));
      await page.close();
    }
    await ctx.close();
  }
  await Promise.all(Array.from({ length: workers }, run));
  await browser.close();
  if (results.some(row => row.status !== 'pass')) process.exitCode = 1;
})().catch(error => { console.error(error); process.exit(1); });
