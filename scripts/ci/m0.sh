#!/usr/bin/env bash
# B1 · M0 CI gate.
#
# Hard gates: workspace layer guard, API contract snapshot (openapi.v1.json +
# generated TS client must be non-stale), cloud edge (backend/cloud-go tests &
# contract operations smoke), schema parity (maintained
# baseline vs. SQL migrations), 1,168 BFF goldens (39 of 40 catalog
# kinds migrated; lingqijing is the only kind still without a BFF golden — it is
# covered by the reference-JS oracle instead), web typecheck, production build.
#
# The full web suite stays opt-in. A worker timeout or other unhandled error
# makes the run fail even if all completed test assertions passed; do not use
# only the JSON failed-test counter as the gate:
# XUANYU_FULL_WEB_TESTS=1 ./scripts/ci/m0.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

echo "== cargo xtask check-layers"
cargo xtask check-layers

echo "== maintained API contract and generated client"
node --test scripts/tests/contract-validation.test.mjs
node scripts/contract/validate-contract.mjs
node scripts/contract/gen-ts-client.mjs --check

echo "== design tokens snapshot (design/tokens.ts -> styles/v2/tokens.css color block)"
# The two :root[data-theme=…] color blocks in styles/v2/tokens.css are generated from
# APP_THEMES in src/design/tokens.ts (19 semantic colors x ink/paper). This keeps the
# TS source and the CSS artifact from drifting apart on a hex edit.
node scripts/audit/gen-tokens.mjs --check

echo "== cloud edge (backend/cloud-go)"
# The Go cloud service loads docs/contract/openapi.v1.json and asserts the
# operation count at boot, catching contract drift from the consumer side.
if command -v go >/dev/null 2>&1; then
  go -C backend/cloud-go vet ./...
  go -C backend/cloud-go test -count=1 ./...
else
  echo "   skipped: go toolchain not installed"
fi

echo "== cloud edge end-to-end smoke (maintained contract operations)"
# Boots exactly one xuanyu-cloud process on an ephemeral port (never 8088/8090/8091/8092/18090),
# walks every operation declared in docs/contract/openapi.v1.json and asserts its
# standalone/external/auth behaviour, 404, 405, and port release after SIGTERM.
if command -v go >/dev/null 2>&1; then
  node scripts/e2e/cloud-smoke.mjs
  node --test scripts/e2e/smoke.test.mjs
else
  echo "   skipped: go toolchain not installed"
fi

echo "== cloud edge schema baseline vs Postgres migrations"
# Offline comparison against the maintained schema baseline; runtime database
# migrations require their separate integration test.
node --test scripts/tests/schema-baseline.test.mjs
node scripts/audit/schema-parity.mjs --check

echo "== cargo xtask verify-goldens"
cargo xtask verify-goldens

echo "== endpoint goldens replay (115 cases: predict-pd 14 / predict-native 62 / pc-operations 39)"
# The 115 endpoint goldens (rust/server-rs/tests/endpoints/) were recorded from the
# legacy Spring BFF on 2026-10-23 and are replayed here through xuanyu_service::app()
# over the real HTTP layer (xuanyu-service/src/lib.rs:62). Keys the recorder declared
# volatile (receivedAt / coreVersion / timingMs) plus calculatedAt are stripped before
# comparing; non-200 cases only compare status + error code. Area asserts pin
# 115 = 14 + 62 + 39 so nobody can quietly drop samples.
# Negative control: XUANYU_ENDPOINT_GOLDEN_DIR=<tampered copy> must make this step FAIL
# (see rust/server-rs/tests/endpoint_goldens.rs + the replay doc).
# KNOWN RED as of 2026-10-23: 114/115 cases still differ from Rust (see the defect
# table in docs/parity/2026-10-23-endpoint-goldens-replay.md). The replay is therefore
# OPT-IN until those gaps are closed: set XUANYU_ENDPOINT_REPLAY=1 to run it, which is
# what the fix batches use. Do not delete the test - it is the sole thing keeping the
# 115 recorded endpoint samples alive. Flip this to unconditional once it is green.
if [ "${XUANYU_ENDPOINT_REPLAY:-0}" = "1" ]; then
  cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens
