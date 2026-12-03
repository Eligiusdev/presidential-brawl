import { useGame } from '../game/GameContext';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { VictoryShowcase } from '../components/VictoryShowcase';
import { TouchControls } from '../components/TouchControls';
import { TagTouchControls } from '../components/TagTouchControls';
import { TagDpadSettings } from '../components/TagDpadSettings';
import type { TagTouchAction } from '../input/tagTouchGestures';
import { AI_STYLES, normalizeAIStyle } from '../config/aiStyles';
import { createTagGamepads, tagKeyboardBindings, tagPadBindings, type TagAction as Action } from '../input/tagGamepad';
import { readTagReserves, type TagReserve } from '../render/tagReserves';
import { PRESIDENTS_DATA } from '../data/presidents';
import { FighterSelectionCard } from '../components/FighterSelectionCard';
import { PortraitCanvas } from '../components/PortraitCanvas';
import { stageArtUrl, stageNightMix } from '../engine/stageAtmosphere';
import { STAGES_DATA } from '../data/stages';
import type { MatchSnapshot } from '../network/matchState';
import { loadWasmSim } from '../sim/wasmSim';
import type { HazardFrequency, PlayerAction, StageTime } from '../types/game';

type Teams = [string[], string[]];
type Settings = { teams: Teams; stage: number; solo: boolean; stageTime?: StageTime };
const stepMs = 1000 / 60;
const touchBufferMs = 150;

