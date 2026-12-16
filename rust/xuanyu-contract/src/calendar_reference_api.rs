//! Original Python and Java calendar endpoint envelopes.
//!
//! Python `nongli` is a whole lunar year, not Java's single-day endpoint.
//! Shared computations use source-seeded Swiss routines; unfinished
//! envelopes fail explicitly rather than presenting partial data as complete.
use xuanyu_bazi::{calendar_engine, java_lunar};
use xuanyu_ephe::java_parameters::integer as java_integer;
use xuanyu_ephe::{chart_parameters, EphemerisSession, EQUATORIAL, SPEED, SWIEPH};
use serde_json::{json, Map, Value};

mod chart_calendar;
pub(crate) use chart_calendar::{chart_four_columns, derived_chart_calendar};
pub(crate) use chart_calendar::missing_java_year_zero_month_jie;

// jieqiconst.JieQi, 春分 = 0. The wire ord is 立春 = 0.
const TERMS: [&str; 24] = [
    "春分", "清明", "谷雨", "立夏", "小满", "芒种", "夏至", "小暑", "大暑", "立秋", "处暑", "白露",
    "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至", "小寒", "大寒", "立春", "雨水", "惊蛰",
];
use xuanyu_core::shared_primitives::SIGNS;

fn required<'a>(params: &'a Value, key: &str) -> Result<&'a Value, String> {
    params
        .get(key)
        .filter(|v| !v.is_null())
        .ok_or_else(|| format!("Missing calendar parameter {key}"))
}

fn year(params: &Value) -> Result<i32, String> {
    let value = required(params, "year")?;
    let parsed = value
        .as_i64()
        .or_else(|| value.as_str().and_then(|s| s.parse().ok()))
        .ok_or("Invalid calendar year")?;
    let year = i32::try_from(parsed).map_err(|_| "Calendar year out of range")?;
    if year == 0 {
        return Err("Historical calendar has no year zero".into());
    }
    Ok(year)
}

fn location(params: &Value) -> Result<(f64, String, f64, f64), String> {
    let (zone, zone_text) = chart_parameters::zone(Some(required(params, "zone")?))?;
    let lat = chart_parameters::coordinate(Some(required(params, "lat")?), 0.0, 90.0)?;
    let lon = chart_parameters::coordinate(Some(required(params, "lon")?), 0.0, 180.0)?;
    Ok((zone, zone_text, lat, lon))
}

/// flatlib.Datetime.fromJD serializes these nested fields independently from
/// the rounded display string; retain its arithmetic order and even rounding.
fn datetime(jd: f64, zone: f64) -> Value {
    let local = jd + zone / 24.0;
    let date = local.round_ties_even();
    let hour = (local + 0.5 - date) * 24.0;
    json!({"date":{"jdn":date as i64},"time":{"value":hour},"utcoffset":{"value":zone},"jd":jd})
}

fn ad(jd: f64, zone: f64) -> i32 {
    let day = (jd + zone / 24.0).round_ties_even();
    let (year, _, _, _) = xuanyu_ephe::reverse_julian_day(day - 0.5, true);
    if year <= 0 {
        -1
    } else {
        1
    }
}

fn source_term(
    term: &java_lunar::BirthWindowTerm,
    zone: f64,
    south: bool,
    include_tm: bool,
) -> Value {
    let name = TERMS[term.index];
    let name = if south {
        xuanyu_bazi::traditional_solar_terms::south_swap(name)
    } else {
        name
    };
    let mut result = json!({"ord":(term.index + 3) % 24,"jieqi":name,"jie":term.jie,
        "time":term.time,"jdn":term.jd,"ad":ad(term.jd, zone)});
    if include_tm {
        result["tm"] = datetime(term.jd, zone);
    }
    result
}

/// Resolve a displayed name with the same calendar and hemisphere as `jieqi/year`.
pub fn fenzhi_term(year: i32, name: &str, zone: f64, south: bool) -> Result<java_lunar::BirthWindowTerm, String> {
    let name = if south { xuanyu_bazi::traditional_solar_terms::south_swap(name) } else { name };
    let index = TERMS.iter().position(|term| *term == name).ok_or("请选择二十四节气之一")?;
    java_lunar::birth_source_term(year, index, zone)
}

fn selected_terms(params: &Value) -> Result<Vec<String>, String> {
    match params.get("jieqis") {
        None | Some(Value::Null) => Ok(Vec::new()),
        Some(Value::String(s)) => Ok(if s.is_empty() {
            Vec::new()
        } else {
            vec![s.clone()]
        }),
        Some(Value::Array(items)) => items
            .iter()
            .map(|v| {
                v.as_str()
                    .map(str::to_string)
                    .ok_or_else(|| "Invalid selected solar term".into())
            })
            .collect(),
        Some(_) => Ok(Vec::new()),
    }
}

fn seed_only(params: &Value) -> bool {
    match params.get("seedOnly") {
        Some(Value::Bool(v)) => *v,
        Some(Value::String(v)) => {
            matches!(v.to_ascii_lowercase().as_str(), "1" | "true" | "yes" | "on")
        }
        Some(Value::Number(v)) => v.as_f64().is_some_and(|n| n != 0.0),
        Some(Value::Array(v)) => !v.is_empty(),
        Some(Value::Object(v)) => !v.is_empty(),
        _ => false,
    }
}

