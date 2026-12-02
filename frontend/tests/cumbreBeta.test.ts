import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../src/config/defaultConfig';
import { betaMovesFor, CUMBRE_BETA_FIGHTERS, CUMBRE_BETA_STAGES } from '../src/data/cumbreBeta';
import { PRESIDENTS_DATA } from '../src/data/presidents';
import { STAGES_DATA } from '../src/data/stages';
import { ultimateFor } from '../src/engine/presidentUltimates';
import { stageArtUrl } from '../src/engine/stageAtmosphere';

describe('Cumbre Ficticia local', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps eight original selectable kits and ultimate patterns independent of the standard roster', () => {
    const ids = CUMBRE_BETA_FIGHTERS.map(fighter => fighter.id);
    expect(new Set(ids).size).toBe(8);
    expect(PRESIDENTS_DATA.some(fighter => ids.includes(fighter.id))).toBe(false);
    expect(new Set(CUMBRE_BETA_FIGHTERS.map(f => JSON.stringify(f.anatomy))).size).toBe(8);
    expect(new Set(CUMBRE_BETA_FIGHTERS.map(f => JSON.stringify(ultimateFor(f)?.profile.route))).size).toBe(8);
    for (const fighter of CUMBRE_BETA_FIGHTERS) {
      const moves = betaMovesFor(fighter.id);
      expect(ultimateFor(fighter)?.spec.name).toBe(fighter.ult.name);
      expect(moves && [moves.neutralAttack(), moves.specialNeutral(), moves.specialUp(), moves.specialDown()].map(m => m.name))
        .toEqual(fighter.moves);
    }
  });

  it('selects the actual original geometry and advances both kinds of local fight', async () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', { createElement: () => ({
      getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w*h*4) }) }),
    }) });
    const { GameEngine } = await import('../src/engine/gameEngine');
    const cfg = structuredClone(DEFAULT_CONFIG);
    cfg.match.hazardFrequency = 'off';
    cfg.match.itemSpawnRate = 'off';

    const current = new GameEngine(cfg);
    current.setStage(1);
    expect(current.stage).toBe(STAGES_DATA[1]);

    const beta = new GameEngine(cfg,CUMBRE_BETA_STAGES);
    beta.setRoster(CUMBRE_BETA_FIGHTERS);
    for (const [index,stage] of CUMBRE_BETA_STAGES.entries()) {
      beta.startMatch(7,6,index,false,index === 1 ? 'training' : 'versus',undefined,3);
      expect(beta.stage).toBe(stage);
      expect(beta.plats.map(({x,y,w}) => ({x,y,w}))).toEqual(stage.plats);
      expect(new URL(stageArtUrl(stage.id,'day'), 'https://example.test').pathname).toMatch(/\.(svg|webp)$/);
      const p1 = beta.fighters[0];
      const start = p1.x;
      beta.setTouchAction('right',true);
      for (let i=0; i<15; i++) beta.step();
      beta.setTouchAction('right',false);
      beta.setTouchAction('heavy',true);
      beta.step();
      expect(p1.x).toBeGreaterThan(start);
      expect(beta.floatTexts.some(line => line.t === 'Orbe demorado')).toBe(true);
      expect(beta.getHudSnapshot().fighters.map(fighter=>fighter.id)).toEqual(['sibil-orla','bram-junco']);
      beta.clearAllInputs();
    }
  });
});
