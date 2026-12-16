use serde_json::{json, Value};
use std::f64::consts::PI;
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::chart_parameters;
#[path = "western_original_relations.rs"]
mod original_relations;
#[path = "western_original_receptions.rs"]
mod original_receptions;
#[path = "western_original_guostar.rs"]
mod original_guostar;
#[path = "western_original_surround.rs"]
mod original_surround;
#[path = "western_original_besiegement.rs"]
mod original_besiegement;

/// Rerun real original relationship and declination calculators on the
/// transformed natal longitudes after the source PerChart.reinit() stage.
pub fn derived_relation_tables(objects:&[Value],params:&Value)->(Value,Value,Value){
 let (receptions,mutuals)=original_receptions::derived_receptions_mutuals(objects,params);
 let parallel=original_relations::decl_parallel(objects);
 (receptions,mutuals,parallel)
}
pub(crate) fn receptions_mutuals_with_sect(objects:&[Value],params:&Value,is_diurnal:bool)->(Value,Value){
 original_receptions::receptions_mutuals_with_sect(objects,params,is_diurnal)
}
/// Rebuild the source's auxiliary tables after the object and house longitudes
/// have been relocated by a divisional chart.
pub(crate) fn derived_auxiliary_tables(objects:&[Value],houses:&[Value],mutuals:&Value)->Result<(Value,Value),String>{
 let mut surround=original_surround::calculate(objects,houses);
 surround["besiegement"]=original_besiegement::calculate(objects,&surround["attacks"],mutuals);
 let guostar=original_guostar::calculate_guostar(objects,false)?;
 Ok((surround,json!({"houses":guostar})))
}
/// Exact PerChart.setupPlanets 27-mansion table for a relocated object.
pub(crate) fn original_su27(sign:&str,lon:f64)->Option<String>{
 original_guostar::source_su(sign,lon)
}
pub const DEG2RAD: f64 = PI / 180.0;
pub const RAD2DEG: f64 = 180.0 / PI;

pub fn parse_zone_offset(zone: &str) -> f64 {
    let z = zone.trim();
    let sign = if z.starts_with('-') { -1.0 } else { 1.0 };
    let clean = z.trim_start_matches('+').trim_start_matches('-');
    let parts: Vec<&str> = clean.split(':').collect();
    let hours: f64 = parts[0].parse().unwrap_or(8.0);
    let mins: f64 = if parts.len() > 1 {
        parts[1].parse().unwrap_or(0.0)
    } else {
        0.0
    };
    sign * (hours + mins / 60.0)
}

pub fn normalize_deg(d: f64) -> f64 {
    let mut deg = d % 360.0;
    if deg < 0.0 {
        deg += 360.0;
    }
    deg
}

pub fn get_sign_name(lon: f64) -> (&'static str, f64) {
    let norm = normalize_deg(lon);
    let idx = (norm / 30.0).floor() as usize;
    let sign_lon = norm - (idx as f64) * 30.0;
    let signs = [
        "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
        "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
    ];
    (signs[idx % 12], sign_lon)
}

/// 二十八宿名称对照 (按黄道恒星对应)
pub const SU_28: [&str; 28] = [
    "角", "亢", "氐", "房", "心", "尾", "箕",
    "斗", "牛", "女", "虚", "危", "室", "壁",
    "奎", "娄", "胃", "昴", "毕", "觜", "参",
    "井", "鬼", "柳", "星", "张", "翼", "轸",
];

pub fn get_chinese_su(lon: f64) -> &'static str {
    let n = normalize_deg(lon);
    // 二十八宿黄道近似区间分布
    let boundaries: [(f64, &str); 28] = [
        (2.5, "奎"), (19.0, "娄"), (31.5, "胃"), (46.0, "昴"), (56.5, "毕"), (72.5, "觜"), (74.0, "参"),
        (84.5, "井"), (115.0, "鬼"), (118.0, "柳"), (133.0, "星"), (140.0, "张"), (158.0, "翼"), (177.0, "轸"),
        (194.5, "角"), (205.5, "亢"), (215.0, "氐"), (231.0, "房"), (236.5, "心"), (243.0, "尾"), (260.0, "箕"),
        (270.5, "斗"), (293.5, "牛"), (300.5, "女"), (311.5, "虚"), (321.0, "危"), (337.0, "室"), (353.0, "壁"),
    ];
    for i in (0..28).rev() {
        if n >= boundaries[i].0 {
            return boundaries[i].1;
        }
    }
    "壁"
}

