import 'pixi.js/prepare';
import { Application, Assets, BitmapText, Container, ImageSource, Rectangle, Sprite, Texture } from 'pixi.js';
import { PRESIDENTS_DATA } from '../data/presidents';
import { STAGES_DATA } from '../data/stages';
import { atlasPose, fighterAtlasArt, resolveCombatSprite, type FighterAtlasArt } from '../engine/fighterSprites';
import { renderCharacterPreview, type PreviewAnimState } from '../engine/pixelRenderer';
import { stageArtUrl, stageNightMix } from '../engine/stageAtmosphere';
import { localVersusCamera, type VersusCameraFighter } from '../engine/versusCamera';
import type { MatchSnapshot } from '../network/matchState';
import { createFighterVisualSync } from './syncFighterVisuals';
import { createPixiUltimates } from './pixiUltimates';
import { createPixiTagHUD } from './pixiTagHUD';
import { createArenaAtlas } from './pixiArenaArt';
import { Field, MAX_PLAYERS, STRIDE } from './wasmBridge';
import type { StageTime } from '../types/game';
import { performanceDetailsEnabled } from '../engine/performanceMetrics';

type PoseVisual = ReturnType<typeof atlasPose>;
type PixiAtlas = { art: FighterAtlasArt; texture: (pose: PoseVisual) => Texture; guard: Texture; portrait: Texture };
const bridgeClips = ['guard', 'walk', 'jump', 'dash', 'slash', 'hurt'] as const;
const fallbackClips: readonly PreviewAnimState[] = ['idle', 'walk', 'jump', 'run', 'sig', 'idle'];
const slotOf = (player: MatchSnapshot['players'][number], index: number) => (player as { pi?: number }).pi ?? player.slot ?? index;
const faceOf = (player: MatchSnapshot['players'][number]) => (player as { face?: number }).face ?? player.facing;
const WIDTH = 1440;
const HEIGHT = 810;
const BAR_WIDTH = 140;

