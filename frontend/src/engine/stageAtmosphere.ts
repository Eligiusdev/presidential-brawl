import type { StageDef, StageTime } from '../types/game';
import { stageVisuals } from './visualCatalog';

export const STAGE_LIGHT_PERIOD = 120 * 60;
const TRANSITION = 360;

export function stageStartsAtNight(seed: number) {
  return (seed & 1) === 1;
}
export function stageNightMix(time: StageTime | undefined, frame: number, startsAtNight = false) {
  if (time === 'day') return 0;
  if (time === 'night') return 1;
  const segment = Math.floor(frame / STAGE_LIGHT_PERIOD);
  if (!segment) return Number(startsAtNight);
  const t = Math.min(1, (frame % STAGE_LIGHT_PERIOD) / TRANSITION);
  const blend = t * t * (3 - 2 * t);
  const dayStartMix = segment % 2 ? blend : 1 - blend;
  return startsAtNight ? 1 - dayStartMix : dayStartMix;
}

export function stageArtUrl(id: string, time: 'day' | 'night') {
  const art = stageVisuals[id]?.[time];
  return `${import.meta.env?.BASE_URL ?? '/'}assets/stages/${art ? `${art.file}?art=${art.revision}` : `${id}-${time}.webp`}`;
}

// Shared by the simulation and renderer so a telegraph marks the actual hazard.
export function stageHazardColumns(hazard: StageDef['hazard'], frame: number, phaseFrame: number, width: number) {
  switch (hazard) {
    case 'scanner': return [{ x: width / 2 + Math.sin(frame * 0.035) * 470, halfWidth: 34, danger: true }];
    case 'street-lamps': return [{ x: width * (Math.floor(phaseFrame / 70) % 2 ? 0.68 : 0.32), halfWidth: 66, danger: true }];
    case 'central-updraft': return [{ x: width / 2, halfWidth: 145, danger: false }];
    case 'thermal-columns': return [{ x: width * 0.28, halfWidth: 86, danger: false }, { x: width * 0.72, halfWidth: 86, danger: false }];
    default: return [];
  }
}

const images = new Map<string, { image: HTMLImageElement; started: number }>();
function stageImage(id: string, time: 'day' | 'night') {
  if (typeof Image === 'undefined') return;
  const url = stageArtUrl(id, time);
  let asset = images.get(url);
  if (!asset || (asset.image.complete && !asset.image.naturalWidth && Date.now() - asset.started >= 5000)) {
    const image = new Image();
    image.src = url;
    asset = { image, started: Date.now() };
    images.set(url, asset);
  }
  return asset.image;
}

export function stageArt(id: string, time: 'day' | 'night') {
  const asset = stageImage(id, time);
  return asset?.complete && asset.naturalWidth ? asset : undefined;
}

export async function preloadStageArt(id: string) {
  await Promise.allSettled((['day', 'night'] as const).map(time => stageImage(id, time)?.decode()));
}
