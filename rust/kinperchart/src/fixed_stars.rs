//! 67 恒星（`fixedStars`）与逐体星组（`stars`）+ 28 宿恒星（`fixedStarSu28`）的移植。
//!
//! 来源（**照抄已过金标的参考实现**，避免重新推导）：
//! `web/src-tauri/src/astro_original_derived_fixed_stars.rs`
//! （文件头：「Exact Windows flatlib const.LIST_FIXED_STARS 67-item source roster」，
//!  其 67 恒星输出由 `astro_original_derived_goldens.rs:295` 金标覆盖）。
//! - `ROSTER[67]` = `(id, 中文名, Swiss 源名, 星等)`：与 `flatlib/const.py:520-540` 同序，
//!   且**保留两处重复**（`Alcyone` ×2、`Unuk Alhai` ×2）→ `fixedStars` 输出 67 条，**不去重**。
//! - 星位一律 `session.fixed_star(jd, id, flags)`（含 `EQUATORIAL` 取赤经/赤纬）现算，不用 J2000 常量。
//! - `mag` 字段是**数组** `[星等, Swiss源名]`（金标 `[2.84,"Algenib,gaPeg"]`）。
//! - `stars`：逐体（`objlists` + 四轴）在 `starOrb`（默认 1°，`starOrbMode=byMagnitude` 时按星等 7.5/5.5/3.5/1.5/0.5）
//!   内的恒星组，元素 `[starId, sign, signlon, delta, 中文名]`。
use serde_json::{json, Value};

use crate::PerChart;

