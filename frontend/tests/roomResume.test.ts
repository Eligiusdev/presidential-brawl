import { afterEach, expect, test, vi } from 'vitest';
import { scheduleRoomResume } from '../src/network/roomResume';

afterEach(() => vi.useRealTimers());

function setup(initial: boolean) {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  let online = initial;
  const events = new EventTarget();
  const attempt = vi.fn(), expire = vi.fn();
  const cancel = scheduleRoomResume(20_000, attempt, expire, { events, isOnline: () => online, now: Date.now });
  return { attempt, expire, cancel, connect() { online = true; events.dispatchEvent(new Event('online')); } };
}
test('retries an online browser after a bounded delay', () => {
  const s = setup(true);
  vi.advanceTimersByTime(749);
  expect(s.attempt).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(s.attempt).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(20_000);
  expect(s.expire).not.toHaveBeenCalled();
});
test('waits offline and resumes on online exactly once', () => {
  const s = setup(false);
  vi.advanceTimersByTime(4_000);
  expect(s.attempt).not.toHaveBeenCalled();
  s.connect(); s.connect();
  vi.advanceTimersByTime(20_000);
  expect(s.attempt).toHaveBeenCalledOnce();
  expect(s.expire).not.toHaveBeenCalled();
});
test('stops after the reservation window or an explicit cancel', () => {
  const s = setup(false);
  vi.advanceTimersByTime(20_000);
  s.connect();
  expect(s.expire).toHaveBeenCalledOnce();
  expect(s.attempt).not.toHaveBeenCalled();
  const canceled = setup(true);
  canceled.cancel(); canceled.connect();
  vi.advanceTimersByTime(20_000);
  expect(canceled.attempt).not.toHaveBeenCalled();
  expect(canceled.expire).not.toHaveBeenCalled();
});
