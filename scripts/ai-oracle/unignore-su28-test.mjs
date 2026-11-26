/** 摘掉 fixedStarSu28 测试的 ignore（两锚点 ra 已验证 = 金标）。 */
import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
t = t.replace(/#\[ignore = "fixedStarSu28[^"]*"\]\n/, '');
writeFileSync(p, t);
console.log('[ok] su28 test un-ignored');
