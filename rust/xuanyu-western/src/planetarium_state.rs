//! Native `/planetarium/state`, using the reference BSC5 catalog and Swiss sky.
//!
//! The original service builds a PerChart then projects a physical sky. The
//! existing natal and mansion kernels provide its actual Swiss calculations.
use std::collections::HashSet;
use std::os::raw::{c_double, c_int};
use std::sync::OnceLock;

use xuanyu_ephe::runtime_clock::MonotonicInstant;
use xuanyu_ephe::{chart_parameters, civil_calendar, java_parameters, EphemerisSession, EQUATORIAL, SPEED, SWIEPH, TOPOCENTRIC};
use serde_json::{json, Map, Value};

#[path = "astro_original_derived_fixed_stars.rs"]
mod original_fixed_stars;

extern "C" {
    fn swe_azalt(
        jd: c_double,
        conversion: c_int,
        geopos: *const c_double,
        pressure: c_double,
        temperature: c_double,
        input: *const c_double,
        output: *mut c_double,
    );
}

const BODY_IDS: &[&str] = &[
    "Sun",
    "Moon",
    "Mercury",
    "Venus",
    "Mars",
    "Jupiter",
    "Saturn",
    "Uranus",
    "Neptune",
    "Pluto",
    "North Node",
    "South Node",
];
const QIZHENG: &[&str] = &[
    "Sun",
    "Moon",
    "Mercury",
    "Venus",
    "Mars",
    "Jupiter",
    "Saturn",
    "North Node",
    "South Node",
];
const REAL_BODIES: &[(&str, i32, &str)] = &[
    ("Sun", 0, "太阳"),
    ("Moon", 1, "月亮"),
    ("Mercury", 2, "水星"),
    ("Venus", 3, "金星"),
    ("Mars", 4, "火星"),
    ("Jupiter", 5, "木星"),
    ("Saturn", 6, "土星"),
    ("Uranus", 7, "天王星"),
    ("Neptune", 8, "海王星"),
    ("Pluto", 9, "冥王星"),
];
const ZODIAC_LABELS: &[&str] = &[
    "白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
];
const ZODIAC_IDS: &[&str] = &[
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

use crate::western_primitives::norm360 as norm;
fn number(value: Option<&Value>, default: f64) -> f64 {
    value
        .and_then(|v| v.as_f64().or_else(|| v.as_str()?.trim().parse().ok()))
        .filter(|x: &f64| x.is_finite())
        .unwrap_or(default)
}
fn text<'a>(value: &'a Value, key: &str) -> &'a str {
    value.get(key).and_then(Value::as_str).unwrap_or("")
}
fn field(value: &Value, key: &str) -> Value {
    value.get(key).cloned().unwrap_or(Value::Null)
}
fn truthy(value: &Value) -> bool {
    crate::western_objects::source_truthy(Some(value))
}
fn is_flag(value: Option<&Value>) -> bool {
    match value {
        Some(Value::Bool(v)) => *v,
        Some(Value::Number(v)) => v.as_f64() == Some(1.0),
        Some(Value::String(v)) => matches!(v.as_str(), "1" | "true" | "True"),
        _ => false,
    }
}
fn any_flag(params: &Value, a: &str, b: &str) -> bool {
    is_flag(params.get(a)) || is_flag(params.get(b))
}
fn house_index(value: Option<&Value>) -> usize {
    let index = value.and_then(|v| match v {
        Value::Number(n) => n.as_i64().or_else(|| n.as_f64().map(|x| x as i64)),
        Value::String(s) => s.trim().parse().ok(),
        Value::Bool(b) => Some(i64::from(*b)),
        _ => None,
    });
    index
        .filter(|i| (0..chart_parameters::HOUSE_SYSTEMS.len() as i64).contains(i))
        .unwrap_or(0) as usize
}

#[derive(Clone)]
struct CatalogStar {
    id: String,
    name: String,
    bayer: String,
    flamsteed: String,
    constellation: String,
    ra: f64,
    decl: f64,
    mag: f64,
    color_index: Value,
    temperature: Value,
    spectral: Value,
}

// Equivalent to Python's `re.findall(r"[-+]?\d+(?:\.\d+)?", ...)`.
fn catalog_numbers(input: &str) -> Vec<f64> {
    let bytes = input.as_bytes();
    let mut i = 0;
    let mut result = Vec::new();
    while i < bytes.len() {
        let start = i;
        if matches!(bytes[i], b'+' | b'-') && i + 1 < bytes.len() && bytes[i + 1].is_ascii_digit() {
            i += 1;
        } else if !bytes[i].is_ascii_digit() {
            i += 1;
            continue;
        }
        while i < bytes.len() && bytes[i].is_ascii_digit() {
            i += 1;
        }
        if i + 1 < bytes.len() && bytes[i] == b'.' && bytes[i + 1].is_ascii_digit() {
            i += 1;
            while i < bytes.len() && bytes[i].is_ascii_digit() {
                i += 1;
            }
        }
        if let Ok(value) = input[start..i].parse() {
            result.push(value);
        }
    }
    result
}