// The Java controller uses ConvertUtility; Python keeps its own truthiness.
fn java_boolean(value: Option<&Value>) -> bool {
    xuanyu_ephe::java_parameters::boolean(value, false)
}

// `YearJieQi.computeJieQi` supplies this exact, restricted PerChart input;
// arbitrary request-level chart options are not forwarded by the source.
fn selected_chart(params: &Value, name: &str, stamp: &str) -> Result<Value, String> {
    let (date, time) = stamp
        .split_once(' ')
        .ok_or("Invalid selected solar-term timestamp")?;
    let mut args = json!({"date":date,"time":time,"zone":required(params,"zone")?,
        "lat":required(params,"lat")?,"lon":required(params,"lon")?,
        "hsys":params.get("hsys").cloned().unwrap_or(json!(0)),
        "zodiacal":params.get("zodiacal").cloned().unwrap_or(json!(0)),
        "doubingSu28":params.get("doubingSu28").cloned().unwrap_or(json!(0)),
        "predictive":false,"strongRecption":true,"name":name});
    // Preserve source's exact date and time strings in the returned params.
    args["date"] = json!(date);
    let chart = kinperchart::PerChart::new(&args)?;
    let raw_params = &chart.chart()["params"];
    let normalized = crate::astro_relative::western_params(raw_params, &args, false);
    let keys = [
        "birth",
        "ad",
        "lat",
        "lon",
        "hsys",
        "zone",
        "tradition",
        "zodiacal",
        "siderealAyanamsa",
        "doubingSu28",
        "showPdBounds",
        "pdtype",
        "pdMethod",
        "pdTimeKey",
    ];
    let mut echoed = Map::new();
    for key in keys {
        echoed.insert(
            key.into(),
            normalized.get(key).cloned().unwrap_or(Value::Null),
        );
    }
    echoed.insert("pdSyncRev".into(), json!(crate::reference_techniques::PD_SYNC_REV));
    echoed.insert("name".into(), json!(name));
    let mut surround = chart.surround()?;
    if let Some(fields) = surround.as_object_mut() {
        // `getChartObj` asks separately for exactly these three source
        // sections; the shared PerChart convenience getter has an extra one.
        fields.remove("besiegement");
    }
    Ok(json!({"params":echoed,"chart":chart.chart_obj()?,
        "receptions":chart.receptions()?,"mutuals":chart.mutuals()?,"declParallel":chart.decl_parallel()?,
        "aspects":{"normalAsp":chart.aspects()?,"immediateAsp":chart.immediate_aspects()?,"signAsp":chart.sign_aspects()?},
        "lots":chart.pars()?,"surround":surround,"guoStarSect":chart.guo_star_sect()?}))
}

fn python_year(params: &Value) -> Result<Value, String> {
    let year = year(params)?;
    let (zone, _, lat, _) = location(params)?;
    let selected = selected_terms(params)?;
    let rows = source_year_terms(year, zone, &selected)?;
    let mut charts = Map::new();
    if !seed_only(params) && !selected.is_empty() {
        for row in &rows {
            let name = TERMS[row.index];
            charts.insert(name.into(), selected_chart(params, name, &row.time)?);
        }
    }
    let values: Vec<Value> = rows
        .iter()
        .map(|term| source_term(term, zone, lat < 0.0, true))
        .collect();
    Ok(json!({"jieqi24":values,"charts":charts}))
}

fn source_year_terms(year: i32, zone: f64, selected: &[String]) -> Result<Vec<java_lunar::BirthWindowTerm>, String> {
    let mut rows = Vec::new();
    for index in 0..24 {
        if !selected.is_empty() && !selected.iter().any(|name| name == TERMS[index]) {
            continue;
        }
        rows.push(java_lunar::birth_source_term(year, index, zone)?);
    }
    rows.sort_by(|left, right| left.jd.total_cmp(&right.jd));
    if rows.len() >= 24 && rows.last().is_some_and(|last| TERMS[last.index] == "小寒") {
        rows.rotate_right(1);
    }
    Ok(rows)
}

/// The local 分至 table uses the same crossings, order and clock as YearJieQi.
pub fn fenzhi_year(params: &Value) -> Result<Value, String> {
    let year = year(params).or_else(|error| {
        params["date"].as_str().and_then(|date| date.get(0..4))
            .and_then(|prefix| prefix.parse::<i32>().ok()).ok_or(error)
    })?;
    if year == 0 || !(-12999..=16799).contains(&year) {
        return Err("Calendar year out of range".into());
    }
    let zone = match params.get("zone").filter(|value| !value.is_null()) {
        None => 0.0,
        Some(value) if matches!(value.as_str(), Some("Z" | "UTC")) => 0.0,
        Some(value) => chart_parameters::zone(Some(value))?.0,
    };
    let latitude = chart_parameters::coordinate(
        params.get("lat").filter(|value| !value.is_null()).or_else(|| params.get("latitude")),
        0.0,
        90.0,
    )?;
    let terms = xuanyu_ephe::with_reference_ephemeris_request(
        xuanyu_ephe::ReferenceEphemerisPolicy::configured(),
        || source_year_terms(year, zone, &[]),
    )?.into_iter().map(|term| {
        let name = TERMS[term.index];
        let name = if latitude < 0.0 { xuanyu_bazi::traditional_solar_terms::south_swap(name) } else { name };
        json!({"jieqi":name,"solarLongitude":term.index as f64 * 15.0,"jd":term.jd,"time":term.time})
    }).collect::<Vec<_>>();
    Ok(json!({"fenzhi":{"year":year,"zoneHours":zone,"terms":terms,
        "calculationBasis":"native Swiss Ephemeris tropical longitude",
        "parityStatus":"solar-term geometry only; legacy full interpretive envelope pending"}}))
}

