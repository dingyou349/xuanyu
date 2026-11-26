/** 摘掉 beidou 测试的 ignore（已验证 14/14 项全等）。 */
import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
t = t.replace(/#\[ignore = "beidou\/beiji:[^"]*"\]\n/, '');
writeFileSync(p, t);
console.log('[ok] beidou un-ignored');
