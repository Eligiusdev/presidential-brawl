import { expect, test } from 'vitest';
import { dpadPlacementStyle, touchPositionAt } from '../src/input/touchDpadLayout';

test('keeps existing layouts edge-anchored until the player customizes the cruceta', () => {
  expect(dpadPlacementStyle()).toBeUndefined();
});

test('uses a bounded centre and independently adjustable size', () => {
  expect(dpadPlacementStyle({ x: -15, y: 115, scale: 2 })).toEqual({
    '--dpad-x': '0%', '--dpad-y': '100%', '--dpad-scale': 1.65,
  });
  expect(dpadPlacementStyle({ x: 33, y: 28, scale: 1.25 })).toEqual({
    '--dpad-x': '33%', '--dpad-y': '28%', '--dpad-scale': 1.25,
  });
});

test('maps touch drags into portable coordinates and clamps outside the preview', () => {
  const area = { left: 30, top: 40, width: 400, height: 200 };
  expect(touchPositionAt(130, 190, area)).toEqual({ x: 25, y: 25 });
  expect(touchPositionAt(520, -5, area)).toEqual({ x: 100, y: 100 });
});

test('keeps separate direction and attack positions, sanitizing only supported controls', async () => {
  const { sanitizeTouchButtons, touchButtonStyle } = await import('../src/input/touchDpadLayout');
  const input = { left: { x: 23, y: 45 }, special: { x: 143, y: -7, scale: 3 }, heavy: { x: 78, y: 36, scale: .9 },
    right: { x: '77', y: 2 }, invalid: { x: 10, y: 5 } };
  const result = sanitizeTouchButtons(input);
  expect(result).toEqual({ left: { x: 23, y: 45, scale: 1 }, special: { x: 100, y: 0, scale: 1.65 }, heavy: { x: 78, y: 36, scale: .9 } });
  expect(touchButtonStyle(result!.left!)).toEqual({ '--button-x': '23%', '--button-y': '55%', '--button-scale': 1 });
  expect(sanitizeTouchButtons(undefined)).toBeUndefined();
});
