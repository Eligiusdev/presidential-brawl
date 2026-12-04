#!/usr/bin/env bash
# Certificación aislada: no usar contra Pages ni Render.
set -euo pipefail
cd "$(dirname "$0")/.."
repo="$PWD"
report="${PB_CERT_REPORT_DIR:-$(mktemp -d)}"
mkdir -p "$report"
report="$(cd "$report" && pwd)"
server="${SERVER_BIN:-$repo/server-bin}"
if [[ ! -x "$server" || ! -s frontend/dist/sim/sim.wasm ]]; then
  echo 'Compila el backend, Wasm y frontend con base / antes de certificar.' >&2; exit 2
fi
server="$(realpath "$server")"
test ! -e "$report/local.json" && test ! -e "$report/socket.json" && test ! -e "$report/browser.json" && test ! -e "$report/disconnect.json" || {
  echo 'Usa una carpeta de informe nueva; no se mezclarán corridas.' >&2; exit 2
}
: "${PB_CHROME:?Indica el ejecutable Chromium}"
: "${PB_PLAYWRIGHT:?Indica el directorio absoluto de playwright-core}"
echo "Informes: $report"
git rev-parse HEAD > "$report/revision.txt"
port="${PB_CERT_PORT:-$(node -e 'const server = require("node:net").createServer(); server.listen(0, "127.0.0.1", () => { console.log(server.address().port); server.close(); });')}"
base="http://127.0.0.1:$port/"
(
  cd backend
  exec env -u RENDER PORT="$port" ALLOWED_ORIGINS="http://127.0.0.1:$port" "$server"
) > "$report/server.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true' EXIT
node - "$base" <<'JS'
const assert = require('node:assert/strict');
const url = process.argv[2];
(async () => {
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch(new URL('/health', url), {signal: AbortSignal.timeout(500)});
      assert.equal((await response.json()).status, 'ok');
      const game = await fetch(url);
      assert(game.ok && (await game.text()).includes('<script'), 'No game build at loopback URL');
      return;
    } catch (err) {
      if (i === 59) throw err;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
})().catch(error => { console.error(error); process.exitCode=1; });
JS
declare -a statuses=()
run() {
  local name="$1"; shift
  if "$@" >"$report/$name.log" 2>&1; then statuses+=("$name=0")
  else statuses+=("$name=$?"); fi
  tail -n 2 "$report/$name.log"
}
run socket bash -c 'cd frontend && PB_ONLINE_RUNS=90 PB_ONLINE_WORKERS="${PB_CERT_SOCKET_WORKERS:-6}" SERVER_BIN="$1" PB_ONLINE_REPORT="$2/socket.json" npm test -- tests/online.cert.test.ts' _ "$server" "$report"
run local env -u PB_TOUCH_STALL_MS -u PB_PAD_STALL_MS PB_FIRST_VARIANT=0 PB_URL="$base" PB_WORKERS="${PB_CERT_LOCAL_WORKERS:-4}" PB_RUNS_PER_CASE=20 PB_SCENARIOS=touch,rotation,gamepad,keyboard,atlas PB_REPORT="$report/local.json" node scripts/stress-tag-browser.cjs
run browser env PB_BROWSER_DISCONNECT_COPY=0 PB_ONLINE_URL="$base" PB_BROWSER_RUNS=10 PB_BROWSER_REPORT="$report/browser.json" node scripts/stress-online-browser.cjs
if [[ "${PB_CERT_DISCONNECT_COPY:-0}" == 1 ]]; then
  run disconnect env PB_BROWSER_DISCONNECT_COPY=1 PB_ONLINE_URL="$base" PB_BROWSER_RUNS=2 PB_BROWSER_REPORT="$report/disconnect.json" node scripts/stress-online-browser.cjs
fi
printf '%s\n' "${statuses[@]}" > "$report/process-status.txt"
node scripts/summarize-pilot.cjs "$report"
