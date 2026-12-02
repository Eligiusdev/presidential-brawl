import data from '../data/visualCatalog.json';

type FighterArt = { directory: string; image: string; files: Record<string, string> };
type StageArt = Record<'day' | 'night', { file: string; revision: string }>;
export const fighterVisuals: Readonly<Record<string, FighterArt | undefined>> = Object.assign(Object.create(null), data.fighters);
export const stageVisuals: Readonly<Record<string, StageArt | undefined>> = Object.assign(Object.create(null), data.stages);

const byDirectory = new Map(Object.values(data.fighters).map(art => [art.directory, art as FighterArt]));
export function fighterAssetRevision(directory: string, file: string) {
  const files = byDirectory.get(directory)?.files;
  if (!files) return;
  const original = file === 'selection-compact.webp' ? 'selection-hd.webp' : file;
  return files[original];
}