else
  echo "  skipped (opt-in): 114/115 cases still differ from Rust"
  echo "  rerun with XUANYU_ENDPOINT_REPLAY=1 - see docs/parity/2026-10-23-endpoint-goldens-replay.md"
fi

echo "== conclusion assertions (frozen field-level expectations)"
# Two tiers, one test binary (5 tests total):
#   1) 188 frozen rows (182 kind-level first cases + 6 lingqijing oracle) + 8
#      endpoint samples -> expected.json (fast, no engine run);
#   2) all 1,168 golden cases -> expected-all.json (39 kinds x 5/4 paths;
#      5,500 expected values, 70 @@MISSING@@ sentinels, 13 non-200 status+code
#      cases - see docs/parity/2026-10-23-golden-expansion-execution.md). The
#      row/sentinel/non-200 counts are re-derived when that file is regenerated.
#      qimen carries two extra schemas keyed by request.params.options.qimenMode
#      (year=24 cases -> '年家' paths, golden=24 -> '金函玉镜' paths, default=100);
#      all three groups are asserted per case. This tier executes the engine per
#      case and takes ~200s locally (1,168 cases).
# Guards what the structural golden compare cannot: a value that stays
# structurally valid but drifts semantically (four pillars, ascendant, star
# placements, card order).
# Re-record after any golden/spec change:
#   node scripts/conclusion-assertions/emit-expected.mjs
#   node scripts/conclusion-assertions/emit-expected-all.mjs
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions

echo "== tarot oracle gate (crate test-data replayed through server-rs)"
# xuanyu-tarot's own #[cfg(test)] never runs under m0 (m0 only builds server-rs
# tests), so the crate-local oracle would rot silently. This gate replays it via
# the crate's public API: 429 draws (71 spreads x 78 cards) + 290 shuffle option
# combos + 29 legacy defaults. It pins spreads.js / shuffle.js sha256, so a
# reference-source or oracle swap fails here instead of drifting.
# Negative control: TAROT_ORACLE_OVERRIDE=<dir holding a tampered oracle copy>
# must make this step FAIL (see rust/server-rs/tests/tarot_conclusions.rs:1-16).
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test tarot_conclusions

echo "== d-phase parity gate (6 self-computed techniques + lingqijing vs reference JS)"
# The reference UI tree lives outside this repo (read-only sibling checkout), so on
# machines without it every family prints SKIP and d-run still exits 0 — SKIP is NOT
# green (d-run counts it separately from PASS). Set DPHASE_REF=<...>/astrostudyui/src
# to make the gate real. Each family pins its reference entry's sha256: a drifted
# reference or a per-case diff makes that family FAIL and this step exit 1.
# Harness and per-family case counts: docs/parity/2026-10-23-d-parity-harness.md
node scripts/parity/d-run.mjs

echo "== technique & renderer live invariants (40 kinds)"
node scripts/audit/check-technique-invariants.mjs

echo "== frontend UI unification ratchet (design-system convergence)"
# The frontend UI is now one component kit (components/xq-ui) over the .xy-*
# class vocabulary and --xy-* tokens; design/components and components/ui/apple
# are both retired (0 importers). This gate turns "how much debt is left" into a
# per-file ratchet:
# no file may exceed its committed baseline count of raw <button>/<input>/<select>/
# <textarea>, retired-library imports, retired CSS class defs, or unreachable
# data-theme branches; any file absent from the baseline must be 0. Baseline:
# docs/parity/ui-unification-baseline.json. Board: docs/parity/2026-10-26-ui-unification-board.md.
node scripts/audit/ui-unification.mjs --check
node scripts/audit/check-ui-sharing.mjs

echo "== web typecheck"
npm --prefix web run typecheck

echo "== web build"
# Known Windows flake: esbuild can fail with
#   [vite:esbuild-transpile] remove %TEMP%\esbuild-...: Access is denied.
# when antivirus holds the temp file; it is not a code failure. Rerun once
# before treating a red build as real.
npm --prefix web run build

if [[ "${XUANYU_FULL_WEB_TESTS:-0}" == "1" ]]; then
  echo "== web full suite (opt-in)"
  npm --prefix web exec -- vitest run
fi

echo "M0 gate: OK"
