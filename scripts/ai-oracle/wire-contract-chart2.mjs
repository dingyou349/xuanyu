/**
 * 契约层 chart 接线（健壮版，按行定位；文件可能混有 CRLF）：
 *   1. `relative_result`（synastry/composite 每侧）补 `chart`（26 键）
 *   2. `astrology` 补 `chart`（26 键 + Java `nongli`）
 *   3. 摘 synastry/composite 官方 `#[ignore]`
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
const lines = readFileSync(p, 'utf8').split(/\r?\n/);

// —— 1) relative_result：在 aspects 的 out.insert 前插 chart ——
let relInserted = false;
for (let i = 0; i + 1 < lines.length; i++) {
  if (lines[i].trim() === 'out.insert(' && lines[i + 1].trim() === '"aspects".into(),') {
    // 仅处理 relative_result 内那处：检查前文 40 行内出现 fn relative_result
    let inRelative = false;
    for (let j = Math.max(0, i - 60); j < i; j++) {
      if (lines[j].includes('fn relative_result')) inRelative = true;
      if (lines[j].includes('fn angles_sorted_by_lon')) inRelative = false;
    }
    if (inRelative && !relInserted) {
      lines.splice(
        i,
        0,
        '    // 关系盘每侧 `chart` = Python `helper.getChartObj` 的 `perchart.getChartObj()`（26 键；',
        '    // `synastry`/`composite` 无 Java 侧 `nongli`/`LifeMasterDeg74` 追加）。',
        '    out.insert("chart".into(), pc.chart_obj().map_err(engine_err)?); // relative chart',
      );
      relInserted = true;
      break;
    }
  }
}
if (!relInserted) throw new Error('[miss] relative aspects insert');

// —— 2) astrology：删除 TODO 段，在 predictives 前插 chart+nongli ——
const todoStart = lines.findIndex((line) => line.trim().startsWith('// TODO(Phase-2)'));
if (todoStart >= 0) {
  let todoEnd = todoStart;
  while (todoEnd < lines.length && !lines[todoEnd].includes('// 现状：chart_obj() 仍 Err')) todoEnd++;
  lines.splice(todoStart, Math.min(todoEnd - todoStart + 1, lines.length - todoStart));
}
const predictiveLine = lines.findIndex((line) =>
  line.includes('out.insert("predictives".into(), western_predictives'),
);
if (predictiveLine < 0) throw new Error('[miss] predictives line');
if (!lines.some((line) => line.includes('// astro chart 26+nongli'))) {
  lines.splice(
    predictiveLine,
    0,
    '    // [`chart`] 26 键（`kinperchart::chart_obj()`）+ Java DTO 追加 `nongli`（金标 27 键）； // astro chart 26+nongli',
    '    let mut chart = pc.chart_obj().map_err(engine_err)?;',
    '    let bazi_core = horosa_lib::metaphysics_engine::compute_java_bazi(&args).map_err(engine_err)?;',
    '    let nongli = astrostudycn::shared_bazi::java_nongli(&args, &bazi_core).map_err(engine_err)?;',
    '    if let Some(map) = chart.as_object_mut() {',
    '        map.insert("nongli".into(), nongli);',
    '    }',
    '    out.insert("chart".into(), chart);',
  );
}

// —— 3) 摘 synastry/composite 官方 ignore ——
const targets = new Set([
  '    #[ignore = "synastry 的 inner/outer `chart` 键待 rust/kinperchart Phase-2（chart_obj）"]',
  '    #[ignore = "composite 的 `chart` 键待 rust/kinperchart Phase-2（chart_obj）"]',
]);
const kept = lines.filter((line) => !targets.has(line.trimEnd()));
writeFileSync(p, kept.join('\n'), 'utf8');
console.log('[patch] contract chart wiring done; ignores removed =', lines.length - kept.length);
