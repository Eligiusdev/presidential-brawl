import { describe, expect, it } from 'vitest';
import { movesFor } from '../src/combat/roster.js';
import { MOVE_BLOCKS, REGULAR_MOVE_BOOK_VERSION, type RegularMove } from '../src/combat/moveBlocks';
import { PRESIDENTS_DATA } from '../src/data/presidents';
import simdata from '../../engine/data/simdata.json';

const slots = ['jab', 'neutral', 'up', 'down'] as const;
type Phase = { a: number[]; hb?: { fx: number; y: number; w: number; h: number } | null; dmg?: number; mv?: number | null; rear?: boolean };
type Shot = { t: number; p: { kind: string; vx: number; vy: number; dmg: number } };
type MoveWire = { name: string; dur: number; animationTiming: unknown; launch?: { vy: number; vx: number } | null; effect?: string; ph: Phase[]; sp: Shot[] };
type Book = Record<typeof slots[number], MoveWire>;
const beats = new Set('toque punta alto bajo gancho carga martillo reverso barrido sarissa cruce retorno orbe rayo arco suelo pausa'.split(' '));

describe('catálogo de movimientos regulares', () => {
  it('cubre el plantel una sola vez, en 11 bloques de seis y uno de siete', () => {
    expect(MOVE_BLOCKS.map(block => Object.keys(block).length)).toEqual([...Array(11).fill(6), 7]);
    const all: [string, readonly RegularMove[]][] = MOVE_BLOCKS.flatMap(block => Object.entries(block));
    expect(all.map(([id]) => id).sort()).toEqual(PRESIDENTS_DATA.map(fighter => fighter.id).sort());
    const names = new Set<string>();
    for (const [, moves] of all) {
      expect(moves).toHaveLength(4);
      moves.forEach((m, i) => {
        expect(m.name.trim()).toBeTruthy();
        expect(names.has(m.name)).toBe(false);
        names.add(m.name);
        const score = m.score.split(' ');
        expect(score.every(beat => beats.has(beat))).toBe(true);
        const hits = score.filter(beat => beat !== 'pausa').length;
        expect(hits).toBeGreaterThanOrEqual(i ? 2 : 1);
        expect(hits).toBeLessThanOrEqual(i ? 4 : 3);
      });
    }
    expect(names.size).toBe(292);
  });

  it('usa el mismo alcance, trayectoria, fases y lanzamiento en TS y los datos Go', () => {
    expect(simdata.moveBookVersion).toBe(REGULAR_MOVE_BOOK_VERSION);
    const wired = simdata.presidents as Record<string, { moves: Book }>;
    const mechanics = slots.map(() => new Set<string>());
    for (const fighter of PRESIDENTS_DATA) {
      const book = movesFor(fighter)?.book as Book;
      const old = movesFor(fighter, false, false, true, false)?.book as Book;
      expect(book).toBeTruthy();
      slots.forEach((slot, i) => {
        const m = book[slot];
        const go = wired[fighter.id].moves[slot];
        expect(go.name).toBe(m.name);
        expect(go.name).not.toBe(old[slot].name);
        expect(go.dur).toBe(m.dur);
        expect(go.animationTiming).toEqual(m.animationTiming);
        expect(go.launch).toEqual(m.launch ?? null);
        expect(go.effect).toBe(m.effect ?? '');
        expect(go.ph.map(p => [p.a, p.hb, p.dmg, p.mv, p.rear])).toEqual(m.ph.map(p => [p.a, p.hb ?? null, p.dmg ?? 0, p.mv ?? null, Boolean(p.rear)]));
        expect(go.sp.map(s => [s.t, s.p.kind, s.p.vx, s.p.vy, s.p.dmg])).toEqual(m.sp.map(s => [s.t, s.p.kind, s.p.vx, s.p.vy, s.p.dmg]));
        const key = JSON.stringify([go.dur,go.effect,go.launch,go.ph,go.sp]);
        expect(mechanics[i].has(key)).toBe(false);
        mechanics[i].add(key);
        expect(go.sp.some(s => s.p.kind === 'tricolor')).toBe(false);
      });
    }
  });
});