/// `(id, 中文名, Swiss 源名, 星等)`，顺序 = `flatlib/const.py:520-540`（含两处重复，勿去重）。
const ROSTER: [(&str, &str, &str, f64); 67] = [
    ("Algenib", "壁宿一", "Algenib,gaPeg", 2.84),
    ("Alpheratz", "壁宿二", "Alpheratz,alAnd", 2.06),
    ("Zaur", "天苑一", "Zaurak,gaEri", 2.94),
    ("Algol", "大陵五", "Algol,bePer", 2.12),
    ("Alcyone", "昴宿六", "Alcyone,etTau", 2.87),
    ("Alcyone", "昴宿六", "Alcyone,etTau", 2.87),
    ("Aldebaran", "毕宿五", "Aldebaran,alTau", 0.86),
    ("Rigel", "参宿七", "Rigel,beOri", 0.13),
    ("Capella", "五车二", "Capella,alAur", 0.08),
    ("Betelgeuse", "参宿四", "Betelgeuse,alOri", 0.42),
    ("Sirius", "天狼星", "Sirius,alCMa", -1.46),
    ("Canopus", "老人星", "Canopus,alCar", -0.74),
    ("Castor", "北河二", "Castor,alGem", 1.58),
    ("Pollux", "北河三", "Pollux,beGem", 1.14),
    ("Procyon", "南河三", "Procyon,alCMi", 0.37),
    ("Asellus Borealis", "鬼宿三", "Asellus Borealis,gaCnc", 4.652),
    ("Asellus Australis", "鬼宿四", "Asellus Australis,deCnc", 3.94),
    ("Alphard", "星宿一", "Alphard,alHya", 1.97),
    ("Regulus", "狮心轩辕十四", "Regulus,alLeo", 1.4),
    ("Denebola", "五帝座一", "Denebola,beLeo", 2.13),
    ("Algorab", "轸宿三", "Algorab,deCrv", 2.94),
    ("Spica", "角宿一", "Spica,alVir", 0.97),
    ("Arcturus", "大角", "Arcturus,alBoo", -0.05),
    ("Alphecca", "贯索四", "Alphecca,alCrB", 2.24),
    ("Zuben Eshamali", "氐宿四", "Zubeneshamali,beLib", 2.62),
    ("Unuk Alhai", "蜀", "Unukalhai,alSer", 2.63),
    ("Agena", "马腹一", "Agena,beCen", 0.6),
    ("Rigel Kentaurus", "南門二", "Rigel Kentaurus,alCen", -0.1),
    ("Antares", "蝎心心宿二", "Antares,alSco", 0.91),
    ("Lesath", "尾宿九", "Lesath,upSco", 2.7),
    ("Vega", "织女星", "Vega,alLyr", 0.03),
    ("Altair", "牛郎星", "Altair,alAql", 0.76),
    ("Deneb Algedi", "垒壁阵四", "Deneb Algedi,deCap", 2.83),
    ("Fomalhaut", "北落师门", "Fomalhaut,alPsA", 1.16),
    ("Deneb", "天津四", "Deneb,alCyg", 1.25),
    ("Achernar", "水委一", "Achernar,alEri", 0.46),
    ("Alderamin", "天鉤五", "Alderamin,alCep", 2.46),
    ("Andromeda", "仙女星雲", "Andromeda Galaxy,M31", 3.44),
    ("Alrischa", "外屏七", "Alrischa,alPsc", 3.82),
    ("Mirach", "奎宿九", "Mirach,beAnd", 2.05),
    ("Almac", "天大將軍一", "Almac,ga-1And", 2.1),
    ("Alnath", "五車五", "Alnath,beTau", 1.65),
    ("Alnilam", "參宿二", "Alnilam,epOri", 1.69),
    ("Menkalinan", "五车三", "Menkalinan,beAur", 1.9),
    ("Murzim", "軍市一", "Murzim,beCMa", 1.97),
    ("Alhena", "井宿三", "Alhena,gaGem", 1.92),
    ("Wasat", "天樽二", "Wasat,deGem", 3.53),
    ("Adara", "弧矢七", "Adara,epCMa", 1.5),
    ("Wezen", "弧矢一", "Wezen,deCMa", 1.84),
    ("Kochab", "帝星，北极二", "Kochab,beUMi", 2.08),
    ("Acubens", "柳宿增三", "Acubens,alCnc", 4.249),
    ("Suhail", "天社", "Suhail Hadar,zePup", 2.25),
    ("Avior", "海石一", "Avior,epCar", 1.953),
    ("Vindemiatrix", "东次將", "Vindemiatrix,epVir", 2.79),
    ("Miaplacidus", "南船五", "Miaplacidus,beCar", 1.69),
    ("Gacrux", "十字架一", "Gacrux,gaCru", 1.64),
    ("Acrux", "十字架二", "Acrux,alCru", 0.81),
    ("Unuk Alhai", "蜀", "Unukalhai,alSer", 2.63),
    ("Ras Alhague", "侯", "Rasalhague,alOph", 2.07),
    ("Shaula", "尾宿八", "Shaula,laSco", 1.62),
    ("Sargas", "尾宿五", "Sargas,thSco", 1.862),
    ("Apex", "太陽奔赴点", "Apex,Apex", 999.99),
    ("Kaus Australis", "箕宿三", "Kaus Australis,epSgr", 1.85),
    ("Peacock", "孔雀十一", "Peacock,alPav", 1.918),
    ("Alnair", "鶴一", "Alnair,alGru", 1.71),
    ("Nashira", "壁垒阵三", "Nashira,gaCap", 3.67),
    ("Skat", "羽林军二六", "Skat,deAqr", 3.28),
];

const OBJECTS: [&str; 27] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
    "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
    "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg", "MoonSun",
    "SaturnMars", "JupiterVenus",
];
// `const.LIST_ANGLES` = [Asc, MC, Desc, IC]（金标 `stars` 末两组顺序为 MC,Desc 即此序）。
const ANGLES: [&str; 4] = ["Asc", "MC", "Desc", "IC"];

