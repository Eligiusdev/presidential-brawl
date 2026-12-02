import { SelectionArtwork } from './SelectionArtwork';
import { VersusModel } from './VersusCharacterSelect';
import { rosterCategories, RosterGeography, useRosterGeography } from './RosterGeography';
import { fighterCountry } from '../data/fighterCountries';
import { roomInviteUrl } from '../network/roomClient';
import { FighterName } from './FighterName';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Check, ChevronLeft, ChevronRight, Copy, Crown, LogOut, Settings, Shuffle, Sliders, Swords, UserX, Users, WifiOff } from 'lucide-react';
import { PRESIDENTS_DATA } from '../data/presidents';
import { STAGES_DATA } from '../data/stages';
import { sound } from '../audio/soundEngine';
import { stageArtUrl } from '../engine/stageAtmosphere';
import { fighterSelectionPath } from '../engine/fighterSprites';
import { movesFor } from '../combat/roster.js';
import { ultimateText } from '../engine/presidentUltimates';
import type { StageTime } from '../types/game';
import type { RoomState } from '../network/matchState';
import { RosterDisplay, matchesFilter, useRosterDisplay, type RegionFilter } from './CharacterSelect';
import { FighterPreview } from './FighterPreview';
import { PortraitCanvas } from './PortraitCanvas';
import { OnlineRoomSettingsModal } from './OnlineRoomSettingsModal';
import { setPlayerName } from '../network/playerIdentity';