export async function createPixiCombat(target: HTMLCanvasElement, initial: MatchSnapshot, teams?: readonly string[][], showPlayerCards = true, stageTime: StageTime = 'cycle',
  options?: { timing?: (phase: string, ms: number) => void; parallelAtlasLoad?: boolean }) {
  const stage = STAGES_DATA[initial.stage] ?? STAGES_DATA[0];
  const ids = new Array<string>(MAX_PLAYERS).fill('');
  initial.players.forEach((player, index) => { ids[slotOf(player, index)] = player.fighterId; });
  const fighters = new Map(PRESIDENTS_DATA.map(fighter => [fighter.id, fighter]));
  const roster = [...new Set([...ids, ...(teams?.flat() ?? [])].filter(Boolean))];
  const time = <T,>(phase: string, promise: Promise<T>, start = performance.now()) => promise.then(value => {
    options?.timing?.(phase, performance.now() - start);
    return value;
  });
  const loading = new Map<string, ReturnType<typeof fighterAtlasArt>>();
  // Start the selected leaders first, then reserves and the stage while WebGL
  // opens. Atlas loading always resolves to authored art or a playable backup.
  if (options?.parallelAtlasLoad) for (const id of roster) {
    const fighter = fighters.get(id);
    if (fighter) loading.set(id, fighterAtlasArt(fighter));
  }
  if (options?.timing && loading.size) void time('fighters-decode', Promise.all(loading.values())).catch(() => {});
  const loadStage = () => time('arena-decode',
    Promise.all((['day', 'night'] as const).map(period => Assets.load<Texture>(stageArtUrl(stage.id, period)))));
  // Settle the early promise to avoid an unhandled rejection if WebGL fails.
  const earlyStage = options?.parallelAtlasLoad ? loadStage().then(
    result => ({ result } as const), error => ({ error } as const)) : undefined;
  let particleStride = 1;
  const app = new Application();
  const ownedTextures: Texture[] = [];
  const ownedSources: ImageSource[] = [];
  const arenaAtlases: ReturnType<typeof createArenaAtlas>[] = [];
  const destroy = () => {
    app.destroy({ removeView: true }, { children: true });
    for (const texture of ownedTextures) texture.destroy(false);
    for (const source of ownedSources) source.destroy();
    for (const atlas of arenaAtlases) atlas.destroy();
  };

  await time('webgl-init', app.init({
    width: 960, height: 540, autoStart: false, antialias: false,
    preference: 'webgl', resolution: Math.min(window.devicePixelRatio || 1, 1.5),
    backgroundColor: 0x10182a, backgroundAlpha: 1,
  }));
  app.ticker.remove(app.render, app);
  app.ticker.maxFPS = 0;
  try {
    const world = new Container();
    const hud = new Container();
    const unusedCards = new Container({ visible: false });
    hud.addChild(unusedCards);
    const viewport = new Container();
    viewport.scale.set(960 / WIDTH);
    viewport.addChild(world, hud);
    app.stage.addChild(viewport);
    const loadedStage = await earlyStage;
    if (loadedStage && 'error' in loadedStage) throw loadedStage.error;
    const stageTextures = loadedStage?.result ?? await loadStage();
    const backgrounds = stageTextures.map(texture => {
      const sprite = new Sprite(texture);
      sprite.anchor.set(.5);
      sprite.scale.set(Math.max(WIDTH * 1.16 / texture.width, HEIGHT * 1.1 / texture.height));
      sprite.position.set(WIDTH / 2, HEIGHT / 2);
      return sprite;
    });
    viewport.addChildAt(backgrounds[0], 0);
    viewport.addChildAt(backgrounds[1], 1);
    stageTextures.forEach((texture, time) => arenaAtlases.push(createArenaAtlas(stage, time, texture)));
    const art = arenaAtlases[0];
    const platforms = Array.from({ length: 16 }, (_, slot) => art.platform(slot > 0));
    let platformNight = 0;
    const shots = Array.from({ length: 80 }, () => new Sprite(Texture.EMPTY));
    const particles = Array.from({ length: 128 }, () => art.particle());
    const hazards = Array.from({ length: 16 }, () => new Sprite(Texture.WHITE));
    for (const hazard of hazards) {
      hazard.tint = 0xff4538;
      world.addChild(hazard);
    }
    for (const platform of platforms) world.addChild(platform);

    const ultimates = createPixiUltimates(world, art.effectTextures, ownedTextures);
    const ultimateArtReady = ultimates.load(teams ? teams.flat().map(fighterId => ({ fighterId })) : initial.players);

    const fallbackAtlases = new Map<string, (clip: PreviewAnimState) => Texture>();
    const atlasResults = await time('fighters-prepare', Promise.allSettled(roster.map(async id => {
      const fighter = fighters.get(id);
      if (!fighter) return;
      const visual = await (loading.get(id) ?? fighterAtlasArt(fighter));
      if (!visual) {
        // A missing cosmetic asset must not invalidate the simulation or leave
        // a fighter invisible. Reuse the fighter's own palette and geometry.
        const poses = new Map<PreviewAnimState, Texture>();
        const pose = (clip: PreviewAnimState) => {
          const cached = poses.get(clip);
          if (cached) return cached;
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 112;
          renderCharacterPreview(canvas, fighter, clip, clip === 'sig' ? 8 : 0, 1, true, true);
          const source = new ImageSource({ resource: canvas, scaleMode: 'nearest' });
          const texture = new Texture({ source, defaultAnchor: { x: .5, y: 98 / 112 } });
          ownedSources.push(source);
          ownedTextures.push(texture);
          poses.set(clip, texture);
          return texture;
        };
        fallbackAtlases.set(id, pose);
        pose('idle');
        return;
      }
      const sources = new Map<HTMLImageElement, ImageSource>();
      const textures = new Map<string, Texture>();
      const sourceFor = (image: HTMLImageElement) => {
        let source = sources.get(image);
        if (!source) {
          source = new ImageSource({ resource: image, scaleMode: 'linear' });
          sources.set(image, source);
          ownedSources.push(source);
        }
        return source;
      };
      const texture = (value: PoseVisual) => {
        const key = (value.source === visual.atlas ? 'body:' : 'item:') + value.name;
        let cached = textures.get(key);
        if (!cached) {
          const [x, y, w, h] = value.region;
          // In Canvas the equipment overlay is drawn at the base pose size.
          const logicalWidth = value.pose.region[2], logicalHeight = value.pose.region[3];
          cached = new Texture({ source: sourceFor(value.source), frame: new Rectangle(x, y, w, h),
            orig: new Rectangle(0, 0, logicalWidth, logicalHeight),
            defaultAnchor: { x: value.pose.anchor[0] / logicalWidth, y: value.pose.anchor[1] / logicalHeight } });
          textures.set(key, cached);
          ownedTextures.push(cached);
        }
        return cached;
      };
      const guard = texture(atlasPose(visual, 'guard', 0));
      const portrait = visual.portrait ? new Texture({ source: sourceFor(visual.portrait) }) : guard;
      if (portrait !== guard) ownedTextures.push(portrait);
      return [id, { art: visual, texture, portrait, guard }] as const;
    })));
    await ultimateArtReady;
    const readyAtlases = new Map<string, PixiAtlas>();
    for (const result of atlasResults) {
      if (result.status === 'rejected') throw result.reason;
      if (result.value) readyAtlases.set(...result.value);
    }
    const visuals = ids.map((id, slot) => {
      const fighter = fighters.get(id);
      const atlas = readyAtlases.get(id);
      const root = new Container();
      const body = new Sprite(atlas?.guard ?? Texture.EMPTY);
      root.visible = false;
      root.addChild(body);
      world.addChild(root);
      const card = new Container();
      card.position.set(14 + slot * 177, 12);
      card.visible = false;
      const panel = new Sprite(Texture.WHITE);
      panel.tint = 0x121d33;
      panel.width = 156;
      panel.height = 56;
      panel.alpha = .9;
      const label = new BitmapText({ text: fighter?.name ?? '', style: { fontFamily: 'Arial', fontSize: 15, fill: 0xffffff } });
      label.position.set(8, 5);
      if (label.width > 140) label.scale.set(140 / label.width);
      const status = new BitmapText({ text: '0% · 3 vidas', style: { fontFamily: 'Arial', fontSize: 17, fill: 0xffffff } });
      status.position.set(8, 24);
      const track = new Sprite(Texture.WHITE);
      track.tint = 0x293b5b;
      track.position.set(8, 47);
      track.width = BAR_WIDTH;
      track.height = 4;
      const ultimate = new Sprite(Texture.WHITE);
      ultimate.tint = 0xffce51;
      ultimate.position.copyFrom(track.position);
      ultimate.height = 4;
      ultimate.width = 0;
      card.addChild(panel, label, status, track, ultimate);
      (teams || !showPlayerCards ? unusedCards : hud).addChild(card);
      return { root, hud: card, body, poses: [],
        ultimate, ultimateWidth: BAR_WIDTH,
        setStatus: (damage: number, stocks: number) => { if (showPlayerCards && !teams) status.text = `${damage}% · ${stocks} vidas`; },
      };
    });
    for (const shot of shots) world.addChild(shot);
    world.addChild(ultimates.signatures);
    for (const particle of particles) world.addChild(particle);
    const shadows = visuals.map(visual => {
      const shadow = new Sprite(Texture.WHITE);
      shadow.anchor.set(.5);
      shadow.width = 38;
      shadow.height = 4;
      shadow.tint = 0x131724;
      shadow.alpha = .38;
      visual.root.addChildAt(shadow, 0);
      return shadow;
    });
    const sync = createFighterVisualSync(visuals);
    const tagHUD = teams && createPixiTagHUD(hud, teams, id => readyAtlases.get(id)?.portrait ?? fallbackAtlases.get(id)?.('idle') ?? Texture.EMPTY);
    const fallback = new Float32Array(MAX_PLAYERS * STRIDE);
    const playersBySlot: Array<MatchSnapshot['players'][number] | undefined> = new Array(MAX_PLAYERS);
    const bridgePose = new Int8Array(MAX_PLAYERS).fill(-1), bridgeStarted = new Float64Array(MAX_PLAYERS);
    const cameraFighters: VersusCameraFighter[] = Array.from({ length: 2 }, () => ({ cx: 0, y: 0, h: 0, dead: 1 }));
    const cameraView = { x: 720, y: 405, zoom: 1.25 };
    const applyCamera = (camera: { x: number; y: number; zoom: number }) => {
      world.scale.set(camera.zoom);
      world.position.set(WIDTH / 2 - camera.x * camera.zoom, HEIGHT / 2 - camera.y * camera.zoom);
      for (const layer of backgrounds) layer.position.set(WIDTH / 2 - (camera.x - WIDTH / 2) * .15,
        HEIGHT / 2 - (camera.y - 425) * .1);
    };
    app.canvas.className = target.className;
    app.canvas.setAttribute('aria-label', 'Arena multijugador WebGL');
    app.canvas.dataset.renderer = 'pixi';
    const scene = {
      app,
      sync(state: Float32Array | null, snapshot: MatchSnapshot, tagState: Uint32Array | null = null,
        versus?: { previous: MatchSnapshot; blend: number }) {
        const night = stageNightMix(stageTime, snapshot.tick, snapshot.world.stageNightStart);
        backgrounds[1].alpha = night;
        backgrounds[1].visible = night > 0;
        backgrounds[0].visible = night < 1;
        playersBySlot.fill(undefined);
        snapshot.players.forEach((player, index) => { playersBySlot[slotOf(player, index)] = player; });
        const viewAhead = state !== null;
        if (!state) {
          fallback.fill(0);
          for (let index = 0; index < snapshot.players.length; index++) {
            const p = snapshot.players[index];
            const b = slotOf(p, index) * STRIDE;
            const prev = versus?.previous.players.find((q, i) => slotOf(q, i) === slotOf(p, index) && q.fighterId === p.fighterId);
            const smooth = prev && prev.stocks === p.stocks && Boolean(prev.dead) === Boolean(p.dead);
            const x = versus && smooth ? prev.x + (p.x - prev.x) * versus.blend : p.x;
            const y = versus && smooth ? prev.y + (p.y - prev.y) * versus.blend : p.y;
            fallback[b + Field.Active] = p.dead === 0 && p.stocks > 0 ? 1 : 0;
            fallback[b + Field.X] = x + p.w / 2;
            fallback[b + Field.Y] = y + p.h;
            fallback[b + Field.Facing] = faceOf(p);
            fallback[b + Field.Pose] = p.stun > 0 ? 5 : p.atk ? 4 : p.dashT > 0 ? 3 : !p.on ? 2 : Math.abs(p.vx) > .4 ? 1 : 0;
            fallback[b + Field.Damage] = p.damage;
            fallback[b + Field.Ultimate] = Math.max(0, Math.min(1, p.ultCharge / 100));
            fallback[b + Field.Stocks] = p.stocks;
          }
          state = fallback;
        }
        const camera = snapshot.world.camera;
        if (snapshot.players.length === 2) {
          for (let index = 0; index < snapshot.players.length; index++) {
            const p = snapshot.players[index];
            const b = slotOf(p, index) * STRIDE;
            const tracked = cameraFighters[index];
            tracked.cx = state[b + Field.X];
            tracked.y = state[b + Field.Y] - p.h;
            tracked.h = p.h;
            tracked.dead = state[b + Field.Active] > 0 ? 0 : 1;
          }
          const target = localVersusCamera(cameraFighters);
          const ease = target.active ? .12 : .1;
          cameraView.x += (target.x - cameraView.x) * ease;
          cameraView.y += (target.y - cameraView.y) * ease;
          cameraView.zoom += (target.zoom - cameraView.zoom) * .1;
          applyCamera(cameraView);
        } else if (snapshot.players.length > 2 && camera && Number.isFinite(camera.x) &&
            Number.isFinite(camera.y) && Number.isFinite(camera.zoom) && camera.zoom > 0) {
          applyCamera(camera);
        } else {
          applyCamera({ x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 });
        }
        tagHUD?.(tagState, snapshot.tick);
        sync(state);
        const diagnostic: string[] | undefined = performanceDetailsEnabled ? [] : undefined;
        for (let i = 0; i < visuals.length; i++) {
          const { body, root } = visuals[i];
          if (!root.visible) continue;
          const base = i * STRIDE;
          const poseIndex = state[base + Field.Pose];
          if (poseIndex !== bridgePose[i]) { bridgePose[i] = poseIndex; bridgeStarted[i] = snapshot.tick; }
          const player = playersBySlot[i];
          const assistSeat = teams && i >= 2 && i < 4 ? i - 2 : -1;
          const fighterId = player?.fighterId ?? (assistSeat >= 0 ? snapshot.tagAssistIds?.[assistSeat] : undefined);
          const atlas = fighterId ? readyAtlases.get(fighterId) : undefined;
          const fallbackPose = fighterId ? fallbackAtlases.get(fighterId) : undefined;
          body.visible = Boolean(atlas || fallbackPose);
          shadows[i].visible = Boolean(player?.on) && poseIndex !== 2;
          const face = state[base + Field.Facing] < 0 ? -1 : 1;
          if (!atlas) {
            if (fallbackPose) {
              const clip = (assistSeat >= 0 && !player) || snapshot.cine?.f === i ? 'sig'
                : player?.winning ? 'victory' : fallbackClips[poseIndex] ?? 'idle';
              const texture = fallbackPose(clip);
              if (body.texture !== texture) { body.texture = texture; body.anchor.copyFrom(texture.defaultAnchor!); }
              body.skew.x = body.y = 0;
              body.scale.set(face * (player?.squashX || 1), player?.squashY || 1);
              body.alpha = player && player.inv > 0 && snapshot.tick % 6 < 3 ? .48 : 1;
              diagnostic?.push(`${i}:${fighterId}:fallback:${clip}`);
            }
            continue;
          }
          const snapshotPose = player ? player.stun > 0 ? 5 : player.atk ? 4 : player.dashT > 0 ? 3 :
            !player.on ? 2 : Math.abs(player.vx) > .4 ? 1 : 0 : -1;
          let pose: PoseVisual;
          if (player && snapshot.cine?.f === i) pose = atlasPose(atlas.art, 'ultimate', snapshot.cine.t);
          else if (player && (!viewAhead || snapshotPose === poseIndex || player.winning || player.pickupT)) {
            pose = resolveCombatSprite(atlas.art, player, snapshot.tick, face);
          } else if (assistSeat >= 0 && !player) {
            pose = atlasPose(atlas.art, fighterId === 'aquiles' ? 'up' : 'slash', 24 - (snapshot.tagAssistTicks?.[assistSeat] ?? 24));
          } else {
            const clip = bridgeClips[poseIndex] ?? 'guard';
            pose = atlasPose(atlas.art, clip === 'dash' && !atlas.art.meta.animations.dash ? 'walk' : clip,
              clip === 'guard' || clip === 'walk' ? snapshot.tick : Math.max(0, snapshot.tick - bridgeStarted[i]));
          }
          const texture = atlas.texture(pose);
          if (body.texture !== texture) { body.texture = texture; body.anchor.copyFrom(texture.defaultAnchor!); }
          const sx = player?.squashX || 1, sy = player?.squashY || 1;
          const shear = -face * sx * (pose.motion?.lean ?? 0);
          const stretch = sy * (pose.motion?.stretch ?? 1);
          body.skew.x = Math.atan2(shear, stretch);
          body.y = -sy * (pose.motion?.lift ?? 0);
          body.scale.set(face * sx * pose.pose.scale, Math.hypot(shear, stretch) * pose.pose.scale);
          body.alpha = player && player.inv > 0 && snapshot.tick % 6 < 3 ? .48 : 1;
          diagnostic?.push(`${i}:${fighterId}:${pose.clip}:${pose.name}`);
        }
        if (diagnostic) app.canvas.dataset.atlasActors = diagnostic.join(',');
        const ultimateDiagnostic = diagnostic ? [] as string[] : undefined;
        ultimates.sync(snapshot, versus?.previous, versus?.blend, ultimateDiagnostic);
        if (ultimateDiagnostic) app.canvas.dataset.ultimateMotion = ultimateDiagnostic.join(',');
        const main = snapshot.world.main;
        const ledges = snapshot.world.plats;
        const nextLight = Number(night >= .5);
        if (nextLight !== platformNight) {
          platformNight = nextLight;
          for (let i = 0; i < platforms.length; i++) platforms[i].texture = arenaAtlases[nextLight].platformTexture(i > 0);
        }
        const campal = snapshot.players.length >= 6;
        const top = campal ? Math.min(...(ledges ?? []).map(p => p.by ?? p.y)) : 0;
        for (let i = 0; i < platforms.length; i++) {
          const geometry = i === 0 ? main : ledges?.[i - 1];
          const sprite = platforms[i];
          sprite.visible = Boolean(geometry);
          if (geometry) {
            sprite.position.set(geometry.x, geometry.y);
            sprite.width = geometry.w;
            sprite.height = i === 0 && 'h' in geometry ? Number(geometry.h) :
              campal ? (snapshot.players.length === 8 && (ledges?.[i - 1]?.by ?? geometry.y) === top ? 7 : 12) : 16;
          }
        }
        for (let i = 0; i < shots.length; i++) {
          const shot = snapshot.projectiles?.[i];
          const sprite = shots[i];
          sprite.visible = Boolean(shot);
          if (shot) {
            const texture = art.projectile(shot.kind);
            if (sprite.texture !== texture) sprite.texture = texture;
            sprite.tint = shot.kind === 'pulse' && shot.ownerColor ? shot.ownerColor : 0xffffff;
            const direction = shot.dir < 0 || (shot.dir == null && shot.vx < 0) ? -1 : 1;
            sprite.width = shot.w;
            sprite.height = shot.h;
            sprite.scale.x = direction * Math.abs(sprite.scale.x);
            sprite.position.set(shot.x + (direction < 0 ? shot.w : 0), shot.y);
          }
        }
        const zones = (snapshot.telegraph ?? snapshot.world.telegraph)?.zones;
        for (let i = 0; i < hazards.length; i++) {
          const zone = zones?.[i];
          const sprite = hazards[i];
          sprite.visible = Boolean(zone);
          if (zone) {
            sprite.alpha = snapshot.tick % 6 < 3 ? .32 : .16;
            sprite.position.set(zone.x, zone.y);
            sprite.width = zone.w;
            sprite.height = zone.h;
          }
        }
        const effects = snapshot.world.particles;
        for (let i = 0; i < particles.length; i++) {
          const effect = effects?.[i * particleStride];
          const sprite = particles[i];
          sprite.visible = Boolean(effect);
          if (effect) {
            sprite.position.set(effect.x, effect.y);
            sprite.width = sprite.height = Math.max(1, effect.z * 2);
            sprite.alpha = Math.max(0, Math.min(1, effect.l / Math.max(1, effect.m)));
            sprite.tint = effect.col;
          }
        }
      },
      destroy,
      setParticleStride: (step: number) => { particleStride = Math.max(1, Math.floor(step)); },
    };
    scene.sync(null, initial);
    await time('gpu-upload', app.renderer.prepare.upload([app.stage, ...ownedTextures, art.effectTextures.dot]));
    ultimates.warmup(() => app.render());
    return scene;
  } catch (error) {
    destroy();
    throw error;
  }
}
