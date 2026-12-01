import { useState, type CSSProperties } from 'react';
import { fighterAsset } from '../engine/fighterSprites';

export function SelectionArtwork({ path, facingLeft }: {
  path: string; facingLeft?: boolean;
}) {
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>();
  const [fallback, setFallback] = useState<'none' | 'hd' | 'original'>('none');
  const className = `selection-artwork ${facingLeft ? 'versus-model-mirror' : ''}`;
  const limits = dimensions ? {
    '--selection-art-width': `${dimensions.width}px`,
    '--selection-art-height': `${dimensions.height}px`,
  } as CSSProperties : undefined;

  return <>
    <picture className="selection-artwork-source">
      {import.meta.env.PROD && fallback === 'none' && <source
        media="(max-width: 620px), (max-width: 1024px) and (max-height: 520px)"
        srcSet={fighterAsset(path, 'selection-compact.webp')} />}
      <img src={fighterAsset(path, fallback === 'original' ? 'selection.webp' : 'selection-hd.webp')}
        alt="" draggable={false} decoding="async" fetchPriority="high" className={className}
        onLoad={({ currentTarget }) => setDimensions({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
        onError={({ currentTarget }) => setFallback(currentTarget.currentSrc.includes('selection-compact.webp') ? 'hd' : 'original')}
        style={{ ...limits, visibility: dimensions ? undefined : 'hidden' }} />
    </picture>
    {!dimensions && <img src={fighterAsset(path, 'thumb.webp')} alt="" draggable={false}
      className={`${className} selection-artwork-placeholder`} />}
  </>;
}
