#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
export PB_EXPERIMENT_DIR
PB_EXPERIMENT_DIR="$(mktemp -d)"
trap 'rm -rf -- "$PB_EXPERIMENT_DIR"' EXIT
export GOMAXPROCS=1
export CARGO_TARGET_DIR="$PB_EXPERIMENT_DIR/target"
(cd "$root/engine" && go test ./internal/rng -run '^TestExportRustRNG$' -count=1)
(cd "$root/engine" && go test . -run '^TestExportRustRender$' -count=1)
(cd "$root/backend" && go test ./internal/realtime -run '^TestExportRustComparison$' -count=1 && go test -c -o "$PB_EXPERIMENT_DIR/go-bench" ./internal/realtime)
(cd "$here" && cargo test --locked --release && cargo build --locked --release --bin compact && cargo build --locked --release --target wasm32-unknown-unknown --lib)
printf '\nimpl,seats,frames,raw_bytes,wire_bytes,p50_ns,p95_ns,p99_ns\n'
run_rust() {
  for level in 1 3 6; do
    "$CARGO_TARGET_DIR/release/compact" "$PB_EXPERIMENT_DIR" "$level"
  done
}
for trial in 1 2 3; do
  echo "trial=$trial"
  if [[ "$trial" == 2 ]]; then
    run_rust
    "$PB_EXPERIMENT_DIR/go-bench" -test.run='^TestBenchmarkGoCompact$' | grep '^go,'
  else
    "$PB_EXPERIMENT_DIR/go-bench" -test.run='^TestBenchmarkGoCompact$' | grep '^go,'
    run_rust
  fi
done
"$PB_EXPERIMENT_DIR/go-bench" -test.run='^TestRustGzipCompatibility$' -test.v
node "$here/wasm-parity.mjs" "$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/pbrawl_rust_prototype.wasm" "$PB_EXPERIMENT_DIR/rng.bin" "$PB_EXPERIMENT_DIR/render.ndjson"
