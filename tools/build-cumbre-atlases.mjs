// Convert the illustrated Cumbre sheets into the same atlas contract as Apex.
import { writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { CUMBRE_BETA_FIGHTERS, betaMovesFor } from '../frontend/src/data/cumbreBeta.ts';

const sheets = {
  'vena-aurel': ['vena-lumbre', 'aurel-brezal'],
  'nera-iora': ['nera-veloz', 'iora-carbona'],
  'vale-mira': ['vale-mareo', 'mira-runa'],
  'bram-sibil': ['bram-junco', 'sibil-orla'],
};
const w = 208, h = 176, x = 93, y = 165;
const clip = (loop, ...frames) => ({ loop, frames: frames.map(([pose, ticks]) => ({ pose, ticks })) });
const strike = {
  toque: 'strike', punta: 'thrust', alto: 'upper', bajo: 'low', gancho: 'upper',
  carga: 'dash', martillo: 'heavy', reverso: 'reverse', barrido: 'low',
  cruce: 'dash', retorno: 'reverse',
};
const casts = { arco: 'upper', suelo: 'low' };

function sheetPoses(ctx, width, height) {
  const src = ctx.getImageData(0, 0, width, height);
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(visited.length);
  const poses = Array(6).fill(null);
  for (let i = 0; i < visited.length; i++) {
    if (visited[i] || src.data[i * 4 + 3] < 30) continue;
    let end = 0, left = width, right = -1, top = height, bottom = -1, sumX = 0, sumY = 0;
    const add = (j) => {
      if (visited[j] || src.data[j * 4 + 3] < 30) return;
      visited[j] = 1;
      queue[end++] = j;
    };
    add(i);
    for (let head = 0; head < end; head++) {
      const at = queue[head], px = at % width, py = Math.floor(at / width);
      left = Math.min(left, px); right = Math.max(right, px);
      top = Math.min(top, py); bottom = Math.max(bottom, py);
      sumX += px; sumY += py;
      for (let ny = Math.max(0, py - 1); ny <= Math.min(height - 1, py + 1); ny++) {
        for (let nx = Math.max(0, px - 1); nx <= Math.min(width - 1, px + 1); nx++) add(ny * width + nx);
      }
    }
    if (end < 1300 || bottom - top < height * .23) continue;
    const pos = Math.floor(sumX / end * 3 / width) + 3 * Math.floor(sumY / end * 2 / height);
    if ((poses[pos]?.ink ?? 0) >= end) continue;
    const w = right - left + 1, h = bottom - top + 1;
    const art = createCanvas(w, h), out = art.getContext('2d');
    const image = out.createImageData(w, h);
    const outline = [];
    let feet = 0, footX = 0;
    for (let k = 0; k < end; k++) {
      const at = queue[k], px = at % width - left, py = Math.floor(at / width) - top;
      image.data.set(src.data.subarray(at * 4, at * 4 + 4), (py * w + px) * 4);
      outline.push([px, py]);
      if (py >= h * .86) { feet++; footX += px; }
    }
    out.putImageData(image, 0, 0);
    poses[pos] = { art, w, h, pivot: feet ? footX / feet : w / 2, ink: end, outline };
  }
  if (poses.some(pose => !pose)) throw Error('Expected six complete isolated silhouettes');
  return poses;
}

function attack(move, opening) {
  const frames = [];
  const first = Math.min(...move.ph.map(p => p.a[0]), ...move.sp.map(p => p.t));
  for (let t = 0; t < move.dur; t++) {
    const phase = move.ph.find(p => t >= p.a[0] && t <= p.a[1]);
    const projectile = move.sp.find(p => t >= p.t && t <= p.t + 2);
    const pending = move.ph.some(p => p.a[0] > t) || move.sp.some(p => p.t > t);
    const pose = phase ? (strike[phase.beat] ?? 'strike') : projectile ? (casts[projectile.p.kind] ?? 'thrust') :
      pending ? (t < first ? opening : 'charge') : t < move.dur - 3 ? 'recover' : 'guard';
    if (frames.at(-1)?.[0] === pose) frames.at(-1)[1]++;
    else frames.push([pose, 1]);
  }
  return clip(false, ...frames);
}

// Independent artwork for guard, step and strike; the derived keyframes
// preserve the stance/weapon while adding squash, turn, recovery and lift.
const shapes = {
  guard: [0, 1, 1, 0], breath: [0, 1.005, 1.025, 0],
  stride: [1, 1, 1, 0], pass: [1, .91, 1.02, -.08],
  strike: [2, 1, 1, 0], thrust: [2, 1.055, .97, .035],
  upper: [2, .91, 1, -.28], low: [2, 1.015, .70, .07],
  heavy: [2, .94, .92, .25], reverse: [2, -.89, .91, .08],
  dash: [1, 1.06, .81, .22], rise: [1, .95, 1, -.20],
  fall: [1, .97, .92, .15], crouch: [1, 1.015, .72, .05],
  hurt: [0, .96, .90, -.23], prone: [0, .81, .86, -Math.PI / 2],
  charge: [0, .95, .82, -.15], recover: [1, .92, .92, -.10],
  victory: [0, 1.005, 1.035, -.06],
};

for (const [name, ids] of Object.entries(sheets)) {
  const src = await loadImage(new URL(`./sheets/cumbre/${name}.webp`, import.meta.url).pathname);
  const sheet = createCanvas(src.width, src.height), srcCtx = sheet.getContext('2d');
  srcCtx.drawImage(src, 0, 0);
  if (src.width % 3 || src.height % 2) throw Error(`Expected a 3×2 grid: ${name}`);
  const source = sheetPoses(srcCtx, src.width, src.height);
  for (const [row, id] of ids.entries()) {
    if (!CUMBRE_BETA_FIGHTERS.some(f => f.id === id)) throw Error(`Unexpected fighter: ${id}`);
    const cells = source.slice(row * 3, row * 3 + 3);
    const [base] = cells, output = new URL(`../frontend/public/assets/fighters/${id}/`, import.meta.url);
    const atlas = createCanvas(w * 4, h * Math.ceil(Object.keys(shapes).length / 4));
    const ctx = atlas.getContext('2d');
    const poses = {};
    for (const [i, [pose, [col, sx, sy, angle]]] of Object.entries(shapes).entries()) {
      const cell = cells[col], dx = (i % 4) * w, dy = Math.floor(i / 4) * h;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      for (const [px, py] of cell.outline) {
        const cx = (px - cell.pivot) * sx, cy = (py - cell.h) * sy;
        const rx = cx * cos - cy * sin, ry = cx * sin + cy * cos;
        minX = Math.min(minX, rx); maxX = Math.max(maxX, rx);
        minY = Math.min(minY, ry); maxY = Math.max(maxY, ry);
      }
      const fit = Math.min(143 / base.h, (w - 8) / (maxX - minX), (y - 4) / (maxY - minY));
      const tx = Math.max(4 - minX * fit, Math.min(w - 4 - maxX * fit, pose === 'prone' ? 148 : x));
      ctx.save();
      ctx.translate(dx + tx, dy + y - maxY * fit);
      ctx.rotate(angle); ctx.scale(fit * sx, fit * sy);
      ctx.drawImage(cell.art, -cell.pivot, -cell.h);
      ctx.restore();
      poses[pose] = { region: [dx, dy, w, h], anchor: [x, y], scale: .5 };
    }
    const book = betaMovesFor(id).book;
    const animations = {
      guard: clip(true, ['guard', 16], ['breath', 16]),
      walk: clip(true, ['guard', 3], ['stride', 5], ['pass', 5]),
      jump: clip(false, ['crouch', 2], ['rise', 12]),
      fall: clip(false, ['rise', 2], ['fall', 10]),
      land: clip(false, ['crouch', 3], ['guard', 5]),
      crouch: clip(false, ['crouch', 1]),
      dash: clip(false, ['charge', 2], ['dash', 7], ['recover', 4]),
      hurt: clip(false, ['hurt', 6], ['guard', 6]),
      defeat: clip(false, ['hurt', 5], ['crouch', 6], ['prone', 20]),
      victory: clip(true, ['victory', 26], ['breath', 14]),
      ultimate: clip(false, ['charge', 8], ['rise', 6], ['heavy', 8], ['victory', 8]),
      jab: attack(book.jab, 'stride'), slash: attack(book.neutral, 'charge'),
      up: attack(book.up, 'crouch'), down: attack(book.down, 'crouch'),
    };
    const face = createCanvas(96, 96);
    const mid = base.pivot / base.w;
    const crop = Math.min(base.w, Math.round(base.h * .40));
    const focus = { 'sibil-orla': .34, 'vena-lumbre': .42, 'vale-mareo': .45, 'nera-veloz': .56 }[id] ?? mid;
    face.getContext('2d').drawImage(base.art, Math.max(0, Math.min(base.w-crop, base.w * focus - crop / 2)),
      0, crop, crop, 0, 0, 96, 96);
    async function fullImage(file, width, height) {
      const surface = createCanvas(width, height);
      const factor = Math.min((width - 8) / base.w, (height - 8) / base.h);
      surface.getContext('2d').drawImage(base.art,
        (width - base.w * factor)/2, height - 4 - base.h * factor, base.w * factor, base.h * factor);
      await writeFile(new URL(file, output), await surface.encode('webp', 85));
    }
    await Promise.all([
      writeFile(new URL('atlas-anime.webp', output), await atlas.encode('webp', 82)),
      writeFile(new URL('atlas.json', output), JSON.stringify({
        image: 'atlas-anime.webp', portrait: 'portrait.png', sequencedAttacks: true, equipmentOverlay: true,
        source: 'cumbre-apex-illustrated', poses, animations,
      })+'\n'),
      writeFile(new URL('portrait.png', output), await face.encode('png')),
      fullImage('thumb.webp', 112, 112), fullImage('selection.webp', 208, 224), fullImage('selection-hd.webp', 416, 448),
    ]);
    console.log(`${id}: ${Object.keys(poses).length} poses ilustradas`);
  }
}
