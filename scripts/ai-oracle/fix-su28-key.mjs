/** fixedStarSu28：补 mag/wuxing/animal 并按 lon 升序（金标顺序）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

const oldStart = t.indexOf('    // `fixedStarSu28`：28 宿锚定恒星');
const oldEnd = t.indexOf('    Ok((json!(rows), json!(fixed), json!(su28)));');
if (oldStart < 0 || oldEnd < 0) {
  console.error('[miss] su28 block');
  process.exit(1);
}
const block = [
  '    // `fixedStarSu28`：28 宿锚定恒星。字段口径（金标实测）：',
  '    // - `name` = 宿名单汉字（如 "壁"）；',
  '    // - `mag` = [星等, Swiss源名]（从 ROSTER 按 id 查；查不到给 [0,""]）；',
  '    // - `wuxing`/`animal` = `Su28WuXing`/`Su28Animal` 同位项；',
  '    // - **按 lon 升序**输出（金标首项是 Alpheratz 壁宿 Aries 14.17°，不是角宿）。',
  '    let roster_lookup: std::collections::HashMap<&str, (f64, &str)> = ROSTER',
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
  '        let (mag, source_mag) = roster_lookup.get(anchor).copied().unwrap_or((0.0, ""));',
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
  '    su28.sort_by(|a, b| {',
  '        a["lon"].as_f64().unwrap_or(0.0).total_cmp(&b["lon"].as_f64().unwrap_or(0.0))',
  '    });',
  '',
].join('\n');
t = t.slice(0, oldStart) + block + t.slice(oldEnd);
writeFileSync(p, t);
console.log('[ok] fixedStarSu28 rebuilt');
