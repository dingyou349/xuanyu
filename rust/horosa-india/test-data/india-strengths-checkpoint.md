# India strengths worker checkpoint

Worker: `/root/routing_audit`. Current context: `01a12815-20e6-7130-963c-d2d3be7ed11a`.

## Active assignment (root message after reset)

Port the actual original India strengths layer to native Rust. Own only NEW `web/src-tauri/src/india_strengths.rs`, `scripts/generate-rust-india-strengths-oracle.py`, `web/src-tauri/test-data/india-strengths-oracle.json` and `.data` files, and owned temporary harness/target/checkpoint. Root registers main lib. Do not alter shared source. Do not spawn agents. Do not run main Cargo target because other workers build concurrently.

API accepted by root: `compute_india_strengths(display: &Value, params: &Value, d1: &Value) -> Result<Value,String>` returning exactly `{shadbala, shadbalaBphs, strengths, bhavaBala}`. The original has no top-level avastha result. Runtime is Rust/Swiss only, with no Python/Java/Node/oracle dispatch.

Read-only original root: `C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`.

Source files: `astropy/astrostudy/india/{jyotish_engine.py,shadbala_bphs.py,avastha.py,bhava_bala.py,primitives.py,varga.py,india_chart_kernel.py}` plus original flatlib date/object/ephem. Oracle must import actual source functions using pinned Python Swiss 2.10.03, disable pycache, record source hashes, and write outside reference.

## Recovered algorithm contract

- `shadbala` = original historical four-component estimate + rounded Uchcha/Ishta/Kashta. Preserve metadata and stable descending sorting.
- `shadbalaBphs` = all six sources, seven real planets, with Saptavargaja + Vimsopaka four weighted groups, pending semantics and Sun/Moon un-doubled Ishta/Kashta substitutions.
- Strengths states: Baladi/Jagradadi/Deeptadi/Sayanadi/Lajjitadi, full rich nakshatra, D1 Vargottama and vargaDignity; natural/fixed karaka tables.
- Six-source geometry and birth JD/geo use display; Saptavargaja/Vimsopaka use D1 longitude/sign/compound friendship.
- Combustion uses display Sun; Sayanadi Moon nakshatra, lagna and sunrise ghati use D1. Original ghati = floor((jd-lastSunrise)*1440/24)+1; polar Swiss status -2 can yield JD 0 and original accepts it.
- BhavaBala uses display whole-sign midpoints and source `pending` even when display has real cusps. Original wrapper never passes cusps, so do not improve away pending or substitute cusps.
- Varga variants are normalized with existing `india_varga`; existing `india_basics::dignity`, `varga_dignity`, `compute_india_basic_method("nakshatras",...)` can be reused.
- Time context: original `lastSunrise(jd)` = next sunrise starting jd-1; next sunset from sunrise; next sunrise from sunset; three-part day/night fraction, clamped; irregular hour calculation; local calendar weekday for Hora/Vara. Year/month lords approximate back to Sun sign/Aries using `360/365.2422` and `int(jd+1.5)%7`.

## Plan and progress

1. Read complete actual source strengths methods and pure helpers. Done.
2. Actual-source generator and oracle done: 779 full four-block analyses, 173 native kernel charts, 18,675 pure helpers, zero full-analysis exceptions, 57,578,527 bytes. All source hashes recorded. Pure cases include legitimate direct Bhava supplied-cusp API, pending contexts, all avastha priority branches, all legal varga variants and adjacent float seam cases. Generator first encountered source `relocate` rejecting unnormalized 360+; normalized controlled chart lons modulo 360 before source relocate, regenerated successfully. This was an input-generation failure, not production behavior.
3. Owned `.data/india-strengths-harness` has dedicated target. RED confirmed after fixture generation: `cargo test --manifest-path .data/india-strengths-harness/Cargo.toml --lib india_strengths -- --nocapture` returned exit 1, all 3 tests failed on intended stub Err messages, 6.47s. An earlier attempt failed compilation only because fixture was still generating, not counted as RED. Tests read the 57 MB JSON via fs only under cfg(test), reducing compiled test-binary size.
4. Native port completed. Complete six-source pure implementation, Avastha priority/state tables, fixed/natural karakas, direct Bhava API (including provided-cusp branch), actual four-block adapter, guarded Swiss sunrise time contexts, original stable sort/rank and rounded quantities. Existing basics/varga/primitives helpers are reused. No source changes or subprocess/fixture production logic.
5. GREEN confirmed `cargo test --manifest-path .data/india-strengths-harness/Cargo.toml --lib india_strengths -- --nocapture`: 3 passed, 0 failed, 26 filtered, 20.91s, exit 0. Recursive comparison checks every original key/string/discrete/array length/order and numerical absolute <=1e-10. Pure tests include 25 expected exceptions, all matched. Production `cargo check --manifest-path .data/india-strengths-harness/Cargo.toml --lib` passed, no warnings, 5.19s. Rustfmt succeeded. `git diff --no-index --check NUL` on new module and generator produced no whitespace error (exit 1 is expected because new-file differences exist).
6. `.data/india-strengths-verify.py` verifies all 14 original source hashes live, generator syntax, absence of production fixture/subprocess/stub logic. Receipt `.data/india-strengths-verification.json` recorded module/generator/oracle hashes. Oracle hash `8db91ff4abf22dcaece12e095aa24e4f06fc58d7d1e34d638f3e796ba020539d`, 57,578,527 bytes. Module hash at handoff `fdfe05f9a89bdf83092497d77b3c3f0203375781cdc932b913b159bcfa4616d0`.
7. Root notified GREEN and API readiness. Root owns registration in main lib, integrated Cargo verification and independent review. This worker did not run main Cargo, alter any shared module, commit, push, or change the read-only original.

Prior virtual-points task is already completed and registered; do not redo: 203 analyses, 9135 seed cases, 6843 boundaries, 173 native chart cases, 3 tests.
