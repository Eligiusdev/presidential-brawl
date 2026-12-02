import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Crown, Crosshair, RotateCcw, Swords, Zap } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { sound } from '../audio/soundEngine';
import type { PlayerAction, TouchPlacement } from '../types/game';
import { dpadPlacementStyle } from '../input/touchDpadLayout';

const actions = [
  { action: 'light', label: 'Golpe normal', Icon: Swords },
  { action: 'medium', label: 'Ataque medio', Icon: Swords },
  { action: 'special', label: 'Pulso / Atrás: reflejo', Icon: Zap },
  { action: 'heavy', label: 'Golpe cargado', Icon: Crosshair },
  { action: 'dash', label: 'Esquivar', Icon: Zap },
  { action: 'ult', label: 'Supremo', Icon: Crown },
  { action: 'reload', label: 'Recargar', Icon: RotateCcw },
] as const;
export const directionButtons = [
  ['left', 'Izquierda', ChevronLeft], ['right', 'Derecha', ChevronRight],
  ['jump', 'Saltar', ChevronUp], ['down', 'Abajo', ChevronDown],
] as const;
const stickActions = ['left', 'right', 'down', 'jump'] as const;
const radius = 42;

export function touchDirectionButtons(held: readonly PlayerAction[]) {
  let horizontal: 'left' | 'right' | undefined;
  for (const action of held) {
    if (action === 'left' || action === 'right') horizontal = action;
  }
  return { horizontal, jump: held.includes('jump'), down: held.includes('down') };
}

type TouchLayout = Partial<Record<'light' | 'heavy' | 'dash' | 'ult' | 'reload', { x: number; y: number; scale?: number }>>;
type TouchJoystick = { x: number; y: number; scale?: number };

export function touchStickActions(dx: number, dy: number, active: ReadonlySet<PlayerAction>) {
  const size = Math.max(radius, Math.hypot(dx, dy));
  const horizontal = dx / size;
  const vertical = dy / size;
  return {
    left: horizontal < (active.has('left') ? -0.13 : -0.21),
    right: horizontal > (active.has('right') ? 0.13 : 0.21),
    down: vertical > (active.has('down') ? 0.25 : 0.36),
    jump: vertical < (active.has('jump') ? -0.22 : -0.38),
  };
}