fn zero_hour(jd: f64, zone: f64) -> f64 {
    (jd + zone / 24.0).round_ties_even() - zone / 24.0 - 0.5
}

fn year_ganzi(year: i32) -> String {
    use xuanyu_core::shared_primitives::{BRANCHES, STEMS};
    let year = if year == 0 { 1 } else { year };
    let astronomical = if year < 0 { year + 1 } else { year };
    let cycle = (astronomical - 4).rem_euclid(60) as usize;
    format!("{}{}", STEMS[cycle % 10], BRANCHES[cycle % 12])
}

fn month_wire(month: &Value, zone: f64) -> Result<Value, String> {
    let jd = month["jd"].as_f64().ok_or("Lunar source JD missing")?;
    let leap = month["leap"]
        .as_i64()
        .or_else(|| month["leap"].as_bool().map(|v| if v { 1 } else { 0 }))
        .ok_or("Lunar leap flag missing")?;
    Ok(
        json!({"date":month["date"],"time":month["time"],"tm":datetime(jd, zone),
        "jdn":jd,"name":month["name"],"year":month["year"],"leap":leap,"ad":ad(jd, zone)}),
    )
}

// `NongLi.__init__` finds the displayed name 冬至 *after* southern names
// are swapped, so its second solstice is the physical June solstice. Preserve
// the original subsequent month numbering, including unassigned month names.
fn southern_nongli(year: i32, zone: f64) -> Result<Value, String> {
    const MONTHS: [&str; 12] = [
        "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月",
        "腊月",
    ];
    let previous_year = if year == 1 { -1 } else { year - 1 };
    let previous = java_lunar::birth_source_term(previous_year, 18, zone)?;
    let winter = java_lunar::birth_source_term(year, 6, zone)?;
    let mut qi = vec![zero_hour(previous.jd, zone)];
    let mut current = Vec::new();
    for index in (0..24).step_by(2) {
        current.push(java_lunar::birth_source_term(year, index, zone)?);
    }
    current.sort_by(|a, b| a.jd.total_cmp(&b.jd));
    qi.extend(current.iter().map(|term| zero_hour(term.jd, zone)));
    let mut months = java_lunar::source_new_moons(year, zone)?;
    if months.is_empty() {
        return Err("Source lunar moon sequence missing".into());
    }
    let previous_day = zero_hour(previous.jd, zone);
    let winter_day = zero_hour(winter.jd, zone);
    let (mut start, mut end) = (0usize, 0usize);
    for (index, month) in months.iter_mut().enumerate() {
        month["name"] = Value::Null;
        month["leap"] = json!(0);
        let day = month["zeroJd"]
            .as_f64()
            .ok_or("Source lunar midnight missing")?;
        if day <= previous_day {
            start = index;
        }
        if day <= winter_day {
            end = index;
        } else {
            break;
        }
    }
    // Initialization must also cover moons beyond the second solstice.
    for month in &mut months {
        if month.get("name").is_none() {
            month["name"] = Value::Null;
        }
        if month.get("leap").is_none() {
            month["leap"] = json!(0);
        }
    }
    if end >= months.len() || end == 0 || start >= end {
        return Err("Southern lunar solstices are not bracketed".into());
    }
    months[end]["name"] = json!("冬月");
    let last = end - 1;
    let no_leap = last - start != 12;
    let (mut found_leap, mut month_index, mut qi_index) = (false, 10usize, 0usize);
    for index in start..=last {
        if !no_leap {
            let first = months[index]["zeroJd"]
                .as_f64()
                .ok_or("Source lunar midnight missing")?;
            let next = months[index + 1]["zeroJd"]
                .as_f64()
                .ok_or("Source lunar midnight missing")?;
            let mut result = (0usize, true);
            for (i, &day) in qi.iter().enumerate().skip(qi_index) {
                if first <= day && day < next {
                    result = (i + 1, true);
                    break;
                }
                if day >= next {
                    result = if i == 0 { (0, true) } else { (i, false) };
                    break;
                }
            }
            qi_index = result.0;
            if !result.1 && !found_leap {
                months[index]["leap"] = json!(1);
                month_index = (month_index + 11) % 12;
                found_leap = true;
            }
        }
        months[index]["name"] = json!(MONTHS[month_index]);
        month_index = (month_index + 1) % 12;
    }
    if start > 0 {
        let assigned = months[start]["name"]
            .as_str()
            .ok_or("First lunar month missing")?;
        let number = MONTHS
            .iter()
            .position(|name| *name == assigned)
            .ok_or("Unknown lunar month")?;
        // Python's negative list index wraps 正月 to 腊月.
        months[start - 1]["name"] = json!(MONTHS[(number + 11) % 12]);
    }
    // v3.16.1 NongLi.py:computeYearGanZi — lunar year changes at non-leap 正月
    // (skipping year 0 when stepping back from AD 1 to 1 BC).
    let zheng: Vec<usize> = months
        .iter()
        .enumerate()
        .filter(|(_, m)| {
            m["name"].as_str() == Some("正月") && m["leap"].as_i64().unwrap_or(0) == 0
        })
        .map(|(i, _)| i)
        .collect();
    let civil_years: Vec<i32> = months
        .iter()
        .map(|m| {
            m["year"]
                .as_i64()
                .ok_or_else(|| "Source lunar year missing".to_string())
                .map(|y| y as i32)
        })
        .collect::<Result<Vec<_>, _>>()?;
    for (index, month) in months.iter_mut().enumerate() {
        let label_year = if let Some(&prior) = zheng.iter().rev().find(|&&k| k <= index) {
            civil_years[prior]
        } else if let Some(&first_idx) = zheng.first() {
            let first = civil_years[first_idx];
            if first == 1 { -1 } else { first - 1 }
        } else {
            civil_years[index]
        };
        month["year"] = json!(year_ganzi(label_year));
    }
    let first = months
        .iter()
        .position(|m| m["name"] == "冬月")
        .unwrap_or(months.len() - 1);
    let mut result = Vec::new();
    for (index, month) in months.iter().enumerate().skip(first) {
        result.push(month_wire(month, zone)?);
        if index > 10 && month["name"] == "冬月" {
            break;
        }
    }
    let mut previous_wire = source_term(&previous, zone, false, true);
    let previous_date = previous
        .time
        .split_once(' ')
        .ok_or("Invalid previous solstice")?
        .0;
    previous_wire["date"] = json!(previous_date);
    previous_wire.as_object_mut().unwrap().remove("jieqi");
    Ok(
        json!({"months":result,"prevDongzi":previous_wire,"dongzi":source_term(&winter, zone, true, true)}),
    )
}

