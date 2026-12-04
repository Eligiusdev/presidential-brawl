import { expect, test, vi } from 'vitest';
import { createTagPress, TAG_TOUCH_HOLD_MS } from '../src/input/tagTouchGestures';

test('quick taps are preserved even between simulation frames', () => {
  const emit = vi.fn();
  const press = createTagPress(emit);
  expect(press.start(1, 20)).toBe(true);
  expect(press.start(2, 21)).toBe(false);
  expect(press.release(2, 25)).toBe(false);
  press.release(1, 27);
  expect(emit.mock.calls).toEqual([['assist']]);
});

test('fires a hold once, without also assisting on release', () => {
  const emit = vi.fn();
  const press = createTagPress(emit);
  press.start(1, 20);
  press.hold(1);
  press.hold(1);
  press.release(1, 20 + TAG_TOUCH_HOLD_MS);
  expect(emit.mock.calls).toEqual([['swap']]);
});

test('a delayed hold timer cannot turn a long press into an assist', () => {
  const emit = vi.fn();
  const press = createTagPress(emit);
  press.start(1, 20);
  press.release(1, 20 + TAG_TOUCH_HOLD_MS);
  expect(emit.mock.calls).toEqual([['swap']]);
});

test('losing a touch or rotating discards the pending command', () => {
  const emit = vi.fn();
  const press = createTagPress(emit);
  press.start(1, 0);
  press.cancel(2);
  expect(press.cancel()).toBe(true);
  press.hold(1);
  press.release(1, 40);
  expect(emit).not.toHaveBeenCalled();
});

test('does not arm a hold when the pointer ended before capture', () => {
  const emit = vi.fn();
  const press = createTagPress(emit);
  expect(press.start(1, 100, () => { throw new DOMException('Contact ended', 'NotFoundError'); })).toBe(false);
  expect(press.hold(1)).toBe(false);
  expect(press.release(1, 170)).toBe(false);
  expect(press.start(2, 200)).toBe(true);
  expect(press.release(2, 250)).toBe(true);
  expect(emit.mock.calls).toEqual([['assist']]);
});
