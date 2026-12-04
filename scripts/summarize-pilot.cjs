// Keep unlike measurements apart. Exact counts are a gate, not denominators inferred from a partial log.
const fs = require('node:fs');
const path = require('node:path');
const dir = process.argv[2];
if (!dir) throw Error('Usage: node scripts/summarize-pilot.cjs REPORT_DIRECTORY');
const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
const percentile = (values, p) => {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  return Math.round(v[Math.ceil(p * v.length) - 1] * 100) / 100;
};
const dist = values => ({ n: values.filter(Number.isFinite).length,
  p50Ms: percentile(values, .5), p95Ms: percentile(values, .95) });
const processStatuses = Object.fromEntries(read('process-status.txt').trim().split('\n').map(line => line.split('=')));
const report = { revision: read('revision.txt').trim(), processStatuses, suites: {} };
for (const [name, expected] of Object.entries({ local: 100, socket: 90, browser: 10, ...(processStatuses.disconnect ? { disconnect: 2 } : {}) })) {
  let rows = [], reportError = null;
  try { rows = JSON.parse(read(name + '.json')); if (!Array.isArray(rows)) throw Error('Expected a JSON array'); }
  catch (error) { reportError = error.message; rows = []; }
  const passed = rows.filter(row => name === 'local' ? row.status === 'pass' : row.pass === true);
  const groups = {};
  for (const row of rows) {
    const profile = row.scenario || row.mode || (name === 'browser' ? (row.id % 2 ? 'rematch' : 'reselect') : 'disconnect-copy');
    (groups[profile] ??= []).push(row);
  }
  const metrics = group => {
    const okay = group.filter(row => name === 'local' ? row.status === 'pass' : row.pass === true);
    const byMetric = {};
    for (const key of new Set(okay.flatMap(row => Object.keys(row.ms || {})))) byMetric[key] = dist(okay.map(row => row.ms?.[key]));
    if (name === 'local') {
      byMetric.startup = dist(okay.map(row => row.startupMs));
      byMetric.frameInterval = dist(okay.flatMap(row => row.frames ?? []));
      byMetric.scenarioResponse = dist(okay.map(row => row.responseMs));
    }
    if (name === 'browser' || name === 'disconnect') {
      for (const [key, metric] of [['ack', 'touchAckSessionP50'], ['visual', 'touchVisualSessionP50'],
        ['frame', 'frameIntervalSessionP50'], ['ping', 'websocketPingSessionP50'], ['wire', 'wireIntervalSessionP50']]) {
        byMetric[metric] = dist(okay.map(row => row.perf?.[key]?.[0]));
      }
    }
    return { attempted: group.length, passed: okay.length, metrics: byMetric };
  };
  const uniqueIds = new Set(rows.map(row => row.id)).size;
  report.suites[name] = {
    expected, ...metrics(rows), missingOrExtraIds: uniqueIds !== expected || rows.length !== expected,
    reportError, javascriptErrors: rows.flatMap(row => row.errors || []).length,
    failures: rows.filter(row => !passed.includes(row)).map(row => ({ id: row.id, scenario: row.scenario || row.mode,
      stage: row.stage, error: row.error || row.failure || 'No error text recorded' })),
    groups: Object.fromEntries(Object.entries(groups).map(([profile, group]) => [profile, metrics(group)])),
  };
}
report.pass = Object.entries(report.suites).every(([name, suite]) => processStatuses[name] === '0' && suite.passed === suite.expected && !suite.missingOrExtraIds);
fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ revision: report.revision, pass: report.pass, counts: Object.fromEntries(
  Object.entries(report.suites).map(([name, suite]) => [name, [suite.passed, suite.attempted, suite.expected]])),
  summary: path.join(dir, 'summary.json') }, null, 2));
if (!report.pass) process.exitCode = 1;
