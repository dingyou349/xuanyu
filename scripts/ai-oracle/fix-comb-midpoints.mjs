import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const anchor = '    for obj in objects.iter_mut() {\n        let Some(id) = obj["id"].as_str().map(str::to_string) else { continue };\n        let current = obj["lon"].as_f64();';
if (!t.includes('const MIDDLE_POINTS: [&str; 3]')) {
  if (!t.includes(anchor)) throw new Error('[miss] comb loop');
  const neu = [
    '    // `Python setupSpecial` 只对 `objs`(=objlists 24) 与 4 角点执行；中点不在其列。',
    '    const MIDDLE_POINTS: [&str; 3] = ["MoonSun", "SaturnMars", "JupiterVenus"];',
    '    for obj in objects.iter_mut() {',
    '        let Some(id) = obj["id"].as_str().map(str::to_string) else { continue };',
    '        if MIDDLE_POINTS.contains(&id.as_str()) {',
    '            continue;',
    '        }',
    '        let current = obj["lon"].as_f64();',
  ].join('\n');
  t = t.replace(anchor, neu);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] skip midpoints in viaCombusta');
