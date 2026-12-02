import { describe, expect, it } from 'vitest';
import { DEFAULT_P1_KEYS } from '../src/config/defaultConfig';
import { PRESIDENTS_DATA } from '../src/data/presidents';
import { movesFor } from '../src/combat/roster.js';
import { trainingMoveFrames } from '../src/training/moveFrames';

describe('guía de cuadros de entrenamiento', () => {
  it('coincide con el libro que usa el luchador de la simulación', () => {
    const selected = PRESIDENTS_DATA.find(f => f.id === 'aquiles')!;
    const kit = movesFor(selected)!;
    const rows = trainingMoveFrames(selected, DEFAULT_P1_KEYS);
    expect(rows).toHaveLength(4);
    expect(rows.map(row => row.frames)).toEqual([
      kit.neutralAttack().frames, kit.specialNeutral().frames, kit.specialUp().frames, kit.specialDown().frames,
    ]);
    expect(rows.every(row => row.name && row.frames && row.frames.recovery > 0)).toBe(true);
  });

  it('muestra las asignaciones actuales en cada comando direccional', () => {
    const keys = { ...DEFAULT_P1_KEYS, light: ['KeyZ'], heavy: ['KeyX'], jump: ['ArrowUp'], down: ['ArrowDown'] };
    const rows = trainingMoveFrames(PRESIDENTS_DATA[0], keys);
    expect(rows.map(row => row.input)).toEqual(['Z', 'X', '↑ + X', '↓ + X']);
  });
});