fn catalog() -> Result<&'static Vec<CatalogStar>, String> {
    static CATALOG: OnceLock<Result<Vec<CatalogStar>, String>> = OnceLock::new();
    let result = CATALOG.get_or_init(|| {
        let rows: Vec<Value> = serde_json::from_str(xuanyu_ephe::pack_str!(
            "planetarium",
            "bsc5-horosa.json",
            "../../../web/public/data/planetarium/bsc5-horosa.json"
        ))
        .map_err(|e| format!("无法读取 BSC5 目录: {e}"))?;
        let mut stars = Vec::new();
        for row in rows {
            let ra = catalog_numbers(text(&row, "RA"));
            let decl = catalog_numbers(text(&row, "Dec"));
            if ra.len() < 3 || decl.len() < 3 {
                continue;
            }
            let mag = number(row.get("Vmag"), 99.0);
            if mag > 6.5 {
                continue;
            }
            let bayer = text(&row, "B").to_owned();
            let flamsteed = text(&row, "F").to_owned();
            let constellation = text(&row, "C").to_owned();
            let mut name = text(&row, "N").to_owned();
            if name.is_empty() {
                name = format!("{bayer} {constellation}").trim().to_owned();
            }
            if name.is_empty() {
                name = format!("{flamsteed} {constellation}").trim().to_owned();
            }
            if name.is_empty() {
                name = format!("HR {}", text(&row, "HR")).trim().to_owned();
            }
            let id = format!("bsc5-{}", text(&row, "HR"));
            let ra = norm((ra[0] + ra[1] / 60.0 + ra[2] / 3600.0) * 15.0);
            let sign = if text(&row, "Dec").trim().starts_with('-') {
                -1.0
            } else {
                1.0
            };
            let decl = sign * (decl[0].abs() + decl[1].abs() / 60.0 + decl[2].abs() / 3600.0);
            let temperature = row
                .get("K")
                .and_then(|v| v.as_f64().or_else(|| v.as_str()?.trim().parse().ok()))
                .filter(|v: &f64| v.is_finite())
                .map_or(Value::Null, |v| json!(v));
            stars.push(CatalogStar {
                id,
                name,
                bayer,
                flamsteed,
                constellation,
                ra,
                decl,
                mag,
                color_index: field(&row, "B-V"),
                temperature,
                spectral: field(&row, "SpectralCls"),
            });
        }
        stars.sort_by(|a, b| a.mag.total_cmp(&b.mag));
        Ok(stars)
    });
    result.as_ref().map_err(Clone::clone)
}

fn swiss_catalog_count() -> usize {
    static COUNT: OnceLock<usize> = OnceLock::new();
    *COUNT.get_or_init(|| {
        let mut seen = HashSet::new();
        for line in xuanyu_ephe::pack_str!(
            "planetarium",
            "fixstars.cat",
            "../../../web/src-tauri/resources/ephe/fixstars.cat"
        )
        .lines()
        {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let parts: Vec<_> = line.split(',').map(str::trim).collect();
            if parts.len() < 14 {
                continue;
            }
            let Ok(mag) = parts[13].parse::<f64>() else {
                continue;
            };
            if mag > 6.5 || mag >= 99.0 {
                continue;
            }
            let label = if !parts[0].is_empty() {
                parts[0]
            } else if !parts[1].is_empty() {
                parts[1]
            } else {
                "Star"
            };
            let lower = label.to_lowercase();
            let bayer = parts[1].to_lowercase();
            if lower.contains("cluster")
                || lower.contains("galaxy")
                || lower.starts_with("gal.")
                || lower == "great attractor"
                || matches!(bayer.as_str(), "m31" | "m44")
            {
                continue;
            }
            let n = |i: usize| {
                parts
                    .get(i)
                    .and_then(|s| s.parse::<f64>().ok())
                    .unwrap_or(0.0)
            };
            let ra = (n(3) + n(4) / 60.0 + n(5) / 3600.0) * 15.0;
            let sign = if parts[6].starts_with('-') { -1.0 } else { 1.0 };
            let decl = sign * (n(6).abs() + n(7).abs() / 60.0 + n(8).abs() / 3600.0);
            let key = if parts[1].is_empty() { label } else { parts[1] };
            seen.insert((
                key.to_owned(),
                (ra * 100_000.0).round_ties_even() as i64,
                (decl * 100_000.0).round_ties_even() as i64,
            ));
        }
        seen.len()
    })
}

