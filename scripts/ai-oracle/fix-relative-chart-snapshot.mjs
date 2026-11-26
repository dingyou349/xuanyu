/**
 * 关系盘 chart 段最终口径：
 *   Python `getChartObj` 在被调时刻直接序列化 `perchart.chart`，而**逐对象的富化字段**
 *   （aboveHorizon/wholeSignHouse/ofSect/ruleHouses/exaltHouse…）与 `house.ruler/exalt`
 *   是 `reinit()` 当时算好的快照。synastry 的 reinit 在轴点换位之前
 *   （`chartsynastry.py:31-42`）⇒ 必须先 `chart_obj()` 再换轴，最后只把四个轴点的
 *   lon/sign/signlon 改写为换位后的值（`relocate` 语义：antisciaPoint 等不重算）。
 *   composite 的 reinit 在轴点中点之后，直接取当前 `chart_obj()`。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let lines = readFileSync(p, 'utf8').split(/\r?\n/);

// 1) 删除上一版 override_house_rulers + 表
const tableStart = lines.findIndex((line) => line.includes("/// flatlib `House.ruler/exalt` 表"));
if (tableStart >= 0) {
  let end = tableStart;
  while (end < lines.length && lines[end].trim() !== '}') end++;
  // 删到该函数结束的下一空行
  lines.splice(tableStart, end - tableStart + 2);
}

// 2) relative_result 签名：asc_sign_lon -> chart
const sig = lines.findIndex((line) => line.trim() === 'asc_sign_lon: Option<f64>,');
if (sig < 0) throw new Error('[miss] asc_sign_lon param');
lines[sig] = '    chart: Value,';

// 3) relative_result 内：直接插 chart
const chartLine = lines.findIndex((line) => line.includes('// relative chart'));
if (chartLine < 0) throw new Error('[miss] relative chart insert');
// 删掉 chart_obj 行 + override 块（从 chart 行起共若干行）
let removeEnd = chartLine;
while (removeEnd < lines.length && !lines[removeEnd].includes('override_house_rulers(chart, asc_lon);')) removeEnd++;
removeEnd += 1; // 到 if 块开始？下面再处理闭合
// 定位整个 if 块结束（下一行以 '    }' 且再下一行 '    }'）
while (removeEnd < lines.length && lines[removeEnd].trim() !== '}') removeEnd++;
while (removeEnd < lines.length && lines[removeEnd].trim() !== '}') removeEnd++;
lines.splice(chartLine, removeEnd - chartLine + 1, '    out.insert("chart".into(), chart);');

// 4) synastry：reinit 后先取 chart 快照；换轴后 patch 角度
const reinitLine = lines.findIndex((line) => line.includes('outer.reinit().map_err(engine_err)?;'));
if (reinitLine < 0) throw new Error('[miss] synastry reinit');
if (!lines.some((line) => line.includes('let mut inner_chart = inner.chart_obj()'))) {
  lines.splice(
    reinitLine + 1,
    0,
    '',
    '    // Python `getChartObj` 的逐对象富化字段是 `reinit()` 当时的快照（synastry 的 reinit 在换轴之前）。',
    '    let mut inner_chart = inner.chart_obj().map_err(engine_err)?;',
    '    let mut outer_chart = outer.chart_obj().map_err(engine_err)?;',
  );
}
// 换轴循环结束后 patch 角度
let angleEnd = lines.findIndex((line) => line.includes('outer.relocate_angle(id, lon);'));
if (angleEnd < 0) throw new Error('[miss] synastry angle relocation');
// 找到该循环右括号后
while (angleEnd < lines.length && lines[angleEnd].trim() !== '}') angleEnd++;
if (!lines.some((line) => line.includes('patch_angle_objects(&mut inner_chart'))) {
  lines.splice(
    angleEnd + 1,
    0,
    '',
    '    // 轴点换位后只改 4 个轴对象的 lon/sign/signlon（Python `relocate` 语义，其余富化字段保持 reinit 快照）。',
    '    patch_angle_objects(&mut inner_chart, &inner);',
    '    patch_angle_objects(&mut outer_chart, &outer);',
  );
}
// 调用点换参数
const callInner = lines.findIndex((line) => line.includes('relative_result(&inner, &inner_data, false, angle_lon'));
if (callInner < 0) throw new Error('[miss] synastry inner call');
lines[callInner] = '    let mut inner_out = relative_result(&inner, &inner_data, false, inner_chart)?;';
const callOuter = lines.findIndex((line) => line.includes('relative_result(&outer, &outer_data, false, angle_lon'));
if (callOuter < 0) throw new Error('[miss] synastry outer call');
lines[callOuter] = '    let mut outer_out = relative_result(&outer, &outer_data, false, outer_chart)?;';

// 5) composite：直接当前 chart
const compCall = lines.findIndex((line) => line.includes('relative_result(&inner, &inner_data, true, None)'));
if (compCall < 0) throw new Error('[miss] composite call');
lines[compCall] = '    Ok(Value::Object(relative_result(';
lines.splice(
  compCall + 1,
  0,
  '        &inner,',
  '        &inner_data,',
  '        true,',
  '        inner.chart_obj().map_err(engine_err)?,',
  '    )?))',
);
// 原行剩余符号 `?))` 在下一行？检查并清理
const after = compCall + 6;
if (lines[after] && lines[after].trim() === '?))') lines.splice(after, 1);

// 6) 追加 patch_angle_objects
const anchor = lines.findIndex((line) => line.includes('// ────────────────────────── synastry / composite'));
const helper = [
  '',
  '/// 轴点换位后同步 `chart.objects` 里 4 个轴对象的 lon/sign/signlon（其余字段保持 reinit 快照）。',
  'fn patch_angle_objects(chart: &mut Value, pc: &kinperchart::PerChart) {',
  '    let Some(objects) = chart.get_mut("objects").and_then(Value::as_array_mut) else { return };',
  '    let source = pc.chart()["chart"]["objects"].as_array().cloned().unwrap_or_default();',
  '    for id in ANGLE_IDS {',
  '        let Some(angle) = source.iter().find(|obj| obj["id"].as_str() == Some(id)) else { continue };',
  '        let Some(target) = objects.iter_mut().find(|obj| obj["id"].as_str() == Some(id)) else { continue };',
  '        for key in ["lon", "sign", "signlon"] {',
  '            target[key] = angle[key].clone();',
  '        }',
  '    }',
  '}',
  '',
].join('\n');
if (anchor < 0) throw new Error('[miss] section anchor');
lines.splice(anchor, 0, helper);

writeFileSync(p, lines.join('\n'), 'utf8');
console.log('[patch] relative chart snapshot semantics wired');