/// 阿拉伯月宿 (1..28)
pub fn get_arabic_mansion(lon: f64) -> Value {
    let n = normalize_deg(lon);
    let idx = ((n / (360.0 / 28.0)).floor() as usize) + 1;
    let names = [
        ("Al-Sharatain", "初星", "吉", "出行·开端"),
        ("Al-Butain", "腹星", "凶", "不宜动土"),
        ("Al-Thurayya", "昴宿", "吉", "商业获利"),
        ("Al-Dabaran", "毕宿", "凶", "诉讼争端"),
        ("Al-Haqah", "觜宿", "吉", "学习远行"),
        ("Al-Hana", "参宿", "平", "签订契约"),
        ("Al-Dhira", "井宿", "吉", "求财婚嫁"),
        ("Al-Nathrah", "鬼宿", "吉", "治病疗愈"),
        ("Al-Tarf", "柳宿", "凶", "提防暗敌"),
        ("Al-Jabhah", "星宿", "吉", "求见贵人"),
        ("Al-Zubrah", "张宿", "吉", "喜庆聚会"),
        ("Al-Sarfah", "翼宿", "平", "农作迁移"),
        ("Al-Awwa", "轸宿", "吉", "旅行交易"),
        ("Al-Simak", "角宿", "吉", "治愈祈福"),
        ("Al-Ghafr", "亢宿", "吉", "求财寻宝"),
        ("Al-Zubana", "氐宿", "平", "买卖协商"),
        ("Al-Iklil", "房宿", "吉", "加官晋爵"),
        ("Al-Qalb", "心宿", "凶", "谨防灾咎"),
        ("Al-Shawlah", "尾宿", "凶", "出征讨伐"),
        ("Al-Naam", "箕宿", "吉", "建筑构筑"),
        ("Al-Baldah", "斗宿", "吉", "耕种收获"),
        ("Saad al-Dhabih", "牛宿", "凶", "不利远行"),
        ("Saad Bula", "女宿", "平", "医治求药"),
        ("Saad al-Suud", "虚宿", "吉", "婚配结盟"),
        ("Saad al-Akhbiyah", "危宿", "平", "营建挖掘"),
        ("Al-Fargh al-Mukdim", "室宿", "吉", "种植航行"),
        ("Al-Fargh al-Thani", "壁宿", "吉", "贸易往来"),
        ("Batn al-Hut", "奎宿", "吉", "婚媾安居"),
    ];
    let safe_idx = (idx - 1) % 28;
    let m = names[safe_idx];
    json!({
        "idx": idx,
        "name": m.0,
        "cn": m.1,
        "nature": m.2,
        "use": m.3,
        "startDeg": ((safe_idx as f64) * (360.0 / 28.0) * 10000.0).round() / 10000.0
    })
}

/// 计算赤道坐标 (RA, Decl)
pub fn ecliptic_to_equatorial(lon: f64, lat: f64, eps: f64) -> (f64, f64) {
    let l_rad = lon * DEG2RAD;
    let b_rad = lat * DEG2RAD;
    let e_rad = eps * DEG2RAD;

    let sin_decl = b_rad.sin() * e_rad.cos() + b_rad.cos() * e_rad.sin() * l_rad.sin();
    let decl = sin_decl.asin() * RAD2DEG;

    let y = b_rad.cos() * e_rad.cos() * l_rad.sin() - b_rad.sin() * e_rad.sin();
    let x = b_rad.cos() * l_rad.cos();
    let ra = normalize_deg(y.atan2(x) * RAD2DEG);

    (ra, decl)
}

/// 映点与对映点
pub fn calc_antiscia(lon: f64) -> (Value, Value) {
    let n = normalize_deg(lon);
    // Object.antiscia evaluates the subtraction before adding 180. The
    // algebraically shorter 180-n changes the serialized double by an ULP.
    let anti_lon = normalize_deg(360.0 - n + 180.0);
    let canti_lon = normalize_deg(360.0 - n);

    let (anti_sign, anti_signlon) = get_sign_name(anti_lon);
    let (canti_sign, canti_signlon) = get_sign_name(canti_lon);

    (
        json!({ "sign": anti_sign, "signlon": anti_signlon, "lon": anti_lon }),
        json!({ "sign": canti_sign, "signlon": canti_signlon, "lon": canti_lon })
    )
}

