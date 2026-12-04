export const TAG_TOUCH_HOLD_MS = 300;
export const TAG_TOUCH_ACTIONS = [
  { assist: 'assistTap1', swap: 'tagSwap1' },
  { assist: 'assistTap2', swap: 'tagSwap2' },
] as const;
export type TagTouchAction = typeof TAG_TOUCH_ACTIONS[number]['assist' | 'swap'];

export function createTagPress(emit: (action: 'assist' | 'swap') => void) {
  let press: { pointer: number; start: number; swapped: boolean } | undefined;
  return {
    start(pointer: number, now: number, capture?: () => void) {
      if (press) return false;
      try { capture?.(); } catch (error) {
        // The contact may already have ended while pointerdown was queued.
        if (error instanceof DOMException && error.name === 'NotFoundError') return false;
        throw error;
      }
      press = { pointer, start: now, swapped: false };
      return true;
    },
    hold(pointer: number) {
      if (press?.pointer !== pointer || press.swapped) return false;
      press.swapped = true;
      emit('swap');
      return true;
    },
    release(pointer: number, now: number) {
      if (press?.pointer !== pointer) return false;
      const { start, swapped } = press;
      press = undefined;
      if (!swapped) emit(now - start >= TAG_TOUCH_HOLD_MS ? 'swap' : 'assist');
      return true;
    },
    cancel(pointer?: number) {
      if (!press || (pointer !== undefined && press.pointer !== pointer)) return false;
      press = undefined;
      return true;
    },
  };
}
