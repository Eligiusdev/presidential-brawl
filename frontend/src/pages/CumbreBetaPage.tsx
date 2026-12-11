import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Pause } from 'lucide-react';
import { sound } from '../audio/soundEngine';
import { PortraitCanvas } from '../components/PortraitCanvas';
import { FighterPreview } from '../components/FighterPreview';
import { TouchControls } from '../components/TouchControls';
import { PIXEL_PRESET_DIMS } from '../config/defaultConfig';
import { CUMBRE_BETA_FIGHTERS as fighters, CUMBRE_BETA_STAGES as stages } from '../data/cumbreBeta';
import { GameEngine } from '../engine/gameEngine';
import { AdaptiveRenderQuality } from '../engine/renderPerformance';
import { clearPerformanceSamples, performanceMetricsEnabled, samplePerformance } from '../engine/performanceMetrics';
import { stageArtUrl } from '../engine/stageAtmosphere';
import { preloadMatchArt } from '../engine/matchArt';
import { useGame } from '../game/GameContext';
import type { GameConfig, HudSnapshot } from '../types/game';
import './cumbreBeta.css';

type Setup = { seats: [number, number]; stage: number; solo: boolean; training: boolean; config: GameConfig };
const STEP = 1000 / 60;

export default function CumbreBetaPage() {
  const { config } = useGame();
  const [seats, setSeats] = useState<[number, number]>([0, 1]);
  const [side, setSide] = useState(0);
  const [stage, setStage] = useState(0);
  const [solo, setSolo] = useState(true);
  const [match, setMatch] = useState<Setup | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const preparation = useRef<{ timer?: number } | null>(null);
  const pause = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const viewed = fighters[seats[side]];
  const showTouch = config.controls.touchMode === 'on' ||
    (config.controls.touchMode === 'auto' && navigator.maxTouchPoints > 0);

  const togglePause = (next = !pause.current) => {
    engineRef.current?.clearAllInputs();
    pause.current = next;
    setPaused(next);
  };

  useEffect(() => {
    if (match) return;
    void preloadMatchArt(seats.map(i => fighters[i]), stages[stage].id);
  }, [seats, stage, match]);

  useEffect(() => () => {
    window.clearTimeout(preparation.current?.timer);
    preparation.current = null;
  }, []);

  const start = async (training: boolean) => {
    if (preparation.current) return;
    const ticket: { timer?: number } = {};
    preparation.current = ticket;
    setPreparing(true);
    sound.init();
    try {
      await Promise.race([
        preloadMatchArt(seats.map(i => fighters[i]), stages[stage].id),
        new Promise<void>(resolve => { ticket.timer = window.setTimeout(resolve, 1400); }),
      ]);
      if (preparation.current !== ticket) return;
      setHud(null);
      togglePause(false);
      setMatch({ seats, stage, solo, training, config: { ...config, match: {
        ...config.match, stocks: 3, hazardFrequency: 'off', itemSpawnRate: 'off',
      } } });
    } finally {
      window.clearTimeout(ticket.timer);
      if (preparation.current === ticket) {
        preparation.current = null;
        setPreparing(false);
      }
    }
  };

  useEffect(() => {
    if (!match || !canvas.current) return;
    const target = canvas.current;
    const engine = new GameEngine(match.config, stages);
    engineRef.current = engine;
    engine.setRoster(fighters);
    engine.setCallbacks({ onPauseToggle: () => togglePause() });
    engine.startMatch(...match.seats, match.stage, match.solo, match.training ? 'training' : 'versus');
    clearPerformanceSamples();
    const quality = new AdaptiveRenderQuality(match.config.video.adaptiveQuality, window.matchMedia('(pointer: coarse)').matches);
    const dims = PIXEL_PRESET_DIMS[match.config.video.pixelPreset];
    const draw = () => {
      const w = Math.round(dims.w * quality.quality.scale);
      const h = Math.round(dims.h * quality.quality.scale);
      if (w !== target.width) target.width = w;
      if (h !== target.height) target.height = h;
      engine.render(target, quality.quality);
    };
    const controls = new Set([...Object.values(match.config.controls.p1), ...Object.values(match.config.controls.p2)].flat());
    const keydown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'Escape' || event.code === 'KeyP') {
        event.preventDefault(); if (!event.repeat) togglePause(); return;
      }
      if (pause.current || !controls.has(event.code) ||
        (event.target instanceof Element && event.target.closest('a,button,select,input'))) return;
      event.preventDefault();
      engine.handleKeyDown(event.code,event.repeat);
    };
    const keyup = (event: KeyboardEvent) => engine.handleKeyUp(event.code);
    const clear = () => engine.clearAllInputs();
    window.addEventListener('keydown',keydown);
    window.addEventListener('keyup',keyup);
    window.addEventListener('blur',clear);
    document.addEventListener('visibilitychange',clear);

    let prev = performance.now(), nextDraw = prev, lastPaint = 0, lastHud = 0, elapsed = 0;
    let frameId = 0;
    let finished = false;
    setHud(engine.getHudSnapshot());
    draw();
    const frame = (now: number) => {
      const dt = Math.max(0,Math.min(50,now-prev));
      prev = now;
      if (pause.current || document.hidden || finished) {
        elapsed = 0; nextDraw = now; lastPaint = 0;
      } else {
        elapsed += dt;
        while (elapsed >= STEP) { engine.step(); elapsed -= STEP; }
        if (now + .3 >= nextDraw) {
          nextDraw += Math.max(1,Math.floor((now-nextDraw)/STEP)+1)*STEP;
          const begin = performance.now();
          draw();
          const cost = performance.now()-begin;
          if (lastPaint && now-lastPaint < 160) {
            quality.record(now-lastPaint,cost);
            if (performanceMetricsEnabled) { samplePerformance('frame',now-lastPaint); samplePerformance('render',cost); }
          }
          lastPaint = now;
        }
        if (now-lastHud >= 80 || engine.winner !== null) {
          const next = engine.getHudSnapshot();
          setHud(next); lastHud = now;
          if (next.winnerPi !== null) { finished = true; clear(); }
        }
      }
      frameId = requestAnimationFrame(frame);
    };
    frameId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('keydown',keydown);
      window.removeEventListener('keyup',keyup);
      window.removeEventListener('blur',clear);
      document.removeEventListener('visibilitychange',clear);
      engine.clearAllInputs();
      engineRef.current = null;
    };
  }, [match]);

  const selectedStage = stages[match?.stage ?? stage];
  const configuredNight = (match?.config ?? config).video.stageTime === 'night';
  const night = configuredNight || Boolean(match && match.config.video.stageTime === 'cycle' && engineRef.current?.stageNightStart);
  const bg = { '--beta-arena': `url("${stageArtUrl(selectedStage.id, night ? 'night' : 'day')}")` } as CSSProperties;
  const winner = hud?.fighters.find(f => f.pi === hud.winnerPi);
  return <section aria-label="Beta Cumbre Ficticia" className={`cumbre-beta ${match ? 'cumbre-live' : ''}`} style={bg}>
    {!match ? <div className="cumbre-content">
      <header className="cumbre-header"><Link to="/combat">← Combate</Link><span>PRUEBA LOCAL · SIN CUENTA</span></header>
      <div className="cumbre-title"><h1>Cumbre Ficticia</h1><p>Delegaciones inventadas, arenas originales y duelos con las reglas del juego.</p></div>
      <div className="cumbre-builder">
        <fieldset className="cumbre-roster"><legend>Elige luchador</legend>
          <div className="cumbre-seats">{seats.map((seat,i)=><button type="button" key={i} aria-pressed={side===i} onClick={()=>setSide(i)}>
            <small>{i===0?'Jugador 1':solo?'CPU / muñeco':'Jugador 2'}</small>{fighters[seat].name}
          </button>)}</div>
          <div className="cumbre-fighters">{fighters.map((f,i)=><button type="button" aria-pressed={seats[side]===i} key={f.id}
            onClick={()=>setSeats(current => side===0?[i,current[1]]:[current[0],i])}
            style={{'--beta-fighter':f.palette.accent.base} as CSSProperties}>
            <PortraitCanvas className="cumbre-portrait" president={f}/><span>{f.name}</span>
          </button>)}</div>
        </fieldset>
        <article className="cumbre-brief" style={{'--beta-fighter':viewed.palette.accent.base} as CSSProperties}>
          <div className="cumbre-art-preview"><FighterPreview president={viewed} selected large /></div>
          <small>{viewed.role}</small><h2>{viewed.title}</h2>
          <p><strong>Mandato:</strong> {viewed.mandate}</p><p><strong>Debilidad:</strong> {viewed.weakness}</p>
          <dl>{['Ligero','Especial','Especial arriba','Especial abajo','Supremo'].map((label,i)=><div key={label}>
            <dt>{label}</dt><dd>{i===4?viewed.ult.name:viewed.moves[i]}</dd></div>)}</dl>
          <p>{viewed.ult.ultDesc}</p>
        </article>
      </div>
      <footer className="cumbre-options">
        <label>Arena <select aria-label="Arena" value={stage} onChange={event=>setStage(Number(event.target.value))}>
          {stages.map((s,i)=><option value={i} key={s.id}>{s.name}</option>)}
        </select></label>
        <label>Rival <select aria-label="Rival" value={solo?'cpu':'local'} onChange={event=>setSolo(event.target.value==='cpu')}>
          <option value="cpu">CPU</option><option value="local">Segundo jugador local</option>
        </select></label>
        <button type="button" disabled={preparing} onClick={()=>void start(true)}>Entrenamiento</button>
        <button type="button" className="cumbre-primary" disabled={preparing} onClick={()=>void start(false)}>Iniciar duelo</button>
        {preparing && <span role="status">Preparando arte de combate…</span>}
      </footer>
    </div> : <>
      <div className="cumbre-arena"><canvas ref={canvas} width={960} height={540} className="pixel-canvas" aria-label="Arena de Cumbre Ficticia"/></div>
      <header className="cumbre-score">
        <div className="cumbre-combatant" style={{'--beta-fighter':hud?.fighters[0]?.accent} as CSSProperties}>
          <strong>{fighters[match.seats[0]].name}</strong><span>{hud?.fighters[0]?.pct ?? 0}%</span>
          {!match.training && <small>{hud?.fighters[0]?.stocks ?? 3} vidas</small>}
          <progress aria-label="Carga del supremo · J1" max={100} value={hud?.fighters[0]?.vote ?? 0}/>
        </div>
        <div className="cumbre-stage"><strong>{match.training?'ENTRENAMIENTO':selectedStage.name}</strong>
          <span>{Math.floor((hud?.roundTimeSec ?? 0)/60)}:{String((hud?.roundTimeSec ?? 0)%60).padStart(2,'0')}</span></div>
        <div className="cumbre-combatant" style={{'--beta-fighter':hud?.fighters[1]?.accent} as CSSProperties}>
          <strong>{fighters[match.seats[1]].name}</strong><span>{hud?.fighters[1]?.pct ?? 0}%</span>
          {!match.training && <small>{hud?.fighters[1]?.stocks ?? 3} vidas</small>}
          <progress aria-label="Carga del supremo · J2" max={100} value={hud?.fighters[1]?.vote ?? 0}/>
        </div>
        {!winner && <button type="button" aria-label="Pausar" onClick={()=>togglePause(true)}><Pause size={14} aria-hidden="true"/></button>}
      </header>
      {showTouch && !paused && !winner && <div className="network-touch"><TouchControls inline
        ultReady={(hud?.fighters[0]?.vote ?? 0)>=100} hasGun={false} movement={config.controls.touchMovement}
        scale={config.controls.touchScale} layout={config.controls.touchLayout} joystick={config.controls.touchJoystick} dpad={config.controls.touchDpad} placements={config.controls.touchButtons}
        onAction={(action,down)=>engineRef.current?.setTouchAction(action,down)}/></div>}
      {(paused || winner) && <div className="cumbre-overlay">
        <div role="dialog" aria-modal="true" aria-label={winner?'Fin del duelo':'Pausa'} className="cumbre-brief">
          <h2>{winner?`Gana ${winner.name}`:'Pausa'}</h2>
          {!winner && <button type="button" onClick={()=>togglePause(false)}>Continuar</button>}
          <button type="button" className="cumbre-primary" disabled={preparing} onClick={()=>void start(match.training)}>Repetir combate</button>
          <button type="button" disabled={preparing} onClick={()=>{togglePause(false);setMatch(null);}}>Volver a la selección</button>
        </div>
      </div>}
    </>}
  </section>;
}
