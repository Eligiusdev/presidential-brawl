import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { PRESIDENTS_DATA } from '../frontend/src/data/presidents.ts';
import { movesFor } from '../frontend/src/combat/roster.js';

const [sheetPath, ...args] = process.argv.slice(2);
const victoryRow = args.includes('--victory-row');
const ids = args.filter(arg => arg !== '--victory-row');
if (!sheetPath || ids.length < 1 || ids.length > (victoryRow ? 2 : 3)) {
  throw Error('Uso: node --import tsx tools/build-roster-atlas.mjs hoja.png id1 [id2 id3] [--victory-row]');
}
const sheet = await loadImage(sheetPath);
const source = createCanvas(sheet.width, sheet.height);
const sourceCtx = source.getContext('2d');
sourceCtx.drawImage(sheet, 0, 0);

const { width, height } = source;
const pixels = sourceCtx.getImageData(0, 0, width, height);
const labels = new Int32Array(width * height);
const queue = new Int32Array(width * height);
const cellsByIndex = Array(9).fill(null);

for (let start = 0; start < labels.length; start++) {
  if (labels[start] || pixels.data[start * 4 + 3] < 30) continue;
  const label = start + 1;
  let end = 0, left = width, top = height, right = 0, bottom = 0;
  let sumX = 0, sumY = 0;
  const add = (x, y) => {
    const i = y * width + x;
    if (labels[i] || pixels.data[i * 4 + 3] < 30) return;
    labels[i] = label;
    queue[end++] = i;
  };
  add(start % width, Math.floor(start / width));
  for (let head = 0; head < end; head++) {
    const i = queue[head];
    const x = i % width, y = Math.floor(i / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    sumX += x;
    sumY += y;
    for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
      for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) add(nx, ny);
    }
  }
  if (end < 1000) continue;
  const row = Math.floor(sumY / end * 3 / height);
  const col = Math.floor(sumX / end * 3 / width);
  const index = row * 3 + col;
  if ((cellsByIndex[index]?.ink ?? 0) >= end) continue;
  cellsByIndex[index] = { x: left, y: top, w: right - left + 1, h: bottom - top + 1, label, ink: end };
}

for (const [index, cell] of cellsByIndex.entries()) {
  if (!cell || cell.h < height * 0.11 || cell.h > height * 0.43) {
    throw Error(`Celda ${index + 1} sin una pose completa y aislada.`);
  }
}
const silhouettes = new Set(cellsByIndex.map(cell => cell.label));
for (let i = 0; i < labels.length; i++) {
  if (!silhouettes.has(labels[i])) pixels.data[i * 4 + 3] = 0;
}
sourceCtx.putImageData(pixels, 0, 0);

