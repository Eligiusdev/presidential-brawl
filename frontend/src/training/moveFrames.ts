import { movesFor } from '../combat/roster.js';
import { formatKeyCode } from '../config/defaultConfig';
import type { FrameData } from '../engine/movesets';
import type { KeyBindings, PlayerAction, PresidentData } from '../types/game';

const slots = [
  ['jab', 'Ligero', ['light']],
  ['neutral', 'Especial neutro', ['heavy']],
  ['up', 'Especial arriba', ['jump', 'heavy']],
  ['down', 'Especial abajo', ['down', 'heavy']],
] as const satisfies readonly [string, string, readonly PlayerAction[]][];

export function trainingMoveFrames(fighter: PresidentData, keys: KeyBindings) {
  // Use the same balanced book FighterSim loads for a new local training match.
  const book = movesFor(fighter)?.book as Record<string, { name: string; frames?: FrameData }> | undefined;
  return slots.map(([slot, label, actions]) => {
    const move = book?.[slot];
    return {
      slot, label, name: move?.name,
      input: actions.map(action => keys[action]?.map(formatKeyCode).join(' / ') || 'Sin asignar').join(' + '),
      frames: move?.frames,
    };
  });
}