export function TagDuelPage() {
  const { config, updateConfig } = useGame();
  const { controls, match: savedRules } = config;
  const aiStyle = normalizeAIStyle(savedRules.aiStyle);
  const [teams, setTeams] = useState<Teams>([['bolivar', 'lincoln', 'aquiles'], ['washington', 'musashi', 'juana']]);
  const [stage, setStage] = useState(0);
  const [solo, setSolo] = useState(true);
  const [match, setMatch] = useState<Settings | null>(null);
  const [preview, setPreview] = useState({ seat: 0, slot: 0 });
  const [difficulty, setDifficulty] = useState<number>(savedRules.aiDifficulty);
  const [hazards, setHazards] = useState<HazardFrequency>('normal');
  const controlsRef = useRef(controls);
  controlsRef.current = controls;
  const bindings = useMemo(() => tagKeyboardBindings(controls.p1, controls.p2), [controls.p1, controls.p2]);
  const padBindings = useMemo(() => tagPadBindings(controls.gamepadBindings), [controls.gamepadBindings]);
  const bindingRef = useRef({ bindings, padBindings });
  bindingRef.current = { bindings, padBindings };
  const rules = useRef({ difficulty, hazards, aiStyle });
  rules.current = { difficulty, hazards, aiStyle };
  const rulesFields = <fieldset className="my-2 grid gap-2">
    <legend className="font-semibold">Reglas</legend>
    <label>Dificultad de la IA <select className="ml-2 bg-[#172a43]" value={difficulty}
      onChange={event => setDifficulty(Number(event.target.value))}>
      {['Novato', 'Competitiva', 'Leyenda', 'Brutal'].map((label, index) => <option key={label} value={index}>{label}</option>)}
    </select></label>
    <label>Estilo de la IA <select className="ml-2 bg-[#172a43]" value={aiStyle}
      onChange={event => updateConfig({ ...config, match: { ...savedRules, aiStyle: normalizeAIStyle(event.target.value) } })}>
      {AI_STYLES.map(style => <option key={style.id} value={style.id}>{style.name}</option>)}
    </select></label>
    <label>Peligros del escenario <select className="ml-2 bg-[#172a43]" value={hazards}
      onChange={event => setHazards(event.target.value as HazardFrequency)}>
      <option value="off">Desactivados</option><option value="normal">Normal</option><option value="frenetic">Frenético</option>
    </select></label>
  </fieldset>;
  const [paused, setPaused] = useState(false);
  const pause = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const arenaStage = STAGES_DATA[stage];
  const fighter = PRESIDENTS_DATA.find(item => item.id === teams[preview.seat][preview.slot]);
  const stagePreview = stageArtUrl(arenaStage.id, stageNightMix(config.video.stageTime, 0) >= .5 ? 'night' : 'day');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [winner, setWinner] = useState<number | null>(null);
  const [winnerId, setWinnerId] = useState<string>();
  const winnerFighter = PRESIDENTS_DATA.find(item => item.id === winnerId);
  const arena = useRef<HTMLDivElement>(null);
  const touch = useRef(new Set<Action>());
  const tagTouch = useRef<[ { action: TagTouchAction; blockedUntil?: number }[], { action: TagTouchAction; blockedUntil?: number }[] ]>([[], []]);
  const [reserves, setReserves] = useState<TagReserve[]>([]);
  const queueTagAction = (seat: number, action: TagTouchAction) => {
    const queue = tagTouch.current[seat];
    if (!pause.current && !document.hidden && queue.length < 2) queue.push({ action });
  };
  const touchDevice = controls.touchMode === 'on' ||
    (controls.touchMode !== 'off' && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window));

  useEffect(() => {
    const menu = dialog.current;
    if (paused && menu && !menu.open) menu.showModal();
    if (!paused && menu?.open) { menu.close(); arena.current?.focus({ preventScroll: true }); }
  }, [paused]);

  useEffect(() => {
    if (!match || !arena.current) return;
    const host = arena.current;
    let cancelled = false;
    let frameId = 0;
    let free: (() => void) | undefined;
    let destroy: (() => void) | undefined;
    const keys = new Set<string>();
    const pads = createTagGamepads();
    const clear = () => { keys.clear(); touch.current.clear(); for (const q of tagTouch.current) q.length = 0; };
    const suspend = () => { clear(); pads.suspend(); };
    const togglePause = () => {
      clear();
      pause.current = !pause.current;
      setPaused(pause.current);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.type === 'keyup') keys.delete(event.code);
      if (event.type === 'keydown' && event.code === 'Escape' && !event.repeat &&
          !pause.current && !host.parentElement?.querySelector('[data-tag-finished]')) {
        event.preventDefault();
        event.stopPropagation();
        togglePause();
        return;
      }
      if (pause.current) return;
      if (event.altKey || event.ctrlKey || event.metaKey || !bindingRef.current.bindings.has(event.code)) return;
      if (event.target instanceof Element && (event.target.closest('select,input,textarea,[contenteditable=true]') ||
          (['Enter', 'Space'].includes(event.code) && event.target.closest('button,a')))) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.type === 'keydown') keys.add(event.code);
    };
    window.addEventListener('keydown', keyboard, true);
    window.addEventListener('keyup', keyboard, true);
    window.addEventListener('blur', suspend);
    document.addEventListener('visibilitychange', suspend);
    window.addEventListener('pagehide', clear);
    window.addEventListener('orientationchange', clear);
    window.screen.orientation?.addEventListener('change', clear);

    const boot = async () => {
      const [wasm, renderer] = await Promise.all([loadWasmSim(), import('../render/pixiCombat')]);
      if (cancelled) return;
      const readTeam = wasm.tagHUDView;
      const readScene = wasm.onlineRenderView;
      if (!readTeam || !readScene) throw Error('El Duelo 3v3 requiere la versión actual de Wasm.');
      const id = wasm.create(match.teams.flat(), match.stage, Date.now() & 0x7fffffff, {
        mode: match.solo ? 'tag-solo' : 'tag', items: 'off', hazard: rules.current.hazards, aiDifficulty: rules.current.difficulty, aiStyle: rules.current.aiStyle, hitstop: true,
      });
      if (typeof id !== 'number' || id < 1) throw Error('No se pudo crear el duelo.');
      free = () => wasm.free(id);
      const snapshot = () => wasm.snapshot(id) as MatchSnapshot & { winnerPi: number | null };
      let previous = snapshot();
      const template = document.createElement('canvas');
      const scene = await renderer.createPixiCombat(template, previous, match.teams, true, match.stageTime);
      if (cancelled) { scene.destroy(); return; }
      destroy = scene.destroy;
      scene.app.canvas.classList.add('tag-duel-canvas');
      scene.app.canvas.setAttribute('aria-label', 'Arena Duelo 3v3');
      scene.app.canvas.dataset.stage = STAGES_DATA[previous.stage]?.id ?? arenaStage.id;
      host.appendChild(scene.app.canvas);
      let lastReserves = '';
      const updateReserves = (state: Uint32Array | null) => {
        if (!touchDevice) return;
        const next = readTagReserves(match.teams[0], state);
        const key = next.map(({id, cooldown, ko}) => `${id}:${cooldown}:${Number(ko)}`).join('|');
        if (key !== lastReserves) { lastReserves = key; setReserves(next); }
      };
      const teamState = readTeam(id);
      scene.sync(readScene(id), previous, teamState, { previous, blend: 1 });
      updateReserves(teamState);
      scene.app.render();
      setReady(true);
      host.focus({ preventScroll: true });

      let lastFrame = performance.now();
      let elapsed = 0;
      let tick = previous.tick;
      const inputs: Action[][] = [[], []];
      const padActions: [PlayerAction[], PlayerAction[]] = [[], []];
      let appliedRules = rules.current;
      const frame = (now: number) => {
        const selected = rules.current;
        if (selected.difficulty !== appliedRules.difficulty || selected.hazards !== appliedRules.hazards || selected.aiStyle !== appliedRules.aiStyle) {
          wasm.setRules?.(id, selected.difficulty, selected.hazards, selected.aiStyle);
          appliedRules = selected;
        }
        padActions[0].length = padActions[1].length = 0;
        if (!document.hidden && document.hasFocus() && pads.poll(navigator.getGamepads?.() ?? [], match.solo ? 1 : 2,
            !pause.current, now, bindingRef.current.padBindings, controlsRef.current.gamepadDeadzone ?? .25,
            padActions, queueTagAction)) togglePause();
        if (pause.current || document.hidden) {
          clear();
          lastFrame = now;
          elapsed = 0;
          frameId = requestAnimationFrame(frame);
          return;
        }
        if (!document.hidden) elapsed += Math.min(stepMs * 5, now - lastFrame);
        lastFrame = now;
        if (elapsed >= stepMs) {
          inputs[0].length = inputs[1].length = 0;
          for (const key of keys) {
            for (const command of bindingRef.current.bindings.get(key) ?? []) {
              if (!match.solo || command.seat === 0) inputs[command.seat].push(command.action);
            }
          }
          for (const action of touch.current) inputs[0].push(action);
          inputs[0].push(...padActions[0]);
          inputs[1].push(...padActions[1]);
          while (elapsed >= stepMs) {
            // Give a touch one simulation opportunity even if browser painting
            // stalls. Only age it once the simulation explicitly cannot advance
            // (hitstop or cinematic). Pause, blur and rotation still clear it.
            for (let seat = 0; seat < 2; seat++) {
              const queue = tagTouch.current[seat];
              while (queue[0]?.blockedUntil !== undefined && queue[0].blockedUntil < now) queue.shift();
              if (queue[0]) inputs[seat].push(queue[0].action);
            }
            const nextTick = wasm.step(id, inputs);
            for (let seat = 0; seat < 2; seat++) {
              const queue = tagTouch.current[seat];
              if (!queue[0]) continue;
              inputs[seat].pop();
              if (nextTick !== tick) queue.shift();
              else queue[0].blockedUntil ??= now + touchBufferMs;
            }
            tick = nextTick;
            elapsed -= stepMs;
          }
          const state = snapshot();
          // Keep Tag on the same two-active-fighter camera as local Versus. The
          // current Wasm view is authoritative; assist/reserve slots never drive the zoom.
          const teamState = readTeam(id);
          scene.sync(readScene(id), state, teamState, { previous, blend: 1 });
          updateReserves(teamState);
          previous = state;
          scene.app.render();
          if (state.winnerPi === 0 || state.winnerPi === 1) {
            setWinnerId(state.players.find(player => player.slot === state.winnerPi)?.fighterId);
            setWinner(state.winnerPi);
            return;
          }
        }
        frameId = requestAnimationFrame(frame);
      };
      frameId = requestAnimationFrame(frame);
    };
    void boot().catch((cause: unknown) => {
      if (cancelled) return;
      console.error('No se pudo iniciar el Duelo 3v3.', cause);
      setError('No pudimos abrir el duelo. Intenta de nuevo o vuelve a equipos.');
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', keyboard, true);
      window.removeEventListener('keyup', keyboard, true);
      window.removeEventListener('blur', suspend);
      document.removeEventListener('visibilitychange', suspend);
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('orientationchange', clear);
      window.screen.orientation?.removeEventListener('change', clear);
      clear();
      destroy?.();
      free?.();
    };
  }, [match]);

  const resume = () => {
    touch.current.clear();
    for (const q of tagTouch.current) q.length = 0;
    pause.current = false;
    setPaused(false);
  };
  const start = () => {
    resume();
    setReady(false);
    setWinner(null);
    setError('');
    setMatch({ teams, stage, solo, stageTime: config.video.stageTime });
  };
  const touchAction = (action: Action, down: boolean) => {
    if (down) touch.current.add(action);
    else touch.current.delete(action);
  };

  if (match) return <section className="tag-duel tag-duel-playing" aria-label="Duelo 3v3" data-gamepad-tag-playing={ready && !paused && winner === null ? '' : undefined}>
    <div className="tag-duel-arena" ref={arena} tabIndex={-1} />
    <button type="button" className="console-btn tag-duel-exit" onClick={() => {
      if (!ready || winner !== null || error) { resume(); setMatch(null); return; }
      pause.current = true;
      setPaused(true);
    }}>{ready && winner === null && !error ? 'Pausa' : 'Volver a equipos'}</button>
    <dialog ref={dialog} data-gamepad-overlay={paused ? '' : undefined} className="m-auto max-h-[90dvh] w-[min(92vw,34rem)] overflow-auto rounded-xl bg-[#111e34] p-5 text-white backdrop:bg-black/70"
      aria-labelledby="tag-pause-title" onCancel={event => { event.preventDefault(); resume(); }}>
      <h2 id="tag-pause-title" className="text-xl font-bold">Duelo en pausa</h2>
      {rulesFields}
      <TagControlGuide controls={controls} />
      <details className="my-3">
        <summary className="cursor-pointer font-semibold">Editar cruceta</summary>
        <TagDpadSettings value={controls.touchDpad} scale={controls.touchScale}
          usingDpad={controls.touchMovement !== 'joystick'}
          onChange={touchDpad => updateConfig({ ...config, controls: { ...controls, touchMovement: 'buttons', touchDpad } })} />
      </details>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="console-btn" autoFocus onClick={resume} data-gamepad-back>Continuar</button>
        <button type="button" className="console-btn" onClick={start}>Reiniciar</button>
        <button type="button" className="console-btn" onClick={() => { resume(); setMatch(null); }}>Volver a equipos</button>
      </div>
    </dialog>
    {!ready && !error && <p role="status" className="tag-duel-message">Preparando los luchadores…</p>}
    {error && <div className="tag-duel-message">
      <p role="alert">{error}</p>
      <button type="button" className="console-btn mt-3" onClick={start}>Reintentar</button>
    </div>}
    {winner !== null && <div data-tag-finished className="tag-duel-message victory-overlay w-[min(92%,26rem)] rounded-xl">
      <div className="victory-title"><Trophy aria-hidden="true" />¡Victoria!</div>
      <h2 className="font-bold">Equipo {winner + 1}{winnerFighter && ` · ${winnerFighter.name}`}</h2>
      {winnerFighter && <VictoryShowcase fighter={winnerFighter} />}
      <button type="button" className="victory-button victory-button--rematch mt-2 px-6" onClick={start}>Revancha</button>
    </div>}
    {ready && !paused && winner === null && touchDevice && <>
      <TouchControls onAction={touchAction} techniques hasGun={false} movement={controls.touchMovement}
        scale={controls.touchScale} joystick={controls.touchJoystick} dpad={controls.touchDpad} />
      <TagTouchControls reserves={reserves} onAction={action => queueTagAction(0, action)} />
    </>}
  </section>;

  return <section className="tag-duel tag-duel-selection" aria-labelledby="tag-title">
    <Link to="/combat">Volver a combate</Link>
    <h1 id="tag-title">Duelo 3v3</h1>
    <div className="tag-duel-teams">
      {teams.map((team, seat) => <fieldset key={seat}>
        <legend>Equipo {seat + 1}</legend>
        {team.map((id, slot) => {
          const member = PRESIDENTS_DATA.find(item => item.id === id);
          return <div key={slot} className="flex min-w-0 items-center gap-2">
            {member && <span aria-hidden="true" className="shrink-0 rounded bg-[#0a1729]"><PortraitCanvas president={member} className="h-9 w-9 object-contain" /></span>}
            <label className="min-w-0 flex-1">{slot === 0 ? 'Titular' : `Reserva ${slot}`}
              <select value={id} onFocus={() => setPreview({ seat, slot })} onChange={event => {
                setPreview({ seat, slot });
                const picked = event.target.value;
                setTeams(current => current.map((roster, i) =>
                  i === seat ? roster.map((fighter, member) => member === slot ? picked : fighter) : roster) as Teams);
              }}>
                {PRESIDENTS_DATA.map(fighter => <option key={fighter.id} value={fighter.id}
                  disabled={team.some((other, index) => index !== slot && other === fighter.id)}>{fighter.name}</option>)}
              </select>
            </label>
          </div>;
        })}
      </fieldset>)}
    </div>
    <div className="tag-duel-teams">
      <label>Escenario <select value={stage} onChange={event => setStage(Number(event.target.value))}>
        {STAGES_DATA.map((item, index) => <option key={item.id} value={index}>{item.name}</option>)}
      </select></label>
      <label>Rival <select value={solo ? 'cpu' : 'local'} onChange={event => setSolo(event.target.value === 'cpu')}>
        <option value="cpu">CPU</option><option value="local">Jugador local</option>
      </select></label>
    </div>
    <div className="tag-duel-teams">
      {fighter && <FighterSelectionCard fighter={fighter}
        label={`Equipo ${preview.seat + 1} · ${preview.slot === 0 ? 'Titular' : `Reserva ${preview.slot}`}`} selected />}
      <figure className="overflow-hidden rounded-lg bg-[#111e34]">
        <img className="aspect-video w-full object-cover" src={stagePreview} alt="" />
        <figcaption className="p-2 text-sm">{arenaStage.name} · {arenaStage.city}</figcaption>
      </figure>
    </div>
    <details className="w-full max-w-[720px] rounded-lg bg-[#111e34] p-3">
      <summary className="cursor-pointer font-semibold">Reglas de partida</summary>
      {rulesFields}
    </details>
    <details className="w-full max-w-[720px] rounded-lg bg-[#111e34] p-3">
      <summary className="cursor-pointer font-semibold">Controles del duelo</summary>
      <TagControlGuide controls={controls} />
    </details>
    <button type="button" className="console-btn" onClick={start}>Empezar duelo</button>
  </section>;
}

function TagControlGuide({ controls }: { controls: ReturnType<typeof useGame>['config']['controls'] }) {
  const keyName = (key: string) => key.replace(/^Key|^Arrow/, '').replace(/^Numpad/, 'Núm. ');
  const keys = ([controls.p1, controls.p2]).map(layout => ([layout.light, layout.medium, layout.heavy, layout.special])
    .map(codes => keyName(codes[0] ?? 'Sin asignar')).join(' / '));
  return <div className="mt-2 grid gap-2 text-sm">
    <p><strong>Teclado:</strong> L/M/H/S: J1 ({keys[0]}) · J2 ({keys[1]}). Asistencia: Q/E o [ / ], salvo que hayas asignado esas teclas a otra acción.</p>
    <p><strong>Mando estándar:</strong> toca LB/RB (L1/R1) para asistir o mantén para relevar. Start abre y cierra la pausa.</p>
    <p><strong>Táctil:</strong> usa la cruceta y los botones de ataque. Toca A1 o A2 para asistir, o mantén el botón hasta llenar la barra para relevar.</p>
    <p><strong>Reflejo:</strong> pulsa S mientras te alejas del rival. <strong>Pausa:</strong> Esc o el botón Pausa.</p>
  </div>;
}
