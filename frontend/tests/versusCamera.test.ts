import { describe, expect, it } from 'vitest';
import { localVersusCamera } from '../src/engine/versusCamera';

const fighter = (cx: number, y = 525, dead = 0) => ({ cx, y, h: 66, dead });

describe('encuadre común de Versus local y online', () => {
  it('se acerca en intercambio cercano y se aleja al separar a los luchadores', () => {
    expect(localVersusCamera([fighter(680), fighter(760)]).zoom).toBe(2.15);
    const spread = localVersusCamera([fighter(60), fighter(1380)]);
    expect(spread.zoom).toBeCloseTo(.8276, 4);
    expect(spread.x).toBeCloseTo(720);
  });

  it('también se separa verticalmente y excluye eliminados', () => {
    expect(localVersusCamera([fighter(680, 40), fighter(760)]).zoom).toBeLessThan(1.1);
    const close = localVersusCamera([fighter(680), fighter(760)]);
    expect(localVersusCamera([fighter(680), fighter(760), fighter(20, 5, 1)])).toEqual(close);
  });

  it('mantiene el encuadre estable cuando no queda nadie visiblemente activo', () => {
    const rest = { x: 720, y: 425, zoom: 1.1, active: false };
    expect(localVersusCamera([])).toEqual(rest);
    expect(localVersusCamera([fighter(120, 10, 1)])).toEqual(rest);
  });
});