fn precess(jd: f64, ra: f64, decl: f64) -> (f64, f64) {
    let t = (jd - 2451545.0) / 36525.0;
    let zeta = ((2306.2181 * t + 0.30188 * t * t + 0.017998 * t.powi(3)) / 3600.0).to_radians();
    let z = ((2306.2181 * t + 1.09468 * t * t + 0.018203 * t.powi(3)) / 3600.0).to_radians();
    let theta = ((2004.3109 * t - 0.42665 * t * t - 0.041833 * t.powi(3)) / 3600.0).to_radians();
    let ra0 = ra.to_radians();
    let dec0 = decl.to_radians();
    let a = dec0.cos() * (ra0 + zeta).sin();
    let b = theta.cos() * dec0.cos() * (ra0 + zeta).cos() - theta.sin() * dec0.sin();
    let c = theta.sin() * dec0.cos() * (ra0 + zeta).cos() + theta.cos() * dec0.sin();
    (
        norm((a.atan2(b) + z).to_degrees()),
        c.clamp(-1.0, 1.0).asin().to_degrees(),
    )
}

fn horizontal_eq(
    _session: &EphemerisSession,
    jd: f64,
    lon: f64,
    lat: f64,
    ra: f64,
    decl: f64,
) -> [f64; 3] {
    let geo = [lon, lat, 150.0];
    let input = [ra, decl, 1.0];
    let mut out = [0.0; 3];
    // The session holds the shared Swiss lock for this global-state call.
    unsafe {
        swe_azalt(
            jd,
            1,
            geo.as_ptr(),
            1000.0,
            20.0,
            input.as_ptr(),
            out.as_mut_ptr(),
        );
    }
    out
}

fn apply_moon_topocentric(bodies: &mut [Value], jd: f64, lon: f64, lat: f64) {
    // v3.16.0: 月亮高度/方位按站心坐标算（height=150.0，与 webplanetariumsrv._apply_moon_topocentric 一致）。
    let Ok(session) = EphemerisSession::new(None) else {
        return;
    };
    for body in bodies {
        if text(body, "id") != "Moon" {
            continue;
        }
        session.set_topocentric(lon, lat, 150.0);
        if let Ok(xx) = session.planet(jd, 1, SWIEPH | TOPOCENTRIC | EQUATORIAL) {
            let horiz = horizontal_eq(&session, jd, lon, lat, xx[0], xx[1]);
            horizontal_fields(body, horiz);
            body["topocentric"] = json!(true);
        }
    }
}

fn visibility(item: &mut Value, sun_altitude: Option<f64>) {
    let alt = number(
        item.get("altitudeAppa")
            .or_else(|| item.get("altitudeTrue")),
        0.0,
    );
    let above = alt > 0.0;
    let twilight = sun_altitude.map(|sun| {
        if sun > 0.0 {
            "day"
        } else if sun > -6.0 {
            "civil"
        } else if sun > -12.0 {
            "nautical"
        } else if sun > -18.0 {
            "astronomical"
        } else {
            "night"
        }
    });
    let visible = above
        && !(item.get("mag").is_some_and(|v| !v.is_null())
            && sun_altitude.is_some_and(|sun| sun > -6.0)
            && number(item.get("mag"), 99.0) > 1.5);
    let horizon = if alt > 60.0 {
        "高空"
    } else if alt > 15.0 {
        "可见"
    } else if alt > 0.0 {
        "近地平"
    } else if alt > -6.0 {
        "地平线下"
    } else {
        "不可见"
    };
    item["visible"] = json!(visible);
    item["aboveHorizon"] = json!(above);
    item["horizonState"] = json!(horizon);
    item["twilight"] = json!(twilight);
}

fn plain_object(object: &Value, sun_altitude: Option<f64>) -> Value {
    let lon = number(object.get("lon"), 0.0);
    let id = text(object, "id");
    let name = object
        .get("name")
        .filter(|v| truthy(v))
        .cloned()
        .unwrap_or_else(|| json!(id));
    let longitude = norm(lon);
    let sign_index = ((longitude / 30.0).floor() as usize).min(11);
    let mut result = json!({
        "id": id, "name": name, "type": text(object, "type"), "lon": lon,
        "lat": number(object.get("lat"), 0.0), "ra": number(object.get("ra"), 0.0),
        "decl": number(object.get("decl"), 0.0), "azimuth": number(object.get("azimuth"), 0.0),
        "altitudeTrue": number(object.get("altitudeTrue"), 0.0),
        "altitudeAppa": number(object.get("altitudeAppa"), 0.0),
        "mag": field(object, "mag"), "sign": field(object, "sign"), "signlon": field(object, "signlon"),
        "house": field(object, "house"), "su28": field(object, "su28"),
        "zodiacSign": ZODIAC_LABELS[sign_index], "zodiacSignId": ZODIAC_IDS[sign_index],
        "zodiacDegree": longitude - sign_index as f64 * 30.0,
    });
    for key in ["lonspeed", "latspeed"] {
        if let Some(value) = object.get(key).filter(|v| !v.is_null()) {
            result[key] = value.clone();
        }
    }
    visibility(&mut result, sun_altitude);
    result
}

