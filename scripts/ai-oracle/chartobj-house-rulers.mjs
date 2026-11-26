import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const anchor = '        house["planets"] = json!(planets);\n    }\n    sort_by_lon(&mut houses);';
const replacement = [
  '        house["planets"] = json!(planets);',
  '        // Python flatlib `House.ruler/exalt` 来自**宫头所在星座**（非 House1 顺推）；',
  '        // 引擎 construction 按整宫偏移预置，在 hsys≠0 时会错位，此处按 cusp 现算。',
  '        if let Some(lon) = house["lon"].as_f64() {',
  '            let sign_index = ((lon.rem_euclid(360.0) / 30.0) as i64).rem_euclid(12) as usize;',
  '            house["ruler"] = json!(HOUSE_RULERS[sign_index]);',
  '            house["exalt"] = match HOUSE_EXALT[sign_index] {',
  '                Some(planet) => json!(planet),',
  '                None => Value::Null,',
  '            };',
  '        }',
  '    }',
  '    sort_by_lon(&mut houses);',
].join('\n');
if (!t.includes('HOUSE_RULERS')) {
  if (!t.includes(anchor)) throw new Error('[miss] houses loop');
  t = t.replace(anchor, replacement);
}
// 表常量插到 fn nakshatra_from_lon 前
const tableAnchor = '/// `nakshatra.py:9-19 NAKSHATRAS`';
if (!t.includes('const HOUSE_RULERS')) {
  if (!t.includes(tableAnchor)) throw new Error('[miss] table anchor');
  const tables = [
    '/// flatlib `House.ruler`（星座主星）与 `House.exalt`（星座擢升星，无则 None）。',
    'const HOUSE_RULERS: [&str; 12] = [',
    '    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter",',
    '    "Saturn", "Saturn", "Jupiter",',
    '];',
    'const HOUSE_EXALT: [Option<&str>; 12] = [',
    '    Some("Sun"), Some("Moon"), None, Some("Jupiter"), None, Some("Mercury"), Some("Saturn"),',
    '    None, None, Some("Mars"), None, Some("Venus"),',
    '];',
    '',
    tableAnchor,
  ].join('\n');
  t = t.replace(tableAnchor, tables);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] house ruler/exalt by cusp sign');
