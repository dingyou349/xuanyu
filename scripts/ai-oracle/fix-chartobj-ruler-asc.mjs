import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const old = [
  '    let house1_sign_index = houses',
  '        .iter()',
  '        .find(|house| house["id"].as_str() == Some("House1"))',
  '        .and_then(|house| house["lon"].as_f64())',
  '        .map(|lon| ((lon.rem_euclid(360.0) / 30.0) as i64).rem_euclid(12) as usize)',
  '        .unwrap_or(0);',
].join('\n');
const neu = [
  '    // Python `setupPlanets:2006-2017`：从 `sidx = LIST_SIGNS.index(asc.sign)` 起顺推 12 宫，',
  '    // `House(i+1).ruler/exalt` = 第 i 个星座的 ruler/exalt；**起点是 Asc 角点**，',
  '    // 不是 House1 cusp（hsys≠0 时二者可不同，b01-h5 金标即此证据）。',
  '    let asc_sign_index = raw_objects',
  '        .iter()',
  '        .find(|obj| obj["id"].as_str() == Some("Asc"))',
  '        .and_then(|obj| obj["lon"].as_f64())',
  '        .map(|lon| ((lon.rem_euclid(360.0) / 30.0) as i64).rem_euclid(12) as usize)',
  '        .unwrap_or(0);',
].join('\n');
if (t.includes('house1_sign_index') && !t.includes('asc_sign_index')) {
  t = t.replace(old, neu);
  t = t.replace('house1_sign_index', 'asc_sign_index');
}
writeFileSync(p, t, 'utf8');
console.log('[patch] ruler start = Asc sign');
