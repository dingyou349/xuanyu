/** 去掉 +08:00 过滤：全 19 例端到端验证（检验弧分量化是否清零 base drift）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/enriched_objects.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const oldLine = [
  '        if case["request"]["params"]["zone"].as_str() != Some("+08:00") {',
  '            continue;',
  '        }',
].join('\n');
if (!t.includes(oldLine)) {
  console.log('[skip] filter already removed');
} else {
  t = t.replace(oldLine, '        // 全 19 例（含非 +08:00）：经纬度弧分量化后应全部对齐。');
  t = t.replace(
    '    println!("astrology: enriched_objects 15 键 × {checked} 个星体逐字段一致（+08:00 用例）");',
    '    println!("astrology: enriched_objects 15 键 × {checked} 个星体逐字段一致（全 19 例）");',
  );
  writeFileSync(p, t);
  console.log('[ok] zone filter removed');
}
