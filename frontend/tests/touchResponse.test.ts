import { describe, expect, it } from 'vitest';
import { TouchResponse } from '../src/engine/touchResponse';

describe('online touch to render diagnostic', () => {
  it('counts the first drawn attack after an isolated light press', () => {
    const sample = new TouchResponse();
    sample.rendered(10, 'neutral');
    sample.press(18, true);
    expect(sample.rendered(25, 'neutral')).toBeUndefined();
    sample.release();
    expect(sample.rendered(37, 'light')).toBe(19);
    expect(sample.rendered(45, 'light')).toBeUndefined();
  });

  it('does not treat held inputs or an existing attack as a new sample', () => {
    const sample = new TouchResponse();
    sample.rendered(12, 'light');
    sample.press(15, true);
    sample.rendered(25, 'neutral');
    sample.press(29, true);
    expect(sample.rendered(36, 'light')).toBeUndefined();
    sample.release();
    sample.rendered(50, 'neutral');
    sample.press(55, false);
    expect(sample.rendered(60, 'light')).toBeUndefined();
  });

  it('rejects stale, interrupted, and round-change measurements', () => {
    for (const mode of ['stale', 'other pose', 'other input', 'reset']) {
      const sample = new TouchResponse();
      sample.rendered(10, 'neutral');
      sample.press(15, true);
      if (mode === 'other pose') sample.rendered(20, 'other');
      if (mode === 'other input') sample.cancel();
      if (mode === 'reset') sample.reset();
      expect(sample.rendered(mode === 'stale' ? 520 : 25, 'light')).toBeUndefined();
    }
  });
});