fn python_nongli(params: &Value) -> Result<Value, String> {
    let year = year(params)?;
    let (zone, _, lat, _) = location(params)?;
    if lat < 0.0 {
        return southern_nongli(year, zone);
    }
    // Preserve fractional numeric offsets; formatting them as HH:MM would
    // round away seconds that flatlib's numeric Time value keeps.
    let table = java_lunar::year_calendar_source(year, &zone.to_string())?;
    let mut months = Vec::new();
    for month in table["months"]
        .as_array()
        .ok_or("Lunar source months missing")?
    {
        months.push(month_wire(month, zone)?);
    }
    let winter = |key: &str, named: bool| -> Result<Value, String> {
        let src = &table[key];
        let jd = src["jd"].as_f64().ok_or("Lunar winter JD missing")?;
        let date = src["roundedDate"]
            .as_str()
            .ok_or("Lunar winter date missing")?;
        let time = src["roundedTime"]
            .as_str()
            .ok_or("Lunar winter time missing")?;
        let mut out = json!({"ord":21,"time":format!("{date} {time}"),"tm":datetime(jd, zone),
            "jdn":jd,"jie":false,"ad":ad(jd, zone)});
        if named {
            out["jieqi"] = json!("冬至");
        } else {
            out["date"] = json!(date);
        }
        Ok(out)
    };
    Ok(
        json!({"months":months,"prevDongzi":winter("prevDongzi", false)?,"dongzi":winter("dongzi", true)?}),
    )
}

fn date_num(date: &str, time: &str, zone: &Value) -> Result<f64, String> {
    calendar_engine::compute_jdn_num(&json!({"date":date,"time":time,"zone":zone}))?["jdn"]
        .as_f64()
        .ok_or_else(|| "Calendar Julian day missing".into())
}

fn stamp(jd: f64, zone: &Value) -> Result<String, String> {
    calendar_engine::compute_jdn_date(&json!({"jdn":jd,"zone":zone}))?["date"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| "Calendar timestamp missing".into())
}

fn slash_date(date: &str) -> String {
    match date.strip_prefix('-') {
        Some(rest) => format!("-{}", rest.replace('-', "/")),
        None => date.replace('-', "/"),
    }
}

fn roundtrip(jd: f64, zone: f64) -> f64 {
    let local = jd + zone / 24.0;
    let date = local.round_ties_even();
    let hour = (local + 0.5 - date) * 24.0;
    date + hour / 24.0 - zone / 24.0 - 0.5
}

fn difference(left: f64, right: f64) -> f64 {
    (left - right + 180.0).rem_euclid(360.0) - 180.0
}

fn mao_jd(
    session: &EphemerisSession,
    start: f64,
    zone: f64,
    lat: f64,
    lon: f64,
    by_lon: bool,
) -> Result<Option<f64>, String> {
    let flags = SWIEPH | SPEED | if by_lon { 0 } else { EQUATORIAL };
    let target = session.planet(start, 0, flags)?[0];
    let mut jd = start;
    for _ in 0..=50_000 {
        let angles = session.houses(jd, lat, lon, b'W', 0)?.angles;
        let east = if by_lon {
            angles[0]
        } else {
            (angles[2] + 90.0).rem_euclid(360.0)
        };
        let delta = difference(target, east) + 11.0 / 60.0;
        jd = roundtrip(jd + delta / 360.0, zone);
        if delta.abs() <= 0.0003 {
            return Ok(Some(jd));
        }
    }
    Ok(None)
}

