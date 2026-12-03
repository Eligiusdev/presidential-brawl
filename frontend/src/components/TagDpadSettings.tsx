import type { CSSProperties } from 'react';
import type { TouchPlacement } from '../types/game';
import { DEFAULT_DPAD_PREVIEW, dpadPlacementStyle, DPAD_MAX_SCALE, DPAD_MIN_SCALE } from '../input/touchDpadLayout';
import { directionButtons } from './TouchControls';

export function TagDpadSettings({ value, scale, usingDpad, onChange }: {
  value?: TouchPlacement;
  scale: number;
  usingDpad: boolean;
  onChange: (value: TouchPlacement | undefined) => void;
}) {
  const pad = { ...DEFAULT_DPAD_PREVIEW, ...value };
  return <fieldset className="tag-duel-dpad-settings my-3 grid gap-2">
    <legend className="font-semibold">Ajustar cruceta</legend>
    <p className="text-sm">Se guarda para las próximas partidas, en vertical y horizontal.</p>
    <div className="touch-editor-preview tag-duel-dpad-preview" aria-hidden="true"
      style={{ '--touch-scale': scale } as CSSProperties}>
      <div className="touch-dpad touch-dpad-custom touch-dpad-preview" style={dpadPlacementStyle(pad)}>
        {directionButtons.map(([key, , Icon]) => <span key={key} className={`touch-direction direction-${key}`}><Icon /></span>)}
      </div>
    </div>
    <label>Posición horizontal <span aria-hidden="true">{pad.x}%</span>
      <input type="range" min={0} max={100} value={pad.x} onChange={event => onChange({ ...pad, x: event.currentTarget.valueAsNumber })} />
    </label>
    <label>Altura <span aria-hidden="true">{pad.y}%</span>
      <input type="range" min={0} max={100} value={pad.y} onChange={event => onChange({ ...pad, y: event.currentTarget.valueAsNumber })} />
    </label>
    <label>Tamaño <span aria-hidden="true">{Math.round((pad.scale ?? 1) * 100)}%</span>
      <input type="range" min={DPAD_MIN_SCALE} max={DPAD_MAX_SCALE} step={.05} value={pad.scale ?? 1}
        onChange={event => onChange({ ...pad, scale: event.currentTarget.valueAsNumber })} />
    </label>
    <div className="flex flex-wrap gap-2">
      {!usingDpad && <button type="button" className="console-btn" onClick={() => onChange(value)}>Usar cruceta</button>}
      {value && <button type="button" className="console-btn" onClick={() => onChange(undefined)}>Restablecer posición y tamaño</button>}
    </div>
  </fieldset>;
}
