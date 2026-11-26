/** 删除 synastry_shapes.rs 里已失效的 receptions_matches_synastry_golden（golden inner 是换过 chart 的盘）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/synastry_shapes.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const marker = 'fn receptions_matches_synastry_golden()';
const idx = t.indexOf(marker);
if (idx < 0) {
  console.log('[skip] already removed');
  process.exit(0);
}
// 从该函数的 #[test] 开始，到下一个 #[test] 之前全部删除。
const testAttr = t.lastIndexOf('#[test]', idx);
const nextTest = t.indexOf('#[test]', idx);
if (testAttr < 0 || nextTest < 0) {
  console.error('[miss] boundaries');
  process.exit(1);
}
t = t.slice(0, testAttr) + t.slice(nextTest);
writeFileSync(p, t);
console.log('[ok] removed stale golden-vs-base receptions test');
