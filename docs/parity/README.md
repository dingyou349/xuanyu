# Executable PC parity inventory

This matrix is a static migration planning index. Every generated entry starts **pending** on Web, Android, and Harmony. A tab, option, imported engine, or source file is not an exhaustive runtime workflow, and the earlier 39 module correspondence is not parity evidence. The original baseline in `docs/proposals/2026-10-02-pc-parity-baseline.json` remains unchanged and informational.

Run from the new repository with Python 3.11+, Node, and the locked dependencies installed by `npm --prefix web ci`. The helper reads `web/node_modules/@babel/parser` (currently 7.29.9); a missing parser or Node exits with a prerequisite error. It never installs anything in the original PC project and never evaluates or imports PC product modules.

```powershell
python -m unittest scripts.test_pc_parity_inventory -v
python scripts/pc-parity-inventory.py --generate
python scripts/pc-parity-inventory.py --check
```

`--source-root`, `--license-file`, `--notices-file`, `--repo-root`, `--baseline`, and `--inventory` override paths for independent small fixtures or a later pinned source snapshot. Generation refuses output outside the new repository or inside the PC/provenance roots, and refuses overwriting the original baseline.

## Exact source and provenance boundary

The fixed read-only UI tree is `C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui`. The full-tree manifest includes `src` (reference tests included), `public`, `scripts`, `test`, and root `package.json`, `package-lock.json`, `.umirc.js`, `jest.config.js`, `.npmrc`. Tests, script tooling, and assets remain hash entries even when they have not been copied or analyzed as UI techniques.

Directory names excluded at every level are `.git`, `.umi`, `.umi-production`, `node_modules`, `dist`, `build`, `coverage`, `.cache`, `__pycache__`, `.pytest_cache`. Unlisted root paths lie outside this fixed project boundary. The original PC repository `LICENSE` (AGPL-3.0) and sibling prepared workspace `THIRD_PARTY_NOTICES.md` each have a separate provenance root and exact byte hash; third-party material is not assigned a blanket AGPL license. Installed Java/Python runtime and pinned core snapshots are separate identities and are untouched. Repository HEAD alone cannot identify this prepared/ignored UI workspace or installed runtime build.

File hashes use exact bytes; CRLF and LF are different provenance. Each root fingerprint is SHA-256 of sorted relative path + NUL + file SHA-256 + LF. `--check` recomputes the whole boundary, including newly added files, before accepting a matrix.

## Schema and planning joins

`schemaVersion: 1` separates immutable extraction anchors (`sourceRoots`, `analysis`, `imports`, plus entry `id`, `kind`, `parentId`, `sourceGroups`, `source`, `declaration`) from manually supplied evidence (`params`, `output`, `restore`, `implementation`, `comparisonCases`, `platforms`, `unresolved`, and row `status`). `pc` carries observed group/entry/subtechnique names for later curation. IDs are `pc-` plus 24 hex characters from SHA-256 of declaration kind + source-relative file + symbol/entry AST path. They do not depend on timestamps or line endings. AST paths distinguish identical local variable names in separate scopes; inserting/reordering declarations can change paths and requires an explicit evidence migration.

The stored JSON uses an exact `entryDefaults` contract containing pending-only sections, empty evidence/cases, all three pending platform states, and the shared runtime-parity unresolved reason. Entries store only overrides of those shared fields; immutable source/declaration anchors remain in every entry. Expand missing dictionary fields recursively from `entryDefaults`; arrays and scalars replace rather than concatenate, so explicit `unresolved: []` clears the inherited unresolved list. `--check` first validates the exact pending-only defaults contract, then expands full rows before all source/evidence/verified-state checks. A changed defaults object cannot silently mark rows verified or remove a platform. One compact entry/import per line limits repeated blanks while retaining useful Git diffs. Consumers counting states must expand defaults; absent `status`/`platforms` in stored rows means pending, never verified.