/// RA 修正：严格照 `astropy/astrostudy/perchart.py` 的旧核心实现。
///
/// - 基础值 = **Swiss** `swe_fixstar`(UT)+`EQUATORIAL` 的 `eq[0]`（**不是** flatlib cotrans；
///   cotrans(−23.44) 只是数值上巧合接近，已实测两例反证）；
/// - 统一 `delta = 0.004`（`perchart.py:3330`、`:3199`）：`90 <= ra < 270 → ra − 0.004`，否则 `ra + 0.004`；
/// - **两处人为年份修正**（`perchart.py:3336-3347`，仅 `START_WEI=,41Ari` 与 `START_GUI=,etCnc`）：
///   `y<=2000`: `,41Ari: ra − 0.000053625*(y+2000) − 1.4175`、`,etCnc: ra − 0.000255*(y+2000) + 0.7425`；
///   `y>2000` : `,41Ari: ra − 0.00003*(y−2000) − 1.632`、`,etCnc: ra − 0.0001725*(y−2000) − 0.2775`。
///   **这是旧核心人为修正，勿当 bug 删除**（与 `gender` 恒男、`tiaowen_text` 占位、`beforeDirection` 全 `[]`、
///   `fixedStars` 67 不去重、`beiji` 跳过 Polaris 同属一类「旧核心行为」）。
///
/// 函数内不对称（勿统一）：`ra` 走本函数，`decl/azimuth/altitude*` 仍用 Swiss UT 原值。
fn ra_with_python_delta(eq_ra: f64, id: Option<&str>, year: i32) -> f64 {
    let mut ra = eq_ra;
    if let Some(id) = id {
        let y = year as f64;
        if id == ",41Ari" {
            ra = if year <= 2000 {
                ra - 0.000053625 * (y + 2000.0) - 1.4175
            } else {
                ra - 0.00003 * (y - 2000.0) - 1.632
            };
        } else if id == ",etCnc" {
            ra = if year <= 2000 {
                ra - 0.000255 * (y + 2000.0) + 0.7425
            } else {
                ra - 0.0001725 * (y - 2000.0) - 0.2775
            };
        }
    }
    // `90 <= star.ra < 270 → −delta`，否则 `+delta`（Python 用**修正后**的 ra 判区间）。
    let delta = 0.004;
    if (90.0..270.0).contains(&ra) {
        ra - delta
    } else {
        ra + delta
    }
}

fn norm(x: f64) -> f64 {
    x.rem_euclid(360.0)
}

fn orb_for_magnitude(mag: f64) -> f64 {
    if mag < 2.0 {
        7.5
    } else if mag < 3.0 {
        5.5
    } else if mag < 4.0 {
        3.5
    } else if mag < 5.0 {
        1.5
    } else {
        0.5
    }
}

fn truthy(v: Option<&Value>) -> bool {
    match v {
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64().map(|x| x != 0.0).unwrap_or(false),
        Some(Value::String(s)) => matches!(s.as_str(), "1" | "true" | "True" | "TRUE"),
        _ => false,
    }
}

