/**
 * chart_obj 26 键聚合测试：金标 objects 去掉 Java DTO 注入的 `LifeMasterDeg74`
 * （`BaZi.java:410 genLifeMasterDeg` / `ChartController.java:107`，属契约层 Java 追加，
 * 与 `nongli` 同层，不属 Python `getChartObj()` 的 26 键）。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

const oldBlock = [
  '        let mut golden = golden_all.clone();',
  '        golden.as_object_mut().expect("golden obj").remove("nongli");',
].join('\n');
const newBlock = [
  '        let mut golden = golden_all.clone();',
  '        {',
  '            let g = golden.as_object_mut().expect("golden obj");',
  '            g.remove("nongli");',
  '            // Java DTO 追加：`BaZi.genLifeMasterDeg`（`ChartController.java:107`）把',
  '            // `LifeMasterDeg74` 插进 `chart.objects`；它不属于 Python `getChartObj()` 的 26 键。',
  '            let mut objects = g["objects"].as_array().cloned().unwrap_or_default();',
  '            objects.retain(|o| o["id"].as_str() != Some("LifeMasterDeg74"));',
  '            g["objects"] = Value::Array(objects);',
  '        }',
].join('\n');
if (!t.includes('LifeMasterDeg74')) {
  if (!t.includes(oldBlock)) throw new Error('[miss] golden trim block');
  t = t.replace(oldBlock, newBlock);
} else {
  console.log('[skip] LifeMasterDeg74 trim already present');
}
writeFileSync(p, t, 'utf8');
console.log('[patch] aggregate test Java DTO trim');
