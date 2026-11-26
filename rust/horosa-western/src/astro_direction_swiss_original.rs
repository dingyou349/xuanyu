//! Real Swiss Ephemeris versions of the Windows astrostudy/astroextra.py
//! dailyPositions (1535), progression_date (1750), build_progressions
//! (1790) and declination speed-based data. No linear orbital rates.
use horosa_ephe as ephemeris;
use horosa_ephe::chart_parameters;
use horosa_ephe::stable_order::{snap_mod, TIE_EPS};
use serde_json::{json, Value};
#[path = "astro_solar_arc_full_original.rs"]
mod solar_arc_source;
#[path="astro_swiss_events_original.rs"]
mod swiss_events_source;
#[path="astro_original_cycles_audit.rs"]
mod audit_cycles_source;
#[path="astro_original_derived_parity.rs"]
mod original_derived_source;

/// Apply the same source-verified mansion rules to a complete PerChart result.
pub fn apply_perchart_su28(q: &Value, chart: &mut Value) -> Result<(), String> {
    original_derived_source::apply_perchart_su28(q, chart)
}
#[path="astro_directed_figures_v3132.rs"]
mod directed_figures_source;
const BODIES: [(&str, i32); 10] = [
    ("Sun", 0),
    ("Moon", 1),
    ("Mercury", 2),
    ("Venus", 3),
    ("Mars", 4),
    ("Jupiter", 5),
    ("Saturn", 6),
    ("Uranus", 7),
    ("Neptune", 8),
    ("Pluto", 9),
];
const ASPECTS: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];
fn norm(x: f64) -> f64 {
    x.rem_euclid(360.0)
}
fn angular_difference(a: f64, b: f64) -> f64 {
    // Python `angle_distance(a, b) = abs(norm180(a - b))`，其中
    // `norm180(v) = (v + 180.0) % 360.0 - 180.0`。这里必须逐位复刻该写法：
    // `(d + 180) % 360 - 180` 在 |d| < 180 时也并非恒等（+180/-180 的舍入会放大 1 ULP），
    // 而旧核心的相位误差 orb 正是 `abs(|norm180| - aspect)`，1 ULP 就会让 orb 不同。
    crate::astroextra_engine::norm180(a - b).abs()
}
fn zodiac(lon: f64) -> (&'static str, f64) {
    const NAMES: [&str; 12] = [
        "Aries",
        "Taurus",
        "Gemini",
        "Cancer",
        "Leo",
        "Virgo",
        "Libra",
        "Scorpio",
        "Sagittarius",
        "Capricorn",
        "Aquarius",
        "Pisces",
    ];
    let n = norm(lon);
    (NAMES[((n / 30.0).floor() as usize).min(11)], n % 30.0)
}
fn positions_with_mode(
    sess: &ephemeris::EphemerisSession,
    jd: f64,
    with_angles: bool,
    lat: f64,
    lon: f64,
    sidereal: bool,
) -> Result<Vec<Value>, String> {
    let extra = if sidereal { ephemeris::SIDEREAL } else { 0 };
    let flags = ephemeris::SWIEPH | ephemeris::SPEED | extra;
    let mut out = Vec::with_capacity(12);
    for (name, id) in BODIES {
        let val = sess.planet(jd, id, flags)?;
        let longitude = norm(val[0]);
        let (sign, signlon) = zodiac(longitude);
        out.push(
            json!({"id":name,"lon":longitude,"sign":sign,"signlon":signlon,
   "speed":val[3],"retrograde":val[3]<0.0,"lat":val[1],
   "distance":val[2]}),
        );
    }
    if with_angles {
        let angles = sess.houses(jd, lat, lon, b'P', extra)?.angles;
        for (name, longitude) in [("Asc", angles[0]), ("MC", angles[1])] {
            let longitude = norm(longitude);
            let (sign, signlon) = zodiac(longitude);
            out.push(json!({"id":name,"lon":longitude,"sign":sign,"signlon":signlon}));
        }
    }
    Ok(out)
}
fn positions(
    sess: &ephemeris::EphemerisSession,
    jd: f64,
    with_angles: bool,
    lat: f64,
    lon: f64,
) -> Result<Vec<Value>, String> {
    positions_with_mode(sess, jd, with_angles, lat, lon, false)
}
fn valid_birth(params: &Value) -> Result<(f64, f64), String> {
    if params
        .get("date")
        .and_then(Value::as_str)
        .unwrap_or("")
        .is_empty()
    {
        return Err("需要真实本命出生日期，禁止伪造默认星历".into());
    }
    let d = chart_parameters::chart_time(params)?;
    Ok((d.jd, d.zone_offset))
}
fn coordinate_pair(params: &Value) -> Result<(f64, f64), String> {
    let lat = chart_parameters::coordinate(
        params.get("lat").or_else(|| params.get("latitude")),
        0.0,
        90.0,
    )?;
    let lon = chart_parameters::coordinate(
        params.get("lon").or_else(|| params.get("longitude")),
        0.0,
        180.0,
    )?;
    Ok((lat, lon))
}
/// v3.12 date_time_from_jd shares civil calendar and second/day carries.
fn local_stamp(jd: f64, zone: f64) -> Value {
    let stamp = ephemeris::civil_calendar::local_datetime(jd, zone);
    let time_full = stamp["time"].as_str().unwrap();
    json!({"date":stamp["date"],"time":&time_full[..5],"timeFull":time_full,
        "datetime":stamp["datetime"],"jd":jd})
}
/// The public astroextra endpoints expose seconds in `time` and omit `timeFull`.
fn endpoint_stamp(value: &Value) -> Value {
    let full = value.get("timeFull").and_then(Value::as_str)
        .or_else(|| value.get("time").and_then(Value::as_str)).unwrap_or("");
    json!({"jd": value.get("jd").cloned().unwrap_or(Value::Null),
        "datetime": value.get("datetime").cloned().unwrap_or(Value::Null),
        "date": value.get("date").cloned().unwrap_or(Value::Null), "time": full})
}
#[allow(dead_code)]
fn planetary_aspects(progressed: &[Value], natal: &[Value], orb: f64) -> Vec<Value> {
    planetary_aspects_custom(progressed,natal,orb,&ASPECTS)
}
fn planetary_aspects_custom(progressed: &[Value], natal: &[Value], orb: f64,
    allowed:&[f64]) -> Vec<Value> {
    let mut out: Vec<Value> = Vec::new();
    for pa in progressed {
        let (Some(a), Some(alon)) = (pa["id"].as_str(), pa["lon"].as_f64()) else {
            continue;
        };
        for pb in natal {
            let (Some(b), Some(blon)) = (pb["id"].as_str(), pb["lon"].as_f64()) else {
                continue;
            };
            for &aspect in allowed {
                let deviation = (angular_difference(alon, blon) - aspect).abs();
                if deviation <= orb {
                    out.push(json!({"a":a,"b":b,"aspect":aspect,"orb":deviation}));
                }
            }
        }
    }
    out.sort_by(|a, b| {
        a["orb"]
            .as_f64()
            .unwrap_or(f64::INFINITY)
            .total_cmp(&b["orb"].as_f64().unwrap_or(f64::INFINITY))
    });
    out
}
pub fn monthly_positions(params: &Value) -> Result<Value, String> {
    let year = params
        .get("year")
        .and_then(Value::as_i64)
        .ok_or("精密星历需要明确年份")?;
    let month = params
        .get("month")
        .and_then(Value::as_u64)
        .ok_or("精密星历需要明确月份")?;
    if !(1600..=2399).contains(&year) || !(1..=12).contains(&month) {
        return Err("精密星历支持1600–2399年和1–12月".into());
    }
    let zone = chart_parameters::zone(params.get("zone"))?.0;
    let sampling = params.get("sampling").and_then(Value::as_str).unwrap_or("daily");
    if !["daily", "sampled"].contains(&sampling) {
        return Err("星历月表仅支持原版逐日或七日抽样模式".into());
    }
    let start_time = params.get("startTime").and_then(Value::as_str)
        .unwrap_or("00:00:00");
    let date = format!("{year:04}/{month:02}/01");
    let parsed = chart_parameters::chart_time(
        &json!({"date":date,"time":start_time,
          "zone":params.get("zone").cloned().unwrap_or(json!("+00:00"))}),
    )?;
    let first_jd = parsed.jd;
    let last = match month {
        2 => {
            if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) {
                29
            } else {
                28
            }
        }
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };
    let session = ephemeris::EphemerisSession::new(None)?;
    let mut rows = Vec::new();
    for day in 1..=last {
        if sampling == "sampled" && ![1, 5, 10, 15, 20, 25, 30].contains(&day) {
            continue;
        }
        let jd = first_jd + (day - 1) as f64;
        rows.push(json!({"date":format!("{year:04}-{month:02}-{day:02}"),
   "jd":jd,"positions":positions(&session,jd,false,0.0,0.0)?}));
    }
    let returned_days=rows.len();
    Ok(json!({"year":year,"month":month,"rows":rows,
      "precision":"Swiss Ephemeris","sampling":sampling,
      "startTime":start_time,"zone":zone,
      "totalDays":last,"returnedDays":returned_days}))
}
fn progression_days(age_days: f64, method: &str, variant: &str) -> f64 {
    match method {
        "secondary" => age_days / 365.2425,
        "tertiary" => age_days / 27.321661,
        "minor" => match variant {
            "sidereal" => age_days * 27.321661 / 365.2425,
            "engine" => age_days / 12.3685 / 365.2425,
            _ => age_days * 29.530589 / 365.2425,
        },
        _ => age_days / 365.2425,
    }
}
// Windows astroextra.build_progressions re-enters PerChart for every
// progressed time. Its chart_points returns 24 source natal bodies plus
// Asc/Desc/MC/IC, NOT just the ten Swiss major planets and two axes.
// Reuse the actual owned, source-verified full Western chart to preserve
// nodal options, topocentric Moon, Lots, antiscia-sensitive virtual bodies,
// chosen house system and all original per-body selection semantics.
fn complete_progression_positions(params:&Value,jd:f64,zone:f64)
 ->Result<Vec<Value>,String>{
    let stamp=crate::astro_predictive_original::local_datetime(jd,zone);
    let mut at=params.clone();
    at["date"]=stamp["date"].clone();
    at["time"]=stamp["time"].clone();
    ephemeris::civil_calendar::reset_ad_for_date(&mut at);
    at["tradition"]=json!(false);
    at["predictive"]=json!(false);
    if let Some(obj)=at.as_object_mut(){obj.remove("birth");}
    let full=crate::astro_engine::compute_western_chart(&at)?;
    let objs=full["chart"]["objects"].as_array()
       .ok_or("真实推运星盘没有返回星体")?;
    let roster=crate::western_objects::DEFAULT_OBJECTS.iter().copied()
       .chain(["Asc","Desc","MC","IC"]);
    let mut rows=Vec::new();
    for id in roster{
      if let Some(p)=objs.iter().find(|p|p["id"]==id){
       let longitude=p["lon"].as_f64().ok_or("原版推运点经度缺失")?;
       let speed=p["lonspeed"].as_f64().unwrap_or(0.);
       rows.push(json!({"id":id,"lon":longitude,"lat":p["lat"],
         "sign":p["sign"],"signlon":p["signlon"],
         "lonspeed":speed,"speed":speed,"retrograde":speed<0.}));
      }
    }
    if !rows.iter().any(|x|x["id"]=="Sun") ||
       !rows.iter().any(|x|x["id"]=="Moon") {
       return Err("推运星盘缺少原版完整太阳／月亮黄经".into());
    }
    Ok(rows)
}
// Shared Windows astroextra progression_date epoch contract. Declination
// progression requires only four Swiss equatorial samples, NOT four complete
// natal/progressed PerChart house, lot and aspect recalculations.
fn progression_epochs(params: &Value) -> Result<(f64, f64, f64, &str), String> {
    let (birth_jd, zone) = valid_birth(params)?;
    // No fabricated birthplace for any predictive technique.
    coordinate_pair(params)?;
    let target_jd = if let Some(target) = params.get("targetDate").and_then(Value::as_str) {
        let mut chart = params.clone();
        chart["date"] = json!(target);
        ephemeris::civil_calendar::reset_ad_for_date(&mut chart);
        chart["time"] = json!(params
            .get("targetTime")
            .and_then(Value::as_str)
            .unwrap_or("12:00:00"));
        chart_parameters::chart_time(&chart)?.jd
    } else {
        let age = params
            .get("targetAge")
            .and_then(Value::as_f64)
            .or_else(|| {
                params.get("targetAge")
                    .and_then(Value::as_i64)
                    .map(|n| n as f64)
            })
            .ok_or("次限推运需指定真实目标日期或年龄")?;
        if !age.is_finite() || !(0.0..=140.0).contains(&age) {
            return Err("年龄必须在0–140之间".into());
        }
        birth_jd + age * 365.2425
    };
    // The reference accepts a target before birth and calculates a negative ageDays.
    // The optional targetAge input retains its separate 0–140 validation above.
    let variant = params.get("minorVariant").and_then(Value::as_str)
        .unwrap_or("synodic");
    if !["synodic", "sidereal", "engine"].contains(&variant) {
        return Err("未知的次要推运月长算法".into());
    }
    Ok((birth_jd, zone, target_jd, variant))
}
pub fn progression(params: &Value) -> Result<Value, String> {
    let (birth_jd, zone, target_jd, variant) = progression_epochs(params)?;
    let orb = params.get("orb").and_then(Value::as_f64).unwrap_or(1.5);
    if !(0.0..=10.0).contains(&orb) {
        return Err("无效相位容许度".into());
    }
    let sidereal = chart_parameters::is_sidereal(params);
    let (ayanamsa_key, sidereal_mode) = chart_parameters::ayanamsa(params);
    // Scope the Swiss session: the full chart kernel obtains its own
    // serialized ephemeris session. Keeping this guard alive would deadlock.
    let ayanamsa_value = if sidereal {
        ephemeris::EphemerisSession::new(Some(sidereal_mode))?.ayanamsa(birth_jd)
    } else { 0.0 };
    let natal=complete_progression_positions(params,birth_jd,zone)?;
    let mut methods = Vec::new();
    for (method, label) in [
        ("secondary", "Secondary Progression"),
        ("tertiary", "Tertiary Progression"),
        ("minor", "Minor Progression"),
    ] {
        let jd = birth_jd + progression_days(target_jd - birth_jd, method, variant);
        let progressed=complete_progression_positions(params,jd,zone)?;
        let canonical_ids=["Sun","Moon","Mercury","Venus","Mars","Jupiter",
            "Saturn","Uranus","Neptune","Pluto","Asc","MC"];
        let selected:Vec<f64>=params.get("aspects").and_then(Value::as_array)
            .map(|arr|arr.iter().filter_map(Value::as_f64).collect())
            .unwrap_or_else(||ASPECTS.to_vec());
        if selected.iter().any(|&a|!a.is_finite()||!(0.0..=180.0).contains(&a)){
            return Err("推运交角度数必须是0–180之间的真实有限值".into());
        }
        let mut aspects=planetary_aspects_custom(&progressed,&natal,orb,&selected);
        aspects.retain(|x|canonical_ids.contains(&x["a"].as_str().unwrap_or(""))
          &&canonical_ids.contains(&x["b"].as_str().unwrap_or("")));
        methods.push(json!({"method":method,"label":label,"jd":jd,
     "progressedDate":local_stamp(jd,zone),
     "positions":progressed,"aspectsToNatal":aspects}));
    }
    Ok(
        json!({"ageDays":target_jd-birth_jd,"target":local_stamp(target_jd,zone),
   "birthJD":birth_jd,"minorVariant":variant,"orb":orb,
   "zodiacal":if sidereal{"Sidereal"}else{"Tropical"},
   "siderealAyanamsa":if sidereal{ayanamsa_key.as_str()}else{""},
   "ayanamsaValue":ayanamsa_value,
   "natal":natal,"methods":methods}),
    )
}
/// 端点契约（金标 `predict-native` 的 `progressions`）：旧 Spring `/astroextra/progressions`
/// 只回 `{target, ageDays, methods[3]}`，并做三处形状归一 ——
/// ① 时刻对象只留 `{jd, datetime, date, time}`，`time` 取整秒 `HH:MM:SS`（去掉引擎内部 `timeFull`）；
/// ② 方法体去掉引擎内部 `jd`；③ 星位去掉引擎内部 `speed`/`retrograde`（旧核心只给 `lonspeed`）。
/// 数值内核仍是 `progression()`：契约层 `/chart3d` 的 `secondary` 直接吃它
/// （`rust/horosa-contract/src/kinds/c-python-core/secondary.rs:60`），那里自己再做同一套归一，
/// 故这里另开端点投影而不改 `progression()` 的语义。
pub fn progression_endpoint(params: &Value) -> Result<Value, String> {
    /// 星位：只留旧核心暴露的 6 个键。
    fn position(value: &Value) -> Value {
        let mut out = serde_json::Map::new();
        for key in ["id", "lon", "lat", "sign", "signlon", "lonspeed"] {
            out.insert(key.to_string(), value.get(key).cloned().unwrap_or(Value::Null));
        }
        Value::Object(out)
    }
    let raw = progression(params)?;
    let methods = raw
        .get("methods")
        .and_then(Value::as_array)
        .map(|rows| {
            rows.iter()
                .map(|row| {
                    json!({
                        "method": row.get("method").cloned().unwrap_or(Value::Null),
                        "label": row.get("label").cloned().unwrap_or(Value::Null),
                        "progressedDate": row
                            .get("progressedDate")
                            .map(endpoint_stamp)
                            .unwrap_or(Value::Null),
                        "positions": row
                            .get("positions")
                            .and_then(Value::as_array)
                            .map(|list| list.iter().map(position).collect::<Vec<Value>>())
                            .unwrap_or_default(),
                        "aspectsToNatal": row
                            .get("aspectsToNatal")
                            .cloned()
                            .unwrap_or_else(|| json!([])),
                    })
                })
                .collect::<Vec<Value>>()
        })
        .unwrap_or_default();
    Ok(json!({
        "target": raw.get("target").map(endpoint_stamp).unwrap_or(Value::Null),
        "ageDays": raw.get("ageDays").cloned().unwrap_or(Value::Null),
        "methods": methods,
    }))
}