/// 相位检测 (0, 60, 90, 120, 180)
pub fn detect_aspects(objects: &[Value]) -> (Vec<Value>, Vec<Value>, Vec<Value>) {
    let mut normal_asp = Vec::new();
    let mut immediate_asp = Vec::new();
    let mut sign_asp = Vec::new();

    let aspects_def = [
        ("Conjunction", 0.0, 8.0, 0),
        ("Sextile", 60.0, 6.0, 60),
        ("Square", 90.0, 8.0, 90),
        ("Trine", 120.0, 8.0, 120),
        ("Opposition", 180.0, 8.0, 180),
    ];

    let len = objects.len();
    for i in 0..len {
        for j in (i + 1)..len {
            let o1 = &objects[i];
            let o2 = &objects[j];

            let id1 = o1.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let id2 = o2.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let lon1 = o1.get("lon").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let lon2 = o2.get("lon").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let speed1 = o1.get("lonspeed").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let speed2 = o2.get("lonspeed").and_then(|v| v.as_f64()).unwrap_or(0.0);

            let mut diff = (lon1 - lon2).abs();
            if diff > 180.0 {
                diff = 360.0 - diff;
            }

            for &(name, target_deg, max_orb, aspect_code) in &aspects_def {
                let orb = (diff - target_deg).abs();
                if orb <= max_orb {
                    let is_applying = (speed1 - speed2).abs() > 0.0 && orb > 0.1;
                    let item = json!({
                        "body1": id1,
                        "body2": id2,
                        "aspect": name,
                        "aspectType": aspect_code,
                        "deg": target_deg,
                        "orb": (orb * 1000.0).round() / 1000.0,
                        "exactness": ((1.0 - orb / max_orb) * 100.0).round(),
                        "isApplying": is_applying,
                        "applying": if is_applying { "applying" } else { "separating" }
                    });
                    normal_asp.push(item.clone());
                    if orb <= 3.0 {
                        immediate_asp.push(item);
                    }
                }
            }

            // 星座整宫相位 (Sign Aspect)
            let s1 = (lon1 / 30.0).floor() as i32;
            let s2 = (lon2 / 30.0).floor() as i32;
            let sign_diff = ((s1 - s2).abs() % 12).min(12 - ((s1 - s2).abs() % 12));
            if matches!(sign_diff, 0 | 2 | 3 | 4 | 6) {
                let s_name = match sign_diff {
                    0 => "Conjunction",
                    2 => "Sextile",
                    3 => "Square",
                    4 => "Trine",
                    6 => "Opposition",
                    _ => "",
                };
                if !s_name.is_empty() {
                    sign_asp.push(json!({
                        "body1": id1,
                        "body2": id2,
                        "signAspect": s_name,
                        "signsApart": sign_diff
                    }));
                }
            }
        }
    }

    (normal_asp, immediate_asp, sign_asp)
}

/// Windows PerChart._houseByRa: sort the *twelve house-cusp RAs* and
/// assign the preceding cusp in right ascension. Source explicitly limits
/// this projection to solar-return charts carrying _isReturnChart=1.
fn return_house_by_ra(ra: f64, cusps_ra: &[(f64, usize)]) -> Option<String> {
    if !ra.is_finite() || cusps_ra.len() != 12
        || cusps_ra.iter().any(|(r, _)| !r.is_finite()) {
        return None;
    }
    let mut ordered = cusps_ra.to_vec();
    ordered.sort_by(|a, b| a.0.total_cmp(&b.0));
    let ra = normalize_deg(ra);
    for i in 0..12 {
        let lo = normalize_deg(ordered[i].0);
        let hi = normalize_deg(ordered[(i + 1) % 12].0);
        if if lo <= hi {lo <= ra && ra < hi} else {ra >= lo || ra < hi} {
            return Some(format!("House{}", ordered[i].1 + 1));
        }
    }
    None
}

/// 执行完整的西洋本命盘排盘推算
pub fn compute_western_chart(params: &Value) -> Result<Value, String> {
    compute_western_chart_with_phasis(params).map(|(chart, _)| chart)
}

