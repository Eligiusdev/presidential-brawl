import type { PlayerAction } from '../types/game';
import type { RichSnapshot } from '../sim/wasmWorld';

const maxRollback = 8;
const maxConfirmedBatch = 32;
const needsState = 3;
const applied = 1;
const frameMs = 1000 / 60;
const streamIdleMs = 100;
const replyTimeoutMs = 500;

interface EffectiveInput {
  seq: number;
  held: string[] | null;
}

export interface SyncReply {
  type: 'rollbackSync';
  syncRequest?: number;
  stream?: boolean;
  matchId: number;
  frame: number;
  roomSlots: number[];
  checkpoint?: object;
  held?: EffectiveInput[];
  inputs?: { frame: number; slots: EffectiveInput[] }[];
}

export interface OnlineWasm {
  create(checkpoint: string, slot: number, held: string[][] | null): number;
  advance(id: number, held: string[]): number;
  confirm(id: number, first: number, inputs: string[][][]): number;
  snapshot(id: number): RichSnapshot | null;
  free(id: number): void;
}

export class LiveRollback {
  private id = -1;
  private matchId = 0;
  private confirmed = 0;
  private head = 0;
  private nextAdvance = 0;
  private lastRequest = -Infinity;
  private requested = 0;
  private pending = false;
  private reply: SyncReply | null = null;
  private streamReply: SyncReply | null = null;
  private streaming = false;
  private streamAt = -Infinity;
  private lastAdvance = -Infinity;
  private roomSlots: number[] = [];
  private rendered: RichSnapshot | null = null;
  private queued: NonNullable<SyncReply['inputs']> = [];
  corrections = 0;
  checkpoints = 0;

  constructor(private wasm: OnlineWasm, private roomSlot: number, private nextRequestId: () => number, private preferStream = true) {}

  receive(reply: SyncReply) {
    if (reply.stream && reply.syncRequest === undefined) {
      if (this.id >= 0 && this.streaming && reply.matchId === this.matchId &&
        reply.frame > (this.streamReply?.frame ?? this.confirmed)) this.streamReply = reply;
      return;
    }
    if (reply.syncRequest !== this.requested || !this.pending) return;
    this.reply = reply;
    this.pending = false;
  }

  request(now: number, send: (message: object) => boolean) {
    if (this.reply || this.queued.length) return;
    if (this.streaming && now - this.streamAt < streamIdleMs) return;
    const interval = this.pending ? replyTimeoutMs : this.id < 0 ? 200 : 40;
    if (now - this.lastRequest < interval) return;
    const syncRequest = this.nextRequestId();
    if (!send({ type: 'rollbackSync', syncRequest, matchId: this.matchId,
      ...(this.id >= 0 ? { afterFrame: this.confirmed } : {}),
      ...(this.preferStream ? { stream: true } : {}),
    })) return;
    this.lastRequest = now;
    this.requested = syncRequest;
    this.pending = true;
  }

  update(now: number, local: ReadonlySet<PlayerAction>, authoritativeFrame: number, skipSnapshot = false) {
    const reply = this.reply;
    this.reply = null;
    const streamReply = this.streamReply;
    this.streamReply = null;
    if (reply) this.apply(reply, now);
    if (streamReply && this.id >= 0 && this.streaming && streamReply.matchId === this.matchId) {
      if (this.enqueue(streamReply)) this.streamAt = now;
      else this.streamAt = -Infinity; // Missing history: use the explicit sync path.
    }
    const processing = this.queued.length > 0;
    if (processing) this.commitConfirmed();
    if (this.id < 0) return null;
    let held: string[] | undefined;
    // Bound work per render and fall back while a full correction is pending.
    // Confirmations must not consume the entire paint budget at 30 Hz.
    // When caught up, run one local step during that same paint.
    for (let i = 0; !this.queued.length && i < (processing ? 1 : 2) &&
      now + .3 >= this.nextAdvance && this.head < this.confirmed + maxRollback; i++) {
      held ??= [...local];
      this.head = this.wasm.advance(this.id, held);
      this.rendered = null;
      this.lastAdvance = now;
      this.nextAdvance += frameMs;
    }
    if (now - this.nextAdvance > frameMs * 2) this.nextAdvance = now + frameMs;
    return skipSnapshot || !this.hasRenderView(authoritativeFrame, now) ? null : (this.rendered ??= this.wasm.snapshot(this.id));
  }

  hasRenderView(authoritativeFrame: number, now: number) {
    // The eighth frame is valid. Keep it briefly instead of visually jumping
    // back on the precise paint that fills the window.
    return this.id >= 0 && this.head >= authoritativeFrame - maxRollback &&
      (this.head < this.confirmed + maxRollback || now - this.lastAdvance <= 2 * frameMs);
  }

  renderView(authoritativeFrame: number, now: number, read: (id: number) => Float32Array | null) {
    return this.hasRenderView(authoritativeFrame, now) ? read(this.id) : null;
  }

  private apply(reply: SyncReply, now: number) {
    if (reply.checkpoint) {
      if (this.id >= 0 && reply.matchId === this.matchId && reply.frame <= this.confirmed) return;
      const slot = reply.roomSlots.indexOf(this.roomSlot);
      if (slot < 0) return;
      const id = this.wasm.create(JSON.stringify(reply.checkpoint), slot, reply.held?.map(input => input.held ?? []) ?? null);
      if (id < 0) return;
      this.dispose();
      this.id = id;
      this.matchId = reply.matchId;
      this.roomSlots = reply.roomSlots;
      this.streaming = this.preferStream && reply.stream === true;
      this.streamAt = now;
      this.head = this.confirmed = reply.frame;
      this.nextAdvance = now;
      this.checkpoints++;
      return;
    }
    if (this.id < 0 || reply.matchId !== this.matchId) return;
    if (!this.enqueue(reply)) this.dispose();
  }

  private enqueue(reply: SyncReply) {
    const inputs = reply.inputs ?? [];
    if (reply.roomSlots.length !== this.roomSlots.length ||
      reply.roomSlots.some((slot, i) => slot !== this.roomSlots[i])) return false;
    const first = this.confirmed + this.queued.length + 1;
    if (reply.frame < first) return true;
    const start = reply.frame - inputs.length + 1;
    if (start > first || inputs.length > maxConfirmedBatch ||
      inputs.some((entry, i) => entry.frame !== start + i || entry.slots.length !== this.roomSlots.length)) return false;
    this.queued.push(...inputs.slice(first - start));
    return true;
  }

  private commitConfirmed() {
    const first = this.confirmed + 1;
    // One rewind per paint. When a batch crosses the predicted head, include
    // up to two following steps in that rewind, still within the engine limit.
    const count = first <= this.head ? Math.min(maxRollback, this.head - first + 3) : 3;
    const inputs = this.queued.splice(0, count);
    const result = this.wasm.confirm(this.id, first, inputs.map(entry => entry.slots.map(input => input.held ?? [])));
    if (result === needsState || result < 0) {
      this.dispose();
      return;
    }
    if (result === applied) this.corrections++;
    this.confirmed = inputs[inputs.length - 1].frame;
    if (result === applied || this.confirmed > this.head) this.rendered = null;
    this.head = Math.max(this.head, this.confirmed);
  }

  dispose() {
    if (this.id >= 0) this.wasm.free(this.id);
    this.id = -1;
    this.rendered = null;
    this.queued = [];
    this.pending = false;
    this.reply = null;
    this.streamReply = null;
    this.streaming = false;
    this.streamAt = -Infinity;
    this.lastAdvance = -Infinity;
    this.roomSlots = [];
  }
}
