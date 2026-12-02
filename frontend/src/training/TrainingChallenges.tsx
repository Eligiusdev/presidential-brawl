import { memo, useEffect, useMemo, useState } from 'react';
import type { GameEngine } from '../engine/gameEngine';
import type { KeyBindings, PresidentData } from '../types/game';
import { challengeFighter, loadChallengeProgress, saveChallengeProgress, TRAINING_CHALLENGES, type TrainingChallenge } from './challenges';
import { trainingMoveFrames } from './moveFrames';
import { formatKeyCode } from '../config/defaultConfig';

const labels: Record<TrainingChallenge, string> = {
  combo: 'Combo inicial',
  punish: 'Esquiva y castigo',
  signature: 'Movimiento distintivo',
};

export const TrainingChallenges = memo(function TrainingChallenges({ fighter, keys, engine }: {
  fighter: PresidentData;
  keys: KeyBindings;
  engine: GameEngine | null;
}) {
  const [run, setRun] = useState<TrainingChallenge | null>(engine?.trainingChallenge?.id ?? null);
  const [progress, setProgress] = useState(loadChallengeProgress);
  const [notice, setNotice] = useState('');
  const available = challengeFighter(fighter.id);

  useEffect(() => {
    if (!available || !engine) return;
    const ticker = window.setInterval(() => {
      const current = engine.trainingChallenge;
      setRun(current?.id ?? null);
      if (!current?.completed) return;
      setNotice('¡Reto completado!');
      setProgress(previous => {
        if (previous[fighter.id]?.includes(current.id)) return previous;
        return { ...previous, [fighter.id]: [...(previous[fighter.id] || []), current.id] };
      });
    }, 120);
    return () => window.clearInterval(ticker);
  }, [available, engine, fighter.id]);

  useEffect(() => saveChallengeProgress(progress), [progress]);

  const begin = (id?: TrainingChallenge) => {
    if (!engine?.setTrainingChallenge(id)) return;
    setRun(id ?? null);
    setNotice(id ? labels[id] + ': en curso' : '');
  };

  const current = useMemo(() => trainingMoveFrames(fighter, keys)[1], [fighter, keys]);
  const dash = keys.dash.map(formatKeyCode).join(' / ');
  const descriptions = {
    combo: 'Conecta dos impactos antes de que se corte el combo. Un ataque de varios golpes también cuenta.',
    punish: `Acércate y espera «¡Viene el golpe!». Atraviesa el golpe con Esquive (${dash || 'sin tecla'}) y responde en menos de 42 cuadros.`,
    signature: `Conecta ${current.name ?? 'el especial neutro'} (${current.input}, sin arriba ni abajo).`,
  };

  return <details className="absolute left-3 top-14 z-20 max-w-[min(23rem,calc(100vw-1.5rem))] text-xs text-slate-100"
    onKeyDown={event => event.stopPropagation()}>
    <summary className="w-fit cursor-pointer rounded-lg border border-amber-400/50 bg-slate-950/95 px-3 py-2 font-bold text-amber-200 focus-visible:outline-2">
      Retos{available ? ` · ${progress[fighter.id]?.length ?? 0}/3` : ''}
    </summary>
    <section aria-label="Retos de entrenamiento" className="mt-1 max-h-[min(62dvh,24rem)] overflow-y-auto overscroll-contain rounded-lg border border-slate-600 bg-slate-950/95 p-3 shadow-xl">
      {available ? <>
        <h2 className="mb-1 font-bold">{fighter.name}</h2>
        <p className="mb-2 text-slate-300">Al iniciar un reto, la práctica se reinicia cerca del muñeco.</p>
        {TRAINING_CHALLENGES.map(id => <div key={id} className="mb-2 border-t border-slate-700 pt-2">
          <button type="button" aria-pressed={id === run} className="rounded border border-slate-600 px-2 py-1 font-semibold hover:border-amber-300"
            onClick={event => { begin(id); event.currentTarget.blur(); }}>{labels[id]}{progress[fighter.id]?.includes(id) ? ' ✓' : ''}</button>
          <p className="mt-1 text-slate-300">{descriptions[id]}</p>
        </div>)}
        <p role="status" className="min-h-4 font-semibold text-emerald-200">{notice}</p>
        {run && <button type="button" className="mt-1 rounded border border-slate-600 px-2 py-1" onClick={event => { begin(); event.currentTarget.blur(); }}>
          Volver a práctica libre
        </button>}
      </> : <p className="max-w-64">Disponibles con Bolívar, Aquiles, Juana, Musashi, Mandela y Kalam. Elige uno al iniciar otro entrenamiento.</p>}
    </section>
  </details>;
});
