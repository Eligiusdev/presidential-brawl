import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFAULT_CONFIG, loadReplayHistory, parseReplayFile, saveLastReplay } from '../src/config/defaultConfig';
import type { MatchReplayData } from '../src/types/game';

const legacyKey = 'presidential_brawl_last_replay_v1';
const historyKey = 'presidential_brawl_replay_history_v2';
const stored = new Map<string, string>();
const setItem = vi.fn((key: string, value: string) => { stored.set(key, value); });
beforeEach(() => { stored.clear(); setItem.mockClear(); vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem }); });
afterEach(() => vi.unstubAllGlobals());

function replay(n = 1): MatchReplayData {
  return {
    version: 12, recordedAt: new Date(n * 1000).toISOString(), seed: n, mode: 'versus', p1Id: 'aquiles', p2Id: 'bolivar',
    stageIdx: 0, vsAI: false, matchConfig: DEFAULT_CONFIG.match, totalFrames: 320,
    summary: { winnerPi: 0, winnerId: 'aquiles', winnerName: 'Aquiles', loserName: 'Bolívar',
      durationSec: 5, kosDelivered: 1, damageDealt: 0, perfectDodges: 0 },
    keyframes: [{ f: 1, p1: [], p2: [] }, { f: 150, p1: ['heavy'], p2: [] }],
    wasm: { hitstop: true, finalHash: 'same engine', rules: [{ frame: 20, difficulty: 2, hazard: 'off', aiStyle: '' }] },
  };
}

test('recovers a legacy replay, and then keeps it beside a new WebAssembly match', () => {
  const original = { ...replay(), version: 11, wasm: undefined };
  stored.set(legacyKey, JSON.stringify(original));
  stored.set(historyKey, '{broken json');
  expect(loadReplayHistory()[0].version).toBe(11);
  expect(saveLastReplay(replay(2))).toBe(true);
  expect(loadReplayHistory().map(r => r.version)).toEqual([12, 11]);
});

test('retains at most eight matches and deduplicates the same round', () => {
  for (let i = 1; i <= 12; i++) expect(saveLastReplay(replay(i))).toBe(true);
  expect(saveLastReplay(replay(12))).toBe(true);
  expect(loadReplayHistory().map(r => r.seed)).toEqual([12, 11, 10, 9, 8, 7, 6, 5]);
});

test('a quota failure does not destroy an older replay or report false success', () => {
  expect(saveLastReplay(replay())).toBe(true);
  const before = stored.get(historyKey);
  setItem.mockImplementationOnce(() => { throw Error('quota'); }).mockImplementationOnce(() => { throw Error('quota'); });
  expect(saveLastReplay(replay(2))).toBe(false);
  expect(stored.get(historyKey)).toBe(before);
  expect(loadReplayHistory()[0].seed).toBe(1);
});

test('imports exported inputs but rejects malformed or incompatible files', () => {
  expect(parseReplayFile(JSON.stringify(replay()))?.wasm?.rules).toHaveLength(1);
  const invalid = replay(); invalid.keyframes[1].f = 0;
  expect(parseReplayFile(JSON.stringify(invalid))).toBeNull();
  expect(parseReplayFile(JSON.stringify({ ...replay(), version: 13 }))).toBeNull();
  expect(parseReplayFile('{"invalid"')).toBeNull();
});
