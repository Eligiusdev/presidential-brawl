import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { askLocal } from './ask-local.mjs';

test('rejects remote hosts, redirected URL forms and automatic model selection', async () => {
  const args = { role: 'red', model: 'test-model', token: 'fixture-token' };
  for (const baseUrl of [
    'https://example.test/v1', 'http://localhost:3001/v1', 'http://127.0.0.1:3001/gateway',
    'http://127.0.0.1:3001/v1?provider=external',
  ]) {
    await assert.rejects(askLocal({ ...args, baseUrl }), /gateway local explícito/);
  }
  const baseUrl = 'http://127.0.0.1:3001/v1';
  await assert.rejects(askLocal({ ...args, baseUrl, model: 'auto' }), /modelo explícito/);
  await assert.rejects(askLocal({ ...args, baseUrl, token: '' }), /Falta la clave/);
});

test('loopback forwards only fixed synthetic packets and keeps requested/reported model separate', async (t) => {
  const seen = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const data of req) body += data;
    seen.push({ path: req.url, token: req.headers.authorization, content: JSON.parse(body) });
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      model: 'reported-model',
      choices: [{ message: { content: 'Revisión simulada.' } }],
    }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
  for (const role of ['red', 'movil', 'qa']) {
    const result = await askLocal({ role, baseUrl, model: 'requested-model', token: 'fixture-token' });
    assert.deepEqual(result, { role, kind: 'synthetic', modelRequested: 'requested-model', modelReported: 'reported-model', review: 'Revisión simulada.' });
  }
  assert.equal(seen.length, 3);
  for (const [idx, request] of seen.entries()) {
    assert.equal(request.path, '/v1/chat/completions');
    assert.equal(request.token, 'Bearer fixture-token');
    assert(!JSON.stringify(request.content).includes('fixture-token'));
    assert.equal(request.content.tools, undefined);
    const content = JSON.parse(request.content.messages[1].content);
    assert.equal(content.role, ['red', 'movil', 'qa'][idx]);
    assert.equal(content.kind, 'synthetic');
    assert.equal(content.cases.length, 5);
  }
});

test('does not follow an HTTP redirect issued by the local service', async (t) => {
  let visits = 0;
  const server = createServer((_req, res) => {
    visits++;
    res.writeHead(307, { Location: '/elsewhere' });
    res.end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
  await assert.rejects(askLocal({ role: 'qa', baseUrl, model: 'manual', token: 'fixture-token' }));
  assert.equal(visits, 1);
});
