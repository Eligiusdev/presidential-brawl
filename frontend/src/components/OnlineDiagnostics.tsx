import { useEffect, useState } from 'react';
import { performanceDetailsEnabled, performanceSummary, predictionCoverage } from '../engine/performanceMetrics';

const read = () => performanceSummary();
const latency = (sample?: ReturnType<typeof read>[string]) =>
  sample ? `${sample.p50} / ${sample.p95} ms` : '—';

export function OnlineDiagnostics() {
  return performanceDetailsEnabled ? null : <CompactOnlineDiagnostics />;
}

function CompactOnlineDiagnostics() {
  const [{ stats, prediction }, setStats] = useState({ stats: {} as ReturnType<typeof read>, prediction: null as number | null });
  useEffect(() => {
    const refresh = () => { if (!document.hidden) setStats({ stats: read(), prediction: predictionCoverage() }); };
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const frame = stats.frame;
  return <aside aria-label="Diagnóstico en línea" className="pointer-events-none absolute right-3 top-12 z-20 max-w-[calc(100%-1.5rem)] rounded border border-[#2c3959] bg-[#0c1224]/95 px-2 py-1 text-right text-[10px] leading-tight text-white">
    <div className="font-semibold text-[#9ecbff]">Diagnóstico · p50 / p95</div>
    <div>Ping WebSocket: {latency(stats.rtt)}</div>
    <div>Toque L → animación: {latency(stats.touchVisual)}</div>
    <div>Toque → confirmación: {latency(stats.ack)}</div>
    <div>Intervalo entre estados: {latency(stats.wireSnapshot)}</div>
    {prediction !== null && <div>Predicción activa: {prediction}%</div>}
    <div>{frame?.p50 ? Math.round(1000 / frame.p50) : '—'} FPS · cuadro: {latency(frame)}</div>
  </aside>;
}
