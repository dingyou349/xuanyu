/** 去掉 beidou 测试的 sidereal 跳过（sidereal 支持已落）。 */
import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const skip = `        // 恒星黄道（Sidereal）用例需 ayanamsa 模式（crate 未移植，SIDEREAL_ONLY 缺口）→ 跳过。
        if case["request"]["params"]["zodiacal"].as_i64().unwrap_or(0) != 0 {
            continue;
        }
`;
t = t.replace(skip, '');
writeFileSync(p, t);
console.log('[ok] sidereal skip removed');