fn planet(
    session: &EphemerisSession,
    jd: f64,
    body: i32,
    name: &str,
    lon: f64,
    lat: f64,
) -> Result<Value, String> {
    let ecl = session.planet(jd, body, SWIEPH | SPEED)?;
    let eq = session.planet(jd, body, SWIEPH | SPEED | EQUATORIAL)?;
    let horizontal = session.flatlib_chart_horizontal(jd, lon, lat, ecl[0], ecl[1]);
    let relocated = (ecl[0] + if lat < 0.0 { 180.0 } else { 0.0 }).rem_euclid(360.0);
    Ok(
        json!({"id":name,"type":"Planet","lon":relocated,"lat":ecl[1],"ra":eq[0].rem_euclid(360.0),"decl":eq[1],
        "sign":SIGNS[(relocated / 30.0) as usize],"signlon":relocated % 30.0,
        "azimuth":horizontal[0],"altitudeTrue":horizontal[1],"altitudeAppa":horizontal[2],
        "lonspeed":ecl[3],"latspeed":ecl[4],"raspeed":eq[3],"declspeed":eq[4]}),
    )
}

fn jd_to_seconds(jd: f64, zone: f64) -> i64 {
    let reconstructed = roundtrip(jd, zone);
    let local = reconstructed + zone / 24.0;
    let reform = 2_299_160.5 - zone / 24.0;
    let (_, _, _, h, m, s) = xuanyu_ephe::ut1_to_utc_no_session(local, reconstructed >= reform);
    let seconds = s + m as f64 * 60.0 + h as f64 * 3600.0 + jd.abs().floor() * 86400.0;
    (seconds * if jd > 0.0 { 1.0 } else { -1.0 }).round_ties_even() as i64
}

fn one(params: &Value, key: &str) -> bool {
    params
        .get(key)
        .is_some_and(|v| v.as_i64() == Some(1) || v.as_bool() == Some(true))
}

fn python_birth(params: &Value) -> Result<Value, String> {
    let (zone, _, lat, lon) = location(params)?;
    let zone_value = required(params, "zone")?;
    required(params, "date")?;
    required(params, "time")?;
    // Python treats an explicit ad < 0 as BC; unlike the Java controller,
    // zero does not reverse a positive input year.
    let mut normalized = params.clone();
    // BirthJieQi constructs flatlib.Datetime directly, including literal
    // year zero. Preserve that year for its solar-term window.
    normalized["_sourcePerChartCalendar"] = json!(true);
    if let Some(era) = normalized.get("ad").and_then(|v| {
        v.as_i64()
            .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
    }) {
        normalized["ad"] = json!(if era < 0 { -1 } else { 1 });
    }
    let time = chart_parameters::chart_time(&normalized)?;
    let year = time.year;
    let date = time.date_text;
    let month: u32 = date
        .rsplit('/')
        .nth(1)
        .ok_or("Birth month missing")?
        .parse()
        .map_err(|_| "Invalid birth month")?;
    let birth_jd = time.jd;
    let window = java_lunar::birth_term_window(year, month, zone, birth_jd)?;
    let jieqi: Vec<Value> = window
        .iter()
        .map(|term| source_term(term, zone, lat < 0.0, false))
        .collect();
    let base_date = if one(params, "useLocalMao") {
        date.clone()
    } else {
        let spring = java_lunar::birth_source_term(year, 0, zone)?;
        slash_date(
            stamp(spring.jd, zone_value)?
                .split_once(' ')
                .ok_or("Invalid spring stamp")?
                .0,
        )
    };
    let base_jd = date_num(&base_date, "06:00", zone_value)?;
    let session = EphemerisSession::new(None)?;
    let by_lon = one(params, "byLon");
    let mut fallback = None;
    let mut mao = mao_jd(&session, base_jd, zone, lat, lon, by_lon)?;
    if mao.is_none() && by_lon {
        fallback = Some("byRA");
        mao = mao_jd(&session, base_jd, zone, lat, lon, false)?;
    }
    if mao.is_none() {
        fallback = Some("none");
    }
    let sun = planet(&session, birth_jd, 0, "Sun", lon, lat)?;
    let moon = planet(&session, birth_jd, 1, "Moon", lon, lat)?;
    let jupiter = planet(&session, birth_jd, 5, "Jupiter", lon, lat)?;
    drop(session);
    let mao_time = if let Some(jd) = mao {
        stamp(jd, zone_value)?
            .split_once(' ')
            .ok_or("Invalid Mao timestamp")?
            .1
            .to_string()
    } else {
        "05:00:00".to_string()
    };
    let offset_jd = if mao.is_some() {
        date_num(&date, "05:00", zone_value)? - date_num(&date, &mao_time, zone_value)?
    } else {
        0.0
    };
    let mut out = json!({"jieqi":jieqi,"Sun":sun,"Moon":moon,"Jupiter":jupiter,
        "timeOffset":if mao.is_some() { jd_to_seconds(offset_jd, zone) } else { 0 },
        "timeOffsetJDN":offset_jd,"birthJDN":birth_jd,"mao":mao_time});
    if let Some(fallback) = fallback {
        out["maoFallback"] = json!(fallback);
    }
    Ok(out)
}

fn java_time_algorithm(params: &Value) -> i64 {
    match java_integer(params.get("timeAlg"), 0) {
        1 | 2 => 1,
        3 => 3,
        _ => 0,
    }
}

