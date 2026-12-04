import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { reviewTeam } from './review-team.mjs';

test('keeps successful recommendations separate when one reviewer fails', async (t) => {
  const seen = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(JSON.parse(body).messages[1].content);
    seen.push(input.role);
    if (input.role === 'movil') {
      res.writeHead(503).end('fixture-provider-log-must-not-leak');
    } else {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ model: 'fixture', choices: [{ message: { content: 'Respuesta ficticia.' } }] }));
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
  const result = await reviewTeam({ model: 'fixture', baseUrl, token: 'fixture-only-not-a-secret' });
  assert.deepEqual(seen, ['red', 'movil', 'qa']);
  assert.deepEqual(result.reviews.map((r) => r.ok), [true, false, true]);
  assert(!JSON.stringify(result).includes('fixture-provider-log-must-not-leak'));
  assert.equal(result.kind, 'synthetic');
});
