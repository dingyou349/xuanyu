> **历史版本说明。** 本文保留 Web 0.3.0 基础阶段的操作及功能描述，当前运行和发布见 [Web README](README.md)。

# Horosa shared web · 0.3.0

React / TypeScript mobile-first application, ivory/navy palette. The public `/modules` catalog drives grouped/searchable selection and typed option forms for 39 fixed core modules. Its constraints, defaults and numeric choice values are preserved in `params.options`. If discovery fails, only the three established basic modules are available. Catalog coverage describes core capabilities, not completion of all desktop menus; six-ren four lessons/three transmissions and other unmigrated features remain outside this release.

Structured results use actual palace, section, star, midpoint/aspect, progression, calendar and geomancy fields. India, harmonic and prediction charts draw validated numeric positions with React SVG; imported SVG/HTML is never inserted. Three-dimensional charts project actual lon/lat/dist body and orbit samples, with pointer/keyboard rotation, zoom, reset, center labels and a coordinate table. Long arrays and text expand on demand, and full escaped raw results remain available. Small screens separate input and result steps and allow table scrolling. Motion is user controlled and reduced-motion preferences remove transitions.

Calculation is anonymous and transient until an explicit save. Users can save locally, to their account's cloud archive, or both; each outcome is reported separately. The local IndexedDB archive supports reopening, search, label/notes edits, deletion and JSON backup/import without login. Login never uploads local records. Anonymous/local results and detached pending saves survive login/logout/account changes; account-owned cloud views/caches and AI state are invalidated, and stale cloud replies cannot populate another account.

Cloud archives and AI source selection load `/charts/summaries` calculation metadata plus recordType/notes/settings/revision/updatedAt; selecting an archive entry loads `/charts/{id}` with its full result. Tagged summaries additionally carry `calculationFormat:'pc-v1'`, without result/restore LOBs. Existing normalized records retain their absent-marker contract. Complete tagged PC bundles preserve source inputs, responses and encoded context through local/cloud copies and backups. Opening a `pc-v1` natal archive mounts its retained source workbench directly in the application's React 19 tree; the PC iframe and its message channel are no longer used. The workbench retains a compatibility adapter for source controls and the original source provenance. Native-device validation remains outstanding.

Production browser builds cache only the same-origin static shell/assets so explicitly saved local normalized and complete `pc-v1` records can reopen offline. API/auth/cloud/payment/AI calls are not cached. Development pages and native packaged WebViews do not register that service worker; native pages load their bundled resources. Offline viewing does not provide offline calculation.

The AI screen selects 1–4 owned saved charts and shows server-produced compact JSON **text** facts containing independent `inputs` and `result`. Truncation is explicit. A new preview hash, source selection or follow-up parent resets sharing consent. Submission sends that exact hash and `shareConfirmed:true` only after confirmation. Provider/model labels come solely from authenticated status; an unconfigured service blocks submission. Accepted 202 tasks are queried until terminal; cancellation/deletion uses DELETE. Poll errors offer a read-only status query; failed jobs require explicit preparation and a new confirmed submission. Only succeeded owned jobs offer follow-ups. Facts and outputs render as escaped plain text. No model, URL or key is chosen or stored in the browser.

Accounts, membership/orders, official payment flows and admin user/product controls retain the existing API and native bridge protocol.

From this directory:

```powershell
npm ci
npm run dev
npm test
npm run test:unit
npm run test:ui
npm run typecheck
npm run build
```

`npm test` runs both Vitest projects: `unit` (node + fetch shim, pure algorithm/contract/Oracle assertions) and `ui` (jsdom + Testing Library, panels and interactions). Use `npm run test:unit` for the fast inner loop, `npm run test:changed` for edited files, and `npx vitest run --shard=2/4` to split the full suite across CI runners. Each test file is assigned to a project automatically based on whether it (or a relative dependency) touches the DOM.

`npm run typecheck` and `npm run build` share the TypeScript incremental cache in `node_modules/.cache/horosa-typecheck.tsbuildinfo`; both still check the source, tests, and Vite configuration. The first run performs a full check. The compiler defaults to an 8 GiB maximum old-space heap for the full project; an explicit `--max-old-space-size` in `NODE_OPTIONS` overrides it. Delete just that cache file to force a fresh check.

Vite binds 127.0.0.1:5173 and proxies `/api` to 127.0.0.1:8088. Packaged output is `dist/`, base `./`. Website production uses a same-origin HTTPS gateway. Build with `VITE_API_BASE_URL=https://your-api.example` for an independent app API, or use the packaged native-config.js containing window.HOROSA_API_BASE_URL. Packaged debug config can set HOROSA_NATIVE_DEBUG=true for a local HTTP endpoint. Release tooling must refuse HTTP and must never set that flag.

The Solid Glass registry stylesheet and its MIT license are kept in `src/solid-glass.css` and `src/solid-glass.LICENSE.txt`. The app imports the scoped `src/styles/v2/solid-glass-adapter.css`, which adapts the material to Horosa's existing themes and controls without applying the upstream global palette. See `DESIGN.md` and `../docs/design-references/apple-ios27-solid-glass.md` for the visual and accessibility decisions.

Sessions are opaque Bearer credentials in sessionStorage; 401 refresh rotates them and logout clears them even if offline. Refresh failures clear the session. Passwords never persist. Public calculation uses the closed `/charts/calculate` and `/pc/operations` routes without Authorization. Cloud CRUD, AI, orders and administration retain account protection; local storage and calculation do not require login. An unauthenticated cloud-save click opens login, retains the pending result and requires another explicit save click after login.

Native request `{id,type,payload}` supports getPlatform, pay, openExternal, archiveExportStart, archiveWrite, archiveFinish, archiveImportStart, archiveRead and archiveCancel. HorosaNative (or HorosaBridge).postMessage receives JSON and replies via bridge.onmessage, horosaReceive or the horosa:native-response CustomEvent. getPlatform advertises archive version 1 and import/export capabilities. Backup transfer uses system pickers, one active handle, ordered 24 KiB raw base64 chunks, a 50 MiB file cap, strict UTF-8 and cancellation; native limits are 120 seconds for the picker, 60 seconds idle and 15 minutes total. Resource close precedes success/EOF; full backup validation precedes durable import. Fixed Android/Harmony origins and bundled resources retain local data across upgrades. Payment success from native never activates membership: `/orders/{id}/sync` and `/me/entitlements` remain authoritative. Browser payment only opens exact official HTTPS hostnames or renders official-shaped codeUrl QR data. Merchant missing errors are shown as returned.

Tests substitute only HTTP/native boundaries and the missing jsdom PointerEvent constructor. `tests/fixtures/module-results.json` contains bounded literal subtrees from the 36 additional actual core responses, with source paths, full source hashes and selection rules in `provenance.json`; the original three result tests remain. Actual cloud provider, merchant settlement and native SDK handoff require provisioned credentials and configuration. The UI's provider tests are local HTTP-contract fixtures, not evidence of a real model call.
