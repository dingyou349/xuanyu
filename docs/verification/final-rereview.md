- Calendar bug from descending `prevDays` tail extraction — **ADDRESSED** (`web/src/ModuleResults.tsx:360-388`). The fix takes `prev.slice(0, Number(first.dayOfWeek)).reverse()`, so descending preceding dates are rendered chronologically in the leading grid slots; for the fixture's Monday start, the first muted cell is the real `1989-12-31` (`31`). The regression at `web/tests/modules.test.tsx:366-373` asserts that cell and retains the real `1990-01-01` lunar value.

- Check: `final-fix-calendar-report.md` records the required RED focused run (`60 tests | 1 failed`, expected `31`, received `26`) and the GREEN focused run (`60 passed`), matching the changed assertion and production fix.
- Check: `final-fix-calendar-report.md` records the full web regression as `15` files and `129` tests passed, TypeScript typecheck exit `0`, and production build exit `0`; the fix diff is limited to the calendar implementation, its focused regression, and the report.

### New Breakage in the Fix Diff

None. No new Critical or Important breakage is visible in `web/src/ModuleResults.tsx:356-403` or `web/tests/modules.test.tsx:366-374`.

### Out-of-Scope Observations

None.

### Verdict

**Fix round: All findings addressed, no new Critical/Important breakage.**
