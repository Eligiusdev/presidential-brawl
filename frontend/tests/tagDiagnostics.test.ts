import { expect, it } from 'vitest';
import { createTagDiagnostics } from '../src/engine/tagDiagnostics';

it('does not record anything when diagnostics is disabled', () => {
  const trace = createTagDiagnostics(false);
  expect(trace.next()).toBeUndefined();
  trace.mark({ kind: 'input', seat: 0, action: 'tagSwap1' });
  expect(trace.read()).toEqual([]);
});

it('retains a bounded copy of events without changing input sequence numbers', () => {
  const trace = createTagDiagnostics(true);
  for (let i = 1; i <= 250; i++) {
    const id = trace.next();
    expect(id).toBe(i);
    trace.mark({ kind: 'input', seat: 1, id, action: 'assistTap2' });
  }
  const events = trace.read();
  expect(events).toHaveLength(240);
  expect(events[0].id).toBe(11);
  expect(events[239].id).toBe(250);
  expect(events[239].at).toBeGreaterThanOrEqual(events[0].at);
  events.pop();
  expect(trace.read()).toHaveLength(240);
});
