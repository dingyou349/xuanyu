/** chart_obj 26 键收口：缺清单清空后改为 Ok(Value)，保留缺口 Err 机制。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

const start = t.indexOf('    let missing = [');
if (start < 0) { console.log('[skip] missing block 已收口'); process.exit(0); }
const endMarker = '    ))\n}\n';
const end = t.indexOf(endMarker, start);
if (end < 0) throw new Error('[miss] Err tail');

const replacement = [
  '    // 26 键全部移植完成（2026-10-20；su28Virtual + timerStar + sunRiseTime/sunSetTime 收口）。',
  '    // 保留缺口 Err 机制：将来若有新键未移植，加入 `missing` 即回到 Err（禁止 null/[] 占位）。',
  '    let missing: Vec<&str> = Vec::new();',
  '    if !missing.is_empty() {',
  '        return Err(format!("chart_obj 未移植：{}（禁止占位）", missing.join("、")));',
  '    }',
  '    Ok(Value::Object(out))',
  '}',
  '',
].join('\n');

t = t.slice(0, start) + replacement + t.slice(end + endMarker.length);
writeFileSync(p, t, 'utf8');
console.log('[patch] chart_obj.rs 26-key finish');
