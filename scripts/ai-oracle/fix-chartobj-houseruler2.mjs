import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const old = [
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
].join('\n');
const neu = [
  '        // flatlib `House.ruler/exalt` 不是按 cusp 星座，而是按 **House1 星座 + 宫序号顺推**',
  '        // （h2 金标实测：House5 cusp 在 Cancer 但 ruler=Sun/Leo；House12 cusp Aquarius 但',
  '        // ruler=Jupiter/Pisces）。engine 预置值在 hsys≠0 时错位，此处按 House1 起点重算。',
  '        let house_number = id.trim_start_matches("House").parse::<usize>().unwrap_or(0);',
  '        if house_number > 0 {',
  '            house["ruler"] = json!(HOUSE_RULERS[(house1_sign_index + house_number - 1) % 12]);',
  '            house["exalt"] = match HOUSE_EXALT[(house1_sign_index + house_number - 1) % 12] {',
  '                Some(planet) => json!(planet),',
  '                None => Value::Null,',
  '            };',
  '        }',
].join('\n');
if (!t.includes('house1_sign_index')) {
  if (!t.includes(old)) throw new Error('[miss] cusp ruler block');
  t = t.replace(old, neu);
  // 计算 House1 星座下标：放在 houses 循环之前
  const loopAnchor = '    for house in houses.iter_mut() {\n        let Some(id) = house["id"].as_str().map(str::to_string) else { continue };';
  const withIndex = [
    '    let house1_sign_index = houses',
    '        .iter()',
    '        .find(|house| house["id"].as_str() == Some("House1"))',
    '        .and_then(|house| house["lon"].as_f64())',
    '        .map(|lon| ((lon.rem_euclid(360.0) / 30.0) as i64).rem_euclid(12) as usize)',
    '        .unwrap_or(0);',
    '    for house in houses.iter_mut() {',
    '        let Some(id) = house["id"].as_str().map(str::to_string) else { continue };',
  ].join('\n');
  if (!t.includes(loopAnchor)) throw new Error('[miss] houses loop anchor');
  t = t.replace(loopAnchor, withIndex);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] house ruler/exalt via House1 offset');
