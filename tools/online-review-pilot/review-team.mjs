import { pathToFileURL } from 'node:url';
import { askLocal } from './ask-local.mjs';

const roles = ['red', 'movil', 'qa'];
export async function reviewTeam({ baseUrl, model, token }) {
  const started = Date.now();
  const reviews = [];
  // Bound concurrent model calls in a small local setup.
  for (const role of roles) {
    const t = Date.now();
    try {
      const report = await askLocal({ role, baseUrl, model, token });
      reviews.push({ ...report, ok: true, durationMs: Date.now() - t });
    } catch {
      // Do not echo transport or upstream details which may include secrets.
      reviews.push({ role, ok: false, durationMs: Date.now() - t });
    }
  }
  return { kind: 'synthetic', totalMs: Date.now() - started, reviews };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [model, baseUrl] = process.argv.slice(2);
  // An unauthenticated local model (e.g. test server) can ignore this placeholder.
  const token = process.env.PB_REVIEW_GATEWAY_KEY || 'fixture-only-not-a-secret';
  const result = await reviewTeam({ model, baseUrl, token });
  console.log(JSON.stringify(result, null, 2));
  if (result.reviews.some((review) => !review.ok)) process.exitCode = 1;
}
