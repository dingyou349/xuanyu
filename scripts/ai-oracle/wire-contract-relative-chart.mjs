import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// relative_result：补 chart 键（26 键，无 Java 追加项）
const anchor = '    out.insert(\n        "aspects".into(),';
if (!t.includes('relative chart')) {
  if (!t.includes(anchor)) throw new Error('[miss] aspects anchor');
  const insert = [
    '    // 关系盘每侧 `chart` = Python `helper.getChartObj` 的 `perchart.getChartObj()`（26 键；',
    '    // `synastry`/`composite` 无 Java 侧 `nongli`/`LifeMasterDeg74` 追加）。',
    '    out.insert("chart".into(), pc.chart_obj().map_err(engine_err)?); // relative chart',
    anchor,
  ].join('\n');
  t = t.replace(anchor, insert);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] relative chart wired');

// 摘 synastry/composite 官方 ignore
const lines = t.split('\n');
const targets = [
  '    #[ignore = "synastry 的 inner/outer `chart` 键待 rust/kinperchart Phase-2（chart_obj）"]',
  '    #[ignore = "composite 的 `chart` 键待 rust/kinperchart Phase-2（chart_obj）"]',
];
const kept = lines.filter((line) => !targets.includes(line.trimEnd()));
let out = kept.join('\n');
writeFileSync(p, out, 'utf8');
console.log('[patch] ignores removed:', lines.length - kept.length);
