/** 摘掉四键测试的 #[ignore]（RA 已按源码修正）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const fns = [
  'fixed_stars_67_match_golden',
  'fixed_star_su28_match_golden',
  'beidou_beiji_match_golden',
  'stars_match_golden',
];
let removed = 0;
for (const fn of fns) {
  const re = new RegExp(`#\\[ignore = "[^"]*"\\]\\n(?=fn ${fn}\\()`);
  if (re.test(t)) {
    t = t.replace(re, '');
    removed += 1;
  }
}
writeFileSync(p, t);
console.log('[ok] un-ignored', removed, 'tests');
