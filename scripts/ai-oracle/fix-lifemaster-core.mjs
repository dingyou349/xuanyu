import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
t = t.replace('fn inject_life_master_deg(chart: &mut Value, nongli: &Value) -> Result<(), ContractError> {',
  'fn inject_life_master_deg(chart: &mut Value, core: &Value) -> Result<(), ContractError> {');
t = t.replace('    let time_branch = nongli["bazi"]["time"]["branch"]["cell"]\n        .as_str()\n        .unwrap_or("");',
  '    // 四柱时支：`compute_java_bazi` 的 `bazi.fourColumns.time.branch.cell`（与 Java FourColumns 同源）。\n    let time_branch = core\n        .pointer("/bazi/fourColumns/time/branch/cell")\n        .and_then(Value::as_str)\n        .unwrap_or("");');
t = t.replace('inject_life_master_deg(&mut chart, &nongli)?;', 'inject_life_master_deg(&mut chart, &bazi_core)?;');
writeFileSync(p, t, 'utf8');
console.log('[patch] lifemaster time branch from core');
