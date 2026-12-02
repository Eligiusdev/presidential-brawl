// Rebuild the eight fictional fighters from their own anatomy and move books:
//   node --import tsx tools/build-cumbre-atlases.mjs
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';

globalThis.document = { createElement: (tag) => {
  if (tag !== 'canvas') throw Error(`Unexpected DOM element: ${tag}`);
  return createCanvas(1, 1);
}};
const { CUMBRE_BETA_FIGHTERS, betaMovesFor } = await import('../frontend/src/data/cumbreBeta.ts');
const { LegacyFighterGeometry, renderPresidentPortrait } = await import('../frontend/src/engine/pixelRenderer.ts');

const logical = { w: 104, h: 112, x: 52, y: 98 };
// Native 16-bit raster coordinates, so decoding all eight keeps memory bounded.
const density = 1;
const size = { w: logical.w * density, h: logical.h * density };
const columns = 8;
const output = resolve(dirname(fileURLToPath(import.meta.url)), '../frontend/public/assets/fighters');
class Baker extends LegacyFighterGeometry {
  rasterFrame(fighter, tick) {
    const raw = this.rasterBody(fighter, this.fightingPose(fighter, tick), tick, false, false);
    raw.applyChromaticOutline(true);
    raw.flushToContext();
    if (raw.canvas.width !== logical.w || raw.canvas.height !== logical.h) {
      throw Error('Update the atlas anchors for the new procedural raster dimensions');
    }
    const target = createCanvas(size.w, size.h);
    const ctx = target.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(raw.canvas, 0, 0, size.w, size.h);
    return target;
  }
}
const artist = new Baker();
const state = d => ({ d, pi: 0, x: -19, y: -92, w: 38, h: 92, cx: 0, vx: 0, vy: 0, on: true,
  face: 1, wall: 0, dead: 0, inv: 0, stun: 0, dashT: 0, dashCD: 0, vote: 0, pct: 0, combo: 0, jabStep: 0,
  floating: false, fastFall: false, winning: false, winT: 0, wpn: 0, wk: null, ammo: 0, maxAmmo: 0,
  reloadT: 0, reloadDur: 1, shootRecoil: 0, landT: 0, crouch: false, boss: false, hitFlash: 0,
  squashX: 1, squashY: 1, atk: null, afterimages: [],
  // Neutral, unarmed actor: match the engine's body-relative hitbox projection.
  rect(hb) { return { x: this.cx + hb.fx, y: this.y + this.h + hb.y, w: hb.w, h: hb.h }; },
});
function transparentTransform(source, rotation) {
  const surface = createCanvas(size.w, size.h);
  const c = surface.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.translate(size.w * .5, size.h * .82);
  c.rotate(rotation);
  c.drawImage(source, -size.w * .46, -size.h * .56);
  return surface;
}
async function selectionArt(source, file, w, h) {
  const surface = createCanvas(w, h);
  const ctx = surface.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const scale = Math.min(w / size.w, h / size.h);
  ctx.drawImage(source, (w - size.w * scale) / 2, (h - size.h * scale) / 2, size.w * scale, size.h * scale);
  await writeFile(file, await surface.encode('webp', 95));
}
for (const fighter of CUMBRE_BETA_FIGHTERS) {
  const directory = resolve(output, fighter.id);
  await mkdir(directory, { recursive: true });
  const poses = {}, clips = {}, frames = [], hashes = new Map();
  const addFrame = (surface) => {
    const data = surface.getContext('2d').getImageData(0, 0, size.w, size.h).data;
    if (!data.some((value, at) => at % 4 === 3 && value !== 0)) throw Error(`Blank sprite: ${fighter.id}`);
    const hash = createHash('sha256').update(data).digest('hex');
    if (hashes.has(hash)) return hashes.get(hash);
    const index = frames.push(surface) - 1;
    const id = `p${index}`;
    hashes.set(hash, id);
    poses[id] = { region: [index % columns * size.w, Math.floor(index / columns) * size.h, size.w, size.h],
      anchor: [logical.x * density, logical.y * density], scale: 1 / density };
    return id;
  };
  const guard = artist.rasterFrame(state(fighter), 0);
  const bake = (name, loop, timing, pose, transform) => {
    const clip = [];
    for (const [tick, ticks] of timing) {
      const output = artist.rasterFrame({ ...state(fighter), ...pose(tick) }, tick);
      const id = addFrame(transform ? transform(output, tick) : output);
      if (clip.at(-1)?.pose === id) clip.at(-1).ticks += ticks;
      else clip.push({ pose: id, ticks });
    }
    clips[name] = { loop, frames: clip };
  };
  const span = (frames, step = 1) => Array.from({ length: Math.ceil(frames / step) }, (_, i) =>
    [i * step, Math.min(step, frames - i * step)]);
  const attackTiming = move => {
    // Keep exact contact-window transitions and projectile release ticks.
    // Sample in-between travel at ~20 poses/sec to keep the atlas bounded.
    const points = new Set(span(move.dur, 3).map(([t]) => t));
    const keyframe = t => { if (t >= 0 && t < move.dur) points.add(t); };
    for (const phase of move.ph) for (const t of [phase.a[0], phase.a[1], phase.a[1]+1]) keyframe(t);
    for (const projectile of move.sp) for (const t of [projectile.t, projectile.t+1]) keyframe(t);
    const sorted = [...points].sort((a,b) => a-b);
    return sorted.map((t,i) => [t, (sorted[i+1] ?? move.dur) - t]);
  };
  bake('guard', true, span(64, 8), () => ({}));
  bake('walk', true, span(26, 4), () => ({ vx: 2.2 }));
  bake('jump', false, span(16, 4), () => ({ on: false, vy: -7 }));
  bake('fall', false, span(14, 4), () => ({ on: false, vy: 7 }));
  bake('crouch', false, [[0, 1]], () => ({ crouch: true }));
  bake('land', false, span(8, 2), (t) => ({ landT: Math.max(0, 7 - t) }));
  bake('dash', false, span(13, 3), (t) => ({ dashT: Math.max(0, 12 - t), vx: t < 11 ? 6 : 2 }));
  bake('hurt', false, span(15, 3), (t) => ({ stun: Math.max(1, 15 - t) }));
  bake('defeat', false, [[0, 1]], () => ({ stun: 8 }), (surface) => transparentTransform(surface, -Math.PI / 2));
  bake('victory', false, span(52, 4), (t) => ({ winning: true, winT: t }));
  bake('ultimate', false, span(28, 4), (t) => ({ winning: true, winT: t + 12 }));
  const book = betaMovesFor(fighter.id).book;
  for (const [name, slot, moveKind] of [['jab', 'jab', 'jab'], ['slash', 'neutral', 'sig'], ['up', 'up', 'upSpec'], ['down', 'down', 'sig']]) {
    const move = book[slot];
    const heavy = name !== 'jab';
    const spec = { ...move, k: heavy ? 'h' : 'l', heavy, downSpecial: name === 'down', individual: true, moveKind };
    bake(name, false, attackTiming(move), t => ({
      atk: { spec, t, armor: false }, on: name !== 'up', vy: name === 'up' ? -7 : 0,
    }));
  }
  clips.aim = clips.fire = clips.magazine = clips.launcher = clips.rocketFire = clips.load = clips.case = clips.guard;
  const atlas = createCanvas(size.w * columns, size.h * Math.ceil(frames.length / columns));
  const ctx = atlas.getContext('2d');
  frames.forEach((frame, index) => ctx.drawImage(frame, ...poses[`p${index}`].region.slice(0, 2)));
  const portrait = createCanvas(48, 48);
  // The public renderer normally resolves atlas artwork first; a non-catalog
  // ID allows rebuilding the face from its original anatomy even on reruns.
  renderPresidentPortrait(portrait, { ...fighter, id: `__bake-${fighter.id}` });
  await Promise.all([
    writeFile(resolve(directory, 'atlas-anime.webp'), await atlas.encode('webp', 100)),
    writeFile(resolve(directory, 'portrait.png'), await portrait.encode('png')),
    writeFile(resolve(directory, 'atlas.json'), JSON.stringify({
      image: 'atlas-anime.webp', portrait: 'portrait.png', sequencedAttacks: true, equipmentOverlay: true,
      source: 'cumbre-anatomy-baked', poses, animations: clips,
    }) + '\n'),
    selectionArt(guard, resolve(directory, 'thumb.webp'), 112, 112),
    selectionArt(guard, resolve(directory, 'selection.webp'), 208, 224),
    selectionArt(guard, resolve(directory, 'selection-hd.webp'), 416, 448),
  ]);
  console.log(`${fighter.id}: ${frames.length} poses · ${atlas.width}×${atlas.height}`);
}