fn horizontal_fields(row: &mut Value, horizontal: [f64; 3]) {
    row["azimuth"] = json!(horizontal[0]);
    row["altitudeTrue"] = json!(horizontal[1]);
    row["altitudeAppa"] = json!(horizontal[2]);
}

fn catalog_star(
    session: &EphemerisSession,
    star: &CatalogStar,
    jd: f64,
    longitude: f64,
    latitude: f64,
    sun_altitude: Option<f64>,
) -> Value {
    let (ra, decl) = precess(jd, star.ra, star.decl);
    let horizontal = horizontal_eq(session, jd, longitude, latitude, ra, decl);
    let mut result = json!({
        "id": star.id, "name": star.name, "bayer": star.bayer, "flamsteed": star.flamsteed,
        "constellation": star.constellation, "ra": star.ra, "decl": star.decl, "mag": star.mag,
        "colorIndex": star.color_index, "colorTemperature": star.temperature,
        "spectralClass": star.spectral, "kind": "catalogStar",
        "azimuth": horizontal[0], "altitudeTrue": horizontal[1], "altitudeAppa": horizontal[2],
    });
    visibility(&mut result, sun_altitude);
    result
}

fn attach_true_stars(
    session: &EphemerisSession,
    su28: &mut [Value],
    jd: f64,
    lon: f64,
    lat: f64,
) -> Result<(), String> {
    let catalog = catalog()?;
    for star in su28 {
        let (catalog_id, name) = match text(star, "id") {
            ",41Ari" => ("bsc5-801", "35 Ari"),
            ",etCnc" => ("bsc5-3357", "θ Cnc"),
            _ => continue,
        };
        let Some(real) = catalog.iter().find(|item| item.id == catalog_id) else {
            continue;
        };
        let (ra, decl) = precess(jd, real.ra, real.decl);
        let hor = horizontal_eq(session, jd, lon, lat, ra, decl);
        star["trueStar"] = json!({"id":catalog_id, "name":name, "raJ2000":real.ra, "declJ2000":real.decl,
            "ra":ra, "decl":decl, "azimuth":hor[0], "altitudeTrue":hor[1], "altitudeAppa":hor[2]});
    }
    Ok(())
}

fn ecliptic_line(
    session: &EphemerisSession,
    jd: f64,
    longitude: f64,
    latitude: f64,
    obliquity: f64,
    start: i32,
    end: i32,
    step: i32,
    key: &str,
    label: &str,
) -> Value {
    let mut points = Vec::new();
    let mut position = start;
    while position <= end {
        let lon = norm(position as f64);
        let eq = session.transform_coordinates(lon, 0.0, -obliquity);
        let hor = session.flatlib_chart_horizontal(jd, longitude, latitude, lon, 0.0);
        points.push(json!({"lon":lon,"lat":0,"ra":norm(eq[0]),"decl":eq[1],
            "azimuth":hor[0],"altitudeTrue":hor[1],"altitudeAppa":hor[2]}));
        position += step;
    }
    json!({"key":key,"label":label,"points":points})
}

