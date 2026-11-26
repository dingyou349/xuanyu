/** chart_obj：实现 antiscias + orientOccident（两键）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) 追加两个自由函数
const anchor = '/// 26 键 `chart` 对象。未移植段返回 `Err`（列明缺口与 Python 行号）。';
const fns = [
  '/// `_getSameSignlonObj`（`perchart.py:2428-2441`）：同星座且 `|signlon 差| < _antisciaOrb`',
  '/// （默认 `1.0`，`perchart.py:848`）。返回 (id, signlon) 列表。',
  'fn same_signlon_objs(objs: &[crate::aspects::Obj], target_sign: &str, target_signlon: f64, exclude: &str) -> Vec<(String, f64)> {',
  '    const ORB: f64 = 1.0;',
  '    let mut out: Vec<(String, f64)> = objs',
  '        .iter()',
  '        .filter(|o| o.id != exclude && o.sign == target_sign && (o.signlon - target_signlon).abs() < ORB)',
  '        .map(|o| (o.id.clone(), o.signlon))',
  '        .collect();',
  '    // `const.LIST_ANGLES` 的四个角也在同一判据内（Python 用 chart.getAngle 追加）。',
  '    for angle in ["Asc", "MC", "Desc", "IC"] {',
  '        if let Some(o) = objs.iter().find(|o| o.id == angle) {',
  '            if o.sign == target_sign && (o.signlon - target_signlon).abs() < ORB {',
  '                out.push((angle.to_string(), o.signlon));',
  '            }',
  '        }',
  '    }',
  '    out',
  '}',
  '',
  '/// `getAntiscia()`（`perchart.py:2443-2482`）。',
  '///',
  '/// **两条易错口径（勿改）**：',
  '/// 1. 去重是「`item` 已出现在**任一三元组**中即整条跳过」（不是三元组级去重）；',
  '/// 2. 三元组第三个元素是 `abs(antisciaObj.signlon - obj.signlon)`，即 **signlon 差**，不是黄经差。',
  'fn antiscias(base: &PerChart, objs: &[crate::aspects::Obj], items: &[String]) -> Value {',
  '    let _ = base;',
  '    let mut ares: Vec<Value> = Vec::new();',
  '    let mut cares: Vec<Value> = Vec::new();',
  '    for item in items {',
  '        let Some(planet) = objs.iter().find(|o| &o.id == item) else { continue };',
  '        let anti = crate::chinese::antiscia_point(planet.lon);',
  '        let canti = crate::chinese::cantiscia_point(planet.lon);',
  '        let anti_sign = anti["sign"].as_str().unwrap_or("");',
  '        let anti_signlon = anti["signlon"].as_f64().unwrap_or(0.0);',
  '        let canti_sign = canti["sign"].as_str().unwrap_or("");',
  '        let canti_signlon = canti["signlon"].as_f64().unwrap_or(0.0);',
  '        let hits = same_signlon_objs(objs, anti_sign, anti_signlon, item);',
  '        if !hits.is_empty() && !ares.iter().any(|v| v[0].as_str() == Some(item.as_str())) {',
  '            for (oid, signlon) in hits {',
  '                ares.push(json!([item, oid, (signlon - anti_signlon).abs()]));',
  '            }',
  '        }',
  '        let chits = same_signlon_objs(objs, canti_sign, canti_signlon, item);',
  '        if !chits.is_empty() && !cares.iter().any(|v| v[0].as_str() == Some(item.as_str())) {',
  '            for (oid, signlon) in chits {',
  '                cares.push(json!([item, oid, (signlon - canti_signlon).abs()]));',
  '            }',
  '        }',
  '    }',
  '    json!({ "antiscia": ares, "cantiscia": cares })',
  '}',
  '',
  '/// `orientalOccidental()`（`perchart.py:2900-2947`）。',
  '///',
  '/// **口径（按原式核过）**：',
  '/// - 只算 **七政**（`:2905`；三王那三行被注释掉）；',
  '/// - `delta` 是 **黄经差**（`planet.lon - planetB.lon` 或反向，取 `mod 360`），**不是赤经差**；',
  '/// - 每侧按 `delta` 升序（`:2943-2944 takeDelta`）。',
  'fn orient_occident(objs: &[crate::aspects::Obj]) -> Value {',
  '    const SEVEN: [&str; 7] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];',
  '    let mut res = Map::new();',
  '    for id in SEVEN {',
  '        let Some(planet) = objs.iter().find(|o| o.id == id) else { continue };',
  '        let pnt_a = planet.lon;',
  '        let pnt_b = if pnt_a <= 180.0 { pnt_a + 180.0 } else { pnt_a - 180.0 };',
  '        let mut oriental: Vec<Value> = Vec::new();',
  '        let mut occidental: Vec<Value> = Vec::new();',
  '        for other in SEVEN {',
  '            if other == id { continue; }',
  '            let Some(b) = objs.iter().find(|o| o.id == other) else { continue };',
  '            let lb = b.lon;',
  '            let is_oriental = (pnt_b < lb && lb < pnt_a)',
  '                || (0.0 <= lb && lb < pnt_a && pnt_b > 180.0)',
  '                || (pnt_b > 180.0 && lb > pnt_b);',
  '            if is_oriental {',
  '                let mut delta = planet.lon - lb;',
  '                if delta < 0.0 { delta += 360.0; }',
  '                oriental.push(json!({ "id": other, "delta": delta }));',
  '            } else {',
  '                let mut delta = lb - planet.lon;',
  '                if delta < 0.0 { delta += 360.0; }',
  '                occidental.push(json!({ "id": other, "delta": delta }));',
  '            }',
  '        }',
  '        let by_delta = |a: &Value, b: &Value| {',
  '            a["delta"].as_f64().unwrap_or(0.0).total_cmp(&b["delta"].as_f64().unwrap_or(0.0))',
  '        };',
  '        oriental.sort_by(by_delta);',
  '        occidental.sort_by(by_delta);',
  '        res.insert(id.to_string(), json!({ "oriental": oriental, "occidental": occidental }));',
  '    }',
  '    Value::Object(res)',
  '}',
  '',
  anchor,
].join('\n');
if (!t.includes('fn antiscias(')) {
  if (!t.includes(anchor)) {
    console.error('[miss] chart_obj anchor');
    process.exit(1);
  }
  t = t.replace(anchor, fns);
}

// 2) 在 chart_obj 内写入这两个键
const insertAnchor = '    out.insert("displayCoord".into(), json!("equatorial"));';
const insertBlock = [
  '    out.insert("displayCoord".into(), json!("equatorial"));',
  '    let objs = crate::aspects::objs_of(&inner["objects"].as_array().cloned().unwrap_or_default());',
  '    let items = base.objlists();',
  '    out.insert("antiscias".into(), antiscias(base, &objs, &items));',
  '    out.insert("orientOccident".into(), orient_occident(&objs));',
].join('\n');
if (!t.includes('out.insert("antiscias"')) {
  if (!t.includes(insertAnchor)) {
    console.error('[miss] insert anchor');
    process.exit(1);
  }
  t = t.replace(insertAnchor, insertBlock);
}

// 3) ready 列表补 두 键、缺口列表移除
t = t.replace('"antiscias（getAntiscia@2443）",\n', '');
t = t.replace('"orientOccident（orientalOccidental@2119）",\n', '');
t = t.replace('        "displayCoord",\n    ];', '        "displayCoord",\n        "antiscias",\n        "orientOccident",\n    ];');

writeFileSync(p, t);
console.log('[ok] antiscias + orientOccident implemented');
