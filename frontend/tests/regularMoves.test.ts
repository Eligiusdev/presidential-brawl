import { describe, expect, it } from 'vitest';
import { movesFor } from '../src/combat/roster.js';
import { MOVE_BLOCKS, REGULAR_MOVE_BOOK_VERSION, type RegularMove } from '../src/combat/moveBlocks';
import { PRESIDENTS_DATA } from '../src/data/presidents';
import { DEFAULT_P1_KEYS } from '../src/config/defaultConfig';
import { trainingMoveFrames } from '../src/training/moveFrames';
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

  it('declara los cuadros de los 292 comandos y los muestra en entrenamiento', () => {
    const bounds = [[3, 3, 7, 4], [8, 5, 13, 7], [7, 7, 14, 8], [6, 6, 14, 7]];
    const upper = [[8, 7, 13, 9], [17, 17, 23, 14], [13, 15, 25, 15], [17, 20, 24, 16]];
    for (const block of MOVE_BLOCKS) {
      for (const [id, authored] of Object.entries(block)) {
        const fighter = PRESIDENTS_DATA.find(entry => entry.id === id)!;
        const book = movesFor(fighter)!.book as Book;
        const rows = trainingMoveFrames(fighter, DEFAULT_P1_KEYS);
        expect(rows.map(row => row.name)).toEqual(authored.map(move => move.name));
        authored.forEach((move, index) => {
          const label = `${id}/${slots[index]}`;
          expect(move.frames, label).toHaveLength(4);
          expect(move.frames!.every((number, col) => Number.isInteger(number) &&
            number >= bounds[index][col] && number <= upper[index][col]), label).toBe(true);
          const [startup, active, recovery, damage] = move.frames!;
          expect(rows[index].frames, label).toEqual({ startup, active, recovery, damage });
          const sim = book[slots[index]];
          expect(sim.dur, label).toBe(startup + active + recovery);
          const first = startup + 1, last = startup + active;
          const contact = sim.ph.flatMap(p => p.hb ? [...p.a] : []).concat(sim.sp.map(s => s.t));
          expect(contact.every(tick => Number.isInteger(tick) && tick >= first && tick <= last), label).toBe(true);
          expect(Math.min(...contact), label).toBe(first);
          expect(Math.max(...contact), label).toBe(last);
          const total = sim.ph.reduce((n, phase) => n + (phase.hb ? phase.dmg ?? 0 : 0), 0) +
            sim.sp.reduce((n, shot) => n + shot.p.dmg, 0);
          expect(total, label).toBeCloseTo(damage, 6);
        });
      }
    }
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
