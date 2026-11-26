import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const old = [
  '    // 关系盘每侧 `chart` = Python `helper.getChartObj` 的 `perchart.getChartObj()`（26 键；',
  '    // `synastry`/`composite` 无 Java 侧 `nongli`/`LifeMasterDeg74` 追加）。',
  '    out.insert("chart".into(), pc.chart_obj().map_err(engine_err)?); // relative chart',
  '    if let Some(asc_lon) = asc_sign_lon {',
  '        if let Some(chart) = out.get_mut("chart") {',
  '            override_house_rulers(chart, asc_lon);',
  '        }',
  '    }',
].join('\n');
const neu = [
  '    // 关系盘每侧 `chart`（26 键；无 Java 侧 nongli/LifeMasterDeg74 追加）由调用方按',
  '    // Python 的「reinit 快照」时序构造后传入（synastry 换轴前取，composite reinit 后取）。',
  '    out.insert("chart".into(), chart);',
].join('\n');
if (!t.includes('    out.insert("chart".into(), chart);')) {
  if (!t.includes(old)) throw new Error('[miss] leftover block');
  t = t.replace(old, neu);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] leftover cleanup');
