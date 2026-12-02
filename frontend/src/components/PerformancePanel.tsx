import { useEffect, useState } from 'react';
import { clearPerformanceSamples, performanceSummary, onlinePerformanceSummary } from '../engine/performanceMetrics';

const labels = {
  bridge: 'Puente Wasm y escena', bridgeFallback: 'Escena desde servidor', pixiDraw: 'Dibujo PixiJS', pixiFrame: 'Intervalo del ticker PixiJS',
  rtt: 'Ping WebSocket', wireSnapshot: 'Intervalo entre estados recibidos',
  frame: 'Intervalo entre cuadros', render: 'CPU de render', simulation: 'CPU de simulación',
  touch: 'Toque a cuadro procesado', touchVisual: 'Toque L a primera animación dibujada', ack: 'Toque a confirmación del servidor', snapshot: 'Intervalo de snapshots', rollback: 'Predicción y rollback', unpack: 'Descompresión y entrega', network: 'Decodificación de mensajes de red',
} as const;

export function PerformancePanel() {
  const [copyStatus, setCopyStatus] = useState('');
  const [summary, setSummary] = useState(performanceSummary);
  useEffect(() => {
    const timer = window.setInterval(() => setSummary(performanceSummary()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const online = onlinePerformanceSummary();
  return <aside className="performance-panel" aria-label="Diagnóstico de rendimiento">
    <strong>Rendimiento · p50 / p95 (ms)</strong>
    {Object.entries(summary).map(([key, s]) => <div key={key}>
      {labels[key as keyof typeof labels]}: {s.p50} / {s.p95} ({s.n})
    </div>)}
    {online.seconds > 0 && <details>
      <summary>Tráfico y pausas en línea</summary>
      <pre className="max-h-32 max-w-[min(34rem,80vw)] overflow-auto" data-online-perf>{JSON.stringify(online)}</pre>
    </details>}
    <div className="flex gap-3">
      <button type="button" onClick={() => { clearPerformanceSamples(); setSummary({}); setCopyStatus(''); }}>Reiniciar medición</button>
      <button type="button" onClick={async () => {
        const measurements = performanceSummary();
        try {
          await navigator.clipboard.writeText(JSON.stringify({
            storedSamples: measurements, medianFPS: measurements.frame?.p50 ? Math.round(1000 / measurements.frame.p50) : null,
            viewport: { width: window.innerWidth, height: window.innerHeight },
          }, null, 2));
          setCopyStatus('Copiado');
        } catch { setCopyStatus('No se pudo copiar'); }
      }}>Copiar resumen</button>
    </div>
    {copyStatus && <span role="status">{copyStatus}</span>}
  </aside>;
}
