/** 只有 su28 家族套 ±0.004；fixedStars(67)/beidou/beiji 用 Swiss 原值（金标实测）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 67 星：改回 Swiss 原值
t = t.replace('        let ra = ra_with_python_delta(eq[0], Some(id), year);\n        unique.insert(', '        // `fixedStars`(67) **不套** ±0.004（金标实测 Algenib ra == Swiss 原值）。\n        let ra = eq[0];\n        unique.insert(');
// beidou/beiji：改回 Swiss 原值
t = t.replace('            "ra": ra_with_python_delta(eq[0], Some(id), year),', '            // `beidou/beiji` 同样**不套** ±0.004（金标实测 Dubhe ra == Swiss 原值）。\n            "ra": eq[0],');

writeFileSync(p, t);
console.log('[ok] delta only for su28');
