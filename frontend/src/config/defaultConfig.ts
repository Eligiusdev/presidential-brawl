import { sanitizeTouchButtons } from '../input/touchDpadLayout';
import { normalizeAIStyle } from './aiStyles';
import { GameConfig, GamepadBindings, KeyBindings, MatchReplayData, PixelResolutionPreset, PlayerAction, PresidentData } from '../types/game';

export const DEFAULT_P1_KEYS: KeyBindings = {
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['KeyW'],
  down: ['KeyS'],
  light: ['KeyJ'],
  medium: ['KeyH'],
  special: ['KeyN'],
  heavy: ['KeyK'],
  dash: ['KeyL'],
  ult: ['KeyC', 'Space'],
  reload: ['KeyR'],
};

export const DEFAULT_P2_KEYS: KeyBindings = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: ['ArrowUp'],
  down: ['ArrowDown'],
  light: ['KeyU', 'Numpad1'],
  medium: ['Numpad4'],
  special: ['Numpad5'],
  heavy: ['KeyI', 'Numpad2'],
  dash: ['KeyO', 'Numpad3'],
  ult: ['KeyM', 'Numpad0', 'Enter'],
  reload: ['Slash', 'NumpadDecimal'],
};

// Standard gamepad mapping (DualShock 4 / DualSense: ✕=0, ○=1, □=2, △=3).
export const DEFAULT_GAMEPAD_BINDINGS: GamepadBindings = {
  left: [14],
  right: [15],
  jump: [12, 0, 3],
  down: [13],
  light: [2],
  heavy: [1],
  dash: [4, 5],
  ult: [6, 7],
  reload: [11],
  medium: [],
  special: [],
};

export const PAD_BUTTON_LABELS = [
  '✕ / A', '○ / B', '□ / X', '△ / Y', 'L1 / LB', 'R1 / RB', 'L2 / LT', 'R2 / RT',
  'Share / Select', 'Options / Start', 'L3 / Stick', 'R3 / Stick', '↑', '↓', '←', '→',
];

export const DEFAULT_CONFIG: GameConfig = {
  video: {
    pixelPreset: 'modern',
    adaptiveQuality: true,
    maxDpr: 1.5,
    stageTime: 'cycle',
    crtFilter: 'scanlines',
    dynamicLighting: true,
    pixelOutlines: true,
    particleDensity: 'high',
    shakeIntensity: 1.0,
    hitstopEnabled: true,
    showHitboxes: false,
  },
  match: {
    stocks: 3,
    knockbackMultiplier: 1.0,
    gravityMultiplier: 1.0,
    hazardFrequency: 'normal',
    itemSpawnRate: 'normal',
    voteGainMultiplier: 1.0,
    startFullVote: false,
    aiDifficulty: 1,
    aiStyle: '',
  },
  audio: {
    masterVolume: 0.8,
    musicVolume: 0.65,
    sfxVolume: 0.85,
    muted: false,
  },
  controls: {
    p1: DEFAULT_P1_KEYS,
    p2: DEFAULT_P2_KEYS,
    touchMode: 'auto',
    touchMovement: 'buttons',
    touchScale: 1.0,
    touchLayout: {
      light: { x: 71, y: 15 },
      heavy: { x: 91, y: 32 },
      dash: { x: 64, y: 28 },
      ult: { x: 80, y: 48 },
      reload: { x: 62, y: 46 },
    },
    touchJoystick: { x: 18, y: 22, scale: 1 },
    gamepadVibration: true,
    gamepadBindings: DEFAULT_GAMEPAD_BINDINGS,
    gamepadDeadzone: 0.25,
  },
};

export const PIXEL_PRESET_DIMS: Record<PixelResolutionPreset, { w: number; h: number; label: string; desc: string }> = {
  retro: { w: 480, h: 270, label: 'Retro CPS-1 (480×270)', desc: 'Pixel art clásico de recreativa 16-bit' },
  modern: { w: 640, h: 360, label: '16-Bit Arcade HD (640×360)', desc: 'Sprites CPS-1 1:1 con sombreado Bayer y detalle muscular' },
  ultra: { w: 960, h: 540, label: 'Hi-Bit Nítido (960×540)', desc: 'Máxima definición pixelada con contornos cromáticos' },
};

export const ACTION_LABELS: Record<PlayerAction, string> = {
  left: 'Mover Izquierda',
  right: 'Mover Derecha',
  jump: 'Saltar (x3)',
  down: 'Bajar / Caída rápida',
  light: 'Ataque Ligero / Disparar',
  heavy: 'Especial (arriba / neutro / abajo)',
  dash: 'Dash / Esquive',
  ult: 'Ultimate (Decreto Supremo)',
  reload: 'Recargar Arma',
  medium: 'Ataque medio',
  special: 'Pulso / Atrás: reflejo',
};

const STORAGE_KEY = 'presidential_brawl_apex_config_v2';
const LAST_REPLAY_KEY = 'presidential_brawl_last_replay_v1';
const REPLAY_HISTORY_KEY = 'presidential_brawl_replay_history_v2';
const REPLAY_LIMIT = 8;
const REPLAY_STORAGE_BUDGET = 1_900_000;

