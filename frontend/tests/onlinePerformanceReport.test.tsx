import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OnlinePerformanceReport } from '../src/components/OnlinePerformanceReport';
import { buildOnlinePerformanceReport } from '../src/engine/onlinePerformanceReport';

const viewport = { width: 844, height: 390 };
const frame = { p50: 16.7, p95: 32.4, n: 100 };
const rtt = { p50: 75, p95: 377, n: 8 };

describe('online performance report', () => {
  it('copies distinct round measurements without treating missing taps as zero', () => {
    const report = buildOnlinePerformanceReport('disconnected', { frame, rtt }, 94, viewport);
    const copy = JSON.parse(JSON.stringify(report));
    expect(copy).toEqual({
      version: 1, mode: 'online', end: 'disconnected',
      samples: { frameIntervalMs: frame, websocketRttMs: rtt },
      estimatedMedianFps: 60, predictionActivePercent: 94, viewport,
    });
    expect(copy.samples.lightTouchToFirstDrawnAnimationMs).toBeUndefined();
    expect(copy.samples.touchToServerConfirmationMs).toBeUndefined();
  });

  it('never derives FPS from socket ping and does not publish an empty report', () => {
    expect(buildOnlinePerformanceReport('round-ended', { rtt }, null, viewport)?.estimatedMedianFps).toBeNull();
    expect(buildOnlinePerformanceReport('round-ended', { simulation: frame, touch: frame }, null, viewport)).toBeNull();
  });

  it('labels each available measurement and offers a dedicated copy action', () => {
    const report = buildOnlinePerformanceReport('round-ended', {
      frame, rtt, touchVisual: { p50: 101, p95: 130, n: 3 },
    }, null, viewport)!;
    const output = renderToStaticMarkup(<OnlinePerformanceReport report={report} />);
    expect(output).toContain('Copiar resumen del duelo');
    expect(output).toContain('Toque L → primera animación dibujada');
    expect(output).toContain('Intervalo entre cuadros');
    expect(output).not.toContain('Toque → confirmación del servidor');
  });
});
