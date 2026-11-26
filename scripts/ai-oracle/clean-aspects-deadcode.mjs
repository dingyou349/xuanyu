/** 删除 aspects_by_cat 里委托之后的死代码（原实现残留）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/aspects.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const startMarker = '    return aspects_by_cat_scan(objs, item_a, asp_list, &scan);\n';
const start = t.indexOf(startMarker);
if (start < 0) {
  console.error('[miss] delegate marker');
  process.exit(1);
}
const endMarker = '\n    res\n}\n';
const end = t.indexOf(endMarker, start);
if (end < 0) {
  console.error('[miss] function tail');
  process.exit(1);
}
t = t.slice(0, start + startMarker.length) + '}' + t.slice(end + endMarker.length);
writeFileSync(p, t);
console.log('[ok] dead code removed');
