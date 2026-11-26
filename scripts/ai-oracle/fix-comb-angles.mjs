import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const anchor = '        let current = obj["lon"].as_f64();';
const neu = [
  '        // 角点：Python 构造期与 reinit 期都用**未换位**的角度（synastry 换轴在 reinit 之后），',
  '        // 故角点只查构造期 lon，不查换轴后的值。',
  '        let is_angle = ["Asc", "MC", "Desc", "IC"].contains(&id.as_str());',
  '        let current = if is_angle { None } else { obj["lon"].as_f64() };',
].join('\n');
if (!t.includes('let is_angle =')) {
  if (!t.includes(anchor)) throw new Error('[miss] current line');
  t = t.replace(anchor, neu);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] angle flags initial-only');