fn java_date(params: &Value) -> Result<(String, i64), String> {
    let original = required(params, "date")?
        .as_str()
        .ok_or("Invalid Java calendar date")?
        .replace('/', "-");
    let specified_ad = java_integer(params.get("ad"), 1);
    let negative = original.starts_with('-') || specified_ad != 1;
    let date = if negative && !original.starts_with('-') {
        format!("-{original}")
    } else {
        original
    };
    let ad = if negative { -1 } else { 1 };
    let (astronomical, month, day) = xuanyu_ephe::civil_calendar::parse_date(&date, ad)?;
    let display_year = xuanyu_ephe::civil_calendar::display_year(astronomical);
    if !xuanyu_ephe::civil_calendar::ymd_valid(display_year, month, day) {
        return Err("Invalid historical calendar date".into());
    }
    Ok((date, ad))
}

fn java_nongli_impl(params: &Value, south_flip: bool) -> Result<Value, String> {
    let (date, ad) = java_date(params)?;
    let zone = required(params, "zone")?;
    required(params, "time")?;
    required(params, "lon")?;
    // The controller passes the request latitude into OnlyFourColumns even
    // though its cache-key map contains a fixed latitude.
    required(params, "lat")?;
    location(params)?;
    let mut args = params.clone();
    args["date"] = json!(date);
    args["ad"] = json!(ad);
    args["timeAlg"] = json!(java_time_algorithm(params));
    args["gender"] = json!(true);
    args["after23NewDay"] = json!(java_integer(params.get("after23NewDay"), 1) == 1);
    args["lateZiHourUseNextDay"] = json!(java_integer(params.get("lateZiHourUseNextDay"), 1) == 1);
    args["southMonth"] = json!(if south_flip { "chong" } else { "none" });
    // Validate the full input moment before accessing downstream tables.
    chart_parameters::chart_time(&args)?;
    let chef = crate::nongli_calendar::chef_table();
    let mut result = crate::nongli_calendar::nongli_record(&args, ad, &chef, true, true, false)
        .map_err(|err| format!("Java lunar calculation: {err:?}"))?;
    if chart_parameters::coordinate(args.get("lat"), 0.0, 90.0)? < 0.0 {
        // `OnlyFourColumns` flips the chart's month pillar, while the
        // constructor's NongliHelper independently looks up the annual
        // calendar at latitude 0. Keep the south chart's columns/directions,
        // and obtain the scalar lunar fields with that northern lookup.
        let mut northern = args.clone();
        northern["lat"] = json!("0n00");
        northern["southMonth"] = json!("none");
        let mut lunar =
            crate::nongli_calendar::nongli_record(&northern, ad, &chef, true, true, false)
                .map_err(|err| format!("Java northern lunar lookup: {err:?}"))?;
        lunar["bazi"] = result["bazi"].clone();
        lunar["direct"] = result["direct"].clone();
        result = lunar;
    }
    if matches!(java_time_algorithm(params), 1 | 3) {
        let cal = xuanyu_bazi::bazi_calendar::compute_calendar(&args)?;
        let mut basis_calendar = cal.clone();
        basis_calendar["solarTime"] = cal["basisTime"].clone();
        let mut aligned =
            astrostudycn::shared_bazi::java_nongli(&args, &json!({"calendar":basis_calendar}))?;
        aligned["bazi"] = result["bazi"].clone();
        aligned["direct"] = result["direct"].clone();
        // OnlyFourColumns.directTimeJdn advances its saved starting instant
        // through all nine decade entries, starting at the entered clock time.
        // BaZiDirect starts from DateTimeUtility.getDateNum, whose order is
        // day + (time - zone) - 0.5. The shared calendar's flatlib order is
        // mathematically equal but can differ by one binary64 ULP. Rebuild
        // this Java-native value before adding the source's scaled seconds.
        let clock_jd = calendar_engine::compute_jdn_num_java(&args)
            .map_err(|error| format!("Java lunar clock JD: {error:?}"))?["jdn"]
            .as_f64().ok_or("Java lunar clock JD missing")?;
        let mut direct_jd = clock_jd;
        let seconds = cal["luck"]["jieSeconds"].as_f64().ok_or("Lunar direction seconds missing")?;
        let scaled_seconds = (seconds * (365.25 / 3.0)).trunc();
        direct_jd += scaled_seconds / 3600.0 / 24.0;
        let count = aligned["direct"]["direction"]
            .as_array()
            .ok_or("Lunar direction missing")?
            .len();
        for _ in 0..count {
            direct_jd += 10.0 * 365.2425;
        }
        aligned["direct"]["directTimeJdn"] = json!(direct_jd);
        if java_time_algorithm(params) == 1 {
            if let Some(map) = aligned.as_object_mut() {
                map.remove("clockTime");
                map.remove("solarTime");
            }
        } else {
            aligned["birth"] = cal["solarTime"].clone();
            aligned["solarTime"] = cal["solarTime"].clone();
            aligned["clockTime"] = cal["clockTime"].clone();
        }
        result = aligned;
    }
    // Accessing it here ensures a malformed zone never reaches a synthetic
    // fallback in the legacy formatting helpers.
    chart_parameters::zone(Some(zone))?;
    Ok(result)
}

fn java_nongli(params: &Value) -> Result<Value, String> {
    java_nongli_impl(params, false)
}