/// Build the public chart and retain the source setupPhasis results for a
/// PerChart consumer. The ordinary wrapper intentionally discards the typed
/// cache after executing the same source operations.
pub fn compute_western_chart_with_phasis(params: &Value)
    -> Result<(Value, Option<crate::source_phasis::SourcePhasisCache>), String> {
    compute_western_chart_with_construction(params).map(|(chart, phasis, _)| (chart, phasis))
}

/// Geometry used by an original raw Flatlib Chart, which does not search Phasis.
pub fn compute_flatlib_chart(params: &Value) -> Result<Value, String> {
    compute_western_chart_inner(params, false).map(|(chart, _, _)| chart)
}

/// Construction facts stay outside the serialized chart. The thirteenth chart
/// uses the Moon speed saved before setupPlanets applies topocentric positions.
pub fn compute_western_chart_with_construction(params: &Value)
    -> Result<(Value, Option<crate::source_phasis::SourcePhasisCache>, Option<f64>), String> {
    compute_western_chart_inner(params, true)
}

fn compute_western_chart_inner(params: &Value, include_phasis: bool)
    -> Result<(Value, Option<crate::source_phasis::SourcePhasisCache>, Option<f64>), String> {
    let normalized = chart_parameters::flatten_options(params)?;
    let params = &normalized;
    let parsed_time = chart_parameters::chart_time(params)?;
    let date_str = parsed_time.date_text.as_str();
    let time_str = parsed_time.time_text.as_str();
    let zone_str = parsed_time.zone_text.as_str();
    // Raw PerChart has no geographical range guard. WebChartSrv.index and
    // PredictSrv apply their own guards; chart12/chart13 go straight to Swiss.
    let source_calendar = params["_sourcePerChartCalendar"] == true;
    let lat_val = chart_parameters::coordinate(params.get("lat").or_else(|| params.get("latitude")), 26.066667, if source_calendar { f64::MAX } else { 90.0 })?;
    let lon_val = chart_parameters::coordinate(params.get("lon").or_else(|| params.get("longitude")), 119.316667, if source_calendar { f64::MAX } else { 180.0 })?;
    let hsys_val = chart_parameters::house_system(params.get("hsys"));
    let (hsys_name, hsys_code) = chart_parameters::HOUSE_SYSTEMS[hsys_val];
    let sidereal = chart_parameters::is_sidereal(params);
    let (ayanamsa_key, sidereal_mode) = chart_parameters::ayanamsa(params);
    let session = ephemeris::EphemerisSession::new(if sidereal { Some(sidereal_mode) } else { None })?;
    let zodiacal = if sidereal { "Sidereal" } else { "Tropical" };
    let flags = ephemeris::SWIEPH | ephemeris::SPEED | if sidereal { ephemeris::SIDEREAL } else { 0 };

    let zone_offset = parsed_time.zone_offset;
    let (jd, jdn) = (parsed_time.jd, parsed_time.jdn);

    // 恒星时与轴点
    let house_positions = session.houses(jd, lat_val, lon_val, hsys_code, if sidereal { ephemeris::SIDEREAL } else { 0 })?;
    let asc = house_positions.angles[0];
    let mc = house_positions.angles[1];
    let dsc = normalize_deg(asc + 180.0);
    let ic = normalize_deg(mc + 180.0);

    // 12 宫位
    let mut cusps = house_positions.cusps.to_vec();
    if hsys_val == 8 {
        // custHouse walks from House10 and normalizes every addition. Its
        // cached equatorial coordinates retain that exact binary64 order.
        let mut cusp = normalize_deg(mc - 15.0 + 360.0);
        for index in [9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8] {
            cusps[index] = cusp;
            cusp = normalize_deg(cusp + 30.0);
        }
    }

    let true_obliquity = session.planet(jd, -1, 0)?[0];
    let tropical_offset = if sidereal { session.apparent_ayanamsa(jd, flags)? } else { 0.0 };
    let mc_ra = session.transform_coordinates(normalize_deg(mc + tropical_offset), 0.0, -true_obliquity)[0];
    let object_set = crate::western_objects::compute(&session, params, jd, lat_val, lon_val,
        asc, mc, mc_ra, flags, true_obliquity, tropical_offset)?;
    let geocentric_moon_speed = object_set.initial_objects.iter()
        .find(|object| object["id"] == "Moon")
        .and_then(|object| object["lonspeed"].as_f64());
    // setupPlanets sees this Sun even when the public objlists later hides it.
    let source_sun_lon = object_set.pre_variant_objects.iter()
        .find(|object| object["id"] == "Sun")
        .and_then(|object| object["lon"].as_f64());
    let mut objects = object_set.objects;
    let is_day_chart = object_set.is_diurnal;
    let pars_fortuna_lon = object_set.fortune_longitude;
    let south = crate::western_objects::source_truthy(params.get("southchart")) && lat_val < 0.0;
    // Ordinary House.relocate changes the longitude label, retaining the
    // equatorial coordinates cached before setupSouthChart. A second 180°
    // round trip can lose binary64 bits. The two custom house systems
    // explicitly recalculate their coordinates after relocation instead.
    let cached_physical_cusps = cusps.clone();
    let mut pre_variant_cusps = cusps.clone();
    if hsys_val == 24 {
        let first = (object_set.initial_fortune / 30.0).floor() * 30.0;
        for (i,cusp) in pre_variant_cusps.iter_mut().enumerate() { *cusp = normalize_deg(first + i as f64 * 30.0); }
    }
    if south {
        for cusp in &mut pre_variant_cusps { *cusp = normalize_deg(*cusp + 180.0); }
        for cusp in &mut cusps { *cusp = normalize_deg(*cusp + 180.0); }
    }
    if hsys_val == 24 {
        let first = (pars_fortuna_lon / 30.0).floor() * 30.0;
        for (index, cusp) in cusps.iter_mut().enumerate() {
            *cusp = normalize_deg(first + index as f64 * 30.0);
        }
    }

    // 添加轴点作为天体对象
    let angle_defs = [
        ("Asc", asc, "Generic"),
        ("MC", mc, "Generic"),
        ("Desc", dsc, "Generic"),
        ("IC", ic, "Generic"),
    ];
    let mut initial_angles = Vec::new();
    let mut current_angles = Vec::new();
    for (id, lon, typ) in angle_defs {
        let (sign_name, sign_lon) = get_sign_name(lon);
        let physical_lon = normalize_deg(lon + tropical_offset);
        let eq = session.transform_coordinates(physical_lon, 0.0, -true_obliquity);
        let (ra, decl) = (eq[0], eq[1]);
        let [az, alt_true, alt_appa] = session.flatlib_chart_horizontal(jd, lon_val, lat_val, physical_lon, 0.0);
        let (anti, canti) = calc_antiscia(lon);
        let house_id = crate::western_objects::house_by_longitude(
            normalize_deg(lon + if south { 180.0 } else { 0.0 }), &cusps, hsys_val, params)
            .ok_or_else(|| format!("No source house contains angle {id}"))?;

        let mut angle = json!({
            "id": id,
            "type": typ,
            "lon": lon,
            "lat": 0.0,
            "ra": ra,
            "decl": decl,
            "sign": sign_name,
            "signlon": sign_lon,
            "azimuth": az,
            "altitudeTrue": alt_true,
            "altitudeAppa": alt_appa,
            "su": get_chinese_su(lon),
            "mansion": get_arabic_mansion(lon),
            "antisciaPoint": anti,
            "cantisciaPoint": canti,
            "house": house_id,
            "lonspeed": 0.0
        });
        if id == "Asc" { angle["eastPointLon"] = json!(house_positions.angles[4]); }
        initial_angles.push(angle.clone());
        if south { crate::western_objects::relocate(&mut angle, lon + 180.0); }
        current_angles.push(angle.clone());
        objects.push(angle);
    }

    let lot_houses = |values: &[f64], label: &str| -> Vec<Value> {
        values.iter().enumerate().map(|(i,lon)| json!({"id":format!("House{}",i+1),"lon":lon,
            "size":normalize_deg(values[(i+1)%12]-lon),"hsys":label})).collect()
    };
    let initial_house_label = if hsys_val == 8 { "Alcabitus" } else if hsys_val == 24 { "Whole Sign" } else { hsys_name };
    let current_house_label = if hsys_val == 24 { "Whole Sign" } else { hsys_name };
    let lot_stages = json!({
        "_lotsInitialChart":{"objects":object_set.initial_objects,"angles":initial_angles,
            "houses":lot_houses(&house_positions.cusps,initial_house_label),"geo":{"lat":lat_val,"lon":lon_val},
            "_geometricDay":object_set.initial_geometric_day},
        "_lotsTopoChart":{"objects":object_set.pre_variant_objects,"angles":current_angles,
            "houses":lot_houses(&pre_variant_cusps,current_house_label),"geo":{"lat":lat_val,"lon":lon_val},
            "_geometricDay":object_set.current_geometric_day}
    });
    let lots = crate::western_lots::compute_western_lots(&lot_stages, params, is_day_chart)?;

    let return_ra = params.get("returnLatitudeMode").and_then(Value::as_str) == Some("withLatitude")
        && crate::western_objects::source_truthy(params.get("_isReturnChart"));
    // Source RA projection works on the actual house longitude/latitude
    // geometry, not a 30-degree/zodiac-sign shortcut. Swiss provides
    // the date's true obliquity through ECL_NUT (-1).
    let return_cusp_ra: Option<Vec<(f64, usize)>> = if return_ra {
        Some(cusps.iter().enumerate().map(|(i, cusp)|
            (session.transform_coordinates(normalize_deg(*cusp + tropical_offset + if south { 180.0 } else { 0.0 }), 0.0, -true_obliquity)[0], i)).collect())
    } else { None };
    for object in &mut objects {
        let lon = object["lon"].as_f64().unwrap();
        let (anti, canti) = calc_antiscia(lon);
        let ecliptic_house = crate::western_objects::house_by_longitude(lon, &cusps, hsys_val, params)
            .ok_or_else(|| format!("No source house contains object {}", object["id"]))?;
        // Source perchart.setupPlanets only revises planets, not the
        // separately constructed angles (Asc/MC/Desc/IC).
        let source_is_angle = ["Asc", "MC", "Desc", "IC"]
            .contains(&object["id"].as_str().unwrap_or(""));
        let placed = if !source_is_angle {
            return_cusp_ra.as_ref().and_then(|houses| object["ra"].as_f64()
                .and_then(|ra| return_house_by_ra(ra, houses)))
        } else { None };
        object["house"] = json!(placed.unwrap_or(ecliptic_house));
        object["su"] = json!(get_chinese_su(lon));
        object["mansion"] = get_arabic_mansion(lon);
        object["antisciaPoint"] = anti;
        object["cantisciaPoint"] = canti;
        if object["type"] == "Planet" {
            let speed = object["lonspeed"].as_f64().unwrap_or(0.0);
            object["movedir"] = json!(if speed >= 0.0 { "Direct" } else { "Retrograde" });
        }
    }
    // Keep object.house RA-aware for the guarded return mode. The source's
    // house.planets list separately retains the longitude-based placement.
    let phasis_inputs = if include_phasis {
        crate::source_phasis::source_inputs_with_sun(&objects, source_sun_lon,
            crate::western_objects::source_truthy(params.get("tradition")))
    } else {
        None
    };
    objects.sort_by(|a, b| a["lon"].as_f64().unwrap().total_cmp(&b["lon"].as_f64().unwrap()));

    // 构建 12 宫数据
    let ruler_table = [
        ("Aries", "Mars", Some("Sun")),
        ("Taurus", "Venus", Some("Moon")),
        ("Gemini", "Mercury", None),
        ("Cancer", "Moon", Some("Jupiter")),
        ("Leo", "Sun", None),
        ("Virgo", "Mercury", Some("Mercury")),
        ("Libra", "Venus", Some("Saturn")),
        ("Scorpio", "Mars", None),
        ("Sagittarius", "Jupiter", None),
        ("Capricorn", "Saturn", Some("Mars")),
        ("Aquarius", "Saturn", None),
        ("Pisces", "Jupiter", Some("Venus")),
    ];
    let mut houses_arr = Vec::new();
    for i in 0..12 {
        let cusp_lon = cusps[i];
        let next_cusp = cusps[(i + 1) % 12];
        let size = normalize_deg(next_cusp - cusp_lon);
        let (sign_name, sign_lon) = get_sign_name(cusp_lon);
        let physical_cusp = if south && !matches!(hsys_val, 8 | 24) {
            normalize_deg(cached_physical_cusps[i] + tropical_offset)
        } else {
            normalize_deg(cusp_lon + tropical_offset + if south { 180.0 } else { 0.0 })
        };
        let house_eq = session.transform_coordinates(physical_cusp, 0.0, -true_obliquity);
        let (ra, decl) = (house_eq[0], house_eq[1]);

        let ruler_info = ruler_table.iter().find(|&&(s, _, _)| s == sign_name);
        let ruler = ruler_info.map(|&(_, r, _)| r).unwrap_or("Mars");
        let exalt = ruler_info.and_then(|&(_, _, e)| e);

        // 查找落在该宫内的天体
        let house_id = format!("House{}", i + 1);
        let in_planets: Vec<&str> = objects.iter()
            .filter(|o| o.get("type").and_then(|v| v.as_str()) == Some("Planet") &&
                if return_ra {
                    o.get("lon").and_then(Value::as_f64)
                        .and_then(|lon| crate::western_objects::house_by_longitude(lon, &cusps, hsys_val, params))
                        .as_deref() == Some(&house_id)
                } else { o.get("house").and_then(Value::as_str) == Some(&house_id) })
            .filter_map(|o| o.get("id").and_then(|v| v.as_str()))
            .collect();

        let mut house = json!({
            "id": house_id,
            "type": "House",
            "lon": cusp_lon,
            "lat": 0.0,
            "ra": ra,
            "decl": decl,
            "sign": sign_name,
            "signlon": sign_lon,
            "azimuth": 0.0,
            "altitudeTrue": 0.0,
            "altitudeAppa": 0.0,
            "size": size,
            // Fortuna-based whole-sign cusps still use the flatlib
            // whole-sign containment rule for each individual house.
            "hsys": current_house_label,
            "planets": in_planets,
            "ruler": ruler,
            "exalt": exalt
        });
        if let Some(fallback) = house_positions.fallback { house["hsysFallback"] = json!(fallback); }
        if house_positions.polar_mc { house["polarMc"] = json!("upperMeridian"); }
        houses_arr.push(house);
    }

    houses_arr.sort_by(|a, b| a["lon"].as_f64().unwrap().total_cmp(&b["lon"].as_f64().unwrap()));

    // 计算相位
    let (normal_asp, immediate_asp, sign_asp) = detect_aspects(&objects);

    let decl_parallel = original_relations::decl_parallel(&objects);
    let (receptions, mutuals) =
        original_receptions::receptions_mutuals_with_sect(&objects, params, is_day_chart);
    // The Western natal objlists contract permits an explicitly hidden
    // Moon (including zero visible planets). GuoStarSect requires a real
    // Moon life mansion, but is an OPTIONAL derived panel: never make the
    // entire valid natal chart / 33 calculated lots fail because Moon was
    // removed from visible source objects. Do not fabricate or silently
    // insert a hidden lunar object into the user's filtered chart.
    let guostar_houses=if objects.iter().any(|o|o["id"]=="Moon"){
        original_guostar::calculate_guostar(&objects,
            crate::western_objects::source_truthy(params.get("tradition")))?
    }else{json!([])};
    let mut surround = original_surround::calculate(&objects,&houses_arr);
    // Windows source PerChart.besiegementDetail derives 16-pattern
    // classical analysis from these exact three siege categories and mutuals.
    let besiegement = original_besiegement::calculate(
        &objects, &surround["attacks"], &mutuals);
    surround["besiegement"] = besiegement;
    let mut result_params = json!({
        "birth":format!("{} {}",date_str,time_str),
        "ad":if parsed_time.year>=0{1}else{-1},
        "lat":lat_val,"lon":lon_val,"hsys":hsys_val,"zone":zone_str,
        "tradition":crate::western_objects::source_truthy(params.get("tradition")),
        "zodiacal":zodiacal,
        "siderealAyanamsa":if sidereal{ayanamsa_key.as_str()}else{""},
        "doubingSu28":params.get("doubingSu28").cloned().unwrap_or(json!(0))
    });
    // Mirror helper.getChartObj's explicit parameters without silently
    // resetting advanced original source options after natal recalculation.
    for key in [
        "strongRecption","termsVariant","leoBoundFirst","geminiBoundEmended",
        "triplicity","lotReversal","westNodeType","sectBuffer",
        "houseCuspAdvance","cazimiOrb","combustOrb","underBeamsOrb",
        "vocMode","vocIncludeOuter","starOrb","starOrbMode",
        "antisciaOrb","viaCombustaVariant","lotsDocReverse","nodeExaltation",
        "combustOwnChariotExempt","westLilithType","topocentricMoon",
        "stationMarking","hermeticLotsReversal","erosConstruction",
        "lotFortuneVariant","lotFatherCombustAlt","lotProjection",
        "dignityDebilities","almutenTripMode","planetaryHourMethod","sunriseMode",
        "orbSystem","luminaryOrbBonus","aspectIncludeCusps",
        "aspectIncludeLots","aspectIncludeMidpoints","solarReturnVariant",
        "returnLatitudeMode","vulcanCalc","customTermsDay","customTermsNight",
        "userAyanT0","userAyanDeg","orbs","orbScale"
    ] {
        if let Some(v)=params.get(key).filter(|v|!v.is_null()){
            result_params[key]=v.clone();
        }
    }
    let res = json!({
        "isDiurnal": is_day_chart,
        "params": result_params,
        "chart": {
            "zodiacal": zodiacal,
            "ayanamsaValue": if sidereal { session.ayanamsa(jd) } else { 0.0 },
            "date": {
                "date": { "jdn": jdn },
                "time": { "value": parsed_time.hour_value },
                "utcoffset": { "value": zone_offset },
                "jd": jd
            },
            "geo": { "lat": lat_val, "lon": lon_val },
            "hsys": initial_house_label,
            "houses": houses_arr,
            "objects": objects
        },
        "aspects": {
            "normalAsp": normal_asp,
            "immediateAsp": immediate_asp,
            "signAsp": sign_asp
        },
        "receptions": receptions,
        "mutuals": mutuals,
        "declParallel": decl_parallel,
        "lots": lots,
        "surround": surround,
        "guoStarSect": {
            "houses": guostar_houses
        }
    });

    let phasis = phasis_inputs.map(|inputs| crate::source_phasis::calculate(
        &session, jd, lat_val, lon_val, inputs, session.reference_fast()));
    Ok((res, phasis, geocentric_moon_speed))
}