fn overlays(
    session: &EphemerisSession,
    chart: &Value,
    jd: f64,
    lon: f64,
    lat: f64,
    obliquity: f64,
) -> Value {
    let horizon: Vec<_> = (0..=360)
        .step_by(5)
        .map(|az| json!({"azimuth":az,"altitudeTrue":0,"altitudeAppa":0}))
        .collect();
    let meridian: Vec<_> = (-80..=90)
        .step_by(5)
        .map(|alt| json!({"azimuth":180,"altitudeTrue":alt,"altitudeAppa":alt}))
        .collect();
    let equator: Vec<_> = (0..=360)
        .step_by(5)
        .map(|ra| {
            let hor = horizontal_eq(session, jd, lon, lat, ra as f64, 0.0);
            json!({"ra":ra,"decl":0,"azimuth":hor[0],"altitudeTrue":hor[1],"altitudeAppa":hor[2]})
        })
        .collect();
    let zodiac: Vec<_> = ZODIAC_LABELS
        .iter()
        .enumerate()
        .map(|(i, label)| {
            let start = i as i32 * 30;
            let mut line = ecliptic_line(
                session,
                jd,
                lon,
                lat,
                obliquity,
                start,
                start + 30,
                2,
                &format!("zodiac-{i}"),
                label,
            );
            line["startLon"] = json!(start);
            line["endLon"] = json!(start + 30);
            line
        })
        .collect();
    let mut houses = chart["chart"]["houses"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    houses.sort_by_key(|house| {
        text(house, "id")
            .trim_start_matches("House")
            .parse::<usize>()
            .unwrap_or(0)
    });
    let houses: Vec<_> = houses
        .iter()
        .map(|house| {
            let mut row = plain_object(house, None);
            let hor = session.flatlib_chart_horizontal(jd, lon, lat, number(house.get("lon"), 0.0), 0.0);
            horizontal_fields(&mut row, hor);
            row
        })
        .collect();
    json!({
        "horizon":{"key":"horizon","label":"地平线","points":horizon},
        "meridian":{"key":"meridian","label":"子午线","points":meridian},
        "equator":{"key":"equator","label":"天赤道","points":equator},
        "ecliptic":ecliptic_line(session, jd, lon, lat, obliquity, 0, 360, 2, "ecliptic", "黄道"),
        "zodiac":zodiac,"houses":houses,
    })
}

fn local_event(jd: f64, offset_days: f64) -> Value {
    let local_jd = jd + offset_days;
    let (mut year, mut month, mut day, hour) = civil_calendar::revjul(local_jd);
    let total = (hour * 3600.0).round_ties_even() as i64;
    let mut hh = total / 3600;
    let mm = total.rem_euclid(3600) / 60;
    let ss = total.rem_euclid(60);
    if hh >= 24 {
        let carry = hh / 24;
        hh %= 24;
        (year, month, day, _) = civil_calendar::revjul((local_jd + 0.5).floor() + carry as f64);
    }
    let date =
        civil_calendar::format_display_date(civil_calendar::display_year(year), month, day, '-');
    let time = format!("{hh:02}:{mm:02}:{ss:02}");
    json!({"jd":jd,"hour":hour,"iso":format!("{date} {time}"),"time":time})
}

fn rise_set(session: &EphemerisSession, jd: f64, lon: f64, lat: f64, offset_days: f64) -> Value {
    let midnight = (jd + offset_days + 0.5).floor() - 0.5 - offset_days;
    let mut result = serde_json::Map::new();
    for &(id, body, _) in REAL_BODIES {
        let geo = [lon, lat, 150.0];
        let event = |flag| {
            session
                .rise_set_transit_with_atmosphere(midnight, body, flag, geo, 1013.25, 15.0)
                .ok()
                .filter(|v| *v != 0.0)
                .map_or(Value::Null, |v| local_event(v, offset_days))
        };
        result.insert(
            id.into(),
            json!({"rise":event(1 | 256),"transit":event(4),"set":event(2 | 256)}),
        );
    }
    Value::Object(result)
}

fn python_integer(value: Option<&Value>, default: i64) -> i64 {
    value
        .and_then(|v| match v {
            Value::Number(n) => n.as_i64().or_else(|| n.as_f64().map(|n| n as i64)),
            Value::String(s) => s.trim().parse().ok(),
            Value::Bool(b) => Some(i64::from(*b)),
            _ => None,
        })
        .unwrap_or(default)
}

fn required_integer(value: &Value) -> Option<i64> {
    match value {
        Value::Number(n) => n
            .as_i64()
            .or_else(|| n.as_f64().filter(|v| v.is_finite()).map(|n| n as i64)),
        Value::String(s) => s.trim().parse().ok(),
        Value::Bool(b) => Some(i64::from(*b)),
        _ => None,
    }
}

fn trails(session: &EphemerisSession, jd: f64, params: &Value) -> Vec<Value> {
    let days = python_integer(params.get("trailDays"), 45)
        .saturating_abs()
        .clamp(1, 400);
    let mut step = number(params.get("trailStep"), 1.0);
    if step <= 0.0 {
        step = 1.0;
    }
    step = step.clamp(0.25, 30.0);
    let mut offsets = Vec::new();
    let mut d = -(days as f64);
    while d <= days as f64 + 1e-9 {
        offsets.push((d * 1_000_000.0).round_ties_even() / 1_000_000.0);
        d += step;
    }
    if !offsets.contains(&0.0) {
        offsets.push(0.0);
        offsets.sort_by(f64::total_cmp);
    }
    let mut output = Vec::new();
    for &(id, body, name) in REAL_BODIES {
        let mut points = Vec::new();
        for &offset in &offsets {
            let Ok(position) = session.planet_fresh(jd + offset, body, SWIEPH | SPEED) else {
                continue;
            };
            let Ok(obliquity) = session.planet(jd + offset, -1, 0) else {
                continue;
            };
            let longitude = norm(position[0]);
            let eq = session.transform_coordinates(longitude, position[1], -obliquity[0]);
            points.push(
                json!({"offsetDays":offset,"ra":norm(eq[0]),"decl":eq[1],"lon":longitude,
                "lonspeed":position[3],"retrograde":position[3]<0.0}),
            );
        }
        output.push(json!({"id":id,"name":name,"points":points}));
    }
    output
}

fn moon_phase(bodies: &[Value]) -> Value {
    let sun = bodies.iter().find(|body| text(body, "id") == "Sun");
    let moon = bodies.iter().find(|body| text(body, "id") == "Moon");
    let (Some(sun), Some(moon)) = (sun, moon) else {
        return Value::Null;
    };
    let elongation = norm(number(moon.get("lon"), 0.0) - number(sun.get("lon"), 0.0));
    let name = if elongation < 22.5 || elongation >= 337.5 {
        "朔"
    } else if elongation < 67.5 {
        "蛾眉月"
    } else if elongation < 112.5 {
        "上弦"
    } else if elongation < 157.5 {
        "盈凸月"
    } else if elongation < 202.5 {
        "望"
    } else if elongation < 247.5 {
        "亏凸月"
    } else if elongation < 292.5 {
        "下弦"
    } else {
        "残月"
    };
    json!({"phaseAngle":elongation,"illumination":(1.0-elongation.to_radians().cos())/2.0,
        "ageDays":elongation/360.0*29.530588853,"phaseName":name,"waxing":elongation<180.0})
}

/// Compute the full original state. Missing observer fields or data are errors.
pub fn compute(params: &Value) -> Result<Value, String> {
    let started = MonotonicInstant::now()?;
    let input = params.as_object().ok_or("天文馆参数必须是对象")?;
    for key in ["date", "time", "zone", "lat", "lon"] {
        if input.get(key).is_none_or(Value::is_null) {
            return Err(format!("天文馆缺少 {key}"));
        }
    }
    let catalog_limit = match params.get("starLimit") {
        None => 9000,
        Some(Value::Number(v)) => v
            .as_i64()
            .or_else(|| v.as_f64().map(|n| n as i64))
            .ok_or("starLimit 无效")?,
        Some(Value::String(v)) => v.trim().parse().map_err(|_| "starLimit 无效")?,
        Some(Value::Bool(v)) => i64::from(*v),
        _ => return Err("starLimit 无效".into()),
    };
    let include_catalog = catalog_limit != 0;
    let include_overlays = params.get("includeOverlays") != Some(&Value::Bool(false));
    let include_traditions = params.get("includeTraditions") != Some(&Value::Bool(false));
    let want_rise_set = any_flag(params, "includeRiseSet", "riseSet");
    let want_trails = any_flag(params, "includeTrails", "trails");
    let hsys = params
        .get("hsys")
        .map(|v| house_index(Some(v)))
        .unwrap_or(1);
    let mut chart_params = params.clone();
    let fields = chart_params.as_object_mut().unwrap();
    // PerChart takes top-level request keys; the service resets these settings
    // so the sky remains physical and tropical regardless of chart settings.
    fields.remove("options");
    fields.insert("hsys".into(), json!(hsys));
    fields.insert("zodiacal".into(), json!(0));
    fields.insert("siderealAyanamsa".into(), json!(""));
    fields.insert("doubingSu28".into(), json!(0));
    fields.insert("guolaoZhengSidereal".into(), json!(0));
    fields.insert("termsVariant".into(), json!(0));
    fields.insert("predictive".into(), json!(false));
    fields.insert("needpars".into(), json!(false));
    let requested_value = params.get("objlists").filter(|v| truthy(v));
    let mut requested: Vec<String> = match requested_value {
        Some(Value::Array(items)) => items
            .iter()
            .filter_map(Value::as_str)
            .filter(|id| BODY_IDS.contains(id))
            .map(str::to_owned)
            .collect(),
        // Python iterates a string character-by-character; none of the body
        // identifiers is one character long, so PerChart then appends Sun/Moon.
        Some(Value::String(_)) => Vec::new(),
        Some(Value::Object(items)) => items
            .keys()
            .filter(|id| BODY_IDS.contains(&id.as_str()))
            .cloned()
            .collect(),
        Some(_) => return Err("天文馆 objlists 无效".into()),
        None => BODY_IDS.iter().map(|id| (*id).to_owned()).collect(),
    };
    // PerChart always appends the Sun and Moon to the chart when absent.
    for id in ["Moon", "Sun"] {
        if !requested.iter().any(|v| v == id) {
            requested.push(id.into());
        }
    }
    fields.insert("objlists".into(), json!(requested));
    // PerChart interprets every ad != 1 as a historical BCE date.
    let ad = match params.get("ad") {
        Some(value) => required_integer(value).ok_or("天文馆 ad 无效")?,
        None => 1,
    };
    if ad != 1 {
        if let Some(date) = params
            .get("date")
            .and_then(Value::as_str)
            .filter(|date| !date.starts_with('-'))
        {
            fields.insert("date".into(), json!(format!("-{date}")));
        }
    }
    let mut chart = crate::astro_engine::compute_western_chart(&chart_params)?;
    let jd = chart["chart"]["date"]["jd"]
        .as_f64()
        .ok_or("天文馆缺少儒略日")?;
    let lat = chart["chart"]["geo"]["lat"]
        .as_f64()
        .ok_or("天文馆缺少纬度")?;
    let lon = chart["chart"]["geo"]["lon"]
        .as_f64()
        .ok_or("天文馆缺少经度")?;
    let offset_days = chart_parameters::chart_time(&chart_params)?.zone_offset / 24.0;
    let mut bodies: Vec<Value> = chart["chart"]["objects"]
        .as_array()
        .ok_or("天文馆缺少星体")?
        .iter()
        .filter(|obj| BODY_IDS.contains(&text(obj, "id")))
        .map(|obj| plain_object(obj, None))
        .collect();
    bodies.sort_by(|a, b| number(a.get("lon"), 0.0).total_cmp(&number(b.get("lon"), 0.0)));
    apply_moon_topocentric(&mut bodies, jd, lon, lat);
    let sun_altitude = bodies
        .iter()
        .find(|obj| text(obj, "id") == "Sun")
        .map(|obj| number(obj.get("altitudeAppa"), 0.0));
    for body in &mut bodies {
        visibility(body, sun_altitude);
    }

    let (mut su28, mut beidou, mut fixed) = (Vec::new(), Vec::new(), Vec::new());
    if include_traditions {
        crate::astro_direction_swiss_original::apply_perchart_su28(&chart_params, &mut chart)?;
        su28 = chart["chart"]["fixedStarSu28"]
            .as_array()
            .ok_or("缺少二十八宿距星")?
            .iter()
            .map(|star| plain_object(star, sun_altitude))
            .collect();
        let (north, _) = crate::perchart_polar_stars::calculate(&chart, &chart_params)?;
        beidou = north
            .as_array()
            .ok_or("缺少北斗星")?
            .iter()
            .map(|star| plain_object(star, sun_altitude))
            .collect();
        let mut fixed_params = chart_params.clone();
        fixed_params.as_object_mut().unwrap().remove("starOrb");
        fixed_params.as_object_mut().unwrap().remove("starOrbMode");
        let (_, fixed_source) = original_fixed_stars::generate(&chart, &fixed_params)?;
        fixed = fixed_source
            .as_array()
            .ok_or("缺少传统恒星")?
            .iter()
            .map(|star| plain_object(star, sun_altitude))
            .collect();
    }

    let session = EphemerisSession::new(None)?;
    let obliquity = session.planet(jd, -1, 0)?[0];
    if include_traditions {
        attach_true_stars(&session, &mut su28, jd, lon, lat)?;
    }
    let catalog_total = if include_catalog { catalog()?.len() } else { 0 };
    let magnitude = usize::try_from(catalog_limit.unsigned_abs()).unwrap_or(usize::MAX);
    let count = if catalog_limit > 0 {
        catalog_total.min(magnitude)
    } else {
        catalog_total.saturating_sub(magnitude)
    };
    let stars: Vec<_> = if include_catalog {
        catalog()?
            .iter()
            .take(count)
            .map(|star| catalog_star(&session, star, jd, lon, lat, sun_altitude))
            .collect()
    } else {
        Vec::new()
    };
    let overlay_data = if include_overlays {
        overlays(&session, &chart, jd, lon, lat, obliquity)
    } else {
        json!({})
    };
    let events = if want_rise_set {
        Some(rise_set(&session, jd, lon, lat, offset_days))
    } else {
        None
    };
    let trails_data = if want_trails {
        Some(trails(&session, jd, params))
    } else {
        None
    };
    if let Some(events) = events.as_ref() {
        for body in &mut bodies {
            if let Some(event) = events.get(text(body, "id")) {
                body["riseSet"] = event.clone();
            }
        }
    }
    let qizheng: Vec<_> = bodies
        .iter()
        .filter(|obj| QIZHENG.contains(&text(obj, "id")))
        .cloned()
        .collect();
    let sky_mode = match sun_altitude {
        Some(sun) if sun > 0.0 => "day",
        Some(sun) if sun > -6.0 => "civilTwilight",
        Some(sun) if sun > -12.0 => "nauticalTwilight",
        Some(sun) if sun > -18.0 => "astronomicalTwilight",
        _ => "night",
    };
    let location = params
        .get("pos")
        .filter(|v| truthy(v))
        .or_else(|| params.get("name").filter(|v| truthy(v)))
        .cloned()
        .unwrap_or_else(|| json!("未命名地点"));
    let phase = moon_phase(&bodies);
    let mut result = json!({
        "version":"planetarium-v1",
        "schema":{"id":"horosa.planetarium.state","version":1,"sections":["observer","bodies","stars","overlays","traditions","sky","meta"]},
        "observer":{"date":field(params,"date"),"time":field(params,"time"),"zone":field(params,"zone"),
            "lat":field(params,"lat"),"lon":field(params,"lon"),"gpsLat":field(params,"gpsLat"),"gpsLon":field(params,"gpsLon"),
            "jd":jd,"locationName":location},
        "bodies":bodies,
        "stars":{"catalog":stars,"fixed":fixed,"epoch":"J2000",
            "source":"Yale Bright Star Catalog v5, with Swiss Ephemeris Alt-Az projection","magLimit":6.5,
            "catalogFields":["id","name","ra","decl","azimuth","altitudeAppa","mag","colorIndex","colorTemperature","constellation","visible"]},
        "overlays":overlay_data,
        "traditions":{"su28":su28,"beidou":beidou,"qizhengSiyu":qizheng},
        "sky":{"mode":sky_mode,"sunAltitude":sun_altitude,"moonPhase":phase},
        "meta":{"catalogCount":catalog_total,"bsc5CatalogCount":catalog_total,
            "swissFixedStarCount":if include_catalog { swiss_catalog_count() } else { 0 },
            "renderedCatalogCount":count,"lightweight":!include_catalog || !include_overlays || !include_traditions,
            "hsys":chart_parameters::HOUSE_SYSTEMS[hsys].0,"zodiacal":"Tropical",
            "timingMs":{"total":(started.elapsed()?.as_secs_f64()*100_000.0).round()/100.0}},
    });
    if let Some(events) = events {
        result["events"] = json!({"riseSet":events,"fields":["rise","transit","set"],"timeIsLocal":true,
            "note":"本地时刻(observer zone);transit=上中天;极区永昼/永夜为 null"});
    }
    if let Some(trails) = trails_data {
        result["trails"] = json!(trails);
        result["trailMeta"] = json!({"frame":"equatorial-of-date","coords":["ra","decl"],"centerJd":jd,
            "note":"与 bodies/overlays 同口径(当日历元真赤道);points 含 offsetDays/lon/lonspeed/retrograde;0 偏移=当前时刻"});
    }
    Ok(result)
}

// TransData keeps original request keys and lowercase aliases, and treats null
// as absent. Only controller-listed values reach the Python state service.
fn java_param<'a>(params: &'a Map<String, Value>, name: &str) -> Option<&'a Value> {
    params
        .get(name)
        .filter(|value| !value.is_null())
        .or_else(|| {
            params
                .iter()
                .find(|(key, value)| key.eq_ignore_ascii_case(name) && !value.is_null())
                .map(|(_, value)| value)
        })
}

