import { fighterCountry, historicalCountryReference } from '../data/fighterCountries';
import { fighterArtPath, fighterAsset } from '../engine/fighterSprites';
import { FighterName } from './FighterName';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bot, ChevronLeft, ChevronRight, Settings, Sliders, Swords, Users } from 'lucide-react';
import { FighterPreview } from './FighterPreview';
import { movesFor } from '../combat/roster.js';
import { ultimateText } from '../engine/presidentUltimates';
import { sound } from '../audio/soundEngine';
import { stageArtUrl } from '../engine/stageAtmosphere';
import { STAGES_DATA } from '../data/stages';
import { RosterDisplay, REGION_TABS, matchesFilter, matchesSearch, useRosterDisplay, type RegionFilter } from './CharacterSelect';
import type { GameConfig, PresidentData } from '../types/game';

const filterOrder: Partial<Record<RegionFilter, number>> = { all: 0, current: 1, former: 2 };
const versusFilters = REGION_TABS.filter(category => ['all', 'current', 'former', 'new', 'mythic'].includes(category.id)).sort((a, b) => (filterOrder[a.id] ?? 3) - (filterOrder[b.id] ?? 3));

interface Props {
  roster: PresidentData[];
  sel: [number, number];
  stageSel: number;
  vsAI: boolean;
  config: GameConfig;
  onChangeSel: (next: [number, number]) => void;
  onChangeStage: (idx: number) => void;
  onToggleVsAI: () => void;
  onStart: () => void;
  onBack: () => void;
  onOpenConfig: () => void;
  onOpenMatchConfig: () => void;
}