const clip = (loop, ...frames) => ({ loop, frames: frames.map(([pose, ticks]) => ({ pose, ticks })) });
for (const [row, id] of ids.entries()) {
  const fighter = PRESIDENTS_DATA.find(({ id: key }) => key === id);
  if (!fighter) throw Error(`Luchador desconocido: ${id}`);
  const { jab, neutral, up, down } = movesFor(fighter, false, false, false).book;
  const cells = cellsByIndex.slice(row * 3, row * 3 + 3);
  if (victoryRow) cells.push(cellsByIndex[6 + row]);
  if (victoryRow && row === 1) cells.push(cellsByIndex[8]);
  const baseScale = Math.min(150 / cells[0].h, 183 / Math.max(...cells.map(c => c.w)));
  const artwork = {
    guard: [0, 1, 1, 0],
    breath: [0, 1, 1.025, 0],
    stride: [1, 1, 1, 0],
    pass: [1, 0.94, 1.025, 0.06],
    strike: [2, 1, 1, 0],
    crouch: [cells[4] ? 4 : 1, 1.04, cells[4] ? 1 : 0.81, 0.06],
    rise: [1, 0.96, 1.02, -0.15],
    fall: [1, 0.98, 0.92, 0.13],
    hurt: [0, 0.96, 0.9, -0.24],
    kneel: [1, 0.96, 0.63, 0.13],
    prone: [0, 1, 1, -Math.PI / 2],
    victory: [victoryRow ? 3 : 0, 1.01, victoryRow ? 1 : 1.04, victoryRow ? 0 : -0.06],
    thrust: [2, 1.06, 0.98, 0.04],
    uppercut: [2, 0.92, 1.02, -0.32],
    sweep: [2, 1.02, 0.70, 0.09],
    hammer: [2, 0.96, 0.93, 0.24],
    backstrike: [2, -0.9, 0.92, 0.08],
    rush: [1, 1.04, 0.91, 0.18],
    cast: [2, 0.89, 1, -0.12],
    arcCast: [2, 0.88, 0.97, -0.39],
    charge: [0, 0.92, 0.87, -0.18],
    recover: [1, 0.92, 0.97, -0.12],
  };
  const atlas = createCanvas(240 * 4, 184 * Math.ceil(Object.keys(artwork).length / 4));
  const ctx = atlas.getContext('2d');
  const poses = {};
  for (const [index, [name, [col, sx, sy, angle]]] of Object.entries(artwork).entries()) {
    const cell = cells[col];
    const x = (index % 4) * 240, y = Math.floor(index / 4) * 184;
    const w = cell.w * baseScale, h = cell.h * baseScale;
    const anchorX = col === 2 ? w * 0.29 : col === 1 ? w * 0.48 : w * 0.5;
    const rootX = 104, rootY = 173;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, 240, 184); ctx.clip();
    if (name === 'prone') ctx.translate(x + rootX + h / 2, y + rootY - anchorX);
    else ctx.translate(x + rootX + (name === 'backstrike' ? 12 : 0), y + rootY);
    ctx.rotate(angle);
    ctx.scale(sx, sy);
    ctx.drawImage(source, cell.x, cell.y, cell.w, cell.h, -anchorX, -h, w, h);
    ctx.restore();
    poses[name] = { region: [x, y, 240, 184], anchor: [rootX, rootY], scale: 0.5 };
  }
  const strikePoses = {
    toque: 'strike', punta: 'thrust', alto: 'uppercut', bajo: 'sweep',
    gancho: 'uppercut', carga: 'rush', martillo: 'hammer', reverso: 'backstrike',
    barrido: 'sweep', sarissa: 'thrust', cruce: 'rush', retorno: 'backstrike',
  };
  const castPoses = { arco: 'arcCast', suelo: 'sweep' };
  function attack(move, opening) {
    const duration = move.effect === 'hover' ? 120 : move.dur;
    const beats = [
      ...move.ph.map(phase => ({ start: phase.a[0], end: phase.a[1], pose: strikePoses[phase.beat] ?? 'strike' })),
      ...move.sp.map(({ t, p }) => ({ start: t, end: t + 2, pose: castPoses[p.kind] ?? 'cast' })),
    ].sort((a, b) => a.start - b.start);
    const frames = [];
    for (let tick = 0; tick < duration; tick++) {
      const active = beats.find(beat => tick >= beat.start && tick <= beat.end);
      const next = beats.find(beat => beat.start > tick);
      const pose = active?.pose ?? (next ? (tick < (beats[0]?.start ?? 0) ? opening : 'charge') :
        tick < duration - 3 ? 'recover' : 'guard');
      const last = frames.at(-1);
      if (last?.[0] === pose) last[1]++;
      else frames.push([pose, 1]);
    }
    return clip(false, ...frames);
  }
  const animations = {
    guard: clip(true, ['guard', 18], ['breath', 14]),
    walk: clip(true, ['guard', 4], ['stride', 5], ['pass', 4]),
    jump: clip(false, ['crouch', 2], ['rise', 10]),
    fall: clip(false, ['fall', 8]),
    land: clip(false, ['crouch', 3], ['guard', 4]),
    crouch: clip(false, ['crouch', 1]),
    hurt: clip(false, ['hurt', 5], ['guard', 6]),
    defeat: clip(false, ['hurt', 5], ['kneel', 7], ['prone', 20]),
    victory: victoryRow ? clip(false, ['victory', 1]) : clip(true, ['victory', 24], ['breath', 15]),
    ultimate: clip(false, ['crouch', 8], ['rise', 8], ['strike', 12], ['guard', 8]),
    aim: clip(true, ['cast', 24], ['arcCast', 5]),
    fire: clip(false, ['backstrike', 2], ['cast', 3]),
    magazine: clip(false, ['cast', 4], ['crouch', 10], ['recover', 14], ['cast', 14]),
    launcher: clip(true, ['charge', 25], ['cast', 7]),
    rocketFire: clip(false, ['hurt', 3], ['charge', 3], ['cast', 3]),
    load: clip(false, ['charge', 6], ['kneel', 18], ['recover', 18], ['charge', 12]),
    case: clip(true, ['guard', 20], ['breath', 12]),
    jab: attack(jab, 'stride'),
    slash: attack(neutral, 'charge'),
    up: attack(up, 'crouch'),
    down: attack(down, 'crouch'),
  };
  const guard = cells[0];
  const thumb = createCanvas(224, 224);
  const fit = Math.min(202 / guard.h, 202 / guard.w);
  thumb.getContext('2d').drawImage(source, guard.x, guard.y, guard.w, guard.h,
    (224 - guard.w * fit) / 2, 218 - guard.h * fit, guard.w * fit, guard.h * fit);

  const portrait = createCanvas(128, 128);
  const crop = Math.min(guard.w, Math.max(guard.w * 0.58, guard.h * 0.32));
  portrait.getContext('2d').drawImage(source, guard.x + (guard.w - crop) / 2,
    guard.y, crop, Math.min(guard.h, crop), 0, 0, 128, 128);

  const selection = createCanvas(640, 256);
  const bg = selection.getContext('2d');
  const glow = bg.createRadialGradient(300, 120, 25, 340, 128, 320);
  glow.addColorStop(0, fighter.palette.accent.base);
  glow.addColorStop(0.45, '#253248');
  glow.addColorStop(1, '#101622');
  bg.fillStyle = glow;
  bg.fillRect(0, 0, 640, 256);

  const dest = resolve(import.meta.dirname, '../frontend/public/assets/fighters', id);
  const image = victoryRow ? 'atlas-anime.webp' : 'atlas.webp';
  await mkdir(dest, { recursive: true });
  await Promise.all([
    writeFile(resolve(dest, image), atlas.toBuffer('image/webp', 88)),
    writeFile(resolve(dest, 'atlas.json'), JSON.stringify({ equipmentOverlay: true, image, portrait: 'portrait.png', poses, animations }) + '\n'),
    writeFile(resolve(dest, 'portrait.png'), portrait.toBuffer('image/png')),
    ...victoryRow ? [] : [
      writeFile(resolve(dest, 'thumb.webp'), thumb.toBuffer('image/webp', 92)),
      writeFile(resolve(dest, 'selection.webp'), selection.toBuffer('image/webp', 86)),
    ],
  ]);
  console.log(`${id}: ${Object.keys(poses).length} poses`);
}
