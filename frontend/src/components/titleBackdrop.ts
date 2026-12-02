import { stageArtUrl } from '../engine/stageAtmosphere';
import { stageVisuals } from '../engine/visualCatalog';

export const HOME_BACKDROP_REVISION = stageVisuals.narino?.night.revision;
export const titleBackdropUrl = () => stageArtUrl('narino', 'night');
