import type { CSSProperties } from 'react';
import type { TouchButtonLayout, TouchPlacement } from '../types/game';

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

export function touchButtonStyle(position: TouchPlacement): CSSProperties {
  return {
    '--button-x': `${bound(position.x, 0, 100, 50)}%`,
    '--button-y': `${bound(100 - position.y, 0, 100, 50)}%`,
    '--button-scale': bound(position.scale ?? 1, .7, 1.65, 1),
  } as CSSProperties;
}

export function sanitizeTouchButtons(raw: unknown): TouchButtonLayout | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const result: TouchButtonLayout = {};
  const source = raw as Record<string, unknown>;
  for (const key of ['left', 'right', 'jump', 'down', 'light', 'medium', 'heavy', 'special', 'dash', 'ult', 'reload'] as const) {
    const item = source[key] as TouchPlacement | undefined;
    if (!item || typeof item !== 'object' || !Number.isFinite(item.x) || !Number.isFinite(item.y)) continue;
    result[key] = {
      x: bound(item.x, 0, 100, 50), y: bound(item.y, 0, 100, 50),
      scale: bound(item.scale ?? 1, .7, 1.65, 1),
    };
  }
  return Object.keys(result).length ? result : undefined;
}