fn java_calendar(params: &Value) -> Result<Value, String> {
    let (date, ad) = java_date(params)?;
    let zone = required(params, "zone")?
        .as_str()
        .ok_or("Invalid Java calendar zone")?;
    let lon = required(params, "lon")?.clone();
    chart_parameters::zone(params.get("zone"))?;
    chart_parameters::coordinate(Some(&lon), 0.0, 180.0)?;
    let lon_text = lon.as_str().map(str::to_owned).unwrap_or_else(|| lon.to_string());
    let (year, month, _) =
        crate::nongli_calendar::split_ymd(&date).ok_or("Invalid Java calendar date")?;
    let first = format!("{year:02}-{month:02}-01");
    let base = crate::nongli_calendar::get_date_num(&first, "12:00:00", zone)
        .ok_or("Invalid Java calendar month")?;
    let mut args = json!({"date":first,"time":"12:00:00","zone":zone,"lon":lon,
        "lat":"0n00","ad":ad,"timeAlg":0,"gender":true,
        "after23NewDay":false,"lateZiHourUseNextDay":true});
    let chef = crate::nongli_calendar::chef_table();
    let to_birth = |offset| crate::nongli_calendar::format_jdn(base + f64::from(offset), zone, false);
    let mut make = |birth: &str, batch: &mut crate::nongli_calendar::NongliBatch| -> Result<Value, String> {
        let (date, time) = birth
            .split_once(' ')
            .ok_or("Invalid Java calendar day stamp")?;
        args["date"] = json!(date);
        args["time"] = json!(time);
        let mut result = batch.record(&args, ad, &chef)
            .map_err(|err| format!("Java monthly calendar: {err:?}"))?;
        // NongliHelper checks the original 24-term by-date map at the clock date (v3.16.0 copyJieqiFields).
        let clock_date = date;
        let jd = crate::nongli_calendar::get_date_num(clock_date, time, zone)
            .or_else(|| result["jdn"].as_f64())
            .ok_or("Java lunar JD missing")?;
        let (annual, _) = chart_calendar::nongli_year_tables(clock_date, jd, clock_date.starts_with('-'), zone, &lon_text)?;
        let terms = annual["jieqi24"].as_array().ok_or("Java lunar year missing terms")?;
        let term = terms.iter().find(|term| {
            term["time"].as_str()
                .and_then(|time| time.split_once(' '))
                .is_some_and(|(term_date, _)| term_date == clock_date)
        });
        match term {
            Some(term) => {
                result["jieqi"] = term["jieqi"].clone();
                result["jieqiTime"] = term["time"].clone();
                result["jieqiJdn"] = term["jdn"].clone();
            }
            None => {
                result["jieqi"] = Value::Null;
                result["jieqiTime"] = Value::Null;
                result["jieqiJdn"] = json!(0.0);
            }
        }
        Ok(result)
    };
    let mut batch = crate::nongli_calendar::NongliBatch::default();
    // CalendarHelper completes each run of date conversions before it
    // asks NongliHelper for the corresponding series of lunar days.
    let births = (0..38).map(to_birth).collect::<Vec<_>>();
    let days = births.iter().map(|birth| make(birth, &mut batch)).collect::<Result<Vec<_>, _>>()?;
    let mut batch = crate::nongli_calendar::NongliBatch::default();
    let previous = (1..7).map(|day| to_birth(-day)).collect::<Vec<_>>();
    let prev_days = previous.iter().map(|birth| make(birth, &mut batch)).collect::<Result<Vec<_>, _>>()?;
    Ok(json!({"days":days,"prevDays":prev_days}))
}

fn java_year(params: &Value) -> Result<Value, String> {
    required(params, "year")?;
    location(params)?;
    let mut normalized = params.clone();
    normalized["seedOnly"] = json!(java_boolean(params.get("seedOnly")));
    normalized["hsys"] = json!(java_integer(params.get("hsys"), 0));
    normalized["doubingSu28"] = json!(i32::from(java_boolean(params.get("doubingSu28"))));
    let mut result = python_year(&normalized)?;
    if seed_only(&normalized) {
        return Ok(result);
    }
    // JieQiController.setupBazi constructs BaZi(..., after23NewDay=false)
    // regardless of the switches used for selected-chart lunar metadata.
    let ad = if java_integer(params.get("ad"), 1) != 1
        || params
            .get("date")
            .and_then(Value::as_str)
            .is_some_and(|d| d.starts_with('-'))
    {
        -1
    } else {
        1
    };
    let rows = result["jieqi24"]
        .as_array_mut()
        .ok_or("Java year terms missing")?;
    let time_alg = java_time_algorithm(params);
    let zone_str = params["zone"].as_str().unwrap_or("+08:00");
    for row in rows {
        let stamp = row["time"].as_str().ok_or("Java year term time missing")?;
        let (date, time) = stamp.split_once(' ').ok_or("Invalid Java year term time")?;
        let args = json!({"date":date,"time":time,"zone":params["zone"],"lat":params["lat"],"lon":params["lon"],
            "ad":ad,"timeAlg":time_alg,"after23NewDay":false,
            "lateZiHourUseNextDay":true,"gender":true,"southMonth":"chong",
            "phaseType":java_integer(params.get("phaseType"), 0)});
        // The year table asks for four columns, independent of the lunar UI's year range.
        let mut columns = crate::nongli_calendar::four_columns(&args)
            .map_err(|err| format!("Java yearly four columns: {err:?}"))?;
        // v3.16.1 JieQiController.java: 交节那一刻年/月柱按交节后 1.5 秒钟表时刻取
        // （对所有 timeAlg 包含 DirectTime 生效；1.5 秒在公元前截断与现代四舍五入下都稳在节后）。
        if let Some(after) = instant_just_after_jie(stamp, zone_str) {
            if let Some((after_date, after_time)) = after.split_once(' ') {
                let mut direct_args = args.clone();
                direct_args["date"] = json!(after_date);
                direct_args["time"] = json!(after_time);
                direct_args["ad"] = json!(if after_date.starts_with('-') { -1 } else { 1 });
                direct_args["timeAlg"] = json!(1);
                let dc = crate::nongli_calendar::four_columns(&direct_args)
                    .map_err(|err| format!("Java yearly direct four columns: {err:?}"))?;
                columns["year"] = dc["year"].clone();
                columns["month"] = dc["month"].clone();
            }
        }
        row["bazi"] = json!({"fourColumns":columns});
    }
    if let Some(charts) = result["charts"].as_object_mut() {
        for value in charts.values_mut() {
            let chart_params = &value["params"];
            let birth = chart_params["birth"]
                .as_str()
                .ok_or("Selected chart birth missing")?;
            let (date, time) = birth
                .split_once(' ')
                .ok_or("Invalid selected chart birth")?;
            let args = json!({"date":date,"time":time,"zone":chart_params["zone"],
                "lat":chart_params["lat"],"lon":chart_params["lon"],"ad":ad,"timeAlg":0,
                "after23NewDay":java_integer(params.get("after23NewDay"), 1),
                "lateZiHourUseNextDay":java_integer(params.get("lateZiHourUseNextDay"), 1)});
            value["chart"]["nongli"] = java_nongli_impl(&args, true)?;
        }
    }
    Ok(result)
}

