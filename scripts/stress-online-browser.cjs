// Run against the production build on a controlled LOCAL backend; never on Render.
const { chromium, devices } = require(process.env.PB_PLAYWRIGHT || 'playwright-core');
const { strict: assert } = require('node:assert');
const { writeFileSync } = require('node:fs');
const base = new URL(process.env.PB_ONLINE_URL || 'http://127.0.0.1:18625/');
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'This stress harness is loopback-only.');
const rows = [], count = Number(process.env.PB_BROWSER_RUNS || 10);
const output = process.env.PB_BROWSER_REPORT || '/tmp/pb-online-browser.json';
const disconnectCopy = process.env.PB_BROWSER_DISCONNECT_COPY === '1';
const ms = (start) => +(performance.now() - start).toFixed(2);
const mobile = { ...devices['Pixel 7'], viewport: { width: 844, height: 390 }, serviceWorkers: 'block' };
const perfRow = async (page, label) => page.locator('.performance-panel > div').filter({ hasText: label })
  .evaluate(el => (el.textContent || '').match(/([\d.]+)\s*\/\s*([\d.]+)\s*\((\d+)\)/)?.slice(1).map(Number));

async function play(browser, id) {
  const row = { id, pass: false, stage: 'navigate', ms: {}, perf: {}, errors: [] };
  rows.push(row);
  const start = performance.now();
  const hostContext = await browser.newContext(mobile);
  const guestContext = await browser.newContext(mobile);
  const host = await hostContext.newPage(), guest = await guestContext.newPage();
  const pages = [host, guest];
  for (const page of pages) {
    page.setDefaultTimeout(10_000);
    page.on('pageerror', error => row.errors.push(String(error.message).slice(0, 160)));
    await page.addInitScript(() => localStorage.setItem('presidential_brawl_apex_config_v2', JSON.stringify({
      match: { stocks: 1 }, controls: { touchMode: 'on', touchMovement: 'buttons' },
    })));
  }
  const section = p => p.getByLabel('Selección en línea', { exact: true });
  const arena = p => p.getByRole('region', { name: 'Combate en línea', exact: true });
  try {
    await Promise.all(pages.map(p => p.goto(new URL('online?perf=1&perfDetail=1', base).href, { waitUntil: 'domcontentloaded' })));
    await Promise.all(pages.map(p => p.getByRole('heading', { name: /salas online/i }).waitFor({ state: 'visible' })));
    row.stage = 'lobby';
    let t = performance.now();
    await host.getByRole('radio', { name: 'Privada', exact: true }).click();
    await host.getByRole('radio', { name: /^2\b/ }).click();
    await host.getByRole('button', { name: 'Crear sala', exact: true }).click();
    const code = await section(host).locator('.ob-room-value').innerText();
    await guest.locator('#online-join-code').fill(code);
    await guest.getByRole('button', { name: 'Entrar', exact: true }).click();
    assert.equal(await section(guest).locator('.ob-room-value').innerText(), code);
    row.ms.lobby = ms(t);
    await host.locator('button.ob-tile').filter({ hasText: /Bolívar/ }).first().click();
    await guest.locator('button.ob-tile').filter({ hasText: id % 2 ? /Kennedy/ : /Lincoln/ }).first().click();
    await Promise.all(pages.map(p => p.getByRole('button', { name: 'ESTOY LISTO', exact: true }).click()));
    await host.getByRole('button', { name: 'Elegir escenario', exact: true }).click();
    row.stage = 'start';
    t = performance.now();
    await host.getByRole('button', { name: '¡Pelear!', exact: true }).click({ timeout: 15_000 });
    await Promise.all(pages.map(p => arena(p).getByLabel('Arena multijugador').waitFor({ state: 'visible', timeout: 15_000 })));
    row.ms.start = ms(t);
    await arena(guest).getByRole('button', { name: 'Golpe normal', exact: true }).waitFor();
    row.stage = 'touch';
    await guest.waitForTimeout(260);
    t = performance.now();
    await arena(guest).getByRole('button', { name: 'Golpe normal', exact: true }).tap();
    const confirm = guest.locator('.performance-panel > div').filter({ hasText: 'Toque a confirmación del servidor' });
    await confirm.waitFor({ state: 'visible', timeout: 9_000 });
    row.ms.tapUntilUIPoll = ms(t);
    for (const [key, label] of Object.entries({
      ack: 'Toque a confirmación del servidor', visual: 'Toque L a primera animación dibujada',
      frame: 'Intervalo entre cuadros', ping: 'Ping WebSocket', wire: 'Intervalo entre estados recibidos',
    })) {
      const item = guest.locator('.performance-panel > div').filter({ hasText: label });
      if ((await item.count()) > 0) row.perf[key] = await perfRow(guest, label);
    }
    assert.ok(row.perf.ack?.[2] > 0, 'Missing app-reported authoritative-input ack');
    if (disconnectCopy) {
      row.stage = 'disconnect';
      t = performance.now();
      await hostContext.close();
      const results = guest.getByRole('region', { name: 'Posiciones', exact: true });
      const notice = arena(guest).getByRole('status', { name: 'Estado de conexión del combate', exact: true })
        .getByText('Tu rival perdió la conexión. Puede volver a la partida.', { exact: true });
      await notice.waitFor({ timeout: 10_000 });
      row.ms.disconnectNotice = ms(t);
      assert.equal(await results.isVisible(), false, 'Connection notice must precede standings');
      await results.waitFor({ timeout: 30_000 });
      row.ms.disconnect = ms(t);
      assert.equal(await notice.isVisible(), false, 'Connection notice must clear when standings appear');
      const copy = results.getByRole('button', { name: 'Copiar resumen del duelo', exact: true });
      await guestContext.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base.origin });
      row.stage = 'copy after disconnect';
      await copy.click();
      await guest.getByText('Resumen copiado', { exact: true }).waitFor();
      const pasted = await guest.evaluate(() => navigator.clipboard.readText());
      const summary = JSON.parse(pasted);
      assert.equal(summary.end, 'disconnected');
      assert.ok(summary.samples.touchToServerConfirmationMs, 'Server ACK sample disappeared on disconnect');
      assert.ok(summary.samples.frameIntervalMs, 'Frame timing sample disappeared on disconnect');
      row.copiedKeys = Object.keys(summary.samples);
      row.stage = 'complete';
      row.pass = row.errors.length === 0;
      if (!row.pass) row.error = 'Client pageerror';
      return;
    }
    row.stage = 'finish';
    await host.bringToFront();
    await host.evaluate(() => document.activeElement?.blur());
    t = performance.now();
    await host.keyboard.down('a');
    try {
      await Promise.all(pages.map(p => p.getByRole('region', { name: 'Posiciones', exact: true }).waitFor({ timeout: 15_000 })));
    } finally {
      await host.keyboard.up('a');
    }
    row.ms.finish = ms(t);
    const rankings = await Promise.all(pages.map(p => p.getByRole('region', { name: 'Posiciones', exact: true }).locator('ol li').allTextContents()));
    assert.equal(rankings[0].length, 2);
    assert.deepEqual(rankings.map(items => items.map(item => item.trim().slice(0, 2))), [rankings[0].map(item => item.trim().slice(0, 2)), rankings[0].map(item => item.trim().slice(0, 2))]);
    const rematch = id % 2 === 1;
    const label = rematch ? 'Revancha' : 'Cambiar personaje';
    row.stage = rematch ? 'rematch' : 'reselect';
    t = performance.now();
    await host.getByRole('button', { name: label, exact: true }).click();
    await guest.getByText(rematch ? 'Tu rival quiere la revancha.' : 'Tu rival quiere cambiar de personaje.', { exact: true }).waitFor();
    await guest.getByRole('button', { name: label, exact: true }).click();
    if (rematch) {
      await Promise.all(pages.map(p => p.getByRole('region', { name: 'Posiciones', exact: true }).waitFor({ state: 'hidden' })));
      await Promise.all(pages.map(p => arena(p).getByLabel('Arena multijugador').waitFor({ state: 'visible' })));
    } else {
      await Promise.all(pages.map(p => section(p).waitFor({ state: 'visible' })));
      assert.equal(await section(host).locator('.ob-room-value').innerText(), code);
      assert.equal(await section(guest).locator('.ob-room-value').innerText(), code);
    }
    row.ms[row.stage] = ms(t);
    row.stage = 'complete';
    row.pass = row.errors.length === 0;
    if (!row.pass) row.error = 'Client pageerror';
  } catch (error) {
    row.error = String(error.message).slice(0, 300);
  } finally {
    row.ms.total = ms(start);
    console.log(JSON.stringify(row));
    writeFileSync(output, JSON.stringify(rows, null, 2));
    await Promise.all([hostContext.close(), guestContext.close()]);
  }
}

(async () => {
  assert.equal((await (await fetch(new URL('/health', base))).json()).status, 'ok', 'The Go backend must serve this build.');
  const browser = await chromium.launch({ executablePath: process.env.PB_CHROME, args: [
    '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage',
  ] });
  try {
    for (let id = 1; id <= count; id++) await play(browser, id);
    console.log(`online browser: ${rows.filter(r => r.pass).length}/${rows.length}`);
    if (rows.some(r => !r.pass)) process.exitCode = 1;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
