import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyRelease } from './verify-release-hosts.mjs';

const revision = 'a'.repeat(40);
const json = data => Response.json(data);
const healthy = { status: 'ok', revision };
const mock = ({ server = json(healthy), pages = json({version: revision}) } = {}) => async (url, options) => {
  assert.equal(url.searchParams.get('verify'), revision);
  assert.equal(options.redirect, 'error');
  assert.equal(options.cache, 'no-store');
  if (url.pathname === '/presidential-brawl/pwa-shell.json') return pages;
  assert.equal(url.pathname, '/health');
  return server;
};

test('confirms two matching revisions and preserves the Pages project path', async () => {
  assert.deepEqual(await verifyRelease({revision, fetcher: mock()}), [
    {label: 'GitHub Pages', revision}, {label: 'Render', revision},
  ]);
});

test('distinguishes stale builds, missing revisions and an HTTP outage', async () => {
  const stale = 'b'.repeat(40);
  await assert.rejects(verifyRelease({ revision, fetcher: mock({
    pages: json({version: stale}), server: json({status: 'ok'}),
  }) }), /GitHub Pages: informa b{40}[\s\S]*Render: no informa un SHA completo/);
  await assert.rejects(verifyRelease({ revision, fetcher: mock({server: new Response('offline', {status: 503})}) }), /Render: HTTP 503/);
});

test('stops on HTML, unhealthy servers and unsupported URLs', async () => {
  await assert.rejects(verifyRelease({ revision, fetcher: mock({server: new Response('<p>App</p>')}) }), /Render: no devolvió JSON/);
  await assert.rejects(verifyRelease({ revision, fetcher: mock({server: json({status: 'error', revision})}) }), /Render: el servidor no anuncia status ok/);
  for (const api of ['file:///tmp', 'http://example.com', 'https://user:secret@example.com']) {
    await assert.rejects(verifyRelease({ revision, api, fetcher: mock() }), /URLs HTTPS/);
  }
  await assert.rejects(verifyRelease({ revision: 'a123', fetcher: mock() }), /SHA completo/);
});
