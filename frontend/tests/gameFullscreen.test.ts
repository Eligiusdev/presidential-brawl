import { expect, test, vi } from 'vitest';
import { enterGameFullscreen } from '../src/ui/gameFullscreen';

function setup(existing: Element | null = null) {
  const request = vi.fn(async (_?: FullscreenOptions) => {});
  const doc = { documentElement: { requestFullscreen: request } as unknown as HTMLElement, fullscreenElement: existing };
  return { doc, request };
}

test('uses immersive fullscreen even in landscape without an orientation lock API', async () => {
  const { doc, request } = setup();
  expect(await enterGameFullscreen(doc, { type: 'landscape-primary' })).toEqual({ fullscreen: true, landscape: true });
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith({ navigationUI: 'hide' });
});

test('enters fullscreen before attempting orientation lock from portrait', async () => {
  const { doc, request } = setup();
  const lock = vi.fn(async () => { expect(request).toHaveBeenCalledOnce(); });
  expect(await enterGameFullscreen(doc, { type: 'portrait-primary', lock })).toEqual({ fullscreen: true, landscape: true });
  expect(lock).toHaveBeenCalledWith('landscape');
});

test('keeps fullscreen usable when automatic rotation is denied', async () => {
  const { doc } = setup();
  const lock = vi.fn(async () => { throw Error('not supported'); });
  expect(await enterGameFullscreen(doc, { type: 'portrait-primary', lock })).toEqual({ fullscreen: true, landscape: false });
});
