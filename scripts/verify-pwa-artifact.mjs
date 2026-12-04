// Offline release gate: never opens a browser or contacts a remote server.
import { createHash } from 'node:crypto';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const artifactOrigin = 'https://example.invalid';
const shasum = data => createHash('sha256').update(data).digest('hex');
const tagAttr = (tag, name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1];
const tags = (html, tag) => html.match(new RegExp(`<${tag}(?:\\s[^>]*|)>`, 'ig')) ?? [];
const must = (condition, message) => { if (!condition) throw new Error(message); };
const releaseFiles = [
  'index.html', 'launch.html', 'manifest.json', 'app-icon-192.png',
  'app-icon-512.png', 'sim/sim.wasm', 'sim/wasm_exec.js',
];

export function verifyPwaArtifact(directory, base, expectedVersion) {
  must(typeof base === 'string' && /^\/(?:[a-z0-9._-]+\/)*$/i.test(base) &&
    !base.split('/').some(segment => segment === '..' || segment === '.'), 'Base inválida: usa / o /repositorio/');
  const root = realpathSync(directory);
  const originBase = new URL(base, artifactOrigin);
  function scoped(ref, from = originBase) {
    must(typeof ref === 'string' && ref.length && !ref.includes('\\') &&
      !/(?:^|\/)(?:\.{2})(?:\/|$)|%/i.test(ref), `Ruta inválida: ${ref}`);
    const url = new URL(ref, from);
    must(url.origin === artifactOrigin && url.pathname.startsWith(base) && !url.hash,
      `Recurso fuera del ámbito: ${ref}`);
    return { file: url.pathname.slice(base.length) || 'index.html', url };
  }
  function read(file) {
    const path = realpathSync(join(root, file));
    const rel = relative(root, path);
    must(rel && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel) &&
      statSync(path).isFile(), `Recurso fuera del artefacto: ${file}`);
    const data = readFileSync(path);
    must(data.length > 0, `Archivo vacío: ${file}`);
    return data;
  }
  const json = file => JSON.parse(read(file).toString());
  const shell = json('pwa-shell.json');
  must(typeof shell.version === 'string' && /^[\da-z_.-]+$/i.test(shell.version), 'Versión de shell inválida');
  if (expectedVersion !== undefined) {
    must(shell.version === expectedVersion, 'El shell no es de la revisión esperada');
  }
  const manifest = json('manifest.json');
  must(typeof manifest.name === 'string' && manifest.name.trim() && manifest.short_name, 'Identidad PWA incompleta');
  for (const key of ['id', 'scope', 'start_url']) must(typeof manifest[key] === 'string', `Falta ${key} del manifiesto`);
  must(scoped(manifest.scope).url.pathname === base, 'El scope del manifiesto no coincide con la base');
  scoped(manifest.id);
  const launcher = scoped(manifest.start_url);
  must(['launch.html', 'index.html'].includes(launcher.file), 'La instalación no apunta a un entrypoint compilado');
  must(['standalone', 'fullscreen', 'minimal-ui'].includes(manifest.display), 'Modo de pantalla PWA no instalable');
  const worker = read('sw.js').toString();
  const workerVersion = worker.match(/\bconst\s+buildVersion\s*=\s*["']([^"']+)["']/)?.[1];
  must(workerVersion === shell.version, 'Worker y shell no son de la misma revisión');
  must(Array.isArray(shell.files), 'El shell no lista los archivos del build');
  const entries = new Map();
  for (const ref of shell.files) {
    const asset = scoped(ref);
    must(!entries.has(asset.file), `Entrada de shell duplicada: ${asset.file}`);
    entries.set(asset.file, asset.url);
    read(asset.file);
  }
  for (const file of releaseFiles) must(entries.has(file), `El shell no incluye ${file}`);
  for (const dim of [192, 512]) {
    const size = `${dim}x${dim}`;
    const icon = manifest.icons?.find(item => item.type === 'image/png' && item.sizes?.split(/\s+/).includes(size));
    must(icon, `Falta icono PNG ${size}`);
    const { file } = scoped(icon.src);
    const png = read(file);
    must(entries.has(file) && png.length >= 33 &&
      png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
      png.subarray(12, 16).toString() === 'IHDR' &&
      png.readUInt32BE(16) === dim && png.readUInt32BE(20) === dim,
      `Icono ${size} no coincide con su declaración`);
  }

  function modEntry(file) {
    const html = read(file).toString();
    const app = tags(html, 'meta').find(tag => tagAttr(tag, 'name') === 'pbrawl-app');
    must(tagAttr(app ?? '', 'content') === '1', `${file} no declara el marcador del juego`);
    const man = tags(html, 'link').find(tag => tagAttr(tag, 'rel') === 'manifest');
    must(man && scoped(tagAttr(man, 'href')).file === 'manifest.json', `${file} no enlaza el manifiesto local`);
    const modules = tags(html, 'script').filter(tag => tagAttr(tag, 'type') === 'module');
    must(modules.length > 0, `No hay entrada JavaScript compilada en ${file}`);
    return modules.map(tag => {
      const { file: src } = scoped(tagAttr(tag, 'src'));
      must(/^assets\/.+\.js$/.test(src) && entries.has(src), `Entrada no compilada o ausente en el shell: ${src}`);
      return src;
    }).join('\n');
  }
  must(modEntry('index.html') === modEntry('launch.html'), 'El acceso instalado y la portada cargan bundles distintos');
  for (const ref of shell.optionalArt ?? []) {
    const { file, url } = scoped(ref);
    const art = read(file);
    const checksum = url.searchParams.get('art');
    if (checksum !== null) must(/^[a-f0-9]{12,64}$/.test(checksum) && shasum(art).startsWith(checksum),
      `Revisión de arte incorrecta: ${file}`);
  }
  const wasm = read('sim/sim.wasm');
  must(WebAssembly.validate(wasm), 'sim.wasm no es un módulo WebAssembly válido');
  const sha256 = shasum(wasm);
  if (expectedVersion !== undefined) {
    const wasmManifest = json('sim/manifest.json');
    must(wasmManifest.version === shell.version && wasmManifest.bytes === wasm.length &&
      wasmManifest.sha256 === sha256, 'El manifiesto Wasm no coincide con el archivo o la revisión');
    for (const file of ['sim/sim.wasm', 'sim/wasm_exec.js']) {
      must(entries.get(file).searchParams.get('v') === shell.version,
        `Falta revisión de caché en ${file}`);
    }
  }
  return { base, version: shell.version, files: entries.size, wasm: { bytes: wasm.length, sha256 },
    strictRelease: expectedVersion !== undefined };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [dist = 'frontend/dist', base = '/', version] = process.argv.slice(2);
  try {
    console.log(JSON.stringify(verifyPwaArtifact(dist, base, version), null, 2));
  } catch (error) {
    console.error(`Artefacto PWA no listo: ${error.message}`);
    process.exitCode = 1;
  }
}
