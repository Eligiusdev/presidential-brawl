import { memo, useMemo } from 'react';
import type { KeyBindings, PresidentData } from '../types/game';
import { trainingMoveFrames } from './moveFrames';

export const TrainingFrameGuide = memo(function TrainingFrameGuide({ fighter, keys }: {
  fighter: PresidentData; keys: KeyBindings;
}) {
  const moves = useMemo(() => trainingMoveFrames(fighter, keys), [fighter, keys]);
  return (
    <details className="absolute right-3 top-14 z-20 max-w-[calc(100%-1.5rem)] text-xs text-slate-100 sm:right-4"
      onKeyDown={event => event.stopPropagation()}>
      <summary className="ml-auto w-fit cursor-pointer rounded-lg border border-sky-300/50 bg-slate-950/95 px-3 py-2 font-bold text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-300">
        Cuadros de ataque
      </summary>
      <div className="mt-1 max-h-[min(60dvh,22rem)] w-[min(34rem,calc(100vw-1.5rem))] overflow-auto rounded-lg border border-slate-600 bg-slate-950/95 p-3 shadow-xl">
        <table className="w-full border-collapse text-left">
          <caption className="mb-2 text-left font-bold">{fighter.name} · 60 cuadros por segundo</caption>
          <thead>
            <tr className="border-b border-slate-600 text-sky-200">
              <th scope="col" className="py-1 pr-2">Movimiento / teclado</th>
              <th scope="col" className="px-1 py-1"><abbr title="Cuadros de preparación">Prep.</abbr></th>
              <th scope="col" className="px-1 py-1">Activo</th>
              <th scope="col" className="px-1 py-1"><abbr title="Cuadros de recuperación">Recup.</abbr></th>
            </tr>
          </thead>
          <tbody>{moves.map(({ slot, label, name, input, frames }) => (
            <tr key={slot} className="border-b border-slate-800">
              <th scope="row" className="py-2 pr-2 font-semibold">{name ?? label}
                <div className="text-[10px] font-normal text-slate-300">{label} · {input}</div>
              </th>
              <td className="px-1 tabular-nums">{frames?.startup ?? '—'}</td>
              <td className="px-1 tabular-nums">{frames?.active ?? '—'}</td>
              <td className="px-1 tabular-nums">{frames?.recovery ?? '—'}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="mt-2 text-[11px] text-slate-300">
          La fase activa puede contener varios impactos o un lanzamiento. Si el rival falla, aprovecha su recuperación para responder. No incluye disparos con armas recogidas.
        </p>
        <p className="mt-1 text-[11px] text-slate-300">En táctil, combina la dirección arriba o abajo con el botón de especial para cambiar la variante.</p>
      </div>
    </details>
  );
});
