/**
 * 关系盘收口二：
 *   1. `isViaCombust`/`isViaRepression`：Python `setupSpecial@1364` 在构造期与 reinit 各置一次，
 *      **只增不清** ⇒ 取「构造期 lon ∪ reinit 期 lon」；区间按 `viaCombustaVariant`（缺省 standard）。
 *   2. `stars/fixedStars/fixedStarSu28/su28Adjust`：Python `getChartObj` 在换轴**之后**才现算，
 *      故用换轴后的最终盘重算这三键（对象富化字段仍保留 reinit 快照）。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// 1) helper：setupSpecial 并集
const helperAnchor = '// ────────────────────────── synastry / composite ──────────────────────────';
if (!t.includes('fn apply_via_combusta(')) {
  const helper = [
    '/// Python `setupSpecial`（`perchart.py:1364-1369`）：`isViaCombust`/`isViaRepression`',
    '/// 只在命中时置键、永不撤销 ⇒ 构造期快照与 reinit 期快照取并集。',
    'fn apply_via_combusta(chart: &mut Value, initial_lons: &[(String, f64)], params: &Value) {',
    '    let variant = params',
    '        .get("viaCombustaVariant")',
    '        .and_then(Value::as_str)',
    '        .unwrap_or("standard");',
    '    let (lo, hi) = match variant {',
    '        "narrow" => (208.0, 217.0),',
    '        "scorpioFull" => (195.0, 240.0),',
    '        "bothFull" => (180.0, 240.0),',
    '        _ => (195.0, 225.0),',
    '    };',
    '    let Some(objects) = chart.get_mut("objects").and_then(Value::as_array_mut) else {',
    '        return;',
    '    };',
    '    for obj in objects.iter_mut() {',
    '        let Some(id) = obj["id"].as_str().map(str::to_string) else { continue };',
    '        let current = obj["lon"].as_f64();',
    '        let initial = initial_lons',
    '            .iter()',
    '            .find(|(other, _)| *other == id)',
    '            .map(|(_, lon)| *lon);',
    '        let hit_range = |lon: Option<f64>| lon.is_some_and(|lon| lo <= lon.rem_euclid(360.0) && lon.rem_euclid(360.0) < hi);',
    '        if hit_range(initial) || hit_range(current) {',
    '            obj["isViaCombust"] = Value::Bool(true);',
    '        }',
    '        let hit_repression = |lon: Option<f64>| lon.is_some_and(|lon| 178.0 <= lon.rem_euclid(360.0) && lon.rem_euclid(360.0) < 186.0);',
    '        if hit_repression(initial) || hit_repression(current) {',
    '            obj["isViaRepression"] = Value::Bool(true);',
    '        }',
    '    }',
    '}',
    '',
    '/// 换轴后用最终盘重算 `stars/fixedStars/fixedStarSu28/su28Adjust`（Python `getChartObj` 现算）。',
    'fn refresh_fixed_star_keys(',
    '    chart: &mut Value,',
    '    pc: &kinperchart::PerChart,',
    ') -> Result<(), ContractError> {',
    '    let (stars, fixed_stars, su28) =',
    '        kinperchart::fixed_stars::build(pc).map_err(engine_err)?;',
    '    if let Some(map) = chart.as_object_mut() {',
    '        map.insert("stars".into(), stars);',
    '        map.insert("fixedStars".into(), fixed_stars);',
    '        map.insert("fixedStarSu28".into(), su28.clone());',
    '        map.insert("su28Adjust".into(), su28);',
    '    }',
    '    Ok(())',
    '}',
    '',
    helperAnchor,
  ].join('\n');
  if (!t.includes(helperAnchor)) throw new Error('[miss] section anchor');
  t = t.replace(helperAnchor, helper);
}

// 2) synastry：换轴 patch 之后 → refresh stars + comb 标记
const anchor2 = [
  '    patch_angle_objects(&mut inner_chart, &inner);',
  '    patch_angle_objects(&mut outer_chart, &outer);',
].join('\n');
if (!t.includes('refresh_fixed_star_keys(&mut inner_chart')) {
  if (!t.includes(anchor2)) throw new Error('[miss] patch angle calls');
  t = t.replace(
    anchor2,
    anchor2 +
      '\n    // Python `getChartObj` 在换轴后才现算 fixed-star 三键；对象富化字段保持 reinit 快照。\n' +
      '    refresh_fixed_star_keys(&mut inner_chart, &inner)?;\n' +
      '    refresh_fixed_star_keys(&mut outer_chart, &outer)?;\n' +
      '    apply_via_combusta(&mut inner_chart, inner.initial_lons(), &inner_data);\n' +
      '    apply_via_combusta(&mut outer_chart, outer.initial_lons(), &outer_data);\n',
  );
}

writeFileSync(p, t, 'utf8');
console.log('[patch] synastry viaCombusta + fixed-star refresh');
