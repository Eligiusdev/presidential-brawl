export const CHALLENGE_FIGHTERS = ['bolivar', 'aquiles', 'juana', 'musashi', 'mandela', 'kalam'] as const;
export type ChallengeFighter = typeof CHALLENGE_FIGHTERS[number];
export const TRAINING_CHALLENGES = ['combo', 'punish', 'signature'] as const;
export type TrainingChallenge = typeof TRAINING_CHALLENGES[number];

export const challengeFighter = (id: string): id is ChallengeFighter =>
  (CHALLENGE_FIGHTERS as readonly string[]).includes(id);

export interface ChallengeRun {
  id: TrainingChallenge;
  completed: boolean;
  dodgedAt: number | null;
}

export function createChallenge(id: TrainingChallenge): ChallengeRun {
  return { id, completed: false, dodgedAt: null };
}

export function scoreChallenge(run: ChallengeRun, event: {
  kind: 'dodge' | 'land'; tick: number; combo?: number; neutralSpecial?: boolean;
}): ChallengeRun {
  if (run.completed) return run;
  if (event.kind === 'dodge') return run.id === 'punish' && (run.dodgedAt === null || event.tick - run.dodgedAt > 42)
    ? { ...run, dodgedAt: event.tick } : run;
  const success = run.id === 'combo' ? (event.combo ?? 0) >= 2
    : run.id === 'signature' ? event.neutralSpecial === true
    : run.dodgedAt !== null && event.tick > run.dodgedAt && event.tick - run.dodgedAt <= 42;
  return success ? { ...run, completed: true } : run;
}

type Progress = Record<string, TrainingChallenge[]>;
const storageKey = 'presidential_brawl_training_challenges_v1';
export function loadChallengeProgress(storage?: Pick<Storage, 'getItem'>): Progress {
  try {
    const data: unknown = JSON.parse((storage ?? localStorage).getItem(storageKey) ?? '{}');
    if (!data || typeof data !== 'object') return {};
    return Object.fromEntries(CHALLENGE_FIGHTERS.flatMap(id => {
      const entries = (data as Record<string, unknown>)[id];
      return Array.isArray(entries)
        ? [[id, TRAINING_CHALLENGES.filter(value => entries.includes(value))]]
        : [];
    }));
  } catch { return {}; }
}

export function saveChallengeProgress(progress: Progress, storage?: Pick<Storage, 'setItem'>) {
  try { (storage ?? localStorage).setItem(storageKey, JSON.stringify(progress)); } catch { /* private browsing / storage unavailable */ }
}
