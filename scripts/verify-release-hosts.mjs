// Read-only verification of a coordinated Pages / Render release. Node 24.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const sha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const localHost = new Set(['localhost', '127.0.0.1', '[::1]']);
const defaults = {
  pages: 'https://eligiusdev.github.io/presidential-brawl/',
  api: 'https://presidential-brawl-api.onrender.com/',
};

function target(base, path, revision) {
  const url = new URL(base);
  if (url.username || url.password || url.search || url.hash ||
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHost.has(url.hostname)))) {
    throw Error('Solo se admiten URLs HTTPS (o HTTP local), sin credenciales ni parámetros.');
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  const result = new URL(path, url);
  result.searchParams.set('verify', revision);
  return result;
}

export async function verifyRelease({ revision, pages = defaults.pages, api = defaults.api, fetcher = fetch }) {
  if (!sha.test(revision ?? '')) throw Error('Indica el SHA completo del commit esperado.');
  const checks = [
    { label: 'GitHub Pages', url: target(pages, 'pwa-shell.json', revision), key: 'version' },
    { label: 'Render', url: target(api, 'health', revision), key: 'revision' },
  ];
  const results = await Promise.all(checks.map(async ({ label, url, key }) => {
    try {
      const response = await fetcher(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(35_000) });
      if (!response.ok) throw Error(`HTTP ${response.status}`);
      if (!/^application\/json\b/i.test(response.headers.get('content-type') ?? '')) throw Error('no devolvió JSON');
      const body = await response.json();
      if (key === 'revision' && body?.status !== 'ok') throw Error('el servidor no anuncia status ok');
      const actual = body?.[key];
      if (!sha.test(typeof actual === 'string' ? actual : '')) throw Error(`no informa un SHA completo en ${key}`);
      if (actual !== revision) throw Error(`informa ${actual}; se esperaba ${revision}`);
      return { label, revision: actual };
    } catch (error) {
      return { label, error: error.message };
    }
  }));
  if (results.some(row => row.error)) {
    throw Error(results.map(row => `${row.label}: ${row.error ?? row.revision}`).join('\n'));
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  verifyRelease({ revision: process.argv[2], pages: process.argv[3], api: process.argv[4] })
    .then(rows => rows.forEach(row => console.log(`${row.label}: ${row.revision}`)))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
