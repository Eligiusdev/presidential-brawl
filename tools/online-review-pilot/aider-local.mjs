import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { buildPacket } from './packet.mjs';

export function validateTarget({ aiderBin, baseUrl, model, role }) {
  const packet = buildPacket(role);
  if (typeof aiderBin !== 'string' || !isAbsolute(aiderBin)) {
    throw new Error('PB_AIDER_BIN debe ser la ruta absoluta de Aider 0.86.0.');
  }
  const base = new URL(baseUrl);
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' ||
      !base.port || base.username || base.password || base.pathname !== '/v1' ||
      base.search || base.hash) {
    throw new Error('Se requiere un endpoint explícito http://127.0.0.1:PUERTO/v1.');
  }
  if (typeof model !== 'string' || !/^[a-zA-Z0-9_.:-]{1,96}$/.test(model) || /^auto$/i.test(model)) {
    throw new Error('Usa un ID de modelo local explícito, sin selección automática.');
  }
  return { packet, endpoint: `${base.origin}/v1` };
}

// Only the disposable test invokes the pinned, audited-but-not-approved build.
export async function runLocalAider(settings) {
  const { packet, endpoint } = validateTarget(settings);
  const sandbox = await mkdtemp(join(tmpdir(), 'pbrawl-aider-'));
  try {
    const config = join(sandbox, 'empty.yml');
    const envFile = join(sandbox, 'empty.env');
    const message = join(sandbox, 'exercise.txt');
    await Promise.all([
      writeFile(config, '{}\n', { mode: 0o600 }),
      writeFile(envFile, '', { mode: 0o600 }),
      writeFile(message, 'Responde en español. Evalúa estos datos sintéticos para PBrawl; no pidas acceso a archivos ni ejecutes comandos.\n' +
        JSON.stringify(packet) + '\n', { mode: 0o600 }),
    ]);
    const { code, stdout, stderr } = await new Promise((resolve, reject) => {
      const child = spawn(settings.aiderBin, [
        '--config', config, '--env-file', envFile,
        '--chat-mode', 'ask', '--model', `openai/${settings.model}`,
        '--weak-model', `openai/${settings.model}`,
        '--no-git', '--no-auto-commits', '--no-auto-test', '--no-auto-lint',
        '--no-suggest-shell-commands', '--no-notifications', '--no-fancy-input',
        '--no-analytics', '--no-check-update', '--no-show-release-notes',
        '--no-pretty', '--no-stream', '--message-file', message,
      ], {
        cwd: sandbox,
        // Allowlist, not a copy of process.env; no PAT, provider key, proxy, or
        // deploy token is propagated. The fixed dummy key is not a credential.
        env: {
          PATH: '/usr/bin:/bin', HOME: sandbox, XDG_CONFIG_HOME: sandbox,
          XDG_CACHE_HOME: sandbox, LANG: 'C.UTF-8', NO_PROXY: '127.0.0.1',
          GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
          OPENAI_API_BASE: endpoint, OPENAI_API_KEY: 'fixture-only-not-a-secret',
          LITELLM_LOCAL_MODEL_COST_MAP: 'True', DO_NOT_TRACK: '1',
        },
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        signal: AbortSignal.timeout(settings.timeoutMs ?? 120_000),
        killSignal: 'SIGKILL',
      });
      let stdout = '', stderr = '';
      let overflow = false;
      const cap = (text, chunk) => {
        if (text.length + chunk.length <= 131072) return text + chunk;
        overflow = true;
        child.kill('SIGKILL');
        return text;
      };
      child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout = cap(stdout, chunk); });
      child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr = cap(stderr, chunk); });
      // Wait for close before removing the temporary inputs, including aborts.
      let error;
      child.on('error', (err) => { error = err; });
      child.on('close', (code) => {
        if (error) reject(error);
        else if (overflow) reject(new Error('Salida del revisor demasiado larga.'));
        else resolve({ code, stdout, stderr });
      });
    });
    if (code !== 0) throw new Error(`Aider no completó la revisión (código ${code ?? 'desconocido'}).`);
    return { role: packet.role, kind: packet.kind, modelRequested: settings.model, stdout, stderr };
  } finally {
    await rm(sandbox, { recursive: true, force: true });
  }
}
