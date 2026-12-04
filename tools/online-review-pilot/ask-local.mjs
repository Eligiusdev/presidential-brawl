import { request } from 'node:http';
import { pathToFileURL } from 'node:url';
import { buildPacket } from './packet.mjs';

export async function askLocal({ role, baseUrl, model, token }) {
  const packet = buildPacket(role);
  const base = new URL(baseUrl);
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' ||
      !base.port || base.username || base.password || base.pathname !== '/v1' ||
      base.search || base.hash) {
    throw new Error('Usa un gateway local explícito: http://127.0.0.1:PUERTO/v1');
  }
  if (!model || model.trim().toLowerCase() === 'auto') {
    throw new Error('Selecciona un modelo explícito; no se admite auto.');
  }
  if (!token) throw new Error('Falta la clave unificada en PB_REVIEW_GATEWAY_KEY.');
  const body = JSON.stringify({
    model,
    messages: [
      { role: 'system', content: 'Revisa datos de diagnóstico simulados, en español. No ejecutes herramientas ni inventes mediciones.' },
      { role: 'user', content: JSON.stringify(packet) },
    ],
    stream: false,
  });
  // Use a one-off direct loopback connection, not a configurable HTTP proxy.
  const result = await new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1',
      port: base.port,
      path: '/v1/chat/completions',
      agent: false,
      method: 'POST',
      signal: AbortSignal.timeout(45_000),
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    }, async (res) => {
      try {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.destroy();
          throw new Error(`El gateway devolvió HTTP ${res.statusCode}.`);
        }
        let bytes = 0;
        const chunks = [];
        for await (const chunk of res) {
          bytes += chunk.length;
          if (bytes > 256 * 1024) throw new Error('Respuesta del gateway demasiado larga.');
          chunks.push(chunk);
        }
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        reject(error);
      }
    });
    req.once('error', reject);
    req.end(body);
  });
  const review = result.choices?.[0]?.message?.content;
  if (typeof review !== 'string' || !review.trim()) {
    throw new Error('El gateway no devolvió una revisión de texto.');
  }
  // Never confuse the model requested with a model reported by the gateway.
  return {
    role,
    kind: packet.kind,
    modelRequested: model,
    modelReported: typeof result.model === 'string' ? result.model : null,
    review,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [role, model, baseUrl = 'http://127.0.0.1:3001/v1'] = process.argv.slice(2);
  try {
    console.log(JSON.stringify(await askLocal({
      role, model, baseUrl, token: process.env.PB_REVIEW_GATEWAY_KEY,
    }), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
