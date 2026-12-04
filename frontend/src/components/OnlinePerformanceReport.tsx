import { useId, useState } from 'react';
import type { OnlinePerformanceReport as Report } from '../engine/onlinePerformanceReport';

const labels = {
  websocketRttMs: 'Ping WebSocket (ida y vuelta)',
  lightTouchToFirstDrawnAnimationMs: 'Toque L → primera animación dibujada',
  touchToServerConfirmationMs: 'Toque → confirmación del servidor',
  frameIntervalMs: 'Intervalo entre cuadros',
  wireSnapshotIntervalMs: 'Intervalo entre estados recibidos',
  renderCpuMs: 'CPU de render',
  rollbackCpuMs: 'CPU de predicción y corrección',
} satisfies Record<keyof Report['samples'], string>;

export function OnlinePerformanceReport({ report }: { report: Report }) {
  const [copyState, setCopyState] = useState<'copied' | 'manual' | null>(null);
  const labelId = useId();
  const json = JSON.stringify(report, null, 2);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopyState('copied');
    } catch {
      // Local HTTP or denied clipboard access: keep the same report selectable.
      setCopyState('manual');
    }
  };
  return <aside className="online-perf-report" aria-labelledby={labelId} data-gamepad-ignore>
    <strong id={labelId}>Rendimiento del último duelo</strong>
    <button type="button" className="console-btn" onClick={() => void copy()}>Copiar resumen del duelo</button>
    <details>
      <summary>Ver mediciones · p50 / p95</summary>
      {Object.entries(report.samples).map(([key, sample]) => sample &&
        <div key={key}>{labels[key as keyof typeof labels]}: {sample.p50} / {sample.p95} ms ({sample.n})</div>)}
      {report.estimatedMedianFps !== null && <div>FPS estimados (mediana): {report.estimatedMedianFps}</div>}
    </details>
    {copyState === 'copied' && <span role="status">Resumen copiado</span>}
    {copyState === 'manual' && <label>Selecciona y copia el resumen
      <textarea className="online-perf-report-json" readOnly value={json} onFocus={event => event.currentTarget.select()} rows={3} />
    </label>}
  </aside>;
}