export function VersusCharacterSelect({ roster, sel, stageSel, vsAI, config, onChangeSel, onChangeStage, onToggleVsAI, onStart, onBack, onOpenConfig, onOpenMatchConfig }: Props) {
  const display = useRosterDisplay();
  const { query } = display;
  const [filter, setFilter] = useState<RegionFilter>('all');
  const [location, setLocation] = useState('');
  const [choosingStage, setChoosingStage] = useState(false);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const rosterRail = useRef<HTMLDivElement>(null);
  const arenaRail = useRef<HTMLDivElement>(null);
  const movedStep = useRef(false);
  useLayoutEffect(() => {
    if (movedStep.current) stepHeading.current?.focus();
  }, [choosingStage]);
  useLayoutEffect(() => {
    if (rosterRail.current) rosterRail.current.scrollLeft = 0;
  }, [roster, filter, query, location]);
  useLayoutEffect(() => {
    arenaRail.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [choosingStage, stageSel]);
  const changeStep = (next: boolean) => {
    sound.uiClick();
    movedStep.current = true;
    setChoosingStage(next);
  };
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const countriesByContinent = useMemo(() => {
    const grouped = new Map<string, Map<string, { name: string; fighters: PresidentData[] }>>();
    const list = roster.filter(fighter => matchesFilter(fighter, filter));
    if (filter === 'current' || filter === 'former') {
      list.sort((a, b) => (b.termStart ?? 0) - (a.termStart ?? 0));
    }
    for (const fighter of list) {
      const country = fighterCountry(fighter.id);
      const continent = country?.continent ?? 'Sin región';
      const code = country?.code ?? 'other';
      const countries = grouped.get(continent) ?? new Map<string, { name: string; fighters: PresidentData[] }>();
      const group = countries.get(code) ?? { name: country?.name ?? 'Otros', fighters: [] };
      group.fighters.push(fighter);
      countries.set(code, group);
      grouped.set(continent, countries);
    }
    return [...grouped].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([continent, countries]) => ({
      continent, countries: [...countries].sort(([, a], [, b]) => a.name.localeCompare(b.name, 'es')),
    }));
  }, [roster, filter]);
  const visibleCountries = countriesByContinent.flatMap(({ continent, countries }) =>
    countries.flatMap(([code, group]) => {
      if (location && location !== code && location !== continent) return [];
      const fighters = group.fighters.filter(fighter => matchesSearch(fighter, query));
      return fighters.length ? [{ code, continent, name: group.name, fighters }] : [];
    }));
  const p1 = roster[sel[0]] || roster[0];
  const p2 = roster[sel[1]] || roster[0];
  const info = activeSlot === 0 ? p1 : p2;
  const moves = useMemo(() => movesFor(info), [info]);
  const ultimate = useMemo(() => ultimateText(info), [info]);
  const stage = STAGES_DATA[stageSel] || STAGES_DATA[0];
  const stageArt = stageArtUrl(stage.id, config.video.stageTime === 'night' ? 'night' : 'day');
  useEffect(() => {
    // Have the selected arena's preview ready when the player advances.
    const timer = window.setTimeout(() => {
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = stageArt;
    }, 250);
    return () => window.clearTimeout(timer);
  }, [stageArt]);
  const stageCount = STAGES_DATA.length;
  const setStage = (idx: number) => { sound.uiClick(); onChangeStage(((idx % stageCount) + stageCount) % stageCount); };
  const statBars = useMemo(() => ([
    { name: 'Velocidad', val: (info.stats.speed / 6.5) * 100, color: '#38bdf8' },
    { name: 'Peso', val: (info.stats.weight / 1.6) * 100, color: '#f97316' },
    { name: 'Salto', val: (info.stats.jumpForce / 14.5) * 100, color: '#4ade80' },
    { name: 'Potencia', val: (info.stats.power / 1.3) * 100, color: '#f43f5e' },
  ]), [info]);
  const moveRows = useMemo(() => moves
    ? [['Ligero', moves.neutralAttack().name], ['Especial', moves.specialNeutral().name], ['↑ Esp.', moves.specialUp().name], ['↓ Esp.', moves.specialDown().name]] as const
    : [['Signature', info.sigName]] as const, [moves, info]);

  const pick = (idx: number) => {
    sound.uiClick();
    if (activeSlot === 0) onChangeSel([idx, sel[1]]);
    else onChangeSel([sel[0], idx]);
  };

  return (
    <section className="ob-lobby versus-select" aria-label="Combate local" style={{ position: 'absolute', zIndex: 20 }}>
      {choosingStage && <img key={stageArt} src={stageArt} fetchPriority="high" decoding="async" className="versus-stage-backdrop" alt="" draggable={false} />}
      <header className="ob-topbar">
        <div className="ob-brand">
          <Swords className="h-5 w-5 text-[#ffcc33]" aria-hidden />
          <div className="ob-brand-text">
            <h2 ref={stepHeading} tabIndex={-1}>{choosingStage ? 'Elige el escenario' : 'Elige tus luchadores'}</h2>
            <p>{vsAI ? 'Jugador vs IA' : 'Jugador vs Jugador'} · {choosingStage ? '2 de 2' : '1 de 2'}</p>
          </div>
        </div>
        <div className="ob-top-actions">
          <button type="button" onClick={() => { sound.uiClick(); onOpenConfig(); }}><Settings className="h-4 w-4" />Ajustes</button>
          <button type="button" className="ob-invite-btn" onClick={() => { sound.uiClick(); onOpenMatchConfig(); }}><Sliders className="h-4 w-4" />Reglas de partida</button>
          <button type="button" data-gamepad-back onClick={() => { if (choosingStage) changeStep(false); else { sound.uiClick(); onBack(); } }}><ArrowLeft className="h-4 w-4" />{choosingStage ? 'Luchadores' : 'Volver'}</button>
        </div>
      </header>

      {choosingStage ? (
        <section className="versus-stage" aria-label="Escenario">
          <div className="versus-stage-controls">
            <div className="versus-stage-choice">
              <button type="button" className="ob-stage-nav" aria-label="Escenario anterior" onClick={() => setStage(stageSel - 1)}><ChevronLeft aria-hidden /></button>
              <div aria-live="polite">
                <h3>{stage.name}</h3>
                <p>{stage.city} · {stageSel + 1}/{stageCount}</p>
              </div>
              <button type="button" className="ob-stage-nav" aria-label="Siguiente escenario" onClick={() => setStage(stageSel + 1)}><ChevronRight aria-hidden /></button>
            </div>
            <div className="versus-stage-list" ref={arenaRail} aria-label="Elegir una arena">
              {STAGES_DATA.map((arena, idx) => <button key={arena.id} type="button" aria-pressed={idx === stageSel}
                onClick={() => setStage(idx)}>{arena.name}</button>)}
            </div>
            <button type="button" className="ob-fight versus-confirm" onClick={() => { sound.uiConfirm(); onStart(); }}>
              <Swords className="h-4 w-4" aria-hidden />¡Pelear!
            </button>
          </div>
        </section>
      ) : (
      <div className="versus-character-step">
        <section className="versus-lineup" aria-label="Luchadores elegidos">
          <div className="versus-models">
            <VersusModel fighter={p1} label="Jugador 1" selected={activeSlot === 0} onSelect={() => setActiveSlot(0)} />
            <VersusModel fighter={p2} label={vsAI ? 'IA' : 'Jugador 2'} selected={activeSlot === 1} facingLeft onSelect={() => setActiveSlot(1)} />
          </div>
          <details className="versus-profile">
            <summary>Ficha de {info.name}</summary>
            <div className="ob-char-info">
              <div className="ob-hero-tags" style={{ flexWrap: 'wrap' }}>
                <span className="ob-tag">{activeSlot === 0 ? 'Jugador 1' : (vsAI ? 'IA' : 'Jugador 2')}</span>
                <span className="ob-tag">{info.role}</span>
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
          </details>
        </section>

        <aside className="versus-roster" aria-label="Selección">
          <div className="ob-roster-head">
            <div className="versus-filters ob-filters" aria-label="Categorías">
              {versusFilters.map(rt => {
                const count = roster.filter(f => matchesFilter(f, rt.id)).length;
                return <button key={rt.id} type="button" aria-pressed={filter === rt.id} onClick={() => { sound.uiClick(); setFilter(rt.id); setLocation(''); }}>{rt.label} <span className="ob-filter-count">{count}</span></button>;
              })}
            </div>
            <div className="versus-roster-tools">
              <select aria-label="Filtrar por continente o país" value={location}
                onChange={event => { sound.uiClick(); setLocation(event.target.value); }}>
                <option value="">Continente o país</option>
                {countriesByContinent.map(({ continent, countries }) => <optgroup key={continent} label={continent}>
                  <option value={continent}>Todo · {continent}</option>
                  {countries.map(([code, group]) => <option key={code} value={code}>{group.name}</option>)}
                </optgroup>)}
              </select>
              <RosterDisplay display={display} />
            </div>
          </div>
          <div className="versus-roster-rail" ref={rosterRail} aria-label="Personajes"
            onWheel={event => {
              if (!event.ctrlKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
                event.currentTarget.scrollLeft += event.deltaY;
              }
            }}>
            {!visibleCountries.length && <p role="status">No se encontraron luchadores.</p>}
            {visibleCountries.flatMap(({ code, continent, name, fighters }) => [
              <div key={`country-${code}`} className="versus-country-divider">
                <small>{continent}</small>
                <strong>{name}</strong>
              </div>,
              ...fighters.map(d => {
                const realIdx = roster.indexOf(d);
                const isP1 = realIdx === sel[0];
                const isP2 = realIdx === sel[1];
                const mine = activeSlot === 0 ? isP1 : isP2;
                const ring = isP1 && isP2 ? '#a855f7' : isP1 ? '#ffcc33' : isP2 ? '#38bdf8' : undefined;
                return (
                  <button key={d.id} type="button" aria-pressed={mine} className={`ob-tile ${mine ? 'mine' : ''} ${(isP1 || isP2) && !mine ? 'taken' : ''}`}
                    style={ring ? { ['--ring' as any]: ring } : undefined}
                    onClick={() => pick(realIdx)}>
                    <span className="ob-tile-art"><FighterPreview president={d} selected={isP1 || isP2} /></span>
                    <span className="ob-tile-name"><FighterName fighter={d} /></span>
                    {(isP1 || isP2) && <span className="ob-tile-badges">
                      {isP1 && <span className="ob-badge" style={{ background: '#ffcc33' }}>J1</span>}
                      {isP2 && <span className="ob-badge" style={{ background: '#38bdf8' }}>{vsAI ? 'IA' : 'J2'}</span>}
                    </span>}
                  </button>
                );
              })])}
          </div>
          <div className="ob-roster-actions">
            <div className="flex gap-2">
              <button type="button" className={`flex-1 rounded-lg border py-2 text-xs font-bold flex items-center justify-center gap-1.5 ${!vsAI ? 'border-[#ffcc33] bg-[#212026] text-[#ffcc33]' : 'border-[#2f3b57] bg-[#161e31] text-[#cbd5e1]'}`} onClick={() => { if (vsAI) { sound.uiClick(); onToggleVsAI(); } }}>
                <Users className="h-3.5 w-3.5" />2 Jugadores
              </button>
              <button type="button" className={`flex-1 rounded-lg border py-2 text-xs font-bold flex items-center justify-center gap-1.5 ${vsAI ? 'border-[#38bdf8] bg-[#13243b] text-[#38bdf8]' : 'border-[#2f3b57] bg-[#161e31] text-[#cbd5e1]'}`} onClick={() => { if (!vsAI) { sound.uiClick(); onToggleVsAI(); } }}>
                <Bot className="h-3.5 w-3.5" />VS IA
              </button>
            </div>

            <button type="button" className="ob-fight versus-confirm" onClick={() => changeStep(true)}>
              Elegir escenario <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </aside>
      </div>
      )}
    </section>
  );
}