/// Normalize the Java controller request before calling the Python state core.
/// Python-only options must not leak into this entry point.
pub fn compute_java(params: &Value) -> Result<Value, String> {
    let input = params.as_object().ok_or("天文馆参数必须是对象")?;
    let mut forwarded = Map::new();
    for key in ["date", "time", "zone", "lat", "lon"] {
        let value = java_param(input, key).ok_or_else(|| format!("天文馆缺少 {key}"))?;
        forwarded.insert(key.into(), value.clone());
    }
    for (key, default) in [("hsys", 1), ("zodiacal", 0), ("doubingSu28", 0), ("starLimit", 9000)] {
        forwarded.insert(key.into(), json!(java_parameters::integer(java_param(input, key), default)));
    }
    forwarded.insert("southchart".into(), json!(java_parameters::boolean(java_param(input, "southchart"), false)));
    forwarded.insert("predictive".into(), json!(false));
    if let Some(ad) = java_param(input, "ad") {
        let ad = java_parameters::integer(Some(ad), 1);
        forwarded.insert("ad".into(), json!(ad));
        if ad != 1 {
            let date = &forwarded["date"];
            let date = date.as_str().map(str::to_owned).unwrap_or_else(|| date.to_string());
            if !date.starts_with('-') {
                forwarded.insert("date".into(), json!(format!("-{date}")));
            }
        }
    }
    for key in ["siderealAyanamsa", "gpsLat", "gpsLon", "name", "pos"] {
        if let Some(value) = java_param(input, key) {
            forwarded.insert(key.into(), value.clone());
        }
    }
    for key in ["includeTrails", "includeRiseSet"] {
        if let Some(value) = java_param(input, key) {
            forwarded.insert(key.into(), json!(java_parameters::integer(Some(value), 0)));
        }
    }
    for key in ["includeOverlays", "includeTraditions"] {
        if let Some(value) = java_param(input, key) {
            forwarded.insert(key.into(), json!(java_parameters::boolean(Some(value), true)));
        }
    }
    compute(&Value::Object(forwarded))
}
