// Protocol 1 pongs do not carry IDs. Keep exactly one probe in flight per socket,
// including after a timeout, so a delayed pong cannot be mistaken for a new one.
export class RoomPing {
  private pending: { sentAt: number; valid: boolean } | null = null;
  private latest: { receivedAt: number; ms: number } | null = null;
  private lastSent = -Infinity;

  probe(now: number, send: () => boolean) {
    if (this.pending || now - this.lastSent < 2500 || !send()) return;
    this.pending = { sentAt: now, valid: true };
    this.lastSent = now;
  }

  pong(now: number) {
    const pending = this.pending;
    this.pending = null;
    const ms = pending ? now - pending.sentAt : -1;
    if (!pending?.valid || ms < 0 || ms > 5000) return null;
    this.latest = { receivedAt: now, ms };
    return ms;
  }

  current(now: number) {
    return this.latest && now - this.latest.receivedAt < 7000 ? Math.round(this.latest.ms) : null;
  }

  suspend() {
    this.latest = null;
    if (this.pending) this.pending.valid = false;
  }
}