function VersusModel({ fighter, label, selected, facingLeft, onSelect }: {
  fighter: PresidentData; label: string; selected: boolean; facingLeft?: boolean; onSelect: () => void;
}) {
  const path = fighterArtPath(fighter);
  const country = fighterCountry(fighter.id);
  return <button type="button" className="versus-model" aria-pressed={selected} data-gamepad-initial={selected || undefined}
    onClick={() => { sound.uiClick(); onSelect(); }}>
    {country && <span className="versus-model-flag" title={historicalCountryReference.has(fighter.id) ? `Referencia geográfica actual: ${country.name}` : country.name}>
      <img src={country.asset} alt="" draggable={false} />
    </span>}
    <span className="versus-model-art">
      {path ? <VersusModelImage key={path} path={path} facingLeft={facingLeft} /> : <FighterPreview president={fighter} selected large />}
    </span>
    <span className="versus-model-info">
      <small>{label}</small>
      <strong><FighterName fighter={fighter} /></strong>
      <span>{fighter.title} · {fighter.era}</span>
    </span>
  </button>;
}

function VersusModelImage({ path, facingLeft }: { path: string; facingLeft?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  return <>
    <img src={fighterAsset(path, 'selection.webp')} alt="" draggable={false} decoding="async"
      fetchPriority="high" onLoad={() => setLoaded(true)}
      className={facingLeft ? 'versus-model-mirror' : undefined}
      style={{ visibility: loaded ? undefined : 'hidden' }} />
    {!loaded && <img src={fighterAsset(path, 'thumb.webp')} alt="" draggable={false}
      className={facingLeft ? 'versus-model-mirror' : undefined}
      style={{ position: 'absolute', inset: 0 }} />}
  </>;
}
