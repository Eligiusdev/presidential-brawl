const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PB_PLAYWRIGHT || 'playwright-core');
const configKey = 'presidential_brawl_apex_config_v2';
const baseURL = process.env.PB_URL || 'http://127.0.0.1:38591/';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PB_CHROME, args: [
    '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'
  ] });
  try {
    const context = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 844, height: 390 }, serviceWorkers: 'block' });
    await context.addInitScript(key => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ controls: { touchMode: 'on' }, audio: { muted: true } }));
    }, configKey);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    const cdp = await context.newCDPSession(page);
    const point = async (locator, id) => {
      const rect = await locator.boundingBox(); assert(rect);
      return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2), id };
    };
    const touch = (type, touchPoints = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const config = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)).controls, configKey);
    const openEditor = async () => {
      await page.goto(new URL('config', baseURL).href);
      await page.getByRole('tab', { name: 'Controles', exact: true }).click();
      await page.getByRole('button', { name: 'Editar pantalla completa' }).click();
      const dialog = page.getByRole('dialog', { name: 'Editar controles táctiles' });
      await dialog.waitFor();
      return dialog;
    };
    const by = (root, action) => root.locator(`[data-touch-control="${action}"]`);
    const drag = async (dialog, action, x, y) => {
      const preview = await dialog.locator('.touch-deck').boundingBox(); assert(preview);
      await touch('touchStart', [await point(by(dialog, action), 1)]);
      await touch('touchMove', [{ x: Math.round(preview.x + preview.width * x), y: Math.round(preview.y + preview.height * (1-y)), id: 1 }]);
      await touch('touchEnd');
      await by(dialog, action).locator('xpath=self::*[contains(@class,"touch-positioned")]').waitFor();
    };
    let editor = await openEditor();
    const otherDirection = await by(editor, 'right').boundingBox();
    await drag(editor, 'left', .32, .36);
    await drag(editor, 'light', .67, .36);
    assert.deepEqual(await by(editor, 'right').boundingBox(), otherDirection, 'moving left also moved right');
    assert.equal((await config()).touchButtons, undefined, 'draft saved before clicking Guardar');
    await editor.getByRole('button', { name: 'Vista L · M · H · S', exact: true }).click();
    await drag(editor, 'special', .84, .57);
    await editor.getByRole('button', { name: 'Guardar', exact: true }).click();
    const saved = (await config()).touchButtons;
    for (const action of ['left', 'light', 'special']) assert(saved[action]);
    assert(!saved.right);

    await page.setViewportSize({ width: 390, height: 844 });
    editor = await openEditor();
    const preview = await editor.locator('.touch-deck').boundingBox(); assert(preview);
    for (const action of ['left', 'light']) {
      const rect = await by(editor, action).boundingBox(); assert(rect);
      assert(rect.x >= preview.x && rect.y >= preview.y && rect.x + rect.width <= preview.x + preview.width && rect.y + rect.height <= preview.y + preview.height, action);
    }
    await editor.getByRole('combobox', { name: 'Control a editar' }).selectOption('left');
    await editor.getByRole('button', { name: 'Restablecer este control', exact: true }).click();
    assert(!(await by(editor, 'left').getAttribute('class')).includes('touch-positioned'));
    await editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
    assert.deepEqual((await config()).touchButtons, saved, 'cancel changed saved controls');

    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(new URL('select?stage=0&p1=bolivar&p2=robinson&ai=0&mode=versus', baseURL).href);
    await page.getByRole('button', { name: 'Elegir escenario' }).click();
    await page.getByRole('button', { name: '¡Pelear!', exact: true }).click();
    const deck = page.getByLabel('Controles táctiles', { exact: true });
    await by(deck, 'light').waitFor();
    for (const action of ['left', 'light']) assert((await by(deck, action).getAttribute('class')).includes('touch-positioned'));
    const left = await point(by(deck, 'left'), 1), light = await point(by(deck, 'light'), 2);
    await touch('touchStart', [left, light]);
    for (const action of ['left', 'light']) assert.equal(await by(deck, action).getAttribute('aria-pressed'), 'true');
    await touch('touchEnd');
    for (const action of ['left', 'light']) assert.equal(await by(deck, action).getAttribute('aria-pressed'), 'false');

    await page.goto(new URL('tag', baseURL).href);
    await page.getByRole('button', { name: 'Empezar duelo' }).click();
    await page.getByLabel('Arena Duelo 3v3', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Pausa', exact: true }).click();
    await page.getByRole('button', { name: 'Editar botones individuales', exact: true }).click();
    editor = page.getByRole('dialog', { name: 'Editar controles táctiles', exact: true });
    await editor.waitFor();
    await drag(editor, 'jump', .43, .3);
    await editor.getByRole('button', { name: 'Guardar', exact: true }).click();
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    assert((await by(deck, 'jump').getAttribute('class')).includes('touch-positioned'));
    assert((await by(deck, 'special').getAttribute('class')).includes('touch-positioned'));
    assert.deepEqual(errors, []);
    console.log('PASS: independent drag, rotation, cancel, reload, multitouch and 3v3 pause.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
