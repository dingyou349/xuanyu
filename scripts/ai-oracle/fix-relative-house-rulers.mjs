/**
 * 关系盘 houses ruler/exalt 对齐：Python `setupPlanets` 在 `reinit()` 时按**当时的 Asc 星座**
 * 顺推十二宫；synastry 的 reinit 发生在「轴点换位」之前（`chartsynastry.py:31-42`），
 * 故 inner/outer 的 ruler/exalt 必须用**构造期 Asc**（`org_angles`），而不是换位后的 Asc。
 * composite 的 reinit 在轴点中点之后（`chartcomposite.py:52`），用当前 Asc（传 None）。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let lines = readFileSync(p, 'utf8').split(/\r?\n/);

// 1) relative_result 签名加 asc_sign_lon
let sig = lines.findIndex((line) => line.includes('fn relative_result('));
if (sig < 0) throw new Error('[miss] relative_result');
for (let i = sig; i < sig + 8; i++) {
  if (lines[i].trim() === ') -> Result<Map<String, Value>, ContractError> {') {
    lines.splice(i, 0, '    asc_sign_lon: Option<f64>,');
    break;
  }
}

// 2) chart 插入后按 override 重写 ruler/exalt
const chartLine = lines.findIndex((line) => line.includes('// relative chart'));
if (chartLine < 0) throw new Error('[miss] relative chart line');
lines.splice(
  chartLine + 1,
  0,
  '    if let Some(asc_lon) = asc_sign_lon {',
  '        if let Some(chart) = out.get_mut("chart") {',
  '            override_house_rulers(chart, asc_lon);',
  '        }',
  '    }',
);

// 3) synastry 调用点：传构造期 Asc
const synInner = lines.findIndex((line) => line.includes('relative_result(&inner, &inner_data, false)?'));
if (synInner < 0) throw new Error('[miss] synastry inner call');
lines[synInner] = lines[synInner].replace(
  'relative_result(&inner, &inner_data, false)?',
  'relative_result(&inner, &inner_data, false, angle_lon(&inner.org_angles(), "Asc"))?',
);
const synOuter = lines.findIndex((line) => line.includes('relative_result(&outer, &outer_data, false)?'));
if (synOuter < 0) throw new Error('[miss] synastry outer call');
lines[synOuter] = lines[synOuter].replace(
  'relative_result(&outer, &outer_data, false)?',
  'relative_result(&outer, &outer_data, false, angle_lon(&outer.org_angles(), "Asc"))?',
);
// composite：None（当前 Asc 已是中点）
const compCall = lines.findIndex((line) => line.includes('relative_result(&inner, &inner_data, true)?'));
if (compCall < 0) throw new Error('[miss] composite call');
lines[compCall] = lines[compCall].replace(
  'relative_result(&inner, &inner_data, true)?',
  'relative_result(&inner, &inner_data, true, None)?',
);

// 4) 追加 override_house_rulers + 表（放在相对盘常量区之前）
const helper = [
  '',
  '/// flatlib `House.ruler/exalt` 表（按星座）。',
  'const HOUSE_RULERS: [&str; 12] = [',
  '    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter",',
  '    "Saturn", "Saturn", "Jupiter",',
  '];',
  'const HOUSE_EXALT: [Option<&str>; 12] = [',
  '    Some("Sun"), Some("Moon"), None, Some("Jupiter"), None, Some("Mercury"), Some("Saturn"),',
  '    None, None, Some("Mars"), None, Some("Venus"),',
  '];',
  '',
  '/// 按「Asc 星座 + 宫序号顺推」重写 `houses[*].ruler/exalt`（Python `setupPlanets:2006-2017`）。',
  'fn override_house_rulers(chart: &mut Value, asc_lon: f64) {',
  '    let asc_index = ((asc_lon.rem_euclid(360.0) / 30.0) as i64).rem_euclid(12) as usize;',
  '    let Some(houses) = chart.get_mut("houses").and_then(Value::as_array_mut) else {',
  '        return;',
  '    };',
  '    for house in houses.iter_mut() {',
  '        let Some(id) = house["id"].as_str() else { continue };',
  '        let Ok(number) = id.trim_start_matches("House").parse::<usize>() else { continue };',
  '        if number == 0 || number > 12 { continue; }',
  '        let index = (asc_index + number - 1) % 12;',
  '        house["ruler"] = Value::String(HOUSE_RULERS[index].to_string());',
  '        house["exalt"] = match HOUSE_EXALT[index] {',
  '            Some(planet) => Value::String(planet.to_string()),',
  '            None => Value::Null,',
  '        };',
  '    }',
  '}',
  '',
].join('\n');
const anchor = lines.findIndex((line) => line.includes('// ────────────────────────── synastry / composite'));
if (anchor < 0) throw new Error('[miss] synastry section anchor');
lines.splice(anchor, 0, helper);

writeFileSync(p, lines.join('\n'), 'utf8');
console.log('[patch] relative house ruler override wired');
