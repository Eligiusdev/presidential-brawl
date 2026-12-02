export type VersusCameraFighter = { cx: number; y: number; h: number; dead: number };
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** Screen-space art framing only. Simulation coordinates/collisions are unchanged. */
export function localVersusCamera(fighters: readonly VersusCameraFighter[]) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const f of fighters) {
    if (!(f.dead <= 0)) continue;
    const x = clamp(f.cx, -120, 1560);
    const y = clamp(f.y + f.h * .5, -140, 820);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  if (minX === Infinity) return { x: 720, y: 425, zoom: 1.1, active: false };

  const zoom = clamp(Math.min(1440 / Math.max(540, maxX - minX + 420),
    810 / Math.max(305, maxY - minY + 280)), .82, 2.15);
  const midX = (minX + maxX) * .5 * .82 + 720 * .18;
  const midY = (minY + maxY) * .5 * .78 + 425 * .22 - 20;
  const halfW = 720 / zoom, halfH = 405 / zoom;

  return { x: clamp(midX, Math.min(720, halfW - 140), Math.max(720, 1580 - halfW)),
    y: clamp(midY, Math.min(405, halfH - 180), Math.max(405, 860 - halfH)), zoom, active: true };
}
