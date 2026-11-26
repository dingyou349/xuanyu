/**
 * 关系盘 chart 段最终口径（字符串版，先统一换行）：
 *   synastry：`chart_obj()` 必须在**轴点换位之前**取（Python 富化字段/reinit 快照），
 *   换轴后只改 4 个轴对象的 lon/sign/signlon。
 *   composite：轴点中点→reinit→`chart_obj()`，直接当前态。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// 0) 删除上一版 override 表 + 函数
const tableStart = t.indexOf('/// flatlib `House.ruler/exalt` 表');
if (tableStart >= 0) {
  const fnName = 'fn override_house_rulers(';
  const fnStart = t.indexOf(fnName, tableStart);
  const fnEnd = t.indexOf('\n}\n', fnStart) + 3;
  t = t.slice(0, tableStart) + t.slice(fnEnd);
}

// 1) relative_result 签名
t = t.replace('    asc_sign_lon: Option<f64>,\n', '    chart: Value,\n');

// 2) relative_result 插入 chart
const oldChartBlock = [
  '    out.insert("chart".into(), pc.chart_obj().map_err(engine_err)?); // relative chart',
  '    if let Some(asc_lon) = asc_sign_lon {',
  '        if let Some(chart) = out.get_mut("chart") {',
  '            override_house_rulers(chart, asc_lon);',
  '        }',
  '    }',
].join('\n');
if (!t.includes('    out.insert("chart".into(), chart);')) {
  if (!t.includes(oldChartBlock)) throw new Error('[miss] old chart block');
  t = t.replace(oldChartBlock, '    out.insert("chart".into(), chart);');
}

// 3) synastry：reinit 后取 chart 快照
const reinitAnchor = '    inner.reinit().map_err(engine_err)?;\n    outer.reinit().map_err(engine_err)?;\n';
if (!t.includes('let mut inner_chart = inner.chart_obj()')) {
  if (!t.includes(reinitAnchor)) throw new Error('[miss] synastry reinit');
  t = t.replace(
    reinitAnchor,
    reinitAnchor +
      '\n    // Python `getChartObj` 的逐对象富化字段是 `reinit()` 当时的快照（synastry 的 reinit 在换轴之前）。\n' +
      '    let mut inner_chart = inner.chart_obj().map_err(engine_err)?;\n' +
      '    let mut outer_chart = outer.chart_obj().map_err(engine_err)?;\n',
  );
}

// 4) 换轴循环结束后 patch 角度
const angleTail = [
  '    let original_angles = inner_original.org_angles();',
  '    for id in ANGLE_IDS {',
  '        if let Some(lon) = angle_lon(&original_angles, id) {',
  '            outer.relocate_angle(id, lon);',
  '        }',
  '    }',
  '',
].join('\n');
if (!t.includes('patch_angle_objects(&mut inner_chart')) {
  if (!t.includes(angleTail)) throw new Error('[miss] angle tail');
  t = t.replace(
    angleTail,
    angleTail +
      '    // 轴点换位后只改 4 个轴对象的 lon/sign/signlon（`relocate` 语义，其余富化字段保持 reinit 快照）。\n' +
      '    patch_angle_objects(&mut inner_chart, &inner);\n' +
      '    patch_angle_objects(&mut outer_chart, &outer);\n',
  );
}

// 5) synastry 调用点
t = t.replace(
  'relative_result(&inner, &inner_data, false, angle_lon(&inner.org_angles(), "Asc"))?',
  'relative_result(&inner, &inner_data, false, inner_chart)?',
);
t = t.replace(
  'relative_result(&outer, &outer_data, false, angle_lon(&outer.org_angles(), "Asc"))?',
  'relative_result(&outer, &outer_data, false, outer_chart)?',
);

// 6) composite 调用点
t = t.replace(
  'Ok(Value::Object(relative_result(&inner, &inner_data, true, None)?))',
  'Ok(Value::Object(relative_result(\n        &inner,\n        &inner_data,\n        true,\n        inner.chart_obj().map_err(engine_err)?,\n    )?))',
);

// 7) 追加 patch_angle_objects
const sectionAnchor = '// ────────────────────────── synastry / composite ──────────────────────────';
if (!t.includes('fn patch_angle_objects(')) {
  const helper = [
    '/// 轴点换位后同步 `chart.objects` 里 4 个轴对象的 lon/sign/signlon（其余字段保持 reinit 快照）。',
    'fn patch_angle_objects(chart: &mut Value, pc: &kinperchart::PerChart) {',
    '    let Some(objects) = chart.get_mut("objects").and_then(Value::as_array_mut) else {',
    '        return;',
    '    };',
    '    let source = pc.chart()["chart"]["objects"].as_array().cloned().unwrap_or_default();',
    '    for id in ANGLE_IDS {',
    '        let Some(angle) = source.iter().find(|obj| obj["id"].as_str() == Some(id)) else {',
    '            continue;',
    '        };',
    '        let Some(target) = objects.iter_mut().find(|obj| obj["id"].as_str() == Some(id)) else {',
    '            continue;',
    '        };',
    '        for key in ["lon", "sign", "signlon"] {',
    '            target[key] = angle[key].clone();',
    '        }',
    '    }',
    '}',
    '',
    sectionAnchor,
  ].join('\n');
  if (!t.includes(sectionAnchor)) throw new Error('[miss] section anchor');
  t = t.replace(sectionAnchor, helper);
}

writeFileSync(p, t, 'utf8');
console.log('[patch] relative chart snapshot semantics wired');