`parentId` retains nested registry/navigation relationships. `analysis.navigationRoots` combines informational baseline roots with lazy-root AST declarations. `imports` records eager imports, reexports, literal lazy imports, and `require`, retaining source expression/line and resolved target. Relative imports and Umi `@/` source aliases resolve against the manifest; package imports and unsupported/computed/missing targets remain explicit graph boundaries. `reachableFiles` follows resolved edges from `src/pages/index.js` and `.umirc.js`; `sourceGroups` follows each navigation root independently, so a shared engine can belong to several PC groups. These are possible source dependencies, not proof that a runtime invokes every branch.

The AST helper extracts named tab/menu/navigation/route/options/spec/default/settings/seed/restore/schema/method registries; nested literal entries; parameter objects with defaults, options, ranges, validation expressions; JSX tabs/routes/options/controls and handlers; lazy roots; and render/save/restore/normalization behavior locations. Parameter `params.observed` retains literal defaults and option values, while dynamic validators/options remain `{dynamic:true, expression:...}`. `restore.evidence` links matching parameter keys to restore declarations, and retains settings/seed source locations. `output.evidence` points to JSX or behavior declarations. These are source observations, not verified runtime semantics.

Use entry IDs and parent/import edges to start a technique plan, then inspect the referenced file/line/expression for full parameter and restore behavior. `implementation.sources` must eventually link actual files in this new repository; it starts empty. Existing module associations may be added only to `implementation.informationalCorrespondence`. Comparison cases and device/browser evidence must establish the whole selected workflow before a row can become verified.

Dynamic spreads, generated JSX labels/options, computed imports, and syntax errors each retain explicit pending rows. A `file-review` row for every analyzed source retains the unanalysed behavior and runtime-generated scope that AST declarations cannot prove. Reference tests/scripts/assets outside UI analysis still appear in `analysis.provenanceOnlyFiles`. Parse errors are not a clean parse: generation retains their file/line/message and continues other files; `--check` accepts their explicit pending presence but rejects their removal. No leaf count is described as a complete technique count.

## Evidence rules and updating the matrix

All referenced evidence has `{root, path, sha256}`, with optional source `line`/`endLine`; roots are `ui`, `license`, `notices`, and `new`. Paths are relative, confined to their root, and hashes must match real files. The checker validates evidence even for pending rows, rejects duplicate or missing extraction IDs, and prevents changing source hashes/locations/declarations to hide a dynamic expression or parse failure.

States are `pending`, `in-progress`, `verified`. A verified row must have no unresolved scope; verified `params`, `output`, `restore`, and `implementation` sections with descriptions and real evidence; explicit `params.definition`, `params.defaults` and `params.ranges` objects (record absent/defaultless/unbounded inputs explicitly); output render and operations; restore semantics; new-repository implementation source files; and comparison cases containing unique `id`, `input`, `pcExpected`, and evidence. It must also have all three platform states verified and hashed JSON passing artifacts. A platform cannot be verified while the row remains incomplete.

Each platform artifact has this shape:

```json
{
  "entryId": "pc-<existing-entry-id>",
  "platform": "web",
  "status": "passed",
  "cases": [
    {"id": "case-id", "input": {}, "pcExpected": {}, "actual": {}, "status": "passed"}
  ]
}
```

Artifact entry/platform identities must match, every matrix comparison case must be covered on every platform, and input/PC expected/actual JSON must match the case without treating booleans as numbers. This checks the artifact contract and provenance; it does not itself run browser/device comparisons or establish that a human-recorded artifact is true. Those runs belong to later technique plans.

**Generation creates fresh pending evidence fields and overwrites its target.** Once manual evidence exists, generate to a new `--inventory` path under the new repository, review changes, and migrate evidence by unchanged IDs after reviewing changed source hashes. Keep the reviewed matrix and evidence artifacts together in Git; never regenerate over a reviewed matrix expecting manual fields to survive. `--check` reads without modifying any matrix, evidence file, source, installed runtime, or core snapshot.
