import { describe, expect, it, vi } from 'vitest';
import { LiveRollback, type OnlineWasm, type SyncReply } from '../src/network/liveRollback';

function setup(confirmResult = 2, streaming = false) {
  let head = 0;
  const wasm: OnlineWasm = {
    create: vi.fn(() => 15),
    advance: vi.fn(() => ++head),
    confirm: vi.fn((_id, first, inputs) => {
      if (confirmResult !== 3) head = Math.max(head, first + inputs.length - 1);
      return confirmResult;
    }),
    snapshot: vi.fn(() => null),
    free: vi.fn(),
  };
  let requestID = 0;
  const timeline = new LiveRollback(wasm, 0, () => ++requestID);
  const send = vi.fn(() => true);
  const reply = (frame: number, data: Partial<SyncReply>) => timeline.receive({
    type: 'rollbackSync', syncRequest: requestID, matchId: 7, frame, roomSlots: [0, 1], ...data,
  });
  timeline.request(0, send);
  reply(0, { checkpoint: {}, stream: streaming });
  timeline.update(0, new Set(), 0);
  return { timeline, wasm, send, reply };
}

const confirmations = (count: number) => Array.from({ length: count }, (_, index) => ({
  frame: index + 1,
  slots: [{ seq: 1, held: [] }, { seq: 2, held: ['left'] }],
}));

describe('live rollback catch-up', () => {
  it('drains a valid longer batch in chunks without fetching a checkpoint', () => {
    const { timeline, wasm, send, reply } = setup();
    timeline.request(50, send);
    reply(12, { inputs: confirmations(12) });
    for (let i = 1; i <= 5; i++) timeline.update(50 + i * 17, new Set(), 12);
    expect(vi.mocked(wasm.confirm).mock.calls.map(([, frame, inputs]) => [frame, inputs.length]))
      .toEqual([[1, 3], [4, 3], [7, 3], [10, 3]]);
    expect(timeline.checkpoints).toBe(1);
    expect(wasm.free).not.toHaveBeenCalled();
  });

  it('requests a checkpoint if the rewind itself is outside the retained history', () => {
    const { timeline, wasm, send, reply } = setup(3);
    timeline.request(50, send);
    reply(2, { inputs: confirmations(2) });
    timeline.update(60, new Set(), 2);
    expect(wasm.free).toHaveBeenCalledWith(15);
    timeline.request(251, send);
    expect(send).toHaveBeenLastCalledWith({ type: 'rollbackSync', syncRequest: 3, matchId: 7, stream: true });
  });
});

describe('pushed confirmations', () => {
  it('accepts overlapping tails and still steps a local input on that paint', () => {
    const { timeline, wasm, send, reply } = setup(2, true);
    reply(2, { stream: true, syncRequest: undefined, inputs: confirmations(2) });
    timeline.update(17, new Set(['jump']), 2);
    expect(wasm.advance).toHaveBeenLastCalledWith(15, ['jump']);
    expect(timeline.hasRenderView(2, 17)).toBe(true);
    reply(4, { stream: true, syncRequest: undefined, inputs: confirmations(4) });
    timeline.update(51, new Set(['light']), 4);
    timeline.update(68, new Set(['light']), 4);
    timeline.request(100, send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(vi.mocked(wasm.confirm).mock.calls.map(([, first, inputs]) => [first, inputs.length]))
      .toEqual([[1, 2], [3, 2]]);
    expect(timeline.checkpoints).toBe(1);
  });

  it('recovers a missing tail via sync and discards old match packets', () => {
    const { timeline, wasm, send, reply } = setup(2, true);
    reply(8, { stream: true, syncRequest: undefined, inputs: confirmations(8).slice(-6) });
    timeline.update(50, new Set(), 8);
    timeline.request(51, send);
    expect(send).toHaveBeenLastCalledWith({ type: 'rollbackSync', syncRequest: 2, matchId: 7, afterFrame: 0, stream: true });
    reply(8, { inputs: confirmations(8) });
    reply(9, { stream: true, syncRequest: undefined, matchId: 6, inputs: confirmations(9).slice(-6) });
    for (let i = 1; i <= 5; i++) timeline.update(51 + i * 17, new Set(), 8);
    expect(wasm.free).not.toHaveBeenCalled();
    expect(vi.mocked(wasm.confirm).mock.calls.flatMap(([, first, inputs]) => inputs.map((_, i) => first + i)))
      .toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('keeps the last predicted frame briefly but does not advance past the history bound', () => {
    const { timeline, wasm } = setup(2, true);
    const frameMs = 1000 / 60;
    for (let i = 1; i < 8; i++) timeline.update(i * frameMs, new Set(['right']), 0);
    expect(wasm.advance).toHaveBeenCalledTimes(8);
    expect(timeline.hasRenderView(7, 8 * frameMs)).toBe(true);
    timeline.update(12 * frameMs, new Set(['right']), 7);
    expect(timeline.hasRenderView(7, 12 * frameMs)).toBe(false);
    expect(wasm.advance).toHaveBeenCalledTimes(8);
  });

  it('keeps a slow reply valid rather than replacing the request every 150 ms', () => {
    const { timeline, send, reply, wasm } = setup();
    timeline.request(50, send);
    timeline.request(250, send);
    reply(2, { inputs: confirmations(2) });
    timeline.update(260, new Set(), 2);
    expect(send).toHaveBeenCalledTimes(2);
    expect(wasm.confirm).toHaveBeenCalled();
  });
});
