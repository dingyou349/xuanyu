import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) astrology：TODO 段替换为真实 chart 组装（26 键 + Java nongli）
const todoStart = t.indexOf('    // TODO(Phase-2)：chart_obj() 的 26 键就绪后：');
if (todoStart < 0) throw new Error('[miss] TODO block');
const todoEnd = t.indexOf('    out.insert("predictives"', todoStart);
if (todoEnd < 0) throw new Error('[miss] TODO end');
const chartAssembly = [
  '    // `chart`：26 键（`kinperchart::chart_obj()`）+ Java DTO 追加的 `nongli`（金标 27 键）。',
  '    // Java 侧另有 `LifeMasterDeg74` 注入 `chart.objects`（`BaZi.java:410`），待 Lead 裁决归属。',
  '    let mut chart = pc.chart_obj().map_err(engine_err)?;',
  '    let core = horosa_lib::metaphysics_engine::compute_java_bazi(&args).map_err(engine_err)?;',
  '    let nongli = astrostudycn::shared_bazi::java_nongli(&args, &core).map_err(engine_err)?;',
  '    if let Some(map) = chart.as_object_mut() {',
  '        map.insert("nongli".into(), nongli);',
  '    }',
  '    out.insert("chart".into(), chart);',
  '',
].join('\n');
t = t.slice(0, todoStart) + chartAssembly + t.slice(todoEnd);

// 2) relative_result（synastry/composite 每侧）：补 chart 键（26 键，无 nongli）
const relAnchor = '    out.insert(\n        "aspects".into(),';
if (!t.includes('relative chart')) {
  if (!t.includes(relAnchor)) throw new Error('[miss] relative aspects anchor');
  const relChart = [
    '    // 关系盘每侧 `chart` = Python `helper.getChartObj` 的 `perchart.getChartObj()`（26 键，无 nongli）。',
    '    out.insert("chart".into(), pc.chart_obj().map_err(engine_err)?); // relative chart',
    relAnchor,
  ].join('\n');
  t = t.replace(relAnchor, relChart);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] contract chart wiring');
