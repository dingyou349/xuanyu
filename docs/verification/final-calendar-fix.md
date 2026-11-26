# Final calendar fix report

Baseline: `3318a24808a0329e7cc0326fcb87235ccd9003bb`.

The final review identified that the calendar fixture's `prevDays` are newest-first (descending): the verified source contains `1989-12-31, 1989-12-30, ..., 1989-12-26`, while `days[0]` is Monday `1990-01-01` with `dayOfWeek: 1`. The old tail index selected `1989-12-26` for the single leading slot. The fix takes `prev.slice(0, dayOfWeek).reverse()`, then maps those actual preceding dates in chronological grid order. With the fixture's Monday start, the leading muted cell is now the real Sunday `31`; the lunar cell for `1990-01-01` remains `初五`.

The focused regression extends `web/tests/modules.test.tsx` and asserts the first grid cell is `calendar-muted` and contains `31`, while retaining the real `1990-01-01` / `初五` and `1990-01-31` checks.

## TDD evidence

RED was observed before the production change:

```powershell
npm --prefix web test -- --run tests/modules.test.tsx
```

Exact failing result:

```text
FAIL tests/modules.test.tsx > calendar uses real dates and lunar cells, not synthetic calendar values
Error: expect(element).toHaveTextContent()
Expected element to have text content:
  31
Received:
  26
Test Files  1 failed (1)
Tests  1 failed | 59 passed (60)
```

(The Vitest summary was `tests/modules.test.tsx (60 tests | 1 failed)`; the command exited 1.)

GREEN after the focused fix:

```powershell
npm --prefix web test -- --run tests/modules.test.tsx
```

```text
Test Files  1 passed (1)
Tests  60 passed (60)
Duration 5.67s
```

Full web regression:

```powershell
npm --prefix web test -- --run
```

```text
Test Files  15 passed (15)
Tests  129 passed (129)
Duration 10.12s
```

TypeScript and production build:

```powershell
npm --prefix web run typecheck
# exit 0; tsc --noEmit

npm --prefix web run build
# exit 0; tsc --noEmit + Vite; 87 modules transformed; built in 1.41s
```

## Hashes

Changed source/test files after the fix:

| Path | Bytes | SHA256 |
| --- | ---: | --- |
| `web/src/ModuleResults.tsx` | 18278 | `50e621de0e66b3fe7575c20d6da2f39cf64ab2aabc9b7a4faf73df9260d2488d` |
| `web/tests/modules.test.tsx` | 19183 | `4ce896779fc0dd03ba56a378f78ba62567486a90538d0a2145f8d8c715c863e0` |

Fixture/provenance used for the regression:

| Path | Bytes | SHA256 |
| --- | ---: | --- |
| `.data/phase2-discovery/calendar.json` | 38051 | `3ba05b0dfb16d65454bda906a4bb548b7d56a64ad5245620459503ce385a7f3c` |
| `web/tests/fixtures/module-results.json` | 598175 | `b408fae0d5de2416846b107bb27bb92c7dd390d93d4764a23cc887667ca6df90` |
| `web/tests/fixtures/provenance.json` | 9751 | `5798a58b051a90b82f02fa86912158f5caa152cd8dcc8fec70e2e05f612d6be4` |

The build output is ignored and was not committed. The latest local build emitted:

| Path | Bytes | SHA256 |
| --- | ---: | --- |
| `web/dist/assets/index-iQDsYML5.js` | 307492 | `e7fcc8a5a6cf733bc9612e77ff641b8e4af75cb24973f73f76dbdac4ae52ae6e` |
| `web/dist/assets/index-C7i5MrFO.css` | 14155 | `2b4d79a44ce31ed286bc7adf08aa553594769f24889093453563445e8004d123` |
| `web/dist/index.html` | 635 | `11a1d15a38f44c0625c31bc909977388715efdcb8f8d761224fb1ccf8b4ee653` |

No backend, scripts, native, service, emulator, provider, or external side effects were used.