/// v3.16.1 `JieQiController.instantJustAfterJie`: displayed Jie crossing time + 1.5s.
pub(crate) fn instant_just_after_jie(jie_time: &str, zone: &str) -> Option<String> {
    let (date, time) = jie_time.split_once(' ')?;
    let jdn = crate::nongli_calendar::get_date_num(date, time, zone)?;
    Some(crate::nongli_calendar::format_jdn(jdn + 1.5 / 86400.0, zone, false))
}

/// Compute the unwrapped body of a named endpoint from its flat request.
pub fn compute(method: &str, params: &Value) -> Result<Value, String> {
    if !params.is_object() {
        return Err("Calendar request must be an object".into());
    }
    match method {
        // A CherryPy handler uses one flatlib worker for its entire calculation,
        // including date formatting and auxiliary solar-term calculations.
        "python_year" | "python_nongli" | "python_birth" => {
            xuanyu_ephe::with_reference_ephemeris_request(
                xuanyu_ephe::ReferenceEphemerisPolicy::configured(),
                || match method {
                    "python_year" => python_year(params),
                    "python_nongli" => python_nongli(params),
                    _ => python_birth(params),
                },
            )
        }
        "java_year" => java_year(params),
        "java_nongli" => java_nongli(params),
        "java_calendar" => java_calendar(params),
        _ => Err(format!("Unknown calendar reference method: {method}")),
    }
}

#[cfg(test)]
mod v3161_tests {
    use super::*;

    fn direct_month(ad: i32, stamp: &str) -> String {
        let (date, time) = stamp.split_once(' ').unwrap();
        let cols = crate::nongli_calendar::four_columns(&json!({
            "date": date,
            "time": time,
            "zone": "+08:00",
            "lon": "119e19",
            "lat": "26n04",
            "ad": ad,
            "timeAlg": 1,
            "after23NewDay": false,
            "lateZiHourUseNextDay": true,
            "gender": true,
            "southMonth": "none",
        }))
        .unwrap();
        cols["month"]["ganzi"].as_str().unwrap().to_string()
    }

    /// Upstream `JieQiRowPillarInstantTest.java`.
    #[test]
    fn jieqi_row_pillar_instant_bc_and_modern_direct_time() {
        let after_bc = instant_just_after_jie("-500-03-11 16:45:28", "+08:00").unwrap();
        assert_ne!(after_bc, "-500-03-11 16:45:28");
        assert!(after_bc.starts_with("-500-03-11 16:45:"), "after_bc={after_bc}");
        assert_eq!(direct_month(-1, &after_bc), "辛卯");

        let after_lixia = instant_just_after_jie("-500-05-13 00:27:14", "+08:00").unwrap();
        assert_eq!(direct_month(-1, &after_lixia), "癸巳");

        assert_eq!(direct_month(1, "2026-03-05 21:58:59"), "庚寅");
        let after_modern = instant_just_after_jie("2026-03-05 21:58:59", "+08:00").unwrap();
        assert!(
            after_modern.as_str() > "2026-03-05 21:58:59"
                && after_modern.as_str() < "2026-03-05 21:59:02",
            "after_modern={after_modern}"
        );
        assert_eq!(direct_month(1, &after_modern), "辛卯");

        // End-to-end `java_year` with DirectTime (`timeAlg: 1`) must also apply +1.5s.
        let yr = compute(
            "java_year",
            &json!({
                "year": 2026,
                "zone": "+08:00",
                "lon": "119e19",
                "lat": "26n04",
                "timeAlg": 1
            }),
        )
        .unwrap();
        let jingzhe = yr["jieqi24"]
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r["jieqi"] == "惊蛰")
            .unwrap();
        assert_eq!(jingzhe["bazi"]["fourColumns"]["month"]["ganzi"], "辛卯");
    }
}
