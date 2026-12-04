import { performanceSummary, predictionCoverage } from './performanceMetrics';

export type OnlineReportEnd = 'round-ended' | 'disconnected';
type PerformanceStats = ReturnType<typeof performanceSummary>;

export function buildOnlinePerformanceReport(
  end: OnlineReportEnd,
  stats: PerformanceStats,
  predictionActivePercent: number | null,
  viewport: { width: number; height: number },
) {
  const samples = {
    websocketRttMs: stats.rtt,
    lightTouchToFirstDrawnAnimationMs: stats.touchVisual,
    touchToServerConfirmationMs: stats.ack,
    frameIntervalMs: stats.frame,
    wireSnapshotIntervalMs: stats.wireSnapshot,
    renderCpuMs: stats.render,
    rollbackCpuMs: stats.rollback,
  };
  if (!Object.values(samples).some(Boolean)) return null;
  return {
    version: 1,
    mode: 'online',
    end,
    samples,
    estimatedMedianFps: stats.frame?.p50 ? Math.round(1000 / stats.frame.p50) : null,
    predictionActivePercent,
    viewport,
  } as const;
}

export type OnlinePerformanceReport = NonNullable<ReturnType<typeof buildOnlinePerformanceReport>>;

export function readOnlinePerformanceReport(end: OnlineReportEnd) {
  return buildOnlinePerformanceReport(end, performanceSummary(), predictionCoverage(), {
    width: window.innerWidth, height: window.innerHeight,
  });
}
