import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { validateTarget, runLocalAider } from './aider-local.mjs';

const target = {
  aiderBin: '/usr/bin/false',
  baseUrl: 'http://127.0.0.1:3001/v1',
  model: 'pbrawl-fixture',
  role: 'red',
};

test('Aider receives only a fixed synthetic packet and explicit local endpoint', () => {
  const { packet } = validateTarget(target);
  assert.equal(packet.kind, 'synthetic');
  assert.equal(packet.cases.length, 5);
  for (const baseUrl of ['https://example.test/v1', 'http://127.0.0.1:3001/other',
    'http://127.0.0.1:3001/v1?x=y', 'http://user:key@127.0.0.1:3001/v1']) {
    assert.throws(() => validateTarget({ ...target, baseUrl }), /endpoint explícito/);
  }
  assert.throws(() => validateTarget({ ...target, model: 'auto' }), /modelo local explícito/);
  assert.throws(() => validateTarget({ ...target, aiderBin: 'aider' }), /ruta absoluta/);
  assert.throws(() => validateTarget({ ...target, role: 'other' }), /Rol válido/);
});

test('fails closed if a third-party executable fails', async () => {
  await assert.rejects(runLocalAider(target), /no completó/);
});

test('does not pass inherited credentials or the project checkout to the process', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'pb-aider-stub-'));
  const stub = join(tmp, 'stub');
  const inherited = ['GH_TOKEN', 'GITHUB_TOKEN', 'RENDER_API_KEY', 'OPENAI_API_KEY'];
  const before = inherited.map((key) => process.env[key]);
  try {
    for (const key of inherited) process.env[key] = 'synthetic-parent-canary';
    await writeFile(stub, `#!/bin/sh
[ -z "$GH_TOKEN$GITHUB_TOKEN$RENDER_API_KEY" ] || exit 4
[ "$OPENAI_API_KEY" = fixture-only-not-a-secret ] || exit 5
[ ! -d .git ] || exit 6
[ ! -f package.json ] || exit 7
printf 'OK: packet isolated\n'
`, { mode: 0o700 });
    const result = await runLocalAider({ ...target, aiderBin: stub });
    assert.match(result.stdout, /packet isolated/);
  } finally {
    inherited.forEach((key, i) => {
      if (before[i] === undefined) delete process.env[key];
      else process.env[key] = before[i];
    });
    await rm(tmp, { recursive: true, force: true });
  }
});

test('actual Aider 0.86 calls only the mock model in this integration test', {
  skip: !process.env.PB_AIDER_BIN,
}, async (t) => {
  const requests = [];
  const marker = 'PBRAWL_REVIEW_FIXTURE_OK';
  const server = createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    requests.push({ path: req.url, auth: req.headers.authorization, body: JSON.parse(text) });
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({
      id: 'chatcmpl-pb-fixture', object: 'chat.completion', created: 1, model: 'pbrawl-fixture',
      choices: [{ index: 0, message: { role: 'assistant', content: marker }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 20, completion_tokens: 5, total_tokens: 25 },
    }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const result = await runLocalAider({ ...target, aiderBin: process.env.PB_AIDER_BIN,
    baseUrl: `http://127.0.0.1:${server.address().port}/v1`, timeoutMs: 30_000 });
  assert.match(result.stdout, new RegExp(marker));
  assert.equal(requests.length, 1);
  const [r] = requests;
  assert.equal(r.path, '/v1/chat/completions');
  assert.equal(r.body.model, target.model);
  assert.equal(r.auth, 'Bearer fixture-only-not-a-secret');
  assert.equal(r.body.tools, undefined);
  const payload = JSON.stringify(r.body.messages);
  assert.match(payload, /pbrawl-online-review\/1/);
  assert.match(payload, /synthetic/);
  assert.doesNotMatch(payload, /GITHUB_TOKEN|\/\.git|session\.local/);
});
