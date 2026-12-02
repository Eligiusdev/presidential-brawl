import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const root = new URL('../public/assets/', import.meta.url);
const target = new URL('../src/data/visualCatalog.json', import.meta.url);
const ordered = (url) => readdirSync(url, { withFileTypes: true }).sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
const built = { fighters: {}, stages: {} };
const required = ['guard', 'walk', 'jump', 'fall', 'land', 'crouch', 'jab', 'slash', 'up', 'hurt', 'defeat', 'victory', 'ultimate'];
for (const dir of ordered(new URL('fighters/', root))) {
  if (!dir.isDirectory()) continue;
  const folder = new URL(`fighters/${dir.name}/`, root);
  if (!existsSync(new URL('atlas.json', folder))) throw Error(`Falta atlas.json en ${dir.name}`);
  const atlas = JSON.parse(readFileSync(new URL('atlas.json', folder), 'utf8'));
  if (![atlas.image, atlas.portrait, atlas.equipment?.image].filter(x => x !== undefined)
      .every(file => typeof file === 'string' && /^[\w.-]+$/.test(file) && existsSync(new URL(file, folder)))) {
    throw Error(`Archivos del atlas incompletos: ${dir.name}`);
  }
  if (!required.every(clip => atlas.animations?.[clip]?.frames?.length)) throw Error(`Faltan animaciones: ${dir.name}`);
  for (const pose of Object.values(atlas.poses ?? {})) {
    if (!Array.isArray(pose.region) || pose.region.length !== 4 || pose.region.some((x,i) => !Number.isFinite(x) || x < (i < 2 ? 0 : 1)) ||
        !Array.isArray(pose.anchor) || pose.anchor.length !== 2 || !pose.anchor.every(Number.isFinite) ||
        !Number.isFinite(pose.scale) || pose.scale <= 0) throw Error(`Pose inválida: ${dir.name}`);
  }
  for (const clip of Object.values(atlas.animations)) {
    if (!clip.frames.length || clip.frames.some(({ pose, ticks }) => !Object.hasOwn(atlas.poses, pose) || !Number.isInteger(ticks) || ticks <= 0)) {
      throw Error(`Animación inválida: ${dir.name}`);
    }
  }
  const files = {};
  const version = file => createHash('sha256').update(readFileSync(new URL(file, folder))).digest('hex').slice(0, 12);
  const paired = createHash('sha256').update(version('atlas.json')).update(version(atlas.image)).digest('hex').slice(0, 12);
  files['atlas.json'] = files[atlas.image] = paired;
  for (const file of ordered(folder)) {
    if (file.isFile() && /\.(?:webp|png|svg)$/i.test(file.name) && !Object.hasOwn(files, file.name)) files[file.name] = version(file.name);
  }
  built.fighters[dir.name === 'achilles' ? 'aquiles' : dir.name] = { directory: dir.name, image: atlas.image, files };
}
for (const f of ordered(new URL('stages/', root))) {
  if (!f.isFile()) continue;
  const match = /^(.+)-(day|night)\.(webp|png|svg)$/.exec(f.name);
  if (!match) continue;
  const [,id,time] = match;
  const entry = built.stages[id] ??= {};
  if (entry[time]) throw Error(`Más de una imagen de ${time} para ${id}`);
  entry[time] = { file: f.name, revision: createHash('sha256')
    .update(readFileSync(new URL(`stages/${f.name}`, root))).digest('hex').slice(0, 12) };
}
for (const [id,{day,night}] of Object.entries(built.stages)) if (!day || !night) throw Error(`Falta día o noche para ${id}`);

const simulation = JSON.parse(readFileSync(new URL('../../engine/data/simdata.json', import.meta.url), 'utf8'));
for (const id of Object.keys(simulation.presidents)) if (!built.fighters[id]) throw Error(`Falta arte oficial para ${id}`);
for (const { id } of simulation.stages) if (!built.stages[id]) throw Error(`Falta el escenario oficial ${id}`);

// One line per fighter keeps art updates reviewable and the runtime catalog small.
const compact = o => Object.entries(o).map(([id,data]) => `    ${JSON.stringify(id)}: ${JSON.stringify(data)}`).join(',\n');
const source = `{\n  "fighters": {\n${compact(built.fighters)}\n  },\n  "stages": {\n${compact(built.stages)}\n  }\n}\n`;
if (process.argv.includes('--check')) {
  if (!existsSync(target) || readFileSync(target, 'utf8') !== source) throw Error('El catálogo de arte no coincide con los archivos. Ejecuta npm run art:sync --prefix frontend.');
} else writeFileSync(target, source);
console.log(`Catálogo visual: ${Object.keys(built.fighters).length} luchadores y ${Object.keys(built.stages).length} arenas.`);
