import { fighterSelectionPath } from '../engine/fighterSprites';
import type { PresidentData } from '../types/game';
import { FighterName } from './FighterName';
import { SelectionArtwork } from './SelectionArtwork';

const assistDescriptions: Record<string, string> = {
  aquiles: 'Alzada de escudo · levanta al rival para continuar el combo.',
  bolivar: 'Estocada de cobertura · empuja al rival y abre espacio para el relevo.',
  lincoln: 'Golpe de mazo · corta la persecución a ras del suelo.',
};

export function FighterSelectionCard({ fighter, label, selected, onSelect }: {
  fighter: PresidentData; label: string; selected?: boolean; onSelect?: () => void;
}) {
  const path = fighterSelectionPath(fighter);
  const content = <>
    <span className="block text-xs font-semibold text-sky-200">{label}</span>
    <span className="versus-model-art relative h-28 sm:h-36">
      {path && <SelectionArtwork key={path} path={path} />}
    </span>
    <span className="block text-sm font-bold"><FighterName fighter={fighter} /></span>
    <span className="block text-xs text-sky-200">{fighter.title} · {fighter.era}</span>
    <span className="block text-xs text-slate-300">{fighter.role}</span>
    {assistDescriptions[fighter.id] && <span className="mt-1 block text-xs text-sky-200">A1/A2 · {assistDescriptions[fighter.id]}</span>}
  </>;
  const style = `min-w-0 rounded-lg border p-2 text-left ${selected ? 'border-sky-400 bg-[#142b43]' : 'border-[#31486f] bg-[#0c1526]'}`;
  return onSelect
    ? <button type="button" className={style} aria-pressed={selected} onClick={onSelect}>{content}</button>
    : <article className={style}>{content}</article>;
}
