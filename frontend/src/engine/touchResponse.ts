/**
 * Diagnostic for one isolated L press in online combat. We measure up to the
 * render submission, not screen scanout or when an opponent actually takes damage.
 */
export class TouchResponse {
  private neutralFrame = false;
  private pressedAt: number | null = null;
  private held = false;

  press(at: number, isolated: boolean) {
    if (this.held) return;
    this.held = true;
    if (isolated && this.neutralFrame && this.pressedAt === null) this.pressedAt = at;
    else this.cancel();
  }

  release() { this.held = false; }
  cancel() { this.pressedAt = null; }
  reset() { this.cancel(); this.held = this.neutralFrame = false; }

  rendered(at: number, pose: 'neutral' | 'light' | 'other'): number | undefined {
    this.neutralFrame = pose === 'neutral';
    if (this.pressedAt === null) return;
    const wait = at - this.pressedAt;
    if (wait > 500 || wait < 0 || pose === 'other') this.cancel();
    else if (pose === 'light') {
      this.cancel();
      return wait;
    }
  }
}
