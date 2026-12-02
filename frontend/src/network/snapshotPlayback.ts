import type { MatchSnapshot } from './matchState';

const frameMs = 1000 / 60;
const frameOf = (snapshot: MatchSnapshot) => snapshot.frame ?? snapshot.tick;

// Keep a monotonic presentation cursor when packets arrive late or in a burst.
export class SnapshotPlayback {
  private history: MatchSnapshot[] = [];
  private cursor: number | undefined;
  private lastPaint: number | undefined;
  private view: { previous: MatchSnapshot; latest: MatchSnapshot; blend: number } | undefined;

  push(snapshot: MatchSnapshot) {
    this.history.push(snapshot);
    if (this.history.length > 12) this.history.shift();
  }

  reset() {
    this.history.length = 0;
    this.cursor = this.lastPaint = undefined;
    this.view = undefined;
  }

  sample(now: number) {
    const oldest = this.history[0];
    const newest = this.history.at(-1);
    if (!oldest || !newest) return null;
    const end = frameOf(newest);
    const elapsed = Math.max(0, now - (this.lastPaint ?? now)) / frameMs;
    this.lastPaint = now;
    const cursor = Math.max(frameOf(oldest), this.cursor ?? end - 2, end - 8);
    const speed = end - cursor > 4 ? 1.25 : 1;
    this.cursor = Math.min(end, cursor + elapsed * speed);
    let index = 0;
    while (index < this.history.length - 1 && frameOf(this.history[index]) < this.cursor) index++;
    const latest = this.history[index];
    const previous = this.history[Math.max(0, index - 1)];
    this.view ??= { previous, latest, blend: 1 };
    this.view.previous = previous;
    this.view.latest = latest;
    const span = frameOf(latest) - frameOf(previous);
    this.view.blend = span > 0 ? (this.cursor - frameOf(previous)) / span : 1;
    return this.view;
  }
}