/// 结果三元组：`(stars, fixedStars, fixedStarSu28)`。
pub fn build(base: &PerChart) -> Result<(Value, Value, Value), String> {
    let chart = base.chart();
    let q = base.params();
    let jd = chart["chart"]["date"]["jd"].as_f64().ok_or("fixed_stars: 缺儒略日")?;
    let sidereal = horosa_ephe::chart_parameters::is_sidereal(q);
    // 恒星黄道：旧核心走 `swe_set_sid_mode` + `flags|SEFLG_SIDEREAL`（`flatlib/ephem/swe.py:40`
    // `SEFLG_SIDEREAL = 64*1024`、`:188 setSiderealContext`），**不是**对黄经减 ayanamsa。
    let (_, sid_mode) = horosa_ephe::chart_parameters::ayanamsa(q);
    let session = horosa_ephe::EphemerisSession::new(if sidereal {
        Some(sid_mode)
    } else {
        None
    })
    .map_err(|e| format!("fixed_stars: 星历会话 {e}"))?;
    let mut flags = horosa_ephe::SWIEPH | horosa_ephe::SPEED;
    if sidereal {
        flags |= horosa_ephe::SIDEREAL;
    }
    let tropical_offset = if sidereal { session.apparent_ayanamsa(jd, flags)? } else { 0.0 };
    let lat = chart["chart"]["geo"]["lat"].as_f64().unwrap_or(0.0);
    let lon = chart["chart"]["geo"]["lon"].as_f64().unwrap_or(0.0);
    let south = truthy(q.get("southchart")) && lat < 0.0;
    let star_orb = q
        .get("starOrb")
        .and_then(|v| v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse().ok())))
        .unwrap_or(1.0);
    let by_mag = q.get("starOrbMode").and_then(Value::as_str) == Some("byMagnitude");
    // `PerChart.self.year` honors every ad != 1 as BCE, including ad=0.
    // Use the same effective historical year as the chart itself for the
    // source's START_WEI/START_GUI year-dependent RA adjustments.
    let year = horosa_ephe::chart_parameters::chart_time(q)
        .map(|time| time.year)
        .unwrap_or(2000);

    // 唯一星位表（按 ROSTER 顺序首次出现建表；`fixedStars` 仍按 67 项输出，重复 id 取同一对象）。
    let mut unique: std::collections::HashMap<&str, Value> = std::collections::HashMap::new();
    for &(id, cn, source_mag, mag) in ROSTER.iter() {
        if unique.contains_key(id) {
            continue;
        }
        let mut pos = session.fixed_star(jd, id, flags).map_err(|e| format!("{id}: {e}"))?;
        // 赤道坐标使用本日真春分点；恒星黄道标志只用于黄经，不用于赤道坐标。
        let eq = session
            .fixed_star(jd, id, (flags & !horosa_ephe::SIDEREAL) | horosa_ephe::EQUATORIAL)
            .map_err(|e| format!("{id} eq: {e}"))?;
        let hor = session.horizontal(jd, lon, lat, 150.0, norm(pos[0] + tropical_offset), pos[1]);
        // The southern display rotates longitude only after the physical
        // horizontal coordinates have been calculated.
        pos[0] = norm(pos[0] + if south { 180.0 } else { 0.0 });
        let (sign, signlon) = horosa_western::astro_engine::get_sign_name(pos[0]);
        // `fixedStars`(67) **不套** ±0.004（金标实测 Algenib ra == Swiss 原值）。
        let ra = eq[0];
        unique.insert(
            id,
            json!({
                "id": id,
                "type": "Fixed Star",
                "name": cn,
                "lon": pos[0],
                "lat": pos[1],
                "ra": ra,
                "decl": eq[1],
                "sign": sign,
                "signlon": signlon,
                "mag": [mag, source_mag],
                "azimuth": hor[0],
                "altitudeTrue": hor[1],
                "altitudeAppa": hor[2],
            }),
        );
    }
    let fixed: Vec<Value> = ROSTER.iter().map(|(id, _, _, _)| unique[*id].clone()).collect();

    // `stars`：逐体在 orb 内的恒星组。
    let objects = chart["chart"]["objects"].as_array().ok_or("fixed_stars: 无 objects")?;
    let requested = q.get("objlists").and_then(Value::as_array);
    let selected: Vec<&str> = match requested {
        Some(ids) => ids.iter().filter_map(Value::as_str).collect(),
        None => OBJECTS.to_vec(),
    };
    let traditional = truthy(q.get("tradition"));
    let mut items: Vec<&str> = if traditional {
        vec!["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]
    } else {
        selected
    };
    items.extend_from_slice(&ANGLES);
    let mut rows: Vec<Value> = Vec::new();
    for id in items {
        let Some(point) = objects.iter().find(|o| o["id"] == id) else { continue };
        let Some(plon) = point["lon"].as_f64() else { continue };
        let mut contacts: Vec<Value> = Vec::new();
        let mut seen: std::collections::HashSet<&str> = std::collections::HashSet::new();
        for &(star, _, _, mag) in ROSTER.iter() {
            if !seen.insert(star) {
                continue;
            }
            let source = &unique[star];
            let slon = source["lon"].as_f64().unwrap_or(0.0);
            let delta = norm(plon - slon).min(norm(slon - plon));
            let orb = if by_mag { orb_for_magnitude(mag) } else { star_orb };
            if delta < orb {
                contacts.push(json!([star, source["sign"], source["signlon"], delta, source["name"]]));
            }
        }
        rows.push(json!({ "id": id, "stars": contacts }));
    }

    // `fixedStarSu28`：28 宿锚定恒星。字段口径（金标实测）：
    // - `name` = 宿名单汉字（如 "壁"）；
    // - `mag` = [星等, Swiss源名]（从 ROSTER 按 id 查；查不到给 [0.0, ""]）；
    // - `wuxing`/`animal` = `Su28WuXing`/`Su28Animal` 同位项；
    // - **按 lon 升序**输出（金标首项 Alpheratz 壁宿 Aries 14.17° 即"排序后第一个锚点"，不代表锚表错）。
    let roster_lookup: std::collections::HashMap<&'static str, (f64, &'static str)> = ROSTER
        .iter()
        .map(|(id, _, src, mag)| (*id, (*mag, *src)))
        .collect();
    let mut su28: Vec<Value> = Vec::new();
    for (i, anchor) in crate::su28::SU28_ANCHOR.iter().enumerate() {
        let Ok(mut pos) = session.fixed_star(jd, anchor, flags) else { continue };
        // decl/azimuth/altitude 继续用 Swiss（金标与 Swiss 逐位相等）；RA 单独走 flatlib 复刻。
        let Ok(eq) = session.fixed_star(jd, anchor, (flags & !horosa_ephe::SIDEREAL) | horosa_ephe::EQUATORIAL) else {
            continue;
        };
        let hor = session.horizontal(jd, lon, lat, 150.0, norm(pos[0] + tropical_offset), pos[1]);
        pos[0] = norm(pos[0] + if south { 180.0 } else { 0.0 });
        let (sign, signlon) = horosa_western::astro_engine::get_sign_name(pos[0]);
        // mag：先查 67 项源表；查不到（多数 28 宿锚点不在 roster 内）走 Swiss `fixstar_mag` 源表。
        // 金标第二元素 = **锚点常量本身**（如 ",zeAnd"），不是 Swiss 解析名。
        // mag 口径（金标实测）：ROSTER 命中用源表字符串（如 "Alpheratz,alAnd"）；
        // **非 ROSTER 锚点用 `swe_fixstar_mag` 返回的 Swiss 解析名**（如 Sheratan→"Sheratan,beAri"、
        // ,41Ari→"Bharani,41Ari"、,epTau→"Ain,epTau"），**不是**输入锚点串。
        let (mag, mag_source) = match roster_lookup.get(*anchor).copied() {
            Some((m, src)) => (m, src.to_string()),
            None => session
                .fixstar_mag(anchor)
                .unwrap_or((0.0, (*anchor).to_string())),
        };
        let ra = ra_with_python_delta(eq[0], Some(anchor), year);
        su28.push(json!({
            "id": anchor,
            "type": "Fixed Star",
            "lon": pos[0],
            "lat": pos[1],
            "ra": ra,
            "decl": eq[1],
            "sign": sign,
            "signlon": signlon,
            "azimuth": hor[0],
            "altitudeTrue": hor[1],
            "altitudeAppa": hor[2],
            "mag": [mag, mag_source],
            "name": crate::su28::SU28_NAME[i],
            "wuxing": crate::su28::SU28_WU_XING[i],
            "animal": crate::su28::SU28_ANIMAL[i],
        }));
    }
    // Default real-equatorial mansions are sorted by RA in source Su28Mixin.
    // Longitude order diverges at the 0-degree wrap in historical epochs.
    su28.sort_by(|a, b| a["ra"].as_f64().unwrap_or(0.0).total_cmp(&b["ra"].as_f64().unwrap_or(0.0)));

    Ok((json!(rows), json!(fixed), json!(su28)))
}

