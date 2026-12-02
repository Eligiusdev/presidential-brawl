import { expect, test } from 'vitest';
import type { MatchSnapshot } from '../src/network/matchState';
import { SnapshotPlayback } from '../src/network/snapshotPlayback';

const snapshot = (frame: number, tick = frame) => ({ frame, tick }) as MatchSnapshot;
const presented = (view: NonNullable<ReturnType<SnapshotPlayback['sample']>>) =>
  view.previous.frame! + (view.latest.frame! - view.previous.frame!) * view.blend;

test('late snapshots and bursts do not rewind presentation or extrapolate', () => {
  const playback = new SnapshotPlayback();
  playback.push(snapshot(100));
  playback.push(snapshot(102));
  expect(presented(playback.sample(0)!)).toBe(100);
  expect(presented(playback.sample(100)!)).toBe(102);
  playback.push(snapshot(110));
  playback.push(snapshot(112));
  const resumed = presented(playback.sample(116)!);
  expect(resumed).toBeGreaterThan(102);
  expect(resumed).toBeLessThan(110);
  expect(presented(playback.sample(300)!)).toBe(112);
});

test('uses the wire frame during hitstop and resets between rounds', () => {
  const playback = new SnapshotPlayback();
  playback.push(snapshot(9, 6));
  playback.push(snapshot(11, 6));
  playback.sample(0);
  expect(presented(playback.sample(1000 / 60)!)).toBe(10);
  playback.reset();
  expect(playback.sample(100)).toBeNull();
  playback.push(snapshot(1));
  expect(presented(playback.sample(105)!)).toBe(1);
});
