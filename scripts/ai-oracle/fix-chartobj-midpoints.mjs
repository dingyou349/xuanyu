import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const old = '    for obj in objects.iter_mut() {\n        let Some(ra) = obj["ra"].as_f64() else { continue };';
const neu = '    // `LIST_MIDDLE_POINTS`（`const.py:507`）不在 `LIST_ALL_POINTS` 里，Python 不给它们 su28。\n    const MIDDLE_POINTS: [&str; 3] = ["MoonSun", "SaturnMars", "JupiterVenus"];\n    for obj in objects.iter_mut() {\n        if obj["id"].as_str().is_some_and(|id| MIDDLE_POINTS.contains(&id)) {\n            continue;\n        }\n        let Some(ra) = obj["ra"].as_f64() else { continue };';
if (!t.includes('MIDDLE_POINTS')) {
  if (!t.includes(old)) throw new Error('[miss] assign loop');
  t = t.replace(old, neu);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] skip middle points in assign_su28');
