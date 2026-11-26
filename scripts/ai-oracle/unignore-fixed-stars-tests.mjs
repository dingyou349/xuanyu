/** 摘掉 fixedStars/stars 测试的 ignore（现均已 19/19）。 */
import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
let n = 0;
for (const fn of ['fixed_stars_67_match_golden', 'stars_match_golden']) {
  const re = new RegExp(`#\\[ignore = "[^"]*"\\]\\n(?=fn ${fn}\\()`);
  if (re.test(t)) {
    t = t.replace(re, '');
    n += 1;
  }
}
writeFileSync(p, t);
console.log('[ok] un-ignored', n);
