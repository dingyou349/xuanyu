/** 契约层经纬度弧分量化：PerChart::new 先把 lat/lon 转成 Java 方向串再算盘。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/lib.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const lines = (a) => a.join('\n');

// 1) new() 内插入量化
const oldNew = lines([
  '        let mut params = params.clone();',
  '        if let Some(obj) = params.as_object_mut() {',
  '            if !obj.contains_key("strongRecption") {',
  '                obj.insert("strongRecption".into(), Value::Bool(false));',
  '            }',
  '        }',
]);
const newNew = lines([
  '        let mut params = params.clone();',
  '        if let Some(obj) = params.as_object_mut() {',
  '            if !obj.contains_key("strongRecption") {',
  '                obj.insert("strongRecption".into(), Value::Bool(false));',
  '            }',
  '            // Java BFF 契约层把经纬度转成「度+方向字母+弧分」字符串（`latitude 39.9 → "39n54"`、',
  '            // `longitude 151.21 → "151e13"`），旧核心再解析回十进制度（见 `map_arguments` 的 lat/lon 口径）。',
  '            // **非整弧分坐标**若跳过这一步，`swe_houses_ex`/Asc 会产生 0.006~0.015° 的系统差',
  '            // （实测 b08 lat −33.87/lon 151.21：meridian cusps 0.0061°、vertex 0.0015°、Asc 0.0148°）。',
  '            let lat_src = obj.get("latitude").or_else(|| obj.get("lat")).cloned();',
  '            let lon_src = obj.get("longitude").or_else(|| obj.get("lon")).cloned();',
  '            if let Some(v) = lat_src {',
  '                if let Some(s) = quantize_geo(&v, true) {',
  '                    obj.insert("lat".into(), Value::String(s));',
  '                }',
  '            }',
  '            if let Some(v) = lon_src {',
  '                if let Some(s) = quantize_geo(&v, false) {',
  '                    obj.insert("lon".into(), Value::String(s));',
  '                }',
  '            }',
  '        }',
]);
if (!t.includes(oldNew)) {
  console.error('[miss] new() block');
  process.exit(1);
}
t = t.replace(oldNew, newNew);

// 2) 自由函数：quantize_geo / parse_geo
const helperAnchor = '/// 角度归一（Python angle.norm）。';
const helpers = lines([
  '/// Java BFF 的经纬度序列化：十进制度 → 「度+方向字母+弧分」串（弧分四舍五入，Java `Math.round` 口径）。',
  '/// `39.9 → "39n54"`、`151.21 → "151e13"`、`-33.87 → "33s52"`。',
  'pub fn quantize_geo(v: &Value, is_lat: bool) -> Option<String> {',
  '    if let Some(s) = v.as_str() {',
  '        // 已是方向串（如契约层的 `39n54`）→ 原样保留。',
  '        return Some(s.to_string());',
  '    }',
  '    let x = v.as_f64()?;',
  '    let total = (x.abs() * 60.0 + 0.5).floor() as i64;',
  '    let deg = total / 60;',
  '    let min = total % 60;',
  '    let letter = if is_lat {',
  '        if x >= 0.0 { "n" } else { "s" }',
  '    } else if x >= 0.0 {',
  '        "e"',
  '    } else {',
  '        "w"',
  '    };',
  '    Some(format!("{deg}{letter}{min}"))',
  '}',
  '',
  '/// 方向串 → 十进制度（`"39n54"` → 39.9、`"33s52"` → −33.866666…）。',
  'pub fn parse_geo(s: &str) -> Option<f64> {',
  '    let letter_pos = s.find(|c: char| c.is_alphabetic())?;',
  '    let deg: f64 = s[..letter_pos].trim().parse().ok()?;',
  '    let rest = &s[letter_pos + 1..];',
  '    let min: f64 = if rest.trim().is_empty() { 0.0 } else { rest.trim().parse().ok()? };',
  '    let letter = s[letter_pos..].chars().next()?.to_ascii_lowercase();',
  '    let value = deg + min / 60.0;',
  '    Some(if letter == \'s\' || letter == \'w\' { -value } else { value })',
  '}',
  '',
  helperAnchor,
]);
if (!t.includes('pub fn quantize_geo')) {
  if (!t.includes(helperAnchor)) {
    console.error('[miss] helper anchor');
    process.exit(1);
  }
  t = t.replace(helperAnchor, helpers);
}

writeFileSync(p, t);
console.log('[ok] lat/lon arc-minute quantization wired');
