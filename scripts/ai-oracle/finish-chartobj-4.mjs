/**
 * chart_obj 收口四：
 *   1. `objects[*].su28`（`fillPlanetSu28`/`setPlanetSu28` byRA，在 getFixedStarSu28 里产生）
 *   2. 恒星黄道 `nakshatras`（`perchart.py:2114` → `nakshatra.py::nakshatra_from_lon`）
 *   3. 把 fixed_stars::build 前移，objects 序列化前完成 su28 赋值
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) helper 函数插入到 chart_obj 文档锚点前
const fnAnchor = '/// 26 键 `chart` 对象。未移植段返回 `Err`（列明缺口与 Python 行号）。';
if (!t.includes('fn nakshatra_from_lon(')) {
  if (!t.includes(fnAnchor)) throw new Error('[miss] chart_obj doc anchor');
  const helpers = [
    '/// `nakshatra.py:9-19 NAKSHATRAS`：27 宿 (梵名, 中文宿, 宿主) —— 黄经 0° 起每 13°20′。',
    'const NAKSHATRAS: [(&str, &str, &str); 27] = [',
    '    ("Ashwini", "马", "Ketu"), ("Bharani", "胃", "Venus"), ("Krittika", "昴", "Sun"),',
    '    ("Rohini", "毕", "Moon"), ("Mrigashira", "参", "Mars"), ("Ardra", "井", "Rahu"),',
    '    ("Punarvasu", "鬼", "Jupiter"), ("Pushya", "柳", "Saturn"), ("Ashlesha", "星", "Mercury"),',
    '    ("Magha", "张", "Ketu"), ("Purva Phalguni", "翼", "Venus"), ("Uttara Phalguni", "轸", "Sun"),',
    '    ("Hasta", "角", "Moon"), ("Chitra", "亢", "Mars"), ("Swati", "氐", "Rahu"),',
    '    ("Vishakha", "房", "Jupiter"), ("Anuradha", "心", "Saturn"), ("Jyeshtha", "尾", "Mercury"),',
    '    ("Mula", "箕", "Ketu"), ("Purva Ashadha", "斗", "Venus"), ("Uttara Ashadha", "牛", "Sun"),',
    '    ("Shravana", "女", "Moon"), ("Dhanishta", "虚", "Mars"), ("Shatabhisha", "危", "Rahu"),',
    '    ("Purva Bhadrapada", "室", "Jupiter"), ("Uttara Bhadrapada", "壁", "Saturn"), ("Revati", "奎", "Mercury"),',
    '];',
    '',
    '/// `india/primitives.py:322-325` Abhijit 区间与名称。',
    'const ABHIJIT_START: f64 = 276.0 + 40.0 / 60.0;',
    'const ABHIJIT_END: f64 = 280.0 + 53.0 / 60.0 + 20.0 / 3600.0;',
    '',
    '/// `nakshatra.py:26-49 nakshatra_from_lon` + `primitives.py::is_abhijit/nakshatra_number_28`。',
    'fn nakshatra_from_lon(lon: f64) -> Value {',
    '    let span = 360.0 / 27.0;',
    '    let value = lon.rem_euclid(360.0);',
    '    let idx = ((value / span) as i64).min(26).max(0) as usize;',
    '    let progress = (value - idx as f64 * span) / span;',
    '    let pada = (((progress * 4.0) as i64) + 1).min(4).max(1);',
    '    let (name, label, lord) = NAKSHATRAS[idx];',
    '    let abhijit = ABHIJIT_START <= value && value < ABHIJIT_END;',
    '    let nak28_index = if abhijit { 22 } else if idx + 1 <= 21 { idx + 1 } else { idx + 2 };',
    '    json!({',
    '        "index": idx + 1,',
    '        "name": name,',
    '        "label": label,',
    '        "lord": lord,',
    '        "pada": pada,',
    '        "progress": progress,',
    '        "remainingRatio": 1.0 - progress,',
    '        "isAbhijit": abhijit,',
    '        "nak28Index": nak28_index,',
    '        "nak28Name": if abhijit { "Abhijit" } else { name },',
    '        "nak28Label": if abhijit { "织女" } else { label },',
    '    })',
    '}',
    '',
    '/// `setPlanetSu28`（`perchart.py:3435-3448`，默认 byLon=False）：按 **RA** 落宿 ——',
    '/// 取最后一个 `star.ra <= obj.ra`；全部越界时回绕到末宿（`fillPlanetSu28` 在',
    '/// `getFixedStarSu28` 的 REAL 分支里对 `LIST_ALL_POINTS` 逐点执行，是 `objects[*].su28` 的来源）。',
    'fn assign_su28(objects: &mut [Value], su28: &[Value]) {',
    '    let stars: Vec<(f64, String)> = su28',
    '        .iter()',
    '        .filter_map(|star| {',
    '            Some((star["ra"].as_f64()?, star["name"].as_str()?.to_string()))',
    '        })',
    '        .collect();',
    '    if stars.is_empty() {',
    '        return;',
    '    }',
    '    for obj in objects.iter_mut() {',
    '        let Some(ra) = obj["ra"].as_f64() else { continue };',
    '        let mut selected = stars.last().expect("non-empty");',
    '        for star in &stars {',
    '            if star.0 <= ra {',
    '                selected = star;',
    '            } else {',
    '                break;',
    '            }',
    '        }',
    '        obj["su28"] = json!(selected.1);',
    '    }',
    '}',
    '',
    '/// `getChartObj` 第 7 键（`perchart.py:2114`）：恒星黄道盘输出 `{obj.id: nakshatra}`。',
    'fn nakshatras_map(objects: &[Value]) -> Value {',
    '    let mut map = Map::new();',
    '    for obj in objects {',
    '        let (Some(id), Some(lon)) = (obj["id"].as_str(), obj["lon"].as_f64()) else {',
    '            continue;',
    '        };',
    '        map.insert(id.to_string(), nakshatra_from_lon(lon));',
    '    }',
    '    Value::Object(map)',
    '}',
    '',
    fnAnchor,
  ].join('\n');
  t = t.replace(fnAnchor, helpers);
}

// 2) fixed_stars::build 前移 + objects su28 赋值
const oldObjects = [
  '    let enriched = crate::enrich_all::enriched_objects(base)?;',
  '    let mut objects = enriched.as_array().cloned().unwrap_or_default();',
  '    objects.retain(|o| o["id"].as_str() != Some("Sun") || base.objlists().iter().any(|x| x == "Sun"));',
  '    sort_by_lon(&mut objects);',
  '    out.insert("objects".into(), Value::Array(objects));',
].join('\n');
const newObjects = [
  '    // 三键同源（`fixed_stars::build`：67 恒星 + 逐体星组 + 28 宿锚星）。',
  '    // 必须先算：`objects[*].su28` 由 `getFixedStarSu28` 的 fillPlanetSu28 产生（Python 侧副作用）。',
  '    let (stars_rows, fixed_stars, fixed_star_su28) = crate::fixed_stars::build(base)?;',
  '    let enriched = crate::enrich_all::enriched_objects(base)?;',
  '    let mut objects = enriched.as_array().cloned().unwrap_or_default();',
  '    objects.retain(|o| o["id"].as_str() != Some("Sun") || base.objlists().iter().any(|x| x == "Sun"));',
  '    assign_su28(&mut objects, &fixed_star_su28);',
  '    sort_by_lon(&mut objects);',
  '    out.insert("objects".into(), Value::Array(objects));',
].join('\n');
if (!t.includes('assign_su28(&mut objects')) {
  if (!t.includes(oldObjects)) throw new Error('[miss] objects block');
  t = t.replace(oldObjects, newObjects);
}

// 3) 删除后面的重复 build
const dupBuild = [
  '    // 三键同源（`fixed_stars::build`：67 恒星 + 逐体星组 + 28 宿锚星）。',
  '    let (stars_rows, fixed_stars, fixed_star_su28) = crate::fixed_stars::build(base)?;',
  '    out.insert("stars".into(), stars_rows);',
].join('\n');
const dupBuildReplaced = '    out.insert("stars".into(), stars_rows);';
t = t.replace(dupBuild, dupBuildReplaced);

// 4) 恒星黄道 nakshatras（替换原 Err）
const siderealErr = [
  '    let zodiacal = inner["zodiacal"].as_str().unwrap_or("");',
  '    if zodiacal == "Sidereal" {',
  '        return Err(',
  '            "chart_obj: nakshatras（恒星黄道 27 宿）尚未移植（perchart.py:2114）；缺口清单 SIDEREAL_ONLY".into(),',
  '        );',
  '    }',
  '    out.insert("nakshatras".into(), Value::Null);',
].join('\n');
const siderealFix = [
  '    let zodiacal = inner["zodiacal"].as_str().unwrap_or("");',
  '    if zodiacal == "Sidereal" {',
  '        // `perchart.py:2114`：`{o.id: nakshatra_from_lon(o.lon) for o in objs}`（恒星黄道 27 宿）。',
  '        out.insert("nakshatras".into(), nakshatras_map(&objects));',
  '    } else {',
  '        out.insert("nakshatras".into(), Value::Null);',
  '    }',
].join('\n');
if (!t.includes('nakshatras_map(&objects)')) {
  if (!t.includes(siderealErr)) throw new Error('[miss] sidereal err block');
  t = t.replace(siderealErr, siderealFix);
}

writeFileSync(p, t, 'utf8');
console.log('[patch] chart_obj su28 + nakshatras + build ordering');