export function loadConfig(): GameConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_CONFIG);
    const parsed = JSON.parse(raw);
    return {
      video: { ...DEFAULT_CONFIG.video, ...(parsed.video || {}) },
      match: { ...DEFAULT_CONFIG.match, ...(parsed.match || {}), aiStyle: normalizeAIStyle(parsed.match?.aiStyle) },
      audio: { ...DEFAULT_CONFIG.audio, ...(parsed.audio || {}) },
      controls: {
        ...DEFAULT_CONFIG.controls,
        ...(parsed.controls || {}),
        touchButtons: sanitizeTouchButtons(parsed.controls?.touchButtons),
        p1: { ...DEFAULT_P1_KEYS, ...(parsed.controls?.p1 || {}) },
        p2: { ...DEFAULT_P2_KEYS, ...(parsed.controls?.p2 || {}) },
        gamepadBindings: { ...DEFAULT_GAMEPAD_BINDINGS, ...(parsed.controls?.gamepadBindings || {}) },
        gamepadDeadzone: typeof parsed.controls?.gamepadDeadzone === 'number' ? parsed.controls.gamepadDeadzone : 0.25,
      },
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveConfig(cfg: GameConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

function isSavedReplay(value: unknown): value is MatchReplayData {
  if (!value || typeof value !== 'object') return false;
  const r = value as MatchReplayData;
  if (!Number.isInteger(r.version) || r.version < 1 || r.version > 12 ||
      !Array.isArray(r.keyframes) || !Number.isSafeInteger(r.totalFrames) || r.totalFrames < 1 ||
      !r.matchConfig || !r.summary || typeof r.p1Id !== 'string' || typeof r.p2Id !== 'string') return false;
  if (r.version < 12) return true;
  if (!r.wasm || typeof r.wasm.hitstop !== 'boolean' || !Array.isArray(r.wasm.rules)) return false;
  if (r.totalFrames > 60 * 60 * 90 || r.keyframes.length > r.totalFrames) return false;
  const allowed = new Set(Object.keys(DEFAULT_P1_KEYS));
  const held = (actions: unknown) => Array.isArray(actions) && actions.length <= allowed.size && actions.every(a => allowed.has(a));
  return r.keyframes.every((key, i) => key && Number.isSafeInteger(key.f) &&
    key.f > (i ? r.keyframes[i - 1].f : 0) && key.f <= r.totalFrames && held(key.p1) && held(key.p2)) &&
    r.wasm.rules.every((rule, i) => rule && Number.isSafeInteger(rule.frame) &&
      rule.frame >= (i ? r.wasm!.rules[i - 1].frame : 1) && rule.frame <= r.totalFrames &&
      Number.isInteger(rule.difficulty) && rule.difficulty >= 0 && rule.difficulty <= 3 &&
      ['off', 'normal', 'frenetic'].includes(rule.hazard) && normalizeAIStyle(rule.aiStyle) === rule.aiStyle);
}

export function parseReplayFile(raw: string): MatchReplayData | null {
  if (raw.length > REPLAY_STORAGE_BUDGET) return null;
  try {
    const replay: unknown = JSON.parse(raw);
    if (!isSavedReplay(replay) || !replay.keyframes.every(k => k && Array.isArray(k.p1) && Array.isArray(k.p2)) ||
        !Number.isSafeInteger(replay.stageIdx) || replay.stageIdx < 0 ||
        !Number.isSafeInteger(replay.seed) || !['versus', 'campaign'].includes(replay.mode)) return null;
    return {
      ...replay,
      matchConfig: { ...DEFAULT_CONFIG.match, ...replay.matchConfig },
    };
  } catch { return null; }
}

export function loadReplayHistory(): MatchReplayData[] {
  try {
    try {
      const history: unknown = JSON.parse(localStorage.getItem(REPLAY_HISTORY_KEY) ?? 'null');
      if (Array.isArray(history)) {
        const valid = history.filter(isSavedReplay).slice(0, REPLAY_LIMIT);
        if (valid.length) return valid;
      }
    } catch { /* a legacy replay may still be recoverable */ }
    const replay: unknown = JSON.parse(localStorage.getItem(LAST_REPLAY_KEY) ?? 'null');
    return isSavedReplay(replay) ? [replay] : [];
  } catch {
    return [];
  }
}

export function loadLastReplay(): MatchReplayData | null {
  return loadReplayHistory()[0] ?? null;
}

export function rememberReplay(replay: MatchReplayData, history: MatchReplayData[]) {
  return [replay, ...history.filter(r => r.recordedAt !== replay.recordedAt || r.seed !== replay.seed)].slice(0, REPLAY_LIMIT);
}

export function saveLastReplay(replay: MatchReplayData): boolean {
  const history = rememberReplay(replay, loadReplayHistory());
  for (let count = history.length; count > 0; count--) {
    try {
      const saved = JSON.stringify(history.slice(0, count));
      if (saved.length > REPLAY_STORAGE_BUDGET) continue;
      localStorage.setItem(REPLAY_HISTORY_KEY, saved);
      return true;
    } catch { /* retry with fewer older replays without clearing the store */ }
  }
  return false;
}

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6);
  const map: Record<string, string> = {
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    Space: 'ESPACIO',
    Enter: 'ENTER',
    ShiftLeft: 'SHIFT IZQ',
    ShiftRight: 'SHIFT DER',
    ControlLeft: 'CTRL',
    Slash: '/',
    NumpadDecimal: 'NUM .',
  };
  return map[code] || code;
}