#[cfg(test)]
mod optional_guostar_filtered_chart_tests {
 use super::*;
 #[test]
 fn hidden_moon_preserves_real_natal_and_lots_without_inventing_life_mansion(){
  let base=json!({"date":"2000/01/01","time":"12:34:57","zone":"+08:00",
    "lat":"26n04","lon":"119e19","hsys":3});
  let full=compute_western_chart(&base).unwrap();
  assert_eq!(full["guoStarSect"]["houses"].as_array().unwrap().len(),27);
  let mut filtered=base.clone();
  filtered["objlists"]=json!(["Sun","Mercury"]);
  filtered["needpars"]=json!(false);
  let selected=compute_western_chart(&filtered).unwrap();
  assert!(selected["chart"]["objects"].as_array().unwrap().iter()
    .all(|o|o["id"]!="Moon"));
  assert!(selected["guoStarSect"]["houses"].as_array().unwrap().is_empty());
  assert!(selected["lots"].as_array().is_some());
  // Empty objlists is treated as legacy default full roster; test a
  // true selection with only Mercury instead of misclassifying that mode.
  filtered["objlists"]=json!(["Mercury"]);
  let one=compute_western_chart(&filtered).unwrap();
  assert!(one["guoStarSect"]["houses"].as_array().unwrap().is_empty());
  assert!(!one["chart"]["objects"].as_array().unwrap().iter()
    .any(|o|o["id"]=="Moon"));
 }
}
#[cfg(test)]
mod original_return_ra_tests {
    use super::return_house_by_ra;

    #[test]
    fn ra_houses_follow_original_sorted_cusp_arcs_including_zero_wrap() {
        let cusps: Vec<(f64, usize)> = (0..12)
            .map(|i| (((340.0 + i as f64 * 30.0) % 360.0), i))
            .collect();
        assert_eq!(return_house_by_ra(359.9, &cusps).as_deref(), Some("House1"));
        assert_eq!(return_house_by_ra(9.9, &cusps).as_deref(), Some("House1"));
        assert_eq!(return_house_by_ra(10.0, &cusps).as_deref(), Some("House2"));
        assert_eq!(return_house_by_ra(339.9, &cusps).as_deref(), Some("House12"));
    }
    #[test]
    fn missing_or_nonfinite_ra_does_not_invent_a_house() {
        let incomplete = vec![(30.0, 0), (60.0, 1)];
        assert_eq!(return_house_by_ra(45.0, &incomplete), None);
        let full: Vec<(f64, usize)> = (0..12)
            .map(|i| (i as f64 * 30.0, i)).collect();
        assert_eq!(return_house_by_ra(f64::NAN, &full), None);
    }
}
