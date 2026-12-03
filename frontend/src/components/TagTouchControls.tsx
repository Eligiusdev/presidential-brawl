import { PRESIDENTS_DATA } from '../data/presidents';
import type { TagReserve } from '../render/tagReserves';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createTagPress, TAG_TOUCH_ACTIONS, TAG_TOUCH_HOLD_MS, type TagTouchAction } from '../input/tagTouchGestures';

export function TagTouchControls({ onAction, reserves }: { onAction: (action: TagTouchAction) => void; reserves: TagReserve[] }) {
  return <div className="tag-duel-assists" role="group" aria-label="Asistencias y relevos">
    <div className="tag-duel-assist-hint" id="tag-touch-hint">Toca: asistencia · Mantén: relevo</div>
    {([0, 1] as const).map(slot => <TagTouchButton key={slot} slot={slot} reserve={reserves[slot]} onAction={onAction} />)}
  </div>;
}

function TagTouchButton({ slot, onAction, reserve }: { slot: 0 | 1; onAction: (action: TagTouchAction) => void; reserve?: TagReserve }) {
  const fighter = reserve && PRESIDENTS_DATA.find(item => item.id === reserve.id);
  const [phase, setPhase] = useState<'idle' | 'holding' | 'swap'>('idle');
  const dispatch = useRef(onAction);
  dispatch.current = onAction;
  const [press] = useState(() => createTagPress(kind => dispatch.current(TAG_TOUCH_ACTIONS[slot][kind])));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = (pointer?: number) => {
    if (!press.cancel(pointer)) return;
    clearTimeout(timer.current);
    setPhase('idle');
  };

  useEffect(() => {
    const stop = () => cancel();
    const onVisibility = () => { if (document.hidden) stop(); };
    const orientation = window.screen.orientation;
    orientation?.addEventListener('change', stop);
    window.addEventListener('orientationchange', stop);
    window.addEventListener('blur', stop);
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer.current);
      press.cancel();
      orientation?.removeEventListener('change', stop);
      window.removeEventListener('orientationchange', stop);
      window.removeEventListener('blur', stop);
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [press]);

  useEffect(() => { if (reserve?.ko) cancel(); }, [reserve?.ko]);

  return <button type="button" className="console-btn tag-duel-assist"
    aria-label={`A${slot + 1}: asistencia o relevo${fighter ? ` de ${fighter.name}` : ''}`} aria-disabled={reserve?.ko || undefined} aria-describedby="tag-touch-hint"
    data-gesture={phase} style={{ '--tag-hold-duration': `${TAG_TOUCH_HOLD_MS}ms` } as CSSProperties}
    onContextMenu={event => event.preventDefault()}
    onPointerDown={event => {
      if (reserve?.ko || event.button !== 0 || !press.start(event.pointerId, performance.now())) return;
      event.preventDefault();
      const pointer = event.pointerId;
      event.currentTarget.setPointerCapture(pointer);
      setPhase('holding');
      timer.current = setTimeout(() => { if (press.hold(pointer)) setPhase('swap'); }, TAG_TOUCH_HOLD_MS);
    }}
    onPointerUp={event => {
      if (!press.release(event.pointerId, performance.now())) return;
      clearTimeout(timer.current);
      setPhase('idle');
    }}
    onPointerCancel={event => cancel(event.pointerId)}
    onLostPointerCapture={event => cancel(event.pointerId)}
    onClick={event => {
      // Pointer actions are dispatched above. Keep a virtual/keyboard click
      // accessible without sending a second command after the fighter swaps.
      const pointer = (event.nativeEvent as PointerEvent).pointerType;
      if (!pointer && event.detail === 0 && !reserve?.ko) dispatch.current(TAG_TOUCH_ACTIONS[slot].assist);
    }}>
    <span>A{slot + 1}</span>
    <small>{phase === 'swap' ? 'Relevo' : phase === 'holding' ? 'Mantén…' : reserve?.ko ? 'KO' : reserve?.cooldown ? `Asist. ${reserve.cooldown} s` : 'Lista'}</small>
    <span className="tag-duel-hold-meter" aria-hidden="true" />
  </button>;
}
