import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { GameConfig, TouchEditTarget, TouchPlacement } from '../types/game';
import { DEFAULT_CONFIG } from '../config/defaultConfig';
import { DPAD_MAX_SCALE, DPAD_MIN_SCALE, touchPositionAt } from '../input/touchDpadLayout';
import { directionButtons, TouchControls, touchAttackButtons } from './TouchControls';

type TouchSettings = Pick<GameConfig['controls'], 'touchButtons' | 'touchDpad' | 'touchJoystick' | 'touchLayout' | 'touchMovement' | 'touchScale'>;
const idle = () => {};
const fallbackPad: TouchPlacement = { x: 15, y: 25, scale: 1 };
const fallbackStick: TouchPlacement = { x: 18, y: 22, scale: 1 };
const labelFor = (key: TouchEditTarget) => key === 'dpad' ? 'Cruceta completa' : key === 'joystick' ? 'Joystick' :
  directionButtons.find(row => row[0] === key)?.[1] ?? touchAttackButtons.find(item => item.action === key)?.label ?? key;
const isGroup = (key: TouchEditTarget) => key === 'dpad' || key === 'joystick';

export function TouchLayoutEditor({ value, onApply, onClose, title = 'Editar controles táctiles' }: {
  value: TouchSettings;
  onApply: (settings: TouchSettings) => void;
  onClose: () => void;
  title?: string;
}) {
  const [draft, setDraft] = useState<TouchSettings>(() => ({
    touchButtons: value.touchButtons, touchDpad: value.touchDpad, touchJoystick: value.touchJoystick,
    touchLayout: value.touchLayout, touchMovement: value.touchMovement, touchScale: value.touchScale,
  }));
  const [selected, setSelected] = useState<TouchEditTarget>(value.touchMovement === 'joystick' ? 'joystick' : 'dpad');
  const [techniques, setTechniques] = useState(false);
  const [measured, setMeasured] = useState<TouchPlacement>(fallbackPad);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ target: TouchEditTarget; pointer: number; dx: number; dy: number } | null>(null);
  const movement = draft.touchMovement ?? 'buttons';
  const usingPad = movement === 'buttons';
  const position = selected === 'dpad' ? draft.touchDpad : selected === 'joystick' ? draft.touchJoystick : draft.touchButtons?.[selected];

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);

  const bounds = () => area.current?.querySelector('.touch-deck')?.getBoundingClientRect();
  useEffect(() => {
    const measure = () => {
      const areaRect = bounds();
      const rect = area.current?.querySelector(`[data-touch-control="${selected}"]`)?.getBoundingClientRect();
      if (areaRect && rect) setMeasured(touchPositionAt(rect.left + rect.width / 2, rect.top + rect.height / 2, areaRect));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (area.current) observer.observe(area.current);
    return () => observer.disconnect();
  }, [selected, movement, techniques, draft.touchScale, draft.touchDpad, draft.touchButtons, draft.touchJoystick]);

  const write = (target: TouchEditTarget, changes: Partial<TouchPlacement>, base: TouchPlacement = measured) => {
    setDraft(current => {
      if (target === 'dpad') return { ...current, touchDpad: { ...(current.touchDpad ?? base), ...changes } };
      if (target === 'joystick') return { ...current, touchJoystick: { ...(current.touchJoystick ?? base), ...changes } };
      return { ...current, touchButtons: { ...current.touchButtons, [target]: { ...(current.touchButtons?.[target] ?? base), ...changes } } };
    });
  };
  const grab = (event: PointerEvent<HTMLElement>, target: TouchEditTarget) => {
    if (event.button !== 0 || drag.current || !area.current) return;
    event.preventDefault();
    const node = target === 'dpad' ? event.currentTarget.closest('.touch-dpad') ?? event.currentTarget : event.currentTarget;
    const rect = node.getBoundingClientRect();
    // The preview owns capture: the dragged control can move out of its grid without losing the gesture.
    area.current.setPointerCapture(event.pointerId);
    drag.current = { target, pointer: event.pointerId, dx: event.clientX - rect.left - rect.width / 2, dy: event.clientY - rect.top - rect.height / 2 };
    setSelected(target);
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const state = drag.current, rect = bounds();
    if (!state || !rect || state.pointer !== event.pointerId) return;
    const pos = touchPositionAt(event.clientX - state.dx, event.clientY - state.dy, rect);
    write(state.target, pos, pos);
  };
  const end = (event: PointerEvent<HTMLElement>) => {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  };
  const resetOne = () => setDraft(current => {
    if (selected === 'dpad') return { ...current, touchDpad: undefined };
    if (selected === 'joystick') return { ...current, touchJoystick: DEFAULT_CONFIG.controls.touchJoystick };
    const touchButtons = { ...current.touchButtons };
    delete touchButtons[selected];
    return { ...current, touchButtons };
  });
  const reset = () => {
    const { touchLayout, touchJoystick, touchScale } = DEFAULT_CONFIG.controls;
    setDraft(current => ({ ...current, touchLayout, touchJoystick, touchScale, touchDpad: undefined, touchButtons: undefined }));
  };
  const scale = position?.scale ?? 1;
  const p = position ?? measured ?? (usingPad ? fallbackPad : fallbackStick);
  const selectables: TouchEditTarget[] = [
    ...(usingPad ? ['dpad' as const, ...directionButtons.map(row => row[0])] : ['joystick' as const]),
    ...touchAttackButtons.filter(item => techniques || (item.action !== 'medium' && item.action !== 'special')).map(item => item.action),
  ];

  return <dialog ref={dialogRef} className="touch-editor" aria-label={title}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}>
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700">
      <div>
        <h2 className="font-bold text-[#ffcc33]">{title}</h2>
        <p className="text-xs text-slate-300">Arrastra cada flecha o ataque. Usa ✥ para mover la cruceta completa.</p>
      </div>
      <div className="flex gap-2">
        <button type="button" className="console-btn" onClick={reset}>Restablecer todo</button>
        <button type="button" className="console-btn" onClick={onClose}>Cancelar</button>
        <button type="button" className="console-btn console-btn-primary" onClick={() => onApply(draft)}>Guardar</button>
      </div>
    </header>
    <div className="touch-editor-body flex-1 min-h-0">
      <div className="relative min-h-0 p-2">
        <div ref={area} className="touch-editor-preview relative h-full w-full overflow-hidden rounded-xl border border-slate-600 bg-[#101a30]"
          onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} style={{ touchAction: 'none' }}>
          <div className="pointer-events-none absolute left-2 top-2 text-xs text-slate-300">Vista previa · {labelFor(selected)}</div>
          <TouchControls onAction={idle} movement={movement} scale={draft.touchScale} dpad={draft.touchDpad}
            layout={draft.touchLayout} joystick={draft.touchJoystick} techniques={techniques} placements={draft.touchButtons}
            edit={{ selected, grab, select: setSelected }} />
        </div>
      </div>
      <aside className="space-y-3 overflow-y-auto border-slate-700 p-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de movimiento">
          {(['buttons', 'joystick'] as const).map(mode =>
            <button key={mode} type="button" className="console-btn" aria-pressed={movement === mode} onClick={() => {
              setDraft(current => ({ ...current, touchMovement: mode }));
              setSelected(mode === 'buttons' ? 'dpad' : 'joystick');
            }}>{mode === 'buttons' ? 'Cruceta' : 'Joystick'}</button>)}
          <button type="button" className="console-btn" aria-pressed={techniques} onClick={() => {
            if (techniques && (selected === 'medium' || selected === 'special')) setSelected('light');
            setTechniques(!techniques);
          }}>Vista L · M · H · S</button>
        </div>
        <label className="grid gap-1 text-sm">Control a editar
          <select value={selected} onChange={event => setSelected(event.currentTarget.value as TouchEditTarget)} className="rounded bg-slate-800 p-2">
            {selectables.map(key => <option key={key} value={key}>{labelFor(key)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Posición horizontal de {labelFor(selected)}
          <input type="range" className="w-full" min={0} max={100} value={p.x} onChange={e => write(selected, { x: e.currentTarget.valueAsNumber })} />
        </label>
        <label className="grid gap-1 text-sm">Altura de {labelFor(selected)}
          <input type="range" className="w-full" min={0} max={100} value={p.y} onChange={e => write(selected, { y: e.currentTarget.valueAsNumber })} />
        </label>
        <label className="grid gap-1 text-sm">Tamaño de {labelFor(selected)}
          <input type="range" className="w-full" min={selected === 'dpad' ? DPAD_MIN_SCALE : isGroup(selected) ? .5 : .7}
            max={selected === 'dpad' ? DPAD_MAX_SCALE : isGroup(selected) ? 4 : 1.65} step={.05}
            value={scale} onChange={e => write(selected, { scale: e.currentTarget.valueAsNumber })} />
        </label>
        <label className="grid gap-1 text-sm">Tamaño global táctil
          <input type="range" className="w-full" min={.5} max={4} step={.05} value={draft.touchScale}
            onChange={e => { const touchScale = e.currentTarget.valueAsNumber; setDraft(current => ({ ...current, touchScale })); }} />
        </label>
        <button type="button" className="console-btn" onClick={resetOne}>Restablecer este control</button>
      </aside>
    </div>
  </dialog>;
}
