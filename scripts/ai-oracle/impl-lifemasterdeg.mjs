/**
 * `LifeMasterDeg74`（Java `BaZi.java:410 genLifeMasterDeg` 默认分支，`ChartController.java:107` 调用）。
 * 逐行对源：
 *   - 时支 → `StemBranch.SignZi`；tmsigidx = SignDeg[sign]/30
 *   - idx = (int(sunra/30) - tmsigidx - 5 + 24) % 12；zi = SignList[idx]；ra = SignDeg[zi] + sunra%30
 *   - lon = cotrans(ra, sun.decl, type=1 → +23.44)[0]（负值 normalize）；lat = cotrans[1]
 *   - house：sun.house 的序号 + int((lon-sunlon)/30) 回绕
 *   - master = copy(Sun) 后覆盖 lon/lat/ra/sign/signlon/id/type/house/su28/su
 *   - 插入位置：第一个 obj.lon > lon 之前
 * `yumao/custom/asc/gumao` 分支待后续；金标 19 例走默认分支。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// 1) 常量 + 表 + 函数（插在 relative 相关常量区之前）
const anchor = '// ────────────────────────── synastry / composite ──────────────────────────';
if (!t.includes('fn inject_life_master_deg(')) {
  const block = [
    '// ── LifeMasterDeg74（Java `BaZi.java:410 genLifeMasterDeg`，默认分支）──',
    '',
    '/// `spacex.astrostudy.constants.ganjizi.json::signzi`：地支 → 西方星座名。',
    'const SIGN_ZI: [(&str, &str); 12] = [',
    '    ("子", "Aquarius"), ("丑", "Capricorn"), ("寅", "Sagittarius"), ("卯", "Scorpio"),',
    '    ("辰", "Libra"), ("巳", "Virgo"), ("午", "Leo"), ("未", "Cancer"),',
    '    ("申", "Gemini"), ("酉", "Taurus"), ("戌", "Aries"), ("亥", "Pisces"),',
    '];',
    '/// `ganjizi.json::signList`。',
    'const SIGN_LIST: [&str; 12] = [',
    '    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",',
    '    "Sagittarius", "Capricorn", "Aquarius", "Pisces",',
    '];',
    '/// `ganjizi.json::su27`（娄起，27 宿）。',
    'const SU27: [&str; 27] = [',
    '    "娄", "胃", "昴", "毕", "觜", "参", "井", "鬼", "柳", "星", "张", "翼", "轸", "角",',
    '    "亢", "氐", "房", "心", "尾", "箕", "斗", "女", "虚", "危", "室", "壁", "奎",',
    '];',
    '',
    'fn sign_deg_of(sign: &str) -> Option<i64> {',
    '    SIGN_LIST.iter().position(|name| *name == sign).map(|idx| idx as i64 * 30)',
    '}',
    '',
    '/// Java `BaZi.findHouseForLon`（`BaZi.java:706-722`）。',
    'fn find_house_for_lon(chart: &Value, lon: f64) -> String {',
    '    let Some(houses) = chart["houses"].as_array() else {',
    '        return "House1".to_string();',
    '    };',
    '    for house in houses {',
    '        let Some(id) = house["id"].as_str() else { continue };',
    '        let house_lon = house["lon"].as_f64().unwrap_or(0.0).rem_euclid(360.0);',
    '        let size = house["size"].as_f64().unwrap_or(30.0);',
    '        let next_lon = (house_lon + size).rem_euclid(360.0);',
    '        let in_house = if house_lon <= next_lon {',
    '            lon >= house_lon && lon < next_lon',
    '        } else {',
    '            lon >= house_lon || lon < next_lon',
    '        };',
    '        if in_house {',
    '            return id.to_string();',
    '        }',
    '    }',
    '    "House1".to_string()',
    '}',
    '',
    '/// `BaZi.java:410 genLifeMasterDeg`（默认分支：非 yumao/gumao/custom/asc/cotrans）。',
    '/// `nongli` 只需提供四柱时支（`bazi.time.branch.cell`）。金标 19 例走此分支。',
    'fn inject_life_master_deg(chart: &mut Value, nongli: &Value) -> Result<(), ContractError> {',
    '    let Some(objects) = chart["objects"].as_array().cloned() else {',
    '        return Ok(());',
    '    };',
    '    let Some(sun) = objects.iter().find(|obj| obj["id"].as_str() == Some("Sun")).cloned() else {',
    '        return Ok(());',
    '    };',
    '    let sun_ra = sun["ra"].as_f64().unwrap_or(0.0);',
    '    let sun_decl = sun["decl"].as_f64().unwrap_or(0.0);',
    '    let sun_lon = sun["lon"].as_f64().unwrap_or(0.0);',
    '    let time_branch = nongli["bazi"]["time"]["branch"]["cell"]',
    '        .as_str()',
    '        .unwrap_or("");',
    '    let Some(timesig) = SIGN_ZI',
    '        .iter()',
    '        .find(|(zi, _)| *zi == time_branch)',
    '        .map(|(_, sign)| *sign)',
    '    else {',
    '        return Ok(());',
    '    };',
    '    let Some(sign_deg) = sign_deg_of(timesig) else {',
    '        return Ok(());',
    '    };',
    '    let tmsigidx = sign_deg / 30;',
    '    let sunidx = (sun_ra / 30.0).trunc() as i64;',
    '    let idx = (sunidx - tmsigidx - 5 + 24).rem_euclid(12) as usize;',
    '    let zi = SIGN_LIST[idx];',
    '    let Some(deg) = sign_deg_of(zi) else {',
    '        return Ok(());',
    '    };',
    '    let ra = deg as f64 + sun_ra.rem_euclid(30.0);',
    '    let session = horosa_lib::ephemeris::EphemerisSession::new(None).map_err(engine_err)?;',
    '    // Java `AstroHelper.getCotrans(type=1)`：`obliquity = EQ2ECLI_OBLIQUITY = +23.44`。',
    '    let ecliptic = session.transform_coordinates(ra, sun_decl, 23.44);',
    '    let lon = ecliptic[0].rem_euclid(360.0);',
    '    let lat = ecliptic[1];',
    '    let mut eclipsign_idx = (lon / 30.0).trunc() as i64;',
    '    if !(0..12).contains(&eclipsign_idx) {',
    '        eclipsign_idx = eclipsign_idx.rem_euclid(12);',
    '    }',
    '    let sun_house = sun["house"].as_str().unwrap_or("House1");',
    '    let sunhidx: i64 = sun_house',
    '        .trim_start_matches("House")',
    '        .parse::<i64>()',
    '        .map(|value| value - 1)',
    '        .unwrap_or(0);',
    '    let hdelta = ((lon - sun_lon) / 30.0).trunc() as i64;',
    '    let hidx = (sunhidx + hdelta + 12).rem_euclid(12) + 1;',
    '    let mut master = sun.clone();',
    '    master["lon"] = json!(lon);',
    '    master["lat"] = json!(lat);',
    '    master["ra"] = json!(ra);',
    '    master["sign"] = json!(SIGN_LIST[eclipsign_idx as usize]);',
    '    master["signlon"] = json!(lon.rem_euclid(30.0));',
    '    master["id"] = json!("LifeMasterDeg74");',
    '    master["type"] = json!("GenericCN");',
    '    master["house"] = json!(format!("House{hidx}"));',
    '    // `su28`：`fixedStarSu28` 按 ra 取最后一个 <= 者，越界回绕末宿。',
    '    if let Some(stars) = chart["fixedStarSu28"].as_array() {',
    '        if let Some(star) = stars',
    '            .iter()',
    '            .take_while(|star| star["ra"].as_f64().unwrap_or(0.0) <= ra)',
    '            .last()',
    '            .or_else(|| stars.last())',
    '        {',
    '            master["su28"] = star["name"].clone();',
    '        }',
    '    }',
    '    // `su`：`int(lon / 13.3333333)` clamp 到 27 宿。',
    '    let mut su27idx = (lon / 13.3333333).trunc() as i64;',
    '    if su27idx < 0 {',
    '        su27idx = 0;',
    '    } else if su27idx >= SU27.len() as i64 {',
    '        su27idx = SU27.len() as i64 - 1;',
    '    }',
    '    master["su"] = json!(SU27[su27idx as usize]);',
    '    let Some(list) = chart["objects"].as_array_mut() else {',
    '        return Ok(());',
    '    };',
    '    let position = list',
    '        .iter()',
    '        .position(|obj| obj["lon"].as_f64().unwrap_or(0.0) > lon)',
    '        .unwrap_or(list.len());',
    '    list.insert(position, master);',
    '    Ok(())',
    '}',
    '',
    anchor,
  ].join('\n');
  if (!t.includes(anchor)) throw new Error('[miss] section anchor');
  t = t.replace(anchor, block);
}

// 2) astrology 接线：nongli 之后、插入 chart 之前
const oldAstro = [
  '    let nongli = astrostudycn::shared_bazi::java_nongli(&args, &bazi_core).map_err(engine_err)?;',
  '    if let Some(map) = chart.as_object_mut() {',
  '        map.insert("nongli".into(), nongli);',
  '    }',
].join('\n');
const newAstro = [
  '    let nongli = astrostudycn::shared_bazi::java_nongli(&args, &bazi_core).map_err(engine_err)?;',
  '    // Java `ChartController.java:107` 在响应前调用 `genLifeMasterDeg`（对象列表里追加第 32 条），',
  '    // 随后 `ChartController.java:109` 放 `nongli`（JS DTO 顺序：先 life master 后 nongli 写入对象）。',
  '    apply_via_combusta(&mut chart, &pc.initial_lons(), &args);',
  '    inject_life_master_deg(&mut chart, &nongli)?;',
  '    if let Some(map) = chart.as_object_mut() {',
  '        map.insert("nongli".into(), nongli);',
  '    }',
].join('\n');
if (!t.includes('inject_life_master_deg(&mut chart, &nongli)')) {
  if (!t.includes(oldAstro)) throw new Error('[miss] astrology nongli block');
  t = t.replace(oldAstro, newAstro);
}

writeFileSync(p, t, 'utf8');
console.log('[patch] LifeMasterDeg74 default branch wired');
