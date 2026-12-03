import { performanceDetailsEnabled } from './performanceMetrics';

export type TagDiagnosticEvent = {
  at: number;
  kind: 'startup' | 'input' | 'sim' | 'draw' | 'drop' | 'quality';
  id?: number;
  seat?: number;
  action?: string;
  detail?: string;
  tick?: number;
  ms?: number;
};

export function createTagDiagnostics(enabled = performanceDetailsEnabled) {
  const events: TagDiagnosticEvent[] = [];
  let sequence = 0;
  return {
    next: () => enabled ? ++sequence : undefined,
    mark(event: Omit<TagDiagnosticEvent, 'at'>) {
      if (!enabled) return;
      if (events.length === 240) events.shift();
      events.push({ ...event, at: performance.now() });
    },
    read: () => events.slice(),
  };
}