export function OnlineLobby({ fighterIDs, stageTime, room, slot, send, leave, onOpenConfig }: {
  fighterIDs?: string[]; stageTime?: StageTime; room: RoomState; slot: number; send: (message: object) => void; leave: () => void; onOpenConfig: () => void;
}) {
  const display = useRosterDisplay();
  const { query } = display;
  const [filter, setFilter] = useState<RegionFilter>('all');
  const [choosingStage, setChoosingStage] = useState(false);
  const [copied, setCopied] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const self = room.players[slot];
  const [nameDraft, setNameDraft] = useState(self?.name ?? '');
  useEffect(() => { setNameDraft(self?.name ?? ''); }, [self?.name]);
  const commitName = (value: string = nameDraft) => {
    const clean = setPlayerName(value) || 'Jugador';
    setNameDraft(clean);
    sound.uiConfirm();
    send({ type: 'name', name: clean });
  };
  const host = room.hostSlot === slot;
  const allReady = room.players.every(p => p?.ready && p.connected);
  const url = roomInviteUrl(room.code);

  const roster = useMemo(() => PRESIDENTS_DATA.filter(fighter =>
    fighterIDs ? fighterIDs.includes(fighter.id) : !['xijinping', 'kimjongun'].includes(fighter.id)), [fighterIDs]);
  const geography = useRosterGeography(roster, filter, query);
  const filteredRoster = geography.visibleCountries.flatMap(group => group.fighters);

  const info = roster.find(f => f.id === self?.fighterId) || filteredRoster[0] || roster[0];
  const opponent = room.maxPlayers === 2 ? roster.find(fighter =>
    fighter.id === room.players[slot === 0 ? 1 : 0]?.fighterId) : undefined;
  const infoArt = fighterSelectionPath(info);
  const country = fighterCountry(info.id);
  const moves = useMemo(() => movesFor(info), [info]);
  const ultimate = ultimateText(info);
  const statBars = useMemo(() => ([
    { name: 'Velocidad', val: (info.stats.speed / 6.5) * 100, color: '#38bdf8' },
    { name: 'Peso', val: (info.stats.weight / 1.6) * 100, color: '#f97316' },
    { name: 'Salto', val: (info.stats.jumpForce / 14.5) * 100, color: '#4ade80' },
    { name: 'Potencia', val: (info.stats.power / 1.3) * 100, color: '#f43f5e' },
  ]), [info]);
  const moveRows = useMemo(() => moves
    ? [
        ['Ligero', moves.neutralAttack().name],
        ['Especial', moves.specialNeutral().name],
        ['↑ Esp.', moves.specialUp().name],
        ['↓ Esp.', moves.specialDown().name],
      ] as const
    : [['Signature', info.sigName]] as const, [moves, info]);

  const pick = (fighterId: string) => {
    sound.uiClick();
    send({ type: 'select', fighterId });
  };

  const pickRandom = () => {
    const pool = filteredRoster;
    const choice = pool[Math.floor(Math.random() * pool.length)];
    if (choice) pick(choice.id);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(url.href); } catch { window.prompt('Copia la invitación', url.href); return; }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const stageCount = STAGES_DATA.length;
  const setStage = (idx: number) => {
    if (!host) return;
    sound.uiClick();
    const next = ((idx % stageCount) + stageCount) % stageCount;
    send({ type: 'stage', stage: next });
  };
  const stage = STAGES_DATA[room.stage] || STAGES_DATA[0];
  const stageArt = stageArtUrl(stage.id, stageTime === 'night' ? 'night' : 'day');

  const onDragStart = (e: React.PointerEvent) => {
    if (!host) return;
    drag.current = { x: e.clientX, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onDragEnd = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const dx = e.clientX - d.x;
    if (dx < -40) setStage(room.stage + 1);
    else if (dx > 40) setStage(room.stage - 1);
  };

  const playersPanel = (
    <div className="ob-players-overlay" aria-label="Jugadores">
      <h3 className="ob-panel-title"><Users className="h-4 w-4" />Jugadores <span>{room.players.filter(p => p?.connected).length}/{room.maxPlayers}</span></h3>
      <div className="ob-slots">
        {room.players.map((p, i) => {
          const fighter = roster.find(f => f.id === p?.fighterId) || null;
          const accent = p?.color || '#425675';
          return <div key={i} className={`ob-slot ${i === slot ? 'me' : ''} ${p?.ready ? 'ready' : ''} ${fighter ? 'has-fighter' : ''}`}
            style={{
              ['--pc' as any]: accent,
              ...(fighter ? {
                backgroundImage: `radial-gradient(120% 90% at 85% 20%, color-mix(in srgb, ${accent} 28%, transparent), transparent 62%), linear-gradient(135deg, color-mix(in srgb, ${accent} 16%, #141f33) 0%, #0f1828 55%, #0b1220 100%)`,
              } : {}),
            }}>
            <div className="ob-slot-port">
              {fighter ? <PortraitCanvas president={fighter} className="h-full w-full" /> : <span className="ob-slot-q">?</span>}
            </div>
            <div className="ob-slot-info">
              <div className="ob-slot-head">
                <b style={{ color: accent }}>J{i + 1}</b>
                {room.mode === 'tournament' && <span style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', marginLeft: 4 }}>Eq {String.fromCharCode(65 + Math.floor(i / (room.teamSize || 1)))}</span>}
                {room.hostSlot === i && <Crown className="h-3.5 w-3.5 text-[#ffcc33]" />}
                {i === slot && <em>Tú</em>}
                <span className="spacer" />
                {p?.connected ? <small>{p.ping}ms</small> : !p ? null : <WifiOff className="h-3.5 w-3.5 text-[#f87171]" />}
                {host && p?.connected && i !== slot && <>
                  <button type="button" className="ob-slot-mod" title={`Expulsar a ${p.name}`} aria-label={`Expulsar a ${p.name}`}
                    onClick={() => { sound.uiConfirm(); send({ type: 'kick', targetSlot: i }); }}><UserX className="h-3.5 w-3.5" /></button>
                  <button type="button" className="ob-slot-mod is-ban" title={`Vetar a ${p.name}`} aria-label={`Vetar a ${p.name}`}
                    onClick={() => { sound.uiConfirm(); send({ type: 'ban', targetSlot: i }); }}><Ban className="h-3.5 w-3.5" /></button>
                </>}
              </div>
              <div className="ob-slot-name">{p?.name ? `${p.name} · ` : ''}{fighter ? <FighterName fighter={fighter} /> : p ? 'Eligiendo…' : 'Esperando jugador'}</div>
              <div className={`ob-slot-state ${p?.ready ? 'on' : ''}`}>
                {!p ? 'Libre' : !p.connected ? 'Reconectando' : p.ready ? <><Check className="h-3.5 w-3.5" />Listo</> : 'En selección'}
              </div>
            </div>
          </div>;
        })}
      </div>
    </div>
  );

  return <><section data-gamepad-online className="ob-lobby online-selection" aria-label="Selección en línea">
    <header className="ob-topbar" inert={choosingStage}>
      <div className="ob-brand">
        <Swords className="h-5 w-5 text-[#ffcc33]" aria-hidden />
        <div className="ob-brand-text">
          <h2>{room.mode === 'tournament' ? `Equipos ${room.teamSize || 1}v${room.teamSize || 1}` : room.mode === 'champion' ? 'Champion' : 'Todos contra todos'} en línea</h2>
          <p><span style={{ color: self?.color }}>J{slot + 1}</span>{host ? ' · Anfitrión' : ''}{room.maxPlayers ? ` · ${room.maxPlayers} jugadores` : ''} · {room.public === false ? 'Sala privada' : 'Sala pública'}</p>
        </div>
      </div>
      <div className="ob-room-code" aria-label={`Código de sala ${room.code}`}>
        <span className="ob-room-label">Sala</span>
        <strong className="ob-room-value">{room.code}</strong>
      </div>
      <div className="ob-top-actions">
        <label className="online-name-field" htmlFor="lobby-player-name">
          <span>Tu nombre</span>
          <input id="lobby-player-name" value={nameDraft} maxLength={18} placeholder="Jugador" autoComplete="nickname"
            onChange={e => setNameDraft(e.target.value)} onBlur={e => commitName(e.currentTarget.value)}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </label>
        <button type="button" onClick={() => { sound.uiClick(); onOpenConfig(); }}><Settings className="h-4 w-4" />Ajustes</button>
        <button type="button" className="ob-invite-btn" onClick={() => { sound.uiClick(); setSettingsOpen(true); }}><Sliders className="h-4 w-4" />Reglas de partida</button>
        <button type="button" className="ob-invite-btn" onClick={() => void copy()}><Copy className="h-4 w-4" />{copied ? 'Copiado' : 'Copiar invitación'}</button>
        <button type="button" data-gamepad-back={choosingStage ? undefined : true} onClick={leave}><LogOut className="h-4 w-4" />Salir</button>
      </div>
    </header>

    <div className={`online-selection-main ${opponent ? 'online-selection-duel' : ''}`} inert={choosingStage}>
      <section className="ob-preview" aria-label="Vista previa del personaje">
        {playersPanel}
        {opponent ? <div className="online-duel-models">
          <VersusModel fighter={info} label="Tú" selected />
          <VersusModel fighter={opponent} label="Rival" selected={false} facingLeft />
        </div> : <div className="ob-character-card" style={{ ['--accent' as any]: info.palette.accent.base }}>
          <div className="ob-card-bg" aria-hidden>
            {country && <img className="online-model-flag" src={country.asset} alt="" />}
            <div className="ob-bg-color" style={{ background: `radial-gradient(120% 90% at 78% 30%, color-mix(in srgb, ${info.palette.accent.base} 24%, transparent), transparent 58%), linear-gradient(90deg, rgba(8,13,24,.18) 0%, rgba(8,13,24,.04) 45%, rgba(8,13,24,.22) 100%)` }} />
          </div>
          <div className="ob-hero-art">
            <div className="ob-hero-fighter me solo">
              {infoArt ? <SelectionArtwork key={infoArt} path={infoArt} /> : <FighterPreview president={info} selected large />}
            </div>
          </div>
          <div className="ob-char-info">
            <div className="ob-hero-tags">
              <span className="ob-tag">{self?.fighterId ? 'Tu selección' : 'Elige tu luchador'}</span>
              {self?.ready && <span className="ob-tag ready"><Check className="h-3 w-3" />Listo</span>}
            </div>
            <div className="ob-hero-name">
              <h3><FighterName fighter={info} /></h3>
              <p>{info.title} · {info.role}</p>
            </div>
            <div className="ob-quote">«{info.taunt}»</div>
            <div className="ob-info-grid">
              <div className="ob-bars">
                {statBars.map(s => <div key={s.name} className="ob-bar-row">
                  <span className="ob-bar-label">{s.name}</span>
                  <div className="ob-bar-track"><div className="ob-bar-fill" style={{ width: `${Math.min(100, Math.round(s.val))}%`, background: s.color }} /></div>
                  <span className="ob-bar-val">{Math.round(s.val)}</span>
                </div>)}
              </div>
              <div className="ob-moves">
                {moveRows.map(([k, v]) => <div key={k} className="ob-move"><span className="ob-move-key">{k}</span><span className="ob-move-name">{v}</span></div>)}
                <div className="ob-move ult"><span className="ob-move-key">Ultimate</span><span className="ob-move-name">{ultimate.name}</span></div>
              </div>
            </div>
          </div>
        </div>}
      </section>

      <aside className="ob-roster versus-roster" aria-label="Selector de personajes">
        <div className="ob-roster-head">
          <div className="ob-filters versus-filters" aria-label="Filtros de personajes"
            onWheel={e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
            {rosterCategories.map(rt => {
              const count = roster.filter(fighter => matchesFilter(fighter, rt.id)).length;
              return <button key={rt.id} type="button" aria-pressed={filter === rt.id}
                onClick={() => { sound.uiClick(); setFilter(rt.id); geography.setLocation(''); }}>
                {rt.label} <span className="ob-filter-count">{count}</span>
              </button>;
            })}
          </div>
          <div className="versus-roster-tools"><RosterGeography geography={geography} /><RosterDisplay display={display} /></div>
        </div>
        {!filteredRoster.length && <p role="status">No se encontraron luchadores.</p>}
        <div className="versus-roster-rail fighter-grid" aria-label="Personajes">
          <button type="button" className="ob-tile ob-tile-random" aria-label="Personaje aleatorio" disabled={!filteredRoster.length} onClick={pickRandom}>
            <span className="ob-tile-art ob-tile-art-random"><Shuffle className="h-7 w-7" /></span>
            <span className="ob-tile-name">Aleatorio</span>
          </button>
          {geography.visibleCountries.flatMap(({ code, name, continent, fighters }) => [
            <div key={`country-${code}`} className="versus-country-divider"><small>{continent}</small><strong>{name}</strong></div>,
            ...fighters.map(d => {
            const pickers = room.players
              .map((p, i) => p?.fighterId === d.id ? { slot: i, color: p.color || '#94a3b8', ready: p.ready, me: i === slot } : null)
              .filter((x): x is { slot: number; color: string; ready: boolean; me: boolean } => Boolean(x));
            const mine = pickers.some(p => p.me);
            const ring = mine ? '#ffcc33' : pickers[0]?.color;
            return <button key={d.id} type="button" aria-pressed={mine} data-gamepad-initial={mine || undefined}
              className={`ob-tile ${mine ? 'mine' : ''} ${pickers.length ? 'taken' : ''}`}
              style={ring ? { ['--ring' as any]: ring } : undefined}
              onClick={() => pick(d.id)}>
              <span className="ob-tile-art">
                <FighterPreview president={d} selected={mine || pickers.length > 0} />
              </span>
              <span className="ob-tile-name"><FighterName fighter={d} /></span>
              {mine && <span className="ob-tile-lock"><Check className="h-3 w-3" /></span>}
              {pickers.length > 0 && <span className="ob-tile-badges">
                {pickers.map(p => <span key={p.slot} className="ob-badge" style={{ background: p.color }}>J{p.slot + 1}{p.ready ? '✓' : ''}</span>)}
              </span>}
            </button>;
            }),
          ])}
        </div>
        <div className="ob-roster-actions">
          <button type="button" disabled={!self?.fighterId}
            onClick={() => { sound.uiClick(); send({ type: 'ready', ready: !self?.ready }); }}
            className={`ob-ready ${self?.ready ? 'on' : ''}`}>
            {self?.ready ? '✓ LISTO (cambiar)' : 'ESTOY LISTO'}
          </button>
          <button type="button" className="ob-fight versus-confirm" onClick={() => setChoosingStage(true)}>{host ? 'Elegir escenario' : 'Ver escenario'}</button>
          <p className="ob-status" role="status">
            {allReady ? 'Todos listos. ¡A combatir!' : host ? 'Espera a que todos estén listos.' : 'Elige luchador y confirma.'}
          </p>
        </div>
      </aside>
    </div>
    {choosingStage && <section className="online-stage-picker victory-overlay" aria-label="Elegir escenario" role="dialog" aria-modal="true">
      <img key={stageArt} className="online-stage-backdrop" src={stageArt} fetchPriority="high" decoding="async" alt="" draggable={false} />
      <div className="versus-stage-controls">
        <div className="ob-stage-carousel" aria-label="Escenario">
          <button type="button" className="ob-stage-nav" disabled={!host}
            aria-label="Escenario anterior" onClick={() => setStage(room.stage - 1)}><ChevronLeft className="h-4 w-4" /></button>
          <div className="ob-stage-slide"
            onPointerDown={onDragStart} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}
            style={{ touchAction: host ? 'pan-y' : 'auto', cursor: host ? 'grab' : 'default' }}>
            <div className="ob-stage-slide-meta">
              <b>{stage.name}</b>
              <small>{stage.city} · {room.stage + 1}/{stageCount}</small>
            </div>
          </div>
          <button type="button" className="ob-stage-nav" disabled={!host}
            aria-label="Siguiente escenario" onClick={() => setStage(room.stage + 1)}><ChevronRight className="h-4 w-4" /></button>
          <div className="ob-stage-dots" aria-hidden>
            {STAGES_DATA.map((_, i) => <span key={i} className={`ob-stage-dot ${i === room.stage ? 'on' : ''}`} />)}
          </div>
        </div>

        <div className="online-stage-actions">
          <button type="button" className="console-btn" data-gamepad-back onClick={() => setChoosingStage(false)}>Volver a luchadores</button>
          {host && <button type="button" disabled={!allReady} className="ob-fight versus-confirm"
            onClick={() => { sound.uiConfirm(); send({ type: 'start' }); }}>¡Pelear!</button>}
        </div>
        {host && !allReady && <p role="status">Todos deben confirmar su luchador para empezar.</p>}
      </div>
    </section>}
  </section>
  {settingsOpen && <OnlineRoomSettingsModal room={room} slot={slot} send={send} onClose={() => setSettingsOpen(false)} />}
  </>;
}
