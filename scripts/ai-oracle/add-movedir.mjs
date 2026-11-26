/** 补 movedir（缺失时按 lonspeed 推 Python `movement()`）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/enrich_all.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const anchor = [
  '        // 燃烧之路（Intp_Apog/Dark Moon/Juno 等非七政体）：命中才加键',
].join('\n');
const add = [
  '        // 移动方向（Python `setupPlanets`: `planet.movedir = planet.movement()`）',
  '        if !map.contains_key("movedir") {',
  '            let speed = obj.lonspeed;',
  '            let movedir = if speed.abs() < 0.0003 {',
  '                "Stationary"',
  '            } else if speed > 0.0 {',
  '                "Direct"',
  '            } else {',
  '                "Retrograde"',
  '            };',
  '            map.insert("movedir".into(), json!(movedir));',
  '        }',
  anchor,
].join('\n');
if (!t.includes('map.contains_key("movedir")')) {
  if (!t.includes(anchor)) {
    console.error('[miss] anchor');
    process.exit(1);
  }
  t = t.replace(anchor, add);
  writeFileSync(p, t);
  console.log('[ok] movedir fallback');
} else {
  console.log('[skip] present');
}
