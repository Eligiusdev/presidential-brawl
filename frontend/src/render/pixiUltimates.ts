import { Assets, Container, Particle, ParticleContainer, Rectangle, Sprite, Texture } from 'pixi.js';
import { PRESIDENT_ULTIMATES } from '../data/presidentUltimates';
import { sampleUltimateFrame, ultimateArtCursor, ultimateArtMoves, ultimateArtRegion, ultimateArtSource, ultimateEffectBlend, ultimateOutgoingAlpha, ultimatePreviewCursor, ultimateVisualState } from '../engine/ultimateSprites';
import type { MatchSnapshot } from '../network/matchState';
import { MAX_PLAYERS } from './wasmBridge';

const MOTES = 12;
const TRAINS = new Set(['ult_lincoln', 'ult_alfaro', 'ult_biden']);

const MARKS = Array.from({ length: 12 }, (_, i) => {
  const angle = i * Math.PI / 6 - Math.PI / 2;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});

export function createPixiUltimates(world: Container,
  { dot, ring, streak, mark }: { dot: Texture; ring: Texture; streak: Texture; mark: Texture },
  ownedTextures: Texture[]) {
  const signatures = new Container();
  const art = new Map<string, Texture[]>();
  const preview = new Sprite(Texture.EMPTY);
  const previewNext = new Sprite(Texture.EMPTY);
  preview.anchor.set(.5);
  previewNext.anchor.set(.5);
  preview.visible = previewNext.visible = false;
  world.addChild(preview, previewNext);

  function paintPair(outgoing: Sprite, incoming: Sprite, frames: Texture[] | undefined,
    cursor: number, x: number, y: number, width: number, height: number, face: number, alpha: number, angle = 0) {
    const { first, next, blend } = sampleUltimateFrame(cursor);
    const base = frames?.[first] ?? frames?.[0];
    const mix = first !== next && blend > .001 ? frames?.[next] : undefined;
    outgoing.visible = Boolean(base);
    incoming.visible = Boolean(mix);
    if (base) {
      if (outgoing.texture !== base) outgoing.texture = base;
      outgoing.position.set(x, y);
      outgoing.scale.set(face * width / base.width, height / base.height);
      outgoing.rotation = angle;
      outgoing.alpha = mix ? ultimateOutgoingAlpha(alpha, blend) : alpha;
    }
    if (mix) {
      if (incoming.texture !== mix) incoming.texture = mix;
      incoming.position.set(x, y);
      incoming.scale.set(face * width / mix.width, height / mix.height);
      incoming.rotation = angle;
      incoming.alpha = alpha * blend;
    }
  }
  const sprites = Array.from({ length: MAX_PLAYERS }, () => {
    const ground = new Sprite(ring);
    const focal = new Sprite(Texture.EMPTY);
    const incoming = new Sprite(Texture.EMPTY);
    const accent = new Sprite(streak);
    ground.anchor.set(.5);
    focal.anchor.set(.5);
    accent.anchor.set(.5);
    incoming.anchor.set(.5);
    world.addChild(ground, focal, incoming, accent);
    const rings = new Container();
    const marks = new Container();
    for (let i = 0; i < 3; i++) {
      const sprite = new Sprite(ring);
      sprite.anchor.set(.5);
      rings.addChild(sprite);
    }
    for (let i = 0; i < MARKS.length; i++) {
      const sprite = new Sprite(mark);
      sprite.anchor.set(.5);
      marks.addChild(sprite);
    }
    signatures.addChild(rings, marks);
    return { ground, focal, incoming, accent, rings, marks };
  });
  const motes = new ParticleContainer({
    texture: dot,
    dynamicProperties: { position: true, vertex: true, color: true },
    boundsArea: new Rectangle(0, 0, 1440, 810),
  });
  const particles = Array.from({ length: MAX_PLAYERS * MOTES }, () => new Particle({ texture: dot, alpha: 0 }));
  motes.addParticle(...particles);
  world.addChild(motes);

  return {
    signatures,
    warmup(render: () => void) {
      const visible = motes.visible;
      motes.visible = true;
      render();
      motes.visible = visible;
    },
    async load(players: readonly { fighterId: string }[]) {
      const ids = new Set(players.map(p => PRESIDENT_ULTIMATES[p.fighterId]?.id).filter(id => id !== undefined));
      await Promise.allSettled([...ids].map(async id => {
        const loadFrames = async (animated: boolean) => {
          const entry = ultimateArtSource(id, animated);
          if (!entry) return;
          const sheet = await Assets.load<Texture>(entry.url);
          if (entry.frames === 12 && (sheet.width !== 1024 || sheet.height !== 768)) {
            throw Error(`Invalid ultimate atlas dimensions for ${id}`);
          }
          const frames = Array.from({ length: entry.frames }, (_, frame) => {
            const [x, y, w, h] = entry.box ?? ultimateArtRegion(frame);
            const texture = new Texture({ source: sheet.source, frame: new Rectangle(x, y, w, h) });
            ownedTextures.push(texture);
            return texture;
          });
          art.set(id, frames);
        };
        try { await loadFrames(true); }
        catch { await loadFrames(false); }
      }));
    },
    sync(snapshot: MatchSnapshot, previous?: MatchSnapshot, blend = 1, diagnostic?: string[]) {
      const notice = snapshot.telegraph ?? snapshot.world.telegraph;
      const oldNotice = previous?.telegraph ?? previous?.world.telegraph;
      if (notice?.ultimateId && notice.aim) {
        const t = oldNotice?.ultimateId === notice.ultimateId && oldNotice.t <= notice.t &&
          notice.t - oldNotice.t <= 8 ? oldNotice.t + (notice.t - oldNotice.t) * blend : notice.t;
        paintPair(preview, previewNext, art.get(notice.ultimateId),
          ultimatePreviewCursor(t, notice.duration ?? 32), notice.aim.x, notice.aim.y - 95, 100, 100, 1,
          Math.min(.68, (t + 1) / 10));
      } else preview.visible = previewNext.visible = false;
      let slot = 0;
      for (const zone of snapshot.zones ?? []) {
        const state = ultimateVisualState(zone.specialized);
        if (!state || slot >= sprites.length) continue;
        const { ultimate, origin, box, active, triggered } = state;
        const { spec } = ultimate;
        const { ground, focal, incoming, accent, rings, marks } = sprites[slot];
        const older = blend < 1 ? previous?.zones?.find(z => z.f === zone.f && z.o === zone.o && z.kind === zone.kind && z.dur === zone.dur) : undefined;
        const olderState = ultimateVisualState(older?.specialized);
        const tween = ultimateEffectBlend(olderState, state, older?.t ?? -1, zone.t, blend);
        const time = older ? older.t + (zone.t - older.t) * tween : zone.t;
        const prevPoint = olderState?.point ?? state.point;
        const x = prevPoint.x + (state.point.x - prevPoint.x) * tween;
        const y = prevPoint.y + (state.point.y - prevPoint.y) * tween;
        const duration = Math.max(1, zone.dur);
        const opacity = Math.min(1, (time + 2) / 7, (duration - time + 6) / 12);
        const beat = Math.sin((time * spec.hits / duration % 1) * Math.PI);
        const facing = origin.face < 0 ? -1 : 1;
        const moving = ultimateArtMoves(ultimate);
        const train = TRAINS.has(spec.id);
        const frames = art.get(spec.id);
        const frame = ultimateArtCursor(ultimate, time, duration, triggered);
        const texture = frames?.[0];
        if (diagnostic) diagnostic.push(`${spec.id}:${frames?.length ?? 0}:${frame.toFixed(2)}`);
        const size = (train ? Math.max(186, box.w * 1.36) : Math.max(88, Math.min(256, Math.max(box.w, box.h) * .91)))
          * (1 + .047 * Math.sin(time * .22));
        const ratio = texture ? texture.width / texture.height : 1;
        const width = size * Math.min(1, ratio);
        const height = size / Math.max(1, ratio);
        const bob = moving ? Math.sin(time * .28) * 2 : -Math.sin(time * .13) * 5;
        const angle = spec.primitive === 'dashStrike' ? (beat - .5) * .24 * facing
          : spec.primitive === 'spawnEntity' && !train ? Math.sin(time * .14) * .055 * facing : 0;
        paintPair(focal, incoming, frames, frame, x, y + bob, width, height, facing,
          opacity * (active ? .98 : .78), angle);
        ground.visible = true;
        ground.position.set(x, y + height * .4);
        ground.width = width * (.74 + .18 * beat);
        ground.height = Math.max(8, height * .16);
        ground.tint = spec.colors[0];
        ground.alpha = opacity * .35;
        const beam = spec.primitive === 'spawnProjectile' || spec.primitive === 'dashStrike';
        accent.visible = triggered || !texture;
        const accentTexture = beam ? streak : ring;
        if (accent.texture !== accentTexture) accent.texture = accentTexture;
        accent.position.set(x, y);
        accent.width = width * (1 + .22 * beat);
        accent.height = beam ? 8 + beat * 10 : height * .81;
        accent.rotation = beam ? -.25 * facing : 0;
        accent.tint = spec.colors[1];
        accent.alpha = opacity * (active ? .51 : .22);
        rings.visible = spec.id === 'ult_nyerere';
        marks.visible = spec.id === 'ult_macron';
        const signatureAlpha = active ? .75 : .24;
        if (rings.visible) {
          rings.position.set(x, y);
          rings.alpha = signatureAlpha;
          for (let i = 0; i < rings.children.length; i++) {
            const sprite = rings.children[i] as Sprite;
            const scale = (.53 + i * .23) * 64 / 56;
            sprite.width = box.w * scale;
            sprite.height = box.h * scale;
            sprite.tint = spec.colors[1];
          }
        }
        if (marks.visible) {
          marks.position.set(x, y);
          marks.alpha = signatureAlpha;
          for (let i = 0; i < MARKS.length; i++) {
            const sprite = marks.children[i] as Sprite;
            sprite.position.set(MARKS[i].x * box.w * .5, MARKS[i].y * box.h * .5);
            sprite.tint = spec.colors[1];
          }
        }
        for (let i = 0; i < MOTES; i++) {
          const particle = particles[slot * MOTES + i];
          const age = ((time + i * 5) % 42) / 42;
          const angle = i * 2.39996 + time * .13;
          particle.x = x + facing * (moving && i >= 6 ? -width * (.15 + age * .68) : Math.cos(angle) * width * (.33 + age * .49));
          particle.y = y + Math.sin(angle) * height * (.33 + age * .46);
          particle.scaleX = particle.scaleY = (3 + age * 6) / dot.width;
          particle.tint = spec.colors[i % 2];
          particle.alpha = opacity * (1 - age) * (active ? .85 : .44);
        }
        slot++;
      }
      motes.visible = slot > 0;
      for (let i = slot; i < sprites.length; i++) {
        const { ground, focal, incoming, accent, rings, marks } = sprites[i];
        ground.visible = focal.visible = incoming.visible = accent.visible = rings.visible = marks.visible = false;
      }
      for (let i = slot * MOTES; i < particles.length; i++) particles[i].alpha = 0;
    },
  };
}
