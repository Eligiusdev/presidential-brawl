import { stageArtUrl } from '../engine/stageAtmosphere';

// Update this fingerprint when the shared WebP changes (checked in tests).
// Only the title URL is revisioned: the arena and older shells keep the stable path.
export const HOME_BACKDROP_REVISION = '8de9e750ef1b';

export function titleBackdropUrl() {
  return `${stageArtUrl('narino', 'night')}?art=${HOME_BACKDROP_REVISION}`;
}
