import type { CSSProperties } from 'react';
import type { TouchPlacement } from '../types/game';

export const DEFAULT_DPAD_PREVIEW: TouchPlacement = { x: 15, y: 25, scale: 1 };
export const DPAD_MIN_SCALE = 0.6;
export const DPAD_MAX_SCALE = 1.65;
const bound = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

export function dpadPlacementStyle(position?: TouchPlacement): CSSProperties | undefined {
  if (!position) return undefined;
  return {
    '--dpad-x': `${bound(position.x, 0, 100, DEFAULT_DPAD_PREVIEW.x)}%`,
    '--dpad-y': `${bound(position.y, 0, 100, DEFAULT_DPAD_PREVIEW.y)}%`,
    '--dpad-scale': bound(position.scale ?? 1, DPAD_MIN_SCALE, DPAD_MAX_SCALE, 1),
  } as CSSProperties;
}

export function touchPositionAt(x: number, y: number, area: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>) {
  return {
    x: Math.round(bound((x - area.left) / area.width * 100, 0, 100, 50)),
    y: Math.round(bound((1 - (y - area.top) / area.height) * 100, 0, 100, 50)),
  };
}
