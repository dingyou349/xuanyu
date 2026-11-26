/**
 * chart_obj 收口五：
 *   1. `chart.hsys` 标签归一（Python `getHSys` + custHouse 换名：Equal_MC_Middle→Alcabitus、
 *      Fortuna_Whole→Whole Sign；`houses[*].hsys` 保留 custom 名）
 *   2. hsys=8（Equal_MC_Middle）宫头按 Python `custHouse():1224-1241` 的**算术顺序**重算
 *      （起点 `(mc-15+360)%360`、House10 起、+30 逐宫、`cotrans(lon,0,-23.4392911)`），
 *      消除 engine `normalize_deg(mc-15+90)` 的 ULP 差（金标差 5.8e-14）。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) hsys 标签归一
t = t.replace(
  '    out.insert("hsys".into(), inner["hsys"].clone());',
  [
    '    // Python `perchart.py:941-949`：`getHSys()` 取到 custom 名后再换回标准名（`houseCust` 另存）。',
    '    // 故 `chart.hsys` = Alcabitus / Whole Sign，而 `houses[*].hsys` 仍是 custom 名。',
    '    let hsys_label = match inner["hsys"].as_str() {',
    '        Some("Equal_MC_Middle") => "Alcabitus",',
    '        Some("Fortuna_Whole") => "Whole Sign",',
    '        Some(other) => other,',
    '        None => "",',
    '    };',
    '    out.insert("hsys".into(), json!(hsys_label));',
  ].join('\n'),
);

// 2) h8 custom cusps：插在 houses 循环（ruler 赋值）之前
const anchor = '    for house in houses.iter_mut() {\n        let Some(id) = house["id"].as_str().map(str::to_string) else { continue };';
if (!t.includes('cust_equal_mc')) {
  if (!t.includes(anchor)) throw new Error('[miss] houses loop');
  const block = [
    '    // hsys=8 = Python 自定义 `Equal_MC_Middle`（`perchart.py:1220-1241`）：',
    '    // 起点 `(mc.lon - 15 + 360) % 360` 归 House10，逐宫 +30；`size=30`；',
    '    // ra/decl 用 `cotrans(lon, 0, ECLI2EQ_OBLIQUITY=-23.4392911)`。',
    '    // engine 用 `normalize_deg(mc-15+90)` 直接算 House1，算术顺序不同 → 金标 5.8e-14 差。',
    '    let hsys_value = base',
    '        .params()',
    '        .get("hsys")',
    '        .and_then(|v| v.as_i64().or_else(|| v.as_str().and_then(|s| s.parse().ok())))',
    '        .unwrap_or(0);',
    '    if hsys_value == 8 {',
    '        const CUST_EQUAL_MC_ORDER: [&str; 12] = [',
    '            "House10", "House11", "House12", "House1", "House2", "House3",',
    '            "House4", "House5", "House6", "House7", "House8", "House9",',
    '        ];',
    '        const SIGN_NAMES: [&str; 12] = [',
    '            "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",',
    '            "Sagittarius", "Capricorn", "Aquarius", "Pisces",',
    '        ];',
    '        if let Some(mc_lon) = raw_objects',
    '            .iter()',
    '            .find(|obj| obj["id"].as_str() == Some("MC"))',
    '            .and_then(|obj| obj["lon"].as_f64())',
    '        {',
    '            let session = horosa_lib::ephemeris::EphemerisSession::new(None)',
    '                .map_err(|e| format!("chart_obj: {e}"))?;',
    '            let mut startlon = (mc_lon - 15.0 + 360.0) % 360.0;',
    '            for house_id in CUST_EQUAL_MC_ORDER {',
    '                if let Some(house) = houses',
    '                    .iter_mut()',
    '                    .find(|house| house["id"].as_str() == Some(house_id))',
    '                {',
    '                    let lon = startlon.rem_euclid(360.0);',
    '                    let sign_index = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;',
    '                    house["lon"] = json!(lon);',
    '                    house["size"] = json!(30.0);',
    '                    house["hsys"] = json!("Equal_MC_Middle");',
    '                    house["sign"] = json!(SIGN_NAMES[sign_index]);',
    '                    house["signlon"] = json!(lon.rem_euclid(30.0));',
    '                    let eq = session.transform_coordinates(lon, 0.0, -23.4392911);',
    '                    house["ra"] = json!(eq[0]);',
    '                    house["decl"] = json!(eq[1]);',
    '                }',
    '                startlon = (startlon + 30.0) % 360.0;',
    '            }',
    '        }',
    '    }',
    anchor,
  ].join('\n');
  t = t.replace(anchor, block);
}

writeFileSync(p, t, 'utf8');
console.log('[patch] hsys label + h8 cust cusps');
