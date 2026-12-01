import { useState, type CSSProperties } from 'react';
import { fighterAsset } from '../engine/fighterSprites';

export function SelectionArtwork({ fighterId, path, facingLeft }: {
  fighterId: string; path: string; facingLeft?: boolean;
}) {
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>();
  const [useOriginal, setUseOriginal] = useState(false);
  const highResolution = fighterId === 'petro' && !useOriginal;
  const className = `selection-artwork ${facingLeft ? 'versus-model-mirror' : ''}`;
  const limits = dimensions ? {
    '--selection-art-width': `${dimensions.width}px`,
    '--selection-art-height': `${dimensions.height}px`,
  } as CSSProperties : undefined;

  return <>
    <img src={fighterAsset(path, highResolution ? 'selection-hd.webp' : 'selection.webp')}
      alt="" draggable={false} decoding="async" fetchPriority="high" className={className}
      onLoad={({ currentTarget }) => setDimensions({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
      onError={() => setUseOriginal(true)}
      style={{ ...limits, visibility: dimensions ? undefined : 'hidden' }} />
    {!dimensions && <img src={fighterAsset(path, 'thumb.webp')} alt="" draggable={false}
      className={`${className} selection-artwork-placeholder`} />}
  </>;
}
