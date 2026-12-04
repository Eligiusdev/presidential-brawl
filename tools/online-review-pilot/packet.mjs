import { pathToFileURL } from 'node:url';

const metricKeys = ['rtt', 'frameInterval', 'inputToFirstFrame', 'inputToAck'];
const baseline = {
  rtt: [62, 68, 72, 75, 79, 82, 85, 88, 90, 93],
  frameInterval: [16.3, 16.7, 16.8, 16.5, 16.9, 16.7, 17.0, 16.6, 16.9, 17.2],
  inputToFirstFrame: [42, 44, 45, 46, 48, 49, 51, 52, 53, 56],
  inputToAck: [69, 73, 79, 81, 82, 91, 93, 95, 101, 105],
};

const cases = [
  { id: 'A', input: { ...baseline,
    rtt: [81, 88, 114, 118, 128, 175, 194, 218, 260, 377],
    inputToAck: [90, 97, 124, 134, 150, 181, 210, 239, 274, 393],
  } },
  { id: 'B', input: { ...baseline,
    frameInterval: [16.7, 18.4, 32.5, 36.4, 48, 61, 69, 82, 105, 209],
    inputToFirstFrame: [41, 46, 59, 65, 82, 91, 116, 144, 170, 199],
  } },
  { id: 'C', input: { ...baseline,
    frameInterval: [16.7, 16.8, 17, 19, 31, 50, 66, 72, 90, 130],
    rtt: [71, 77, 92, 103, 130, 158, 202, 273, 320, 390],
    inputToAck: [79, 88, 110, 115, 144, 173, 226, 297, 340, 409],
    inputToFirstFrame: [43, 47, 66, 90, 108, 122, 145, 152, 182, 210],
  } },
  { id: 'D', input: { rtt: [377] } },
  { id: 'E', input: { ...baseline,
    inputToFirstFrame: [48, 60, 77, 98, 112, 135, 158, 167, 175, 266],
  } },
];

const roles = Object.freeze({
  red: 'Distingue RTT y confirmación de la animación local. Propón una medición de red que pueda refutar tu hipótesis. No atribuyas la causa al operador ni al servidor sin datos.',
  movil: 'Distingue cuadro lento de toque con respuesta tardía. Propón una prueba móvil que conserve el HUD, los atlas y las reglas del juego.',
  qa: 'Propón una prueba de regresión repetible, controlando una variable por vez. Identifica qué medición falta antes de aceptar un cambio.',
});

export function summarize(values = []) {
  if (!values.length) return { n: 0, p50: null, p95: null, max: null };
  const ordered = [...values].sort((a, b) => a - b);
  const n = ordered.length;
  const q = (p) => ordered[Math.ceil(n * p) - 1];
  // A screenshot-style point observation is not enough for this pilot's p50/p95.
  return { n, p50: n < 10 ? null : q(0.50), p95: n < 10 ? null : q(0.95), max: ordered.at(-1) };
}

const toMetrics = (input) => Object.fromEntries(metricKeys.map((key) => [key, summarize(input[key])]));

export function buildPacket(role) {
  if (!Object.hasOwn(roles, role)) throw new Error('Rol válido: red, movil, qa');
  return {
    schema: 'pbrawl-online-review/1',
    kind: 'synthetic',
    units: 'milliseconds',
    role,
    brief: roles[role],
    instructions: [
      'Estos son datos inventados para calibrar revisores: no proceden de partidas ni de jugadores reales.',
      'Para cada caso devuelve: id, clasificación, dos observaciones con unidades (si existen), qué no se puede inferir y una prueba que lo descarte.',
      'Clasificación: red, cuadros, mixto, insuficiente, respuesta-local.',
      'No propongas cambios irreversibles, acceso a claves, despliegue ni cambios a las reglas de combate.',
    ],
    baseline: toMetrics(baseline),
    cases: cases.map(({ id, input }) => ({ id, metrics: toMetrics(input) })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(buildPacket(process.argv[2]), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
