import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { verifyPwaArtifact } from './verify-pwa-artifact.mjs';

const wasm = Buffer.from('0061736d01000000', 'hex');
const sha256 = createHash('sha256').update(wasm).digest('hex');
const version = 'abcdef';
const base = '/presidential-brawl/';
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pb-artifact-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const write = (file, content) => {
    const dest = join(dir, file);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, content);
  };
  const entry = src => `<!doctype html><meta name="pbrawl-app" content="1"><link rel="manifest" href="${base}manifest.json"><script type="module" src="${src}"></script>`;
  const files = [
    'index.html', 'launch.html', 'manifest.json', 'app-icon-192.png', 'app-icon-512.png',
    `sim/sim.wasm?v=${version}`, `sim/wasm_exec.js?v=${version}`, 'assets/index-y12ab.js',
  ];
  for (const file of ['index.html', 'launch.html']) write(file, entry(base + 'assets/index-y12ab.js'));
  write('assets/index-y12ab.js', 'export {};');
  write('sw.js', `const buildVersion = "${version}";`);
  write('pwa-shell.json', JSON.stringify({ version, files }));
  for (const dim of [192, 512]) {
    const stub = Buffer.alloc(33);
    Buffer.from('89504e470d0a1a0a', 'hex').copy(stub);
    stub.write('IHDR', 12);
    stub.writeUInt32BE(dim, 16);
    stub.writeUInt32BE(dim, 20);
    write(`app-icon-${dim}.png`, stub);
  }
  write('manifest.json', JSON.stringify({
    name: 'PBrawl', short_name: 'PB', scope: './', id: './',
    start_url: './launch.html', display: 'fullscreen', icons: [192, 512].map(dim =>
      ({ src: `./app-icon-${dim}.png`, sizes: `${dim}x${dim}`, type: 'image/png' })),
  }));
  write('sim/sim.wasm', wasm);
  write('sim/wasm_exec.js', '/* fixture */');
  write('sim/manifest.json', JSON.stringify({ version, bytes: wasm.length, sha256 }));
  return { dir, write, files, entry };
}

test('validates a versioned artifact at a project subpath', t => {
  const { dir } = fixture(t);
  assert.deepEqual(verifyPwaArtifact(dir, base, version), {
    base, version, files: 8, wasm: { bytes: wasm.length, sha256 }, strictRelease: true,
  });
});

test('rejects missing JS and mismatched service-worker release', t => {
  const { dir, write } = fixture(t);
  write('sw.js', 'const buildVersion = "viejaversion";');
  assert.throws(() => verifyPwaArtifact(dir, base, version), /Worker y shell/);
  write('sw.js', `const buildVersion = "${version}";`);
  unlinkSync(join(dir, 'assets/index-y12ab.js'));
  assert.throws(() => verifyPwaArtifact(dir, base, version), /index-y12ab\.js/);
});

test('rejects stale installed-page bundles and an incorrect Wasm digest', t => {
  const { dir, write, entry, files } = fixture(t);
  write('assets/old.js', 'export {};');
  write('pwa-shell.json', JSON.stringify({ version, files: [...files, 'assets/old.js'] }));
  write('launch.html', entry(base + 'assets/old.js'));
  assert.throws(() => verifyPwaArtifact(dir, base, version), /bundles distintos/);
  write('launch.html', entry(base + 'assets/index-y12ab.js'));
  write('sim/manifest.json', JSON.stringify({ version, bytes: wasm.length, sha256: '0'.repeat(64) }));
  assert.throws(() => verifyPwaArtifact(dir, base, version), /manifiesto Wasm/);
});

test('rejects resources from outside the release scope', t => {
  const { dir, write, files } = fixture(t);
  write('pwa-shell.json', JSON.stringify({ version, files: [...files, 'https://elsewhere.invalid/a.js'] }));
  assert.throws(() => verifyPwaArtifact(dir, base, version), /fuera del ámbito/);
  write('pwa-shell.json', JSON.stringify({ version, files: [...files, '../sprite.png'] }));
  assert.throws(() => verifyPwaArtifact(dir, base, version), /Ruta inválida/);
});
