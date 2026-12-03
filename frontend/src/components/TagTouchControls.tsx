import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createTagPress, TAG_TOUCH_ACTIONS, TAG_TOUCH_HOLD_MS, type TagTouchAction } from '../input/tagTouchGestures';

export function TagTouchControls({ onAction }: { onAction: (action: TagTouchAction) => void }) {
  return <div className="tag-duel-assists" role="group" aria-label="Asistencias y relevos">
    <div className="tag-duel-assist-hint" id="tag-touch-hint">Toca: asistencia · Mantén: relevo</div>
    <TagTouchButton slot={0} onAction={onAction} />
    <TagTouchButton slot={1} onAction={onAction} />
  </div>;
}

function TagTouchButton({ slot, onAction }: { slot: 0 | 1; onAction: (action: TagTouchAction) => void }) {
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

  return <button type="button" className="console-btn tag-duel-assist"
    aria-label={`A${slot + 1}: asistencia o relevo`} aria-describedby="tag-touch-hint"
    data-gesture={phase} style={{ '--tag-hold-duration': `${TAG_TOUCH_HOLD_MS}ms` } as CSSProperties}
    onContextMenu={event => event.preventDefault()}
    onPointerDown={event => {
      if (event.button !== 0 || !press.start(event.pointerId, performance.now())) return;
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
    onClick={event => { if (event.detail === 0) dispatch.current(TAG_TOUCH_ACTIONS[slot].assist); }}>
    <span>A{slot + 1}</span>
    <small>{phase === 'swap' ? 'Relevo' : phase === 'holding' ? 'Mantén…' : 'Asistir'}</small>
    <span className="tag-duel-hold-meter" aria-hidden="true" />
  </button>;
}
