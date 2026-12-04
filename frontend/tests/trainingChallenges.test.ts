import { describe, expect, it, vi } from 'vitest';
import { CHALLENGE_FIGHTERS, createChallenge, loadChallengeProgress, saveChallengeProgress, scoreChallenge, TRAINING_CHALLENGES } from '../src/training/challenges';
import { GameEngine } from '../src/engine/gameEngine';
import { DEFAULT_CONFIG } from '../src/config/defaultConfig';

vi.mock('../src/engine/pixelRenderer', () => ({
  LegacyFighterGeometry: class {},
  PixelRenderer: class {},
}));

describe('retos de entrenamiento', () => {
  it('no acredita un castigo antes de esquivar ni fuera de la ventana', () => {
    const run = createChallenge('punish');
    expect(scoreChallenge(run, { kind: 'land', tick: 30 }).completed).toBe(false);
    const dodged = scoreChallenge(run, { kind: 'dodge', tick: 31 });
    expect(scoreChallenge(dodged, { kind: 'land', tick: 74 }).completed).toBe(false);
    expect(scoreChallenge(dodged, { kind: 'land', tick: 32 }).completed).toBe(true);
  });

  it('registra el combo y el especial por separado', () => {
    const combo = createChallenge('combo');
    const signature = createChallenge('signature');
    expect(scoreChallenge(combo, { kind: 'land', tick: 3, combo: 1 }).completed).toBe(false);
    expect(scoreChallenge(combo, { kind: 'land', tick: 9, combo: 2 }).completed).toBe(true);
    expect(scoreChallenge(signature, { kind: 'land', tick: 3, combo: 3 }).completed).toBe(false);
    expect(scoreChallenge(signature, { kind: 'land', tick: 4, neutralSpecial: true }).completed).toBe(true);
  });

  it('abre los 18 retos en el motor y vuelve a iniciar la práctica normal', () => {
    const engine = new GameEngine(structuredClone(DEFAULT_CONFIG));
    for (const id of CHALLENGE_FIGHTERS) {
      const index = engine.roster.findIndex(f => f.id === id);
      expect(index).toBeGreaterThanOrEqual(0);
      engine.startMatch(index, 0, 0, false, 'training');
      for (const trial of TRAINING_CHALLENGES) {
        expect(engine.setTrainingChallenge(trial)).toBe(true);
        expect(engine.trainingChallenge).toEqual(createChallenge(trial));
        expect(engine.fighters[1].trainingDummy).toBe(true);
      }
      expect(engine.setTrainingChallenge()).toBe(true);
      expect(engine.trainingChallenge).toBeNull();
    }
  });

  it('deja entrenar si el navegador niega acceder a localStorage', () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Storage is blocked', 'SecurityError'); },
    });
    try {
      expect(loadChallengeProgress()).toEqual({});
      expect(() => saveChallengeProgress({ bolivar: ['combo'] })).not.toThrow();
    } finally {
      if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  it('persiste progreso local y filtra datos inválidos y repetidos', () => {
    let saved = '';
    saveChallengeProgress({ bolivar: ['combo', 'combo'], outside: ['signature'] }, { setItem: (_, value) => { saved = value; } });
    expect(loadChallengeProgress({ getItem: () => saved })).toEqual({ bolivar: ['combo'] });
    expect(loadChallengeProgress({ getItem: () => '{invalid' })).toEqual({});
  });
});