// Windows astroextra.py:1834–1895: true Swiss equatorial declinations and
// 3 progression methods; do not project ecliptic longitude alone to declination.
fn swiss_declinations(sess: &ephemeris::EphemerisSession, jd: f64) -> Result<Vec<Value>, String> {
    let flags = ephemeris::SWIEPH | ephemeris::EQUATORIAL;
    let mut rows = Vec::new();
    for (body, id) in BODIES {
        let xx = sess.planet(jd, id, flags)?;
        let decl = crate::acg_engine::py_round(xx[1], 4);
        rows.push(json!({"id":body,"decl":decl}));
    }
    Ok(rows)
}
fn original_declination_parallels(progressed: &[Value], natal: &[Value], orb: f64) -> Vec<Value> {
    let mut rows = Vec::new();
    for p in progressed {
        let Some(a) = p["decl"].as_f64() else {
            continue;
        };
        for n in natal {
            let Some(b) = n["decl"].as_f64() else {
                continue;
            };
            let diff = (a - b).abs();
            let contra = (a + b).abs();
            for (kind, deviation) in [("parallel", diff), ("contraparallel", contra)] {
                if deviation <= orb {
                    let deviation = crate::acg_engine::py_round(deviation, 3);
                    rows.push(json!({"a":p["id"],"b":n["id"],"type":kind,"orb":deviation}));
                }
            }
        }
    }
    rows.sort_by(|a, b| {
        a["orb"]
            .as_f64()
            .unwrap_or(f64::INFINITY)
            .total_cmp(&b["orb"].as_f64().unwrap_or(f64::INFINITY))
    });
    rows
}
pub fn declination_progressions(params: &Value) -> Result<Value, String> {
    // Swiss original astroextra.build_declination_progressions bypasses
    // PerChart completely. Avoid the old four full-chart recalculations:
    // they were slow and could reject an otherwise valid Jayne request
    // because unrelated house/lot/aspect parameters were unsupported.
    let (birth_jd, zone, target_jd, variant) = progression_epochs(params)?;
    let orb = params.get("orb").and_then(Value::as_f64).unwrap_or(1.0);
    if !orb.is_finite() || !(0.0..=10.0).contains(&orb) {
        return Err("Invalid declination orb".into());
    }
    let session = ephemeris::EphemerisSession::new(None)?;
    let natal = swiss_declinations(&session, birth_jd)?;
    let mut methods = Vec::new();
    for (method,label) in [
        ("secondary","Secondary Progression"),
        ("tertiary","Tertiary Progression"),
        ("minor","Minor Progression"),
    ] {
        let jd = birth_jd + progression_days(target_jd - birth_jd, method, variant);
        let declinations = swiss_declinations(&session, jd)?;
        methods.push(json!({
            "method":method,"label":label,
            "progressedDate":endpoint_stamp(&local_stamp(jd,zone)),
            "declinations":declinations,
            "parallels":original_declination_parallels(&declinations,&natal,orb),
        }));
    }
    Ok(json!({"target":endpoint_stamp(&local_stamp(target_jd,zone)),
        "ageDays":target_jd-birth_jd,
        "natalDeclinations":natal,"methods":methods}))
}