export function TouchControls({ onAction, ultReady = false, hasGun = true, inline = false, scale = 1, layout, joystick, dpad, movement = 'buttons', techniques = false }: {
  onAction: (action: PlayerAction, active: boolean) => void;
  ultReady?: boolean;
  hasGun?: boolean;
  inline?: boolean;
  techniques?: boolean;
  scale?: number;
  layout?: TouchLayout;
  joystick?: TouchJoystick;
  dpad?: TouchPlacement;
  movement?: 'buttons' | 'joystick';
}) {
  const callback = useRef(onAction);
  callback.current = onAction;
  const active = useRef(new Set<PlayerAction>());
  const stick = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const buttons = useRef(new Map<number, PlayerAction>());
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [pressed, setPressed] = useState<PlayerAction[]>([]);

  const setAction = (action: PlayerAction, next: boolean) => {
    if (active.current.has(action) === next) return;
    if (next) active.current.add(action);
    else active.current.delete(action);
    callback.current(action, next);
    setPressed([...active.current]);
  };

  useEffect(() => {
    const release = () => {
      for (const action of active.current) callback.current(action, false);
      active.current.clear();
      buttons.current.clear();
      stick.current = null;
      setOrigin(null);
      setOffset({ x: 0, y: 0 });
      setPressed([]);
    };
    const visibility = () => { if (document.hidden) release(); };
    const orientation = window.screen.orientation;
    orientation?.addEventListener('change', release);
    window.addEventListener('orientationchange', release);
    window.addEventListener('pointerup', releasePointer, true);
    window.addEventListener('pointercancel', releasePointer, true);
    window.addEventListener('blur', release);
    window.addEventListener('pagehide', release);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      orientation?.removeEventListener('change', release);
      window.removeEventListener('orientationchange', release);
      window.removeEventListener('pointerup', releasePointer, true);
      window.removeEventListener('pointercancel', releasePointer, true);
      window.removeEventListener('blur', release);
      window.removeEventListener('pagehide', release);
      document.removeEventListener('visibilitychange', visibility);
      release();
    };
  }, [movement]);

  useEffect(() => {
    if (hasGun || !active.current.has('reload')) return;
    for (const [pointer, action] of buttons.current) {
      if (action === 'reload') buttons.current.delete(pointer);
    }
    setAction('reload', false);
  }, [hasGun]);

  const syncButtons = () => {
    const { horizontal, jump, down } = touchDirectionButtons([...buttons.current.values()]);
    for (const action of ['left', 'right'] as const) {
      if (action !== horizontal) setAction(action, false);
    }
    if (horizontal) setAction(horizontal, true);
    setAction('jump', jump);
    setAction('down', down);
  };

  const pressButton = (event: PointerEvent<HTMLButtonElement>, action: PlayerAction) => {
    if (event.button !== 0) return;
    event.preventDefault();
    sound.init();
    event.currentTarget.setPointerCapture(event.pointerId);
    buttons.current.set(event.pointerId, action);
    if (movement === 'buttons' && stickActions.some(direction => direction === action)) syncButtons();
    else setAction(action, true);
  };

  const startStick = (e: PointerEvent<HTMLDivElement>) => {
    if (stick.current || e.button !== 0) return;
    e.preventDefault();
    sound.init();
    e.currentTarget.setPointerCapture(e.pointerId);
    const bounds = e.currentTarget.getBoundingClientRect();
    stick.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY };
    setOrigin({
      x: Math.max(30, Math.min(bounds.width - 30, e.clientX - bounds.left)),
      y: Math.max(30, Math.min(bounds.height - 30, e.clientY - bounds.top)),
    });
  };
  const moveStick = (e: PointerEvent<HTMLDivElement>) => {
    const start = stick.current;
    if (!start || start.pointer !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const size = Math.max(radius, Math.hypot(dx, dy));
    setOffset({ x: dx * radius / size, y: dy * radius / size });
    const next = touchStickActions(dx, dy, active.current);
    // Release before switching direction so the online client never sends both.
    if (!next.left) setAction('left', false);
    if (!next.right) setAction('right', false);
    if (next.left) setAction('left', true);
    if (next.right) setAction('right', true);
    setAction('down', next.down);
    setAction('jump', next.jump);
  };
  const releaseButton = (pointer: number) => {
    const action = buttons.current.get(pointer);
    if (!action) return;
    buttons.current.delete(pointer);
    if (movement === 'buttons' && stickActions.some(direction => direction === action)) syncButtons();
    else if (![...buttons.current.values()].includes(action)) setAction(action, false);
  };

  const releasePointer = ({ pointerId }: { pointerId: number }) => {
    if (stick.current?.pointer === pointerId) {
      stick.current = null;
      setOrigin(null);
      setOffset({ x: 0, y: 0 });
      for (const action of stickActions) setAction(action, false);
    }
    releaseButton(pointerId);
  };

  const joyStyle = joystick ? {
    left: `${joystick.x}%`, top: `${100 - joystick.y}%`, right: 'auto', bottom: 'auto',
    transform: 'translate(-50%,-50%)',
    width: `calc(min(41%, 190px) * ${joystick.scale ?? 1})`,
    height: `calc(clamp(102px, 25dvh, 166px) * ${joystick.scale ?? 1})`,
  } : undefined;

  return <div className={`touch-deck touch-deck-${movement} ${inline ? 'touch-deck-inline' : ''} ${techniques ? 'touch-deck-techniques' : ''}`} aria-label="Controles táctiles" style={{ ['--touch-scale' as any]: scale }}>
    {movement === 'buttons' ? <div className={`touch-dpad ${dpad ? 'touch-dpad-custom' : ''}`} style={dpadPlacementStyle(dpad)} role="group" aria-label="Movimiento">
      {directionButtons.map(([action, label, Icon]) => (
        <button key={action} type="button" className={`touch-direction direction-${action}`}
          aria-label={label} aria-pressed={pressed.includes(action)}
          onContextMenu={e => e.preventDefault()} onPointerDown={e => pressButton(e, action)}
          onLostPointerCapture={releasePointer}>
          <Icon size={24} aria-hidden="true" />
        </button>
      ))}
    </div> : <div className="touch-stick-zone" aria-label="Control de movimiento" style={joyStyle} onPointerDown={startStick}
      onPointerMove={moveStick} onPointerUp={releasePointer} onPointerCancel={releasePointer} onLostPointerCapture={releasePointer}>
      <div className={`touch-stick ${origin ? 'touch-stick-active' : ''}`}
        style={origin ? { left: origin.x, top: origin.y } : undefined}>
        <div className="touch-knob" style={{ transform: `translate(${offset.x * 0.65}px, ${offset.y * 0.65}px)` }} />
      </div>
    </div>}
    <div className="touch-action-grid">
      {actions.filter(({ action }) => (action !== 'reload' || hasGun) &&
        (techniques || (action !== 'medium' && action !== 'special'))).map(({ action, label, Icon }) => {
        const pos = movement === 'joystick' && !techniques && action !== 'medium' && action !== 'special' ? layout?.[action] : undefined;
        const baseScale = action === 'reload' ? 0.88 : 1;
        const btnScale = baseScale * (pos?.scale ?? 1);
        const sizeStyle = { width: `calc(var(--touch-size) * ${btnScale})`, height: `calc(var(--touch-size) * ${btnScale})` };
        const posStyle = pos ? { left: `${pos.x}%`, top: `${100 - pos.y}%`, right: 'auto', bottom: 'auto', transform: 'translate(-50%,-50%)' } : undefined;
        return <button key={action} type="button" className={`touch-action touch-${action}`} data-ready={action === 'ult' && ultReady}
          aria-pressed={pressed.includes(action)} aria-label={label} title={label}
          style={{ ...sizeStyle, ...posStyle }}
          onContextMenu={e => e.preventDefault()}
          onPointerDown={e => pressButton(e, action)}
          onPointerUp={e => releaseButton(e.pointerId)} onPointerCancel={e => releaseButton(e.pointerId)}
          onLostPointerCapture={e => releaseButton(e.pointerId)}>
          {techniques && action === "light" ? "L" : techniques && action === "medium" ? "M" : techniques && action === "heavy" ? "H" : techniques && action === "special" ? "S" : <Icon size={22} strokeWidth={2.4} aria-hidden="true" />}
        </button>;
      })}
    </div>
  </div>;
}
