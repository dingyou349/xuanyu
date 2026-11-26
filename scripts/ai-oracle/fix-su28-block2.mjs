/** fixedStarSu28：按行号区间替换（不依赖文本锚点），补 mag/wuxing/animal + lon 升序。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
const lines = readFileSync(p, 'utf8').split('\n');

// 找 su28 块起止（含 1-based 214 行附近），按内容定位更稳：
const start = lines.findIndex((l) => l.trim().startsWith('// `fixedStarSu28`'));
const end = lines.findIndex((l) => l.includes('Ok((json!(rows), json!(fixed), json!(su28)))'));
if (start < 0 || end < 0) {
  console.error('[miss] block', start, end);
  process.exit(1);
}

const block = [
  '    // `fixedStarSu28`：28 宿锚定恒星。字段口径（金标实测）：',
  '    // - `name` = 宿名单汉字（如 "壁"）；',
  '    // - `mag` = [星等, Swiss源名]（从 ROSTER 按 id 查；查不到给 [0.0, ""]）；',
  '    // - `wuxing`/`animal` = `Su28WuXing`/`Su28Animal` 同位项；',
  '    // - **按 lon 升序**输出（金标首项 Alpheratz 壁宿 Aries 14.17° 即"排序后第一个锚点"，不代表锚表错）。',
  '    let roster_lookup: std::collections::HashMap<&\'static str, (f64, &\'static str)> = ROSTER',
  '        .iter()',
  '        .map(|(id, _, src, mag)| (*id, (*mag, *src)))',
  '        .collect();',
  '    let mut su28: Vec<Value> = Vec::new();',
  '    for (i, anchor) in crate::su28::SU28_ANCHOR.iter().enumerate() {',
  '        let Ok(mut pos) = session.fixed_star(jd, anchor, flags) else { continue };',
  '        pos[0] = norm(pos[0] + if south { 180.0 } else { 0.0 });',
  '        let Ok(eq) = session.fixed_star(jd, anchor, flags | horosa_lib::ephemeris::EQUATORIAL) else {',
  '            continue;',
  '        };',
  '        let hor = session.horizontal(jd, lon, lat, 150.0, pos[0], pos[1]);',
  '        let (sign, signlon) = horosa_lib::astro_engine::get_sign_name(pos[0]);',
  '        let (mag, source_mag) = roster_lookup.get(*anchor).copied().unwrap_or((0.0, ""));',
  '        su28.push(json!({',
  '            "id": anchor,',
  '            "type": "Fixed Star",',
  '            "lon": pos[0],',
  '            "lat": pos[1],',
  '            "ra": eq[0],',
  '            "decl": eq[1],',
  '            "sign": sign,',
  '            "signlon": signlon,',
  '            "azimuth": hor[0],',
  '            "altitudeTrue": hor[1],',
  '            "altitudeAppa": hor[2],',
  '            "mag": [mag, source_mag],',
  '            "name": crate::su28::SU28_NAME[i],',
  '            "wuxing": crate::su28::SU28_WU_XING[i],',
  '            "animal": crate::su28::SU28_ANIMAL[i],',
  '        }));',
  '    }',
  '    su28.sort_by(|a, b| a["lon"].as_f64().unwrap_or(0.0).total_cmp(&b["lon"].as_f64().unwrap_or(0.0)));',
  '',
];

const next = [...lines.slice(0, start), ...block, ...lines.slice(end)];
writeFileSync(p, next.join('\n'));
console.log('[ok] su28 block replaced', start + 1, '..', end + 1);
