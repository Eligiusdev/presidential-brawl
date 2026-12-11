import { expect, it } from 'vitest';
import { activate } from '../src/combat/effects.js';
import { movesFor } from '../src/combat/roster.js';
import { PRESIDENTS_DATA } from '../src/data/presidents';

const aquiles = PRESIDENTS_DATA.find(fighter => fighter.id === 'aquiles')!;
const move = movesFor(aquiles)!.book.up;

it.each([[-1, 1], [1, -1]])('pushes away from wall %s without granting an extra jump', (wall, face) => {
  const fighter = { on: false, wall, face: wall, upSpecUsed: false, fastFall: true, inv: 0, airJ: 0 };
  activate(fighter, move, {}, wall);
  expect(fighter).toMatchObject({ on: false, face, vx: face * 8, vy: -24, upSpecUsed: true, fastFall: false, inv: 0, airJ: 0 });
});

it('uses standard ascent on open air, ground or touching a wall without aiming at it', () => {
  for (const [on, wall, dir] of [[false, 0, -1], [true, 1, 1], [false, 1, 0]] as const) {
    const fighter = { on, wall, face: 1, upSpecUsed: false, fastFall: true };
    activate(fighter, move, {}, dir);
    expect(fighter).toMatchObject({ on: false, face: dir || 1, vx: (dir || 1) * 6, vy: -22, upSpecUsed: true, fastFall: false });
  }
});

it('keeps all four authored names, and leaves legacy catalog without wall boost', () => {
  const kit = movesFor(aquiles)!.book;
  expect((['jab', 'neutral', 'up', 'down'] as const).map(slot => kit[slot].name)).toEqual(['Talón de Ftía', 'Marea mirmidona', 'Salto del Pélida', 'Anillo de bronce tesalio']);
  expect(kit.down.effect).toBe('rage');
  const legacy = movesFor(aquiles, true, true, false, false)!.book.up;
  expect(legacy.launch).toEqual({ vy: -22, vx: 0 });
});