/// PerChart's northern-dipper and polar-star fields share the derived-chart implementation.
pub fn beidou_beiji(base: &PerChart) -> Result<(Value, Value), String> {
    horosa_western::perchart_polar_stars::calculate(base.chart(), base.params())
}

/// Share the same chart's prior fixed-star calculations with the polar lists.
pub(crate) fn beidou_beiji_with_fixed_stars(base: &PerChart, rows: &Value) -> Result<(Value, Value), String> {
    // The two existing paths have different coercion rules for unusual
    // southchart values. Reuse only when they agree on the display frame.
    let value = base.params().get("southchart");
    let same_south = truthy(value) == horosa_western::western_objects::source_truthy(value);
    let cache = if same_south {
        horosa_western::perchart_polar_stars::PolarStarSourceCache::from_fixed_stars(
            base.chart(), base.params(), rows)
    } else { None };
    horosa_western::perchart_polar_stars::calculate_with_cache(base.chart(), base.params(), cache.as_ref())
}

/// 该锚点是否在 67 项 ROSTER 内（诊断用：决定 mag 来源）。
pub fn is_in_roster(id: &str) -> bool {
    ROSTER.iter().any(|(rid, _, _, _)| *rid == id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roster_keeps_67_with_intentional_duplicates() {
        assert_eq!(ROSTER.len(), 67);
        let mut seen = std::collections::HashSet::new();
        let mut dups: Vec<&str> = Vec::new();
        for (id, _, _, _) in ROSTER.iter() {
            if !seen.insert(*id) {
                dups.push(id);
            }
        }
        dups.sort();
        assert_eq!(dups, vec!["Alcyone", "Unuk Alhai"]);
        assert_eq!(ROSTER[0].0, "Algenib");
        assert_eq!(ROSTER[66].0, "Skat");
        // mag 字段口径：[星等, Swiss源名]
        assert_eq!(ROSTER[0].3, 2.84);
        assert_eq!(ROSTER[0].2, "Algenib,gaPeg");
    }
}