// StarQue 3.13 astrostudy/agepoint.py: continuous crossings of each aspect target.
// Preserve the original two modulo operations: the intervening addition can
// change the final ULP, which matters at the 72-year crossing boundary.
fn age_norm(x: f64) -> f64 {(x.rem_euclid(360.0)+360.0).rem_euclid(360.0)}
fn age_crossings(cusps: &[f64; 12], natal: &[(String, f64)], max_age: usize, events: &str) -> Vec<Value> {
    let mut out = Vec::<Value>::new();
    let aspects: &[(i32,&str)] = if events == "conj" { &[(0,"")] } else {
        &[(0,""),(60,"D"),(60,"S"),(90,"D"),(90,"S"),(120,"D"),(120,"S"),(180,"")]
    };
    for house in 0..12 {
        let first = cusps[house];
        let last = cusps[(house + 1) % 12];
        let width = age_norm(last - first);
        if width <= 0.0 {
            continue;
        }
        for (id, lon) in natal {
            for &(aspect,side) in aspects {
                let delta = if side == "S" || aspect == 180 {aspect as f64}
                    else if side == "D" {-(aspect as f64)} else {0.0};
                let target = age_norm(lon + delta);
                let along = snap_mod(age_norm(target - first), 360.0);
                if along >= width - TIE_EPS {continue;}
                let base = house as f64 * 6.0 + 6.0 * along / width;
                let mut k = 0;
                loop {
                    let age = base + 72.0 * (k as f64);
                    if age > max_age as f64 + TIE_EPS {break;}
                    if age > TIE_EPS {
                        out.push(json!({"age":(age*100.0).round()/100.0,
                            "aspectTo":id,"aspect":aspect,"side":side,
                            "apLon":(age_norm(target)*100.0).round()/100.0}));
                    }
                    k += 1;
                }
            }
        }
    }
    out.sort_by(|a, b| {
        a["age"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&b["age"].as_f64().unwrap_or(0.0))
            .then_with(|| a["aspectTo"].as_str().cmp(&b["aspectTo"].as_str()))
            .then_with(|| a["aspect"].as_i64().cmp(&b["aspect"].as_i64()))
            .then_with(|| a["side"].as_str().cmp(&b["side"].as_str()))
    });
    out
}
pub fn age_point(params: &Value) -> Result<Value, String> {
    let (jd, zone) = valid_birth(params)?;
    let (lat, lon) = coordinate_pair(params)?;
    let method = match params["apMethod"].as_str() {Some("equal5")=>"equal5",_=>"koch"};
    let events = match params["apEvents"].as_str() {Some("conj")=>"conj",_=>"full"};
    let year = match params["apYear"].as_str() {Some("sidereal")=>"sidereal",_=>"tropical"};
    let span = params["apMaxAge"].as_u64().or_else(||params["apMaxAge"].as_str().and_then(|x|x.parse().ok())).unwrap_or(72);
    let max_age = if [72,100,120,144].contains(&span) {span as usize} else {72};
    let year_days = if year=="sidereal" {365.256363} else {365.2422};
    let sess = ephemeris::EphemerisSession::new(None)?;
    let h = sess.houses(jd, lat, lon, b'K', 0)?;
    let mut asc = h.angles[0];
    let mut cusps = h.cusps;
    // The original sidereal alignment: offset natal Asc from tropical Koch Asc;
    // both are observed data; do not guess an ayanamsa value.
    let chart_asc = params
        .get("natalAsc")
        .and_then(Value::as_f64)
        .ok_or("年龄推进点需要原生本命上升黄经对齐 Koch 宫头")?;
    if !chart_asc.is_finite() {
        return Err("Invalid natal Asc".into());
    }
    let mut offset = age_norm(asc - chart_asc);
    if offset > 180.0 {
        offset -= 360.0;
    }
    if offset.abs() > 1e-6 {
        asc = age_norm(asc - offset);
        for c in &mut cusps {
            *c = age_norm(*c - offset);
        }
    }
    if method == "equal5" {
        for (i,cusp) in cusps.iter_mut().enumerate(){*cusp=age_norm(asc+30.0*i as f64);}
    }
    let natal_objs = params
        .get("natalObjects")
        .and_then(Value::as_array)
        .ok_or("年龄推进点需要完整本命七行星真实黄经")?;
    let mut natal = Vec::new();
    let mut ids=vec!["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
    if events=="full" {ids.extend(["Uranus","Neptune","Pluto","North Node","Pars Fortuna","Asc","MC","Desc","IC"]);}
    for id in &ids {
        if let Some(obj) = natal_objs.iter().find(|x| x["id"].as_str() == Some(*id)) {
            if let Some(lon) = obj["lon"].as_f64() {
                if lon.is_finite() {
                    natal.push((id.to_string(), lon));
                }
            }
        }
    }
    if natal.len() != ids.len() {
        return Err("年龄推进点缺少所选事件范围的真实本命点黄经".into());
    }
    const ZODIAC: [&str; 12] = [
        "Aries",
        "Taurus",
        "Gemini",
        "Cancer",
        "Leo",
        "Virgo",
        "Libra",
        "Scorpio",
        "Sagittarius",
        "Capricorn",
        "Aquarius",
        "Pisces",
    ];
    let mut crossings = age_crossings(&cusps, &natal, max_age, events);
    for c in &mut crossings {
        c["date"]=local_stamp(jd+c["age"].as_f64().unwrap()*year_days,zone)["date"].clone();
    }
    let mut rows = Vec::<Value>::new();
    for age in 0..=max_age {
        let house = (age / 6) % 12;
        let fraction = (age % 6) as f64 / 6.0;
        let width = age_norm(cusps[(house + 1) % 12] - cusps[house]);
        let longitude = age_norm(cusps[house] + fraction * width);
        let mut p = json!({"age":age,"date":local_stamp(jd+age as f64*year_days,zone)["date"],"apLon":(longitude*100.0).round()/100.0,
    "sign":ZODIAC[((longitude/30.0).floor() as usize)%12],
    "signlon":((longitude%30.0)*100.0).round()/100.0,
    "house":house+1,"aspectTo":null,"aspect":null,"cuspCrossing":fraction==0.0});
        let hits: Vec<Value> = crossings
            .iter()
            .filter(|x| {
                x["age"]
                    .as_f64()
                    .map(|v| v.floor() as usize == age)
                    .unwrap_or(false)
            })
            .map(|x| json!({"aspectTo":x["aspectTo"],"aspectAge":x["age"],"aspectType":x["aspect"],"side":x["side"]}))
            .collect();
        if let Some(first) = hits.first() {
            p["aspectTo"] = first["aspectTo"].clone();
            p["aspect"] = json!(match first["aspectType"].as_i64().unwrap_or(0) {60=>"六合",90=>"四分",120=>"三分",180=>"冲",_=>"合"});
            p["aspectAge"] = first["aspectAge"].clone();
            p["aspects"] = json!(hits);
        }
        rows.push(p);
    }
    Ok(json!({"asc":(asc*100.0).round()/100.0,
    "kochCusps":cusps.iter().map(|x|(x*100.0).round()/100.0).collect::<Vec<_>>(),
    "houseSystem":if method=="koch" {"Koch"} else {"Equal"},
    "settings":{"apMethod":method,"apEvents":events,"apYear":year,"apMaxAge":max_age},
    "maxAge":max_age,"points":rows,"crossings":crossings}))
}

pub fn solar_arc_original(params: &Value) -> Result<Value, String> {
    solar_arc_source::compute(params)
}
pub fn transits_original(params: &Value) -> Result<Value, String> {
    let (_, zone) = valid_birth(params)?;
    coordinate_pair(params)?;
    let time = params.get("targetDate").and_then(Value::as_str)
        .filter(|s|!s.trim().is_empty()).ok_or("行运需要真实目标日期")?;
    let mut q = params.clone();
    q["date"] = json!(time);
    ephemeris::civil_calendar::reset_ad_for_date(&mut q);
    q["time"] = json!(params.get("targetTime").and_then(Value::as_str)
        .unwrap_or("12:00:00"));
    let jd = chart_parameters::chart_time(&q)?.jd;
    let birth = chart_parameters::chart_time(params)?.jd;
    // Windows astroextra.py::chart_points(PerChart, include_angles=True)
    // returns all 28 original bodies + angles. Its aspects_between then
    // restricts the contact grid to ten event planets + Asc/MC only.
    // Independent real Python goldens cover tropical and Lahiri sidereal.
    let natal = complete_progression_positions(params, birth,zone)?;
    let moving = complete_progression_positions(params, jd,zone)?;
    let orb = params.get("orb").and_then(Value::as_f64).unwrap_or(1.5);
    if !orb.is_finite() || !(0.0..=10.0).contains(&orb) {
        return Err("Invalid transit orb".into());
    }
    let selected:Vec<f64>=params.get("aspects").and_then(Value::as_array)
        .map(|xs|xs.iter().map(|v|v.as_f64().ok_or("行运相位角必须为有效数字"))
            .collect::<Result<Vec<_>,_>>())
        .transpose()?.unwrap_or_else(||ASPECTS.to_vec());
    if selected.is_empty() || selected.iter().any(|a|!a.is_finite()||!(0.0..=180.0).contains(a)){
        return Err("行运相位角必须是0–180的非空有限数值列表".into());
    }
    let mut aspects=planetary_aspects_custom(&moving,&natal,orb,&selected);
    const ALLOWED:[&str;12]=["Sun","Moon","Mercury","Venus","Mars","Jupiter",
        "Saturn","Uranus","Neptune","Pluto","Asc","MC"];
    // Windows build_ephemeris moves only the ten transit-event planets;
    // natal angles Asc/MC may act as targets but not moving planets.
    const MOVING:[&str;10]=["Sun","Moon","Mercury","Venus","Mars",
        "Jupiter","Saturn","Uranus","Neptune","Pluto"];
    aspects.retain(|row|MOVING.contains(&row["a"].as_str().unwrap_or(""))
        &&ALLOWED.contains(&row["b"].as_str().unwrap_or("")));
    Ok(json!({"target":local_stamp(jd,zone),"positions":moving,
        "natal":natal,"aspectsToNatal":aspects,"orb":orb,
        "zodiacal":if chart_parameters::is_sidereal(params){"Sidereal"}else{"Tropical"},
        "aspects":selected}))
}
// Planetary arcs and solar arcs share the EXACT Windows solararc.compute
// source: a 365.2421904-day tropical-year key, complete natal 31-point wheel,
// 12 real house cusps, 33 Arabic lots and source-priority 0/45/90/135/180
// interchart contacts. The former ten-body 365.2425-day fallback silently
// dropped special points and could disagree with the original sky.
pub fn planetary_arc_original(params: &Value) -> Result<Value, String> {
    valid_birth(params)?;
    coordinate_pair(params)?;
    let source = params.get("arcSource").and_then(Value::as_str).unwrap_or("Moon");
    if !["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"].contains(&source) {
        return Err(format!("原版行星弧不支持弧源天体：{source}"));
    }
    let mut q = params.clone();
    if q.get("targetDate").and_then(Value::as_str)
        .is_none_or(|s| s.trim().is_empty()) {
        let datetime = params.get("datetime").and_then(Value::as_str)
            .filter(|s| !s.trim().is_empty())
            .ok_or("行星弧需要真实目标日期及时刻")?;
        let mut parts = datetime.split_whitespace();
        let date = parts.next().ok_or("行星弧缺少目标日期")?;
        let time = parts.next().unwrap_or("00:00:00");
        if parts.next().is_some() { return Err("行星弧目标时刻格式错误".into()); }
        q["targetDate"] = json!(date.replace('-',"/"));
        q["targetTime"] = json!(time);
    }
    q["arcSource"] = json!(source);
    // The original UI calls this as 'asporb'; the common solar-arc engine
    // accepts both. Honour the technique's explicit override over natal orb.
    if let Some(explicit) = params.get("asporb") {
        q["orb"] = explicit.clone();
    }
    let full = solar_arc_source::compute(&q)?;
    let rotation=full["arc"].clone();
    let objects=full["positions"].clone();
    let houses=full["houses"].clone();
    let lots=full["lots"].clone();
    Ok(json!({
        "arcSource":source,
        "rotation":rotation,"signedRotation":full["signedArc"],
        "sourceYearLength":full["sourceYearLength"],
        "progressedJd":full["progressedJd"],
        "natalArcLon":full["natalArcLon"],
        "progressedArcLon":full["progressedArcLon"],
        "nodeRetrograde":full["nodeRetrograde"],
        "orb":full["orb"],"target":full["target"],
        "chart":{"objects":objects,"houses":houses,"lots":lots},
        "aspects":full["originalAspects"]
    }))
}
pub fn calculate(method: &str, params: &Value) -> Result<Value, String> {
    let normalized = chart_parameters::flatten_options(params)?;
    match method {
        "ephemeris" => monthly_positions(&normalized),
        "ephemeris_events" => swiss_events_source::events(&normalized),
        "ephemeris_observations" => swiss_events_source::observations(&normalized),
        "transit_window" => swiss_events_source::transit_window(&normalized),
        "great_conjunctions" => audit_cycles_source::great_conjunctions(&normalized),
        "planet_cycles" => audit_cycles_source::planet_cycles(&normalized),
        "barbault" => audit_cycles_source::barbault(&normalized),
        "eclipse_detail" => audit_cycles_source::eclipse_detail(&normalized),
        "harmonic" => original_derived_source::harmonic(&normalized),
        "draconic" => original_derived_source::draconic(&normalized),
        "chart13" => original_derived_source::chart13(&normalized),
        "chart12" => original_derived_source::chart12(&normalized),
        "transformchart" => original_derived_source::transformchart(&normalized),
        "zodiacsystems" => original_derived_source::zodiacsystems(&normalized),
        "zhufang" => crate::astro_zhufang_v314::calculate(&normalized),
        "babylontables" => crate::astro_babylon_tables_v314::calculate(&normalized),
        "mundanecycles" => directed_figures_source::calculate_mundane(&normalized),
        "relocation" => original_derived_source::relocation(&normalized),
        "relative_score" => original_derived_source::score_relative(&normalized),
        "relative_score_auto" => original_derived_source::relative_score_auto(&normalized),
        "relative_compare" => original_derived_source::relative_compare(&normalized),
        "progressions" => progression_endpoint(&normalized),
        "jaynesprog" => declination_progressions(&normalized),
        "agepoint" => age_point(&normalized),
        "solar_arc" => solar_arc_original(&normalized),
        "transits" => transits_original(&normalized),
        "planetary_arc" => planetary_arc_original(&normalized),
        "michon" | "neroman" | "bezzafigure" | "jayprofection" | "timelords" | "chartdetails" => directed_figures_source::calculate(method, &normalized),
        _ => Err(format!(
            "Unknown original Swiss direction technique: {method}"
        )),
    }
}
#[cfg(test)]
#[path="astro_original_chartcomp_goldens.rs"]
mod independent_windows_original_chartcomp_goldens;
#[cfg(test)]
#[path="astro_original_derived_goldens.rs"]
mod independent_original_derived_goldens;
#[cfg(test)]
#[path="astro_aux_derived_v313_tests.rs"]
mod auxiliary_derived_v313_tests;
#[cfg(test)]
#[path="astro_original_cycles_goldens.rs"]
mod independent_windows_cycles_audit_goldens;
#[cfg(test)]
#[path="astro_swiss_heliacal_goldens.rs"]
mod independent_windows_heliacal_goldens;
#[cfg(test)]
#[path="astro_swiss_observation_goldens.rs"]
mod independent_windows_observation_goldens;
#[cfg(test)]
#[path="astro_swiss_events_windows_goldens.rs"]
mod independent_windows_swiss_event_goldens;
#[cfg(test)]
#[path="astro_ephemeris_transit_windows_goldens.rs"]
mod original_python_ephemeris_transit_goldens;
#[cfg(test)]
#[path="astro_planetary_arc_source_goldens.rs"]
mod independent_windows_planetary_arc_goldens;
#[cfg(test)]
#[path="astro_declination_real_goldens.rs"]
mod independent_windows_declination_goldens;
#[cfg(test)]
#[path="astro_progression_real_goldens.rs"]
mod original_progression_goldens;
#[cfg(test)]
#[path="astro_agepoint_v313_goldens.rs"]
mod agepoint_v313_goldens;
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn original_progression_scalings() {
        assert!((progression_days(365.2425, "secondary", "synodic") - 1.0).abs() < 1e-12);
        assert!((progression_days(365.2425, "minor", "synodic") - 29.530589).abs() < 1e-10);
        assert!((progression_days(365.2425, "minor", "sidereal") - 27.321661).abs() < 1e-10);
        assert!((progression_days(27.321661, "tertiary", "synodic") - 1.0).abs() < 1e-12);
    }
    #[test]
    fn progressions_accept_target_before_birth_like_reference() {
        for zodiacal in [0, 1] {
            let params = json!({"date":"1990/05/18", "time":"10:00:00", "zone":"+08:00",
                "lat":"30n15", "lon":"120e10", "hsys":1, "zodiacal":zodiacal,
                "targetDate":"1980-01-01", "targetTime":"12:00:00", "minorVariant":"synodic", "orb":1.5});
            for result in [progression(&params), declination_progressions(&params)] {
                let value = result.expect("reference accepts a target before birth without an extra flag");
                assert!((value["ageDays"].as_f64().unwrap() - (-3789.9166666665114)).abs() < 1e-8);
                assert_eq!(value["methods"].as_array().unwrap().len(), 3);
            }
        }
    }
    #[test]
    fn swiss_true_declination_three_methods() {
        let result = declination_progressions(&json!({"date":"2000/01/01",
         "time":"12:00:00","zone":"+08:00","lat":"39n54","lon":"116e24",
         "targetAge":26,"minorVariant":"synodic","orb":1.0}))
        .unwrap();
        assert_eq!(result["methods"].as_array().unwrap().len(), 3);
        let natal = result["natalDeclinations"].as_array().unwrap();
        assert_eq!(natal.len(), 10);
        for m in result["methods"].as_array().unwrap() {
            assert_eq!(m["declinations"].as_array().unwrap().len(), 10);
            assert!(m["parallels"].is_array());
            let moon = m["declinations"][1]["decl"].as_f64().unwrap();
            assert!(moon.abs() < 30.0);
        }
    }
    #[test]
    fn declination_parallel_rounding_matches_reference_leap_day() {
        // 3.13 endpoint: the secondary Neptune / natal Saturn parallel is 0.873°.
        let result = declination_progressions(&json!({"date":"1990/05/18",
            "time":"10:00:00","zone":"+08:00","lat":"30n15","lon":"120e10",
            "targetDate":"2000-02-29","targetTime":"23:59:59","minorVariant":"engine","orb":1.0})).unwrap();
        let hit = result["methods"][0]["parallels"].as_array().unwrap().iter().find(|row|
            row["a"] == "Neptune" && row["b"] == "Saturn" && row["type"] == "parallel").unwrap();
        assert_eq!(hit["orb"].as_f64(), Some(0.873));
    }
    #[test]
    fn declination_timestamps_match_original_endpoint_shape() {
        let result = declination_progressions(&json!({"date":"1990/01/01",
            "time":"12:00:00","zone":"+08:00", "targetDate":"2030-06-15",
            "targetTime":"08:20:45","minorVariant":"synodic","orb":1.0})).unwrap();
        for stamp in std::iter::once(&result["target"]).chain(
            result["methods"].as_array().unwrap().iter().map(|m| &m["progressedDate"])) {
            assert_eq!(stamp["time"].as_str().unwrap().len(), 8);
            assert!(stamp.get("timeFull").is_none());
            assert_eq!(stamp["datetime"].as_str().unwrap().split(' ').last().unwrap(), stamp["time"]);
        }
        assert_eq!(result["target"]["time"], "08:20:45");
    }
    #[test]
    fn declination_equatorial_not_ecliptic_zero_lat_shortcut() {
        let session = ephemeris::EphemerisSession::new(None).unwrap();
        let jd = ephemeris::julian_day(2024, 4, 5, 12.0, true);
        let rows = swiss_declinations(&session, jd).unwrap();
        let sun = rows[0]["decl"].as_f64().unwrap();
        assert!((4.0..8.0).contains(&sun));
        let moon = rows[1]["decl"].as_f64().unwrap();
        assert_ne!(sun, moon);
    }
    #[test]
    fn koch_house_agepoint_6_years_per_cusp_and_continuous_crossings() {
        let result = age_point(&json!({"date":"2000/01/01","time":"12:00:00",
         "zone":"+08:00","lat":"39n54","lon":"116e24","apMaxAge":72,"apEvents":"conj",
         "natalAsc":293.0,"natalObjects":[
           {"id":"Sun","lon":280.0},{"id":"Moon","lon":160.0},
           {"id":"Mercury","lon":270.0},{"id":"Venus","lon":240.0},
           {"id":"Mars","lon":310.0},{"id":"Jupiter","lon":30.0},
           {"id":"Saturn","lon":42.0}]}))
        .unwrap();
        let points = result["points"].as_array().unwrap();
        assert_eq!(points.len(), 73);
        for i in 0..73 {
            assert_eq!(points[i]["house"], (i / 6) % 12 + 1);
            assert_eq!(points[i]["cuspCrossing"], i % 6 == 0);
        }
        assert!(result["crossings"].as_array().unwrap().len() >= 7);
    }
    #[test]
    fn v315_age_point_reports_exact_72_year_cycle_at_either_side_of_ascendant() {
        let cusps = std::array::from_fn(|index| age_norm(72.5 + 30.0 * index as f64));
        for delta in [-2e-11, 0.0, 2e-11] {
            let natal = [("Asc".to_owned(), 72.5 + delta)];
            let rows = age_crossings(&cusps, &natal, 72, "conj");
            assert_eq!(rows.len(), 1, "longitude offset {delta}");
            assert_eq!(rows[0]["age"], 72.0);
            let rows = age_crossings(&cusps, &natal, 144, "conj");
            let ages: Vec<_> = rows.iter().map(|row| row["age"].as_f64().unwrap()).collect();
            assert_eq!(ages, [72.0, 144.0]);
        }
    }
    #[test]
    fn real_solar_arc_and_transits_use_true_swiss_ephemeris() {
        let base = json!({"date":"2000/01/01","time":"12:00:00","zone":"+08:00",
         "lat":"39n54","lon":"116e24","targetAge":0});
        let arc = solar_arc_original(&base).unwrap();
        assert!(arc["arc"].as_f64().unwrap().abs() < 1e-7);
        // Solar arc shares the now-complete original PerChart progression
        // natal roster: it must not truncate to the old 10 + 2 subset.
        assert_eq!(arc["positions"].as_array().unwrap().len(), 31);
        assert!(arc["positions"].as_array().unwrap().iter().any(|p|p["id"]=="Pars Fortuna"));
        assert!(arc["positions"].as_array().unwrap().iter().any(|p|p["id"]=="IC"));
        let mut target = base.clone();
        target["targetDate"] = json!("2024-04-05");
        target["targetTime"] = json!("12:00:00");
        let transits = transits_original(&target).unwrap();
        assert_eq!(transits["positions"].as_array().unwrap().len(), 28);
        assert!(transits["positions"][2]["speed"].as_f64().unwrap() < 0.0);
        assert!(transits["aspectsToNatal"].is_array());
    }
    #[test]
    fn angular_distance_wraps_at_360() {
        assert!((angular_difference(359.8, 0.2) - 0.4).abs() < 1e-10);
        assert!((angular_difference(120.0, 300.0) - 180.0).abs() < 1e-10);
    }
    #[test]
    fn genuine_monthly_sun_and_mercury_speed() {
        let result = monthly_positions(&json!({"year":2024,"month":4,"zone":"+00:00"})).unwrap();
        let rows = result["rows"].as_array().unwrap();
        assert_eq!(rows.len(), 30);
        let sun = rows[4]["positions"][0]["lon"].as_f64().unwrap();
        // 2024-04-05 fell inside Mercury's actual 2024-04-01 to 04-25 retrograde.
        assert!(rows[4]["positions"][2]["speed"].as_f64().unwrap() < 0.0);
        assert!(
            (sun - 16.0).abs() < 2.0,
            "Swiss true Sun April 5 must be near 16° Aries, found {sun}"
        );
        for row in rows {
            for p in row["positions"].as_array().unwrap() {
                assert_eq!(
                    p["retrograde"].as_bool().unwrap(),
                    p["speed"].as_f64().unwrap() < 0.0
                );
            }
        }
    }
    #[test]
    fn true_progression_not_linear_mean_moon() {
        let result = progression(&json!({"date":"2000/01/01","time":"12:00:00",
    "zone":"+08:00","lat":"39n54","lon":"116e24","targetAge":26}))
        .unwrap();
        let natal = result["natal"][1]["lon"].as_f64().unwrap();
        let progressed = result["methods"][0]["positions"][1]["lon"]
            .as_f64()
            .unwrap();
        assert_eq!(result["methods"].as_array().unwrap().len(), 3);
        assert!((progressed - natal).abs() > 1.0);
        assert!(
            (result["methods"][0]["jd"].as_f64().unwrap()
                - result["birthJD"].as_f64().unwrap()
                - 26.0)
                .abs()
                < 1e-9
        );
        assert!(result["methods"][0]["aspectsToNatal"].is_array());
    }
}
