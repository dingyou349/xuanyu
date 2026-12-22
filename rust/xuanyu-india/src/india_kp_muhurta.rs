//! Native original JyotishEngine KP and Muhurta layer. Oracle files are tests
//! only. Every Swiss operation runs inside a single guarded session.
use xuanyu_ephe::{EphemerisSession, SiderealMode, SIDEREAL, SWIEPH};
use crate::india_primitives as primitive;
use serde_json::{json, Map, Value};
use std::ffi::CStr;
use std::os::raw::{c_char, c_double, c_int};

extern "C" {
    fn swe_rise_trans(
        jd: c_double,
        body: c_int,
        star: *mut c_char,
        flags: c_int,
        rsmi: c_int,
        geo: *mut c_double,
        pressure: c_double,
        temperature: c_double,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
    fn swe_jdut1_to_utc(
        jd: c_double,
        gregorian: c_int,
        year: *mut c_int,
        month: *mut c_int,
        day: *mut c_int,
        hour: *mut c_int,
        minute: *mut c_int,
        second: *mut c_double,
    );
}
const ORDER: [&str; 9] = [
    "Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury",
];
const YEARS: [i64; 9] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const LEVELS: [&str; 6] = ["Nak", "Sub", "Prati", "Sook", "Praana", "Deha"];
const SIGN_LORDS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
const NAK_SPAN: f64 = 360.0 / 27.0;
fn chart(display: &Value) -> &Value {
    display.get("chart").unwrap_or(display)
}
fn object<'a>(display: &'a Value, id: &str) -> Option<&'a Value> {
    chart(display)["objects"]
        .as_array()?
        .iter()
        .find(|o| o["id"].as_str() == Some(id))
}
fn number(v: &Value) -> Result<f64, String> {
    primitive::source_number(v)
}
fn integer(v: &Value) -> Result<i64, String> {
    if let Some(n)=v.as_i64() {return Ok(n);}
    if let Some(s) = v.as_str() {
        let text = crate::india_varga::normalize_python_numeric_string(s)
            .ok_or("Invalid source integer")?;
        if text.contains(['.', 'e', 'E']) {
            return Err("Invalid source integer".into());
        }
        return text.parse().map_err(|_| "Invalid source integer".into());
    }
    let n = number(v)?;
    if n < i64::MIN as f64 || n >= i64::MAX as f64 {
        return Err("Source integer out of range".into());
    }
    Ok(n as i64)
}
fn sign_index(point: &Value) -> Result<usize, String> {
    primitive::SIGNS
        .iter()
        .position(|s| Some(*s) == point["sign"].as_str())
        .ok_or_else(|| "Invalid India sign".into())
}
fn lord_index(lord: &str) -> Result<usize, String> {
    ORDER
        .iter()
        .position(|s| *s == lord)
        .ok_or_else(|| format!("Unknown KP lord {lord}"))
}
fn dasha_lord(index: usize) -> Value {
    let id = match index {
        0 => "South Node",
        5 => "North Node",
        _ => ORDER[index],
    };
    json!({"key":ORDER[index],"id":id,"label":crate::india_basics::planet_label(id),"years":YEARS[index]})
}

/// KP uses the same boundary ownership as the source nakshatra helpers.
pub fn kp_sublord(lon: f64) -> Result<Value, String> {
    let nak = crate::india_dasha::nakshatra_from_lon(lon)?;
    let first = lord_index(nak["lord"].as_str().ok_or("Missing nakshatra lord")?)?;
    let progress = (primitive::norm(lon) - (nak["index"].as_i64().unwrap_or(1) - 1) as f64 * NAK_SPAN).max(0.0);
    let mut cursor = 0.0;
    let mut selected = first;
    for k in 0..9 {
        let candidate = (first + k) % 9;
        let part = NAK_SPAN * YEARS[candidate] as f64 / 120.0;
        if progress < cursor + part - 1e-9 || k == 8 {
            selected = candidate;
            break;
        }
        cursor += part;
    }
    Ok(json!({"nakshatra":nak,"starLord":dasha_lord(first),"subLord":dasha_lord(selected)}))
}
pub fn kp_subdivide(lon: f64, depth: i64) -> Result<Value, String> {
    let nak = crate::india_dasha::nakshatra_from_lon(lon)?;
    let mut lord = lord_index(nak["lord"].as_str().ok_or("Missing nakshatra lord")?)?;
    let normalized = primitive::norm(lon);
    let nak_index = (nak["index"].as_i64().unwrap_or(1) - 1) as usize;
    let mut offset = normalized - nak_index as f64 * NAK_SPAN;
    let mut width = NAK_SPAN;
    let mut chain = vec![json!({"level":"Nak","lord":ORDER[lord]})];
    for name in LEVELS.iter().take(depth.clamp(1, 6) as usize).skip(1) {
        let mut cursor = 0.0;
        for k in 0..9 {
            let candidate = (lord + k) % 9;
            let part = width * YEARS[candidate] as f64 / 120.0;
            if offset < cursor + part - 1e-9 || k == 8 {
                chain.push(json!({"level":name,"lord":ORDER[candidate]}));
                offset -= cursor;
                width = part;
                lord = candidate;
                break;
            }
            cursor += part;
        }
    }
    Ok(json!(chain))
}
pub fn kp_levels(lon: f64, depth: i64) -> Result<Value, String> {
    let chain = kp_subdivide(lon, depth)?;
    let result = chain
        .as_array()
        .unwrap()
        .iter()
        .map(|v| (v["level"].as_str().unwrap().into(), v["lord"].clone()))
        .collect::<Map<_, _>>();
    Ok(Value::Object(result))
}
pub fn kp_249_table() -> Value {
    static TABLE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    TABLE
        .get_or_init(|| {
            let mut rows = Vec::with_capacity(249);
            for nak in 0..27 {
                let start = nak as f64 * NAK_SPAN;
                let first = nak % 9;
                let mut cursor = 0.0;
                for k in 0..9 {
                    let sub = (first + k) % 9;
                    let width = NAK_SPAN * YEARS[sub] as f64 / 120.0;
                    let begin = start + cursor;
                    let end = begin + width;
                    cursor += width;
                    let mut piece = begin;
                    while piece < end - 1e-9 {
                        let sign = primitive::floor_div(piece, 30.0) as i64 + 1;
                        let piece_end = end.min(sign as f64 * 30.0);
                        rows.push(json!({"index":rows.len()+1,"signNo":sign,"nakIndex":nak+1,
                            "nakName":crate::india_dasha::nakshatra_from_lon((nak as f64+0.5)*NAK_SPAN).unwrap()["name"],"starLord":ORDER[first],"subLord":ORDER[sub],
                            "startLon":piece,"endLon":piece_end,"widthDeg":piece_end-piece}));
                        piece = piece_end;
                    }
                }
            }
            json!(rows)
        })
        .clone()
}
pub fn cuspal_sublords(cusps: &[Value]) -> Result<Value, String> {
    let mut rows = Vec::new();
    for (index, value) in cusps.iter().enumerate() {
        if value.is_null() {
            rows.push(json!({"house":index+1,"cuspLon":null,"nakIndex":null,"starLord":null,"subLord":null,"chain":null}));
            continue;
        }
        let lon = number(value)?;
        let nak = crate::india_dasha::nakshatra_from_lon(lon)?;
        let chain = kp_subdivide(lon, 2)?;
        rows.push(json!({"house":index+1,"cuspLon":primitive::norm(lon),"nakIndex":nak["index"],"starLord":nak["lord"],"subLord":chain[1]["lord"],"chain":chain}));
    }
    Ok(json!(rows))
}
pub fn sign_lord(sign: i64) -> &'static str {
    SIGN_LORDS[(sign.rem_euclid(12) + 11).rem_euclid(12) as usize]
}
pub fn ruling_planets(
    lagna_sign: i64,
    lagna_nak: &Value,
    moon_sign: i64,
    moon_nak: &Value,
    weekday: i64,
) -> Value {
    let mut result = json!({"lagnaSignLord":sign_lord(lagna_sign),"lagnaNakLord":lagna_nak,
        "moonSignLord":sign_lord(moon_sign),"moonNakLord":moon_nak,
        "weekdayLord":(["Moon","Mars","Mercury","Jupiter","Venus","Saturn","Sun"][weekday.rem_euclid(7) as usize])});
    let mut seen = Vec::new();
    for key in [
        "lagnaSignLord",
        "lagnaNakLord",
        "moonSignLord",
        "moonNakLord",
        "weekdayLord",
    ] {
        let v = &result[key];
        if !v.is_null() && !seen.contains(v) {
            seen.push(v.clone());
        }
    }
    result["set"] = json!(seen);
    result
}
pub fn ruling_planets_extended(
    lagna_sign: i64,
    lagna_nak: &Value,
    moon_sign: i64,
    moon_nak: &Value,
    weekday: i64,
    lagna_sub: &Value,
    moon_sub: &Value,
) -> Value {
    let mut result = ruling_planets(lagna_sign, lagna_nak, moon_sign, moon_nak, weekday);
    result["lagnaSubLord"] = lagna_sub.clone();
    result["moonSubLord"] = moon_sub.clone();
    let seen = result["set"].as_array_mut().unwrap();
    for v in [lagna_sub, moon_sub] {
        if !v.is_null() && !seen.contains(v) {
            seen.push(v.clone());
        }
    }
    result["components7"] = json!([
        "lagnaSignLord",
        "lagnaNakLord",
        "moonSignLord",
        "moonNakLord",
        "weekdayLord",
        "lagnaSubLord",
        "moonSubLord"
    ]);
    result
}
fn house_values(value: &Value) -> Result<Vec<Value>, String> {
    // The source takes list(value or []); normal house data is integer arrays,
    // but keep its scalar equality and iterable semantics for direct calls.
    match value {
        Value::Null | Value::Bool(false) => Ok(Vec::new()),
        Value::Number(n) if n.as_f64() == Some(0.0) => Ok(Vec::new()),
        Value::Array(a) => Ok(a.clone()),
        Value::String(s) => Ok(s.chars().map(|c| json!(c.to_string())).collect()),
        Value::Object(o) => Ok(o.keys().map(|s| json!(s)).collect()),
        _ => Err("ownHouses must be iterable".into()),
    }
}
fn numeric_scalar(value: &Value) -> Option<f64> {
    value
        .as_f64()
        .or_else(|| value.as_bool().map(|b| if b { 1.0 } else { 0.0 }))
}
fn scalar_equal(a: &Value, b: &Value) -> bool {
    if let (Some(a), Some(b)) = (numeric_scalar(a), numeric_scalar(b)) {
        a == b
    } else {
        a == b
    }
}
fn sorted_unique_values(values: Vec<Value>) -> Result<Vec<Value>, String> {
    let mut unique = Vec::new();
    for value in values {
        if value.is_null() {
            continue;
        }
        if value.is_array() || value.is_object() {
            return Err("Unhashable KP house value".into());
        }
        if !unique.iter().any(|v| scalar_equal(v, &value)) {
            unique.push(value);
        }
    }
    if unique.iter().all(|v| numeric_scalar(v).is_some()) {
        unique.sort_by(|a, b| {
            numeric_scalar(a)
                .unwrap()
                .partial_cmp(&numeric_scalar(b).unwrap())
                .unwrap()
        });
    } else if unique.iter().all(Value::is_string) {
        unique.sort_by(|a, b| a.as_str().unwrap().cmp(b.as_str().unwrap()));
    } else {
        return Err("KP house values cannot be sorted together".into());
    }
    Ok(unique)
}
pub fn significators(
    planet_data: &Value,
    house_occupancy: Option<&Value>,
) -> Result<Value, String> {
    let planets = planet_data
        .as_object()
        .ok_or("planet_data must be an object")?;
    if planets.values().any(|v| !v.is_object()) {
        return Err("KP planet data must be objects".into());
    }
    let mut output = Map::new();
    for (planet, data) in planets {
        let mut a = Vec::new();
        if let Some(lord) = data["starLord"].as_str() {
            let sl = planets.get(lord).unwrap_or(&Value::Null);
            let house = house_occupancy.map(|o| &o[lord]).unwrap_or(&sl["house"]);
            if !house.is_null() {
                a.push(house.clone());
            }
        }
        let b = if data["house"].is_null() {
            Vec::new()
        } else {
            vec![data["house"].clone()]
        };
        let c = data["starLord"].as_str().map(|lord| {
            house_values(&planets.get(lord).unwrap_or(&Value::Null)["ownHouses"])
        }).transpose()?.unwrap_or_default();
        let d = house_values(&data["ownHouses"])?;
        let mut influenced = Vec::new();
        for (other, o) in planets {
            if other != planet && o["starLord"].as_str() == Some(planet) {
                influenced.push(other.clone());
            }
        }
        influenced.sort();
        let (a, b, c, d) = (
            sorted_unique_values(a)?,
            sorted_unique_values(b)?,
            sorted_unique_values(c)?,
            sorted_unique_values(d)?,
        );
        let mut ranked = Vec::new();
        for tier in [&a, &b, &c, &d] {
            for h in tier {
                if !ranked.iter().any(|v| scalar_equal(v, h)) {
                    ranked.push(h.clone());
                }
            }
        }
        output.insert(
            planet.clone(),
            json!({"A":a,"B":b,"C":c,"D":d,"influenced":influenced,"ranked":ranked}),
        );
    }
    Ok(Value::Object(output))
}

type MuhurtaRow = (&'static str, &'static str, &'static str, &'static str);
const DAY: [MuhurtaRow; 15] = [
    ("Rudra", "楼陀罗(暴烈神)", "Rudra", "inauspicious"),
    ("Ahi", "阿希(蛇)", "Ahi", "inauspicious"),
    ("Mitra", "密多罗(友神)", "Mitra", "auspicious"),
    ("Pitri", "毕利(祖先)", "Pitri", "inauspicious"),
    ("Vasu", "婆薮(八方善神)", "Vasu", "auspicious"),
    ("Vara", "婆罗/众善神", "Vishvedeva", "auspicious"),
    ("Vishwavasu", "众生善神", "Vishwavasu", "auspicious"),
    ("Abhijit", "阿毗耆(必胜·至吉)", "Brahma", "auspicious"),
    ("Rakshasa", "罗刹(凶神)", "Rakshasa", "inauspicious"),
    ("Acharya", "阿阇梨(师尊)", "Acharya", "auspicious"),
    ("Vijaya", "毗阇耶(胜利)", "Vijaya", "auspicious"),
    ("Naktanchara", "夜行(罗刹)", "Naktanchara", "inauspicious"),
    ("Varuna", "伐楼那(水神)", "Varuna", "auspicious"),
    ("Aryaman", "阿利耶门(太阳神)", "Aryaman", "auspicious"),
    ("Bhaga", "婆伽(分配神)", "Bhaga", "mixed"),
];
const NIGHT: [MuhurtaRow; 15] = [
    ("Girisha", "吉利舍(山主·湿婆)", "Girisha", "auspicious"),
    ("Ajapada", "阿阇波陀(独足天)", "Ajapada", "inauspicious"),
    ("Ahirbudhnya", "深渊之蛇", "Ahirbudhnya", "auspicious"),
    ("Pushya", "富沙(养育)", "Pushan", "auspicious"),
    ("Ashwini", "阿湿毗你(双马童)", "Ashwins", "auspicious"),
    ("Yama", "阎摩(死主)", "Yama", "inauspicious"),
    ("Agni", "阿耆尼(火神)", "Agni", "auspicious"),
    ("Vidhatri", "毗陀多(造化主)", "Vidhatri", "auspicious"),
    ("Kanda", "健陀(战神部)", "Kanda", "auspicious"),
    ("Aditi", "阿提缔(无缚母)", "Aditi", "auspicious"),
    ("Jiva", "耆婆(命/木曜)", "Jiva", "auspicious"),
    ("Vishnu", "毗湿奴(护持神)", "Vishnu", "auspicious"),
    ("Yumigadyuti", "阳光余照", "Yumigadyuti", "auspicious"),
    ("Brahma", "梵天(造物主)", "Brahma", "auspicious"),
    ("Samudram", "娑牟陀罗(海)", "Samudra", "auspicious"),
];
/// Nature column of the authoritative 30-muhurta table (`auspicious` /
/// `inauspicious` / `mixed`), re-used by the India election scan engine.
pub(crate) fn muhurta_nature(day: bool, index: usize) -> Option<&'static str> {
    (if day { &DAY } else { &NIGHT }).get(index).map(|row| row.3)
}
fn muhurta_rows(day: bool) -> Value {
    json!((if day {&DAY} else {&NIGHT}).iter().enumerate().map(|(i,(en,cn,lord,nature))|
        json!({"index":i+1,"name":cn,"nameEn":en,"lord":lord,"nature":nature,"isAbhijit":day&&i==7})).collect::<Vec<_>>())
}
pub fn all_muhurtas() -> Value {
    json!({"day":muhurta_rows(true),"night":muhurta_rows(false)})
}
pub fn birth_muhurta(
    birth: Option<f64>,
    sunrise: Option<f64>,
    sunset: Option<f64>,
    next_sunrise: Option<f64>,
) -> Value {
    birth_muhurta_with_weekday(birth, sunrise, sunset, next_sunrise, None)
}
fn birth_muhurta_with_weekday(
    birth: Option<f64>, sunrise: Option<f64>, sunset: Option<f64>,
    next_sunrise: Option<f64>, weekday: Option<i64>,
) -> Value {
    let (Some(birth), Some(sr), Some(ss), Some(ns)) = (birth, sunrise, sunset, next_sunrise) else {
        return Value::Null;
    };
    if [birth, sr, ss, ns].iter().any(|n| !n.is_finite()) {
        return Value::Null;
    }
    let day_len = ss - sr;
    let night_len = ns - ss;
    if day_len <= 0.0 || night_len <= 0.0 {
        return Value::Null;
    }
    let day = sr <= birth && birth < ss;
    if !day && birth < sr {
        return Value::Null;
    }
    let origin = if day { sr } else { ss };
    let slot = (if day { day_len } else { night_len }) / 15.0;
    let index = (((birth - origin) / slot).trunc() as i64).clamp(0, 14) as usize;
    let mut row = muhurta_rows(day)[index].clone();
    row["period"] = json!(if day { "day" } else { "night" });
    row["abhijitAuspicious"] = if row["isAbhijit"] == true {
        json!(weekday.map(|w| w.rem_euclid(7) != 3))
    } else { Value::Null };
    if row["isAbhijit"] == true && weekday.is_some_and(|w| w.rem_euclid(7) == 3) {
        row["nature"] = json!("mixed");
    }
    let begin = origin + index as f64 * slot;
    row["startJd"] = json!(begin);
    row["endJd"] = json!(begin + slot);
    row
}

struct BirthTime {
    jd: f64,
    lat: f64,
    lon: f64,
    offset: f64,
}
impl BirthTime {
    fn from(display: &Value) -> Result<Self, String> {
        let c = chart(display);
        let jd = number(&c["date"]["jd"])?;
        if !(-3_027_215.5..=7_930_192.5).contains(&jd) {
            return Err("India JD outside native ephemeris scalar range".into());
        }
        Ok(Self {
            jd,
            lat: number(&c["geo"]["lat"])?,
            lon: number(&c["geo"]["lon"])?,
            offset: number(&c["date"]["utcoffset"]["value"])?,
        })
    }
    fn transit(&self, _session: &EphemerisSession, jd: f64, rise: bool) -> Result<f64, String> {
        let mut geo = [self.lon, self.lat, 0.0];
        let mut out = [0.0; 10];
        let mut error = [0 as c_char; 256];
        // SAFETY: session guards Swiss configuration; all C buffers have the
        // documented size and finite scalar arguments came from BirthTime.
        let status = unsafe {
            swe_rise_trans(
                jd,
                0,
                std::ptr::null_mut(),
                SWIEPH,
                if rise { 1 } else { 2 },
                geo.as_mut_ptr(),
                0.0,
                0.0,
                out.as_mut_ptr(),
                error.as_mut_ptr(),
            )
        };
        if status == -1 || status < -2 || !out[0].is_finite() {
            return Err(format!(
                "swisseph.rise_trans: {}",
                unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy()
            ));
        }
        // Original pyswisseph returns its zero buffer for status -2.
        Ok(out[0])
    }
    fn window(&self, session: &EphemerisSession, birth: f64) -> Result<(f64, f64, f64), String> {
        let sr = crate::india_kernel::last_sun_event_with_session(session, birth, self.lat, self.lon, true)?;
        let ss = self.transit(session, sr, false)?;
        let ns = self.transit(session, ss, true)?;
        if !(ss > sr && ns > ss) {
            return Err("sunrise_unavailable".into());
        }
        Ok((sr, ss, ns))
    }
    fn from_jd(&self, jd: f64) -> Result<FlatDatetime, String> {
        FlatDatetime::from_jd(jd, self.offset)
    }
    fn format(&self, jd: f64) -> Result<String, String> {
        self.from_jd(jd)?.format()
    }
    fn civil_date(&self, jd: f64) -> String {
        xuanyu_ephe::civil_calendar::local_datetime(jd, self.offset)["date"].as_str().unwrap_or("").to_string()
    }
    fn weekday(&self, sunrise: f64) -> i64 {
        // vedic_day falls back to the civil day when lastSunrise lies after
        // the birth instant; _vedic_day_bounds still uses that event window.
        let jd = if self.jd - 1.5 < sunrise && sunrise <= self.jd + 1e-9 { sunrise } else { self.jd };
        primitive::local_weekday(jd, self.offset)
    }
}
/// Match flatlib Datetime.fromJD's recomposed JD, Python round ties-to-even,
/// then its actual CN formatter's UT1->UTC conversion (including leap seconds).
struct FlatDatetime {
    jd: f64,
    offset: f64,
}
impl FlatDatetime {
    fn from_jd(jd: f64, offset: f64) -> Result<Self, String> {
        let local = jd + offset / 24.0;
        if !local.is_finite() || local.abs() > 78_000_000.0 {
            return Err("India civil JD outside native scalar range".into());
        }
        let jdn = local.round_ties_even() as i64;
        let time = (local + 0.5 - jdn as f64) * 24.0;
        Ok(Self {
            jd: jdn as f64 + time / 24.0 - offset / 24.0 - 0.5,
            offset,
        })
    }
    fn format(&self) -> Result<String, String> {
        let local = self.jd + self.offset / 24.0;
        let gregorian = self.jd >= 2_299_160.5 - self.offset / 24.0;
        let (mut year, mut month, mut day, mut hour, mut minute, mut second) = (0, 0, 0, 0, 0, 0.0);
        // Pinned pyswisseph accepts the full native astronomical range, also
        // before 4713 BCE and after 9999 CE; do not infer a Python datetime
        // bound here. The outer finite/range check protects C's int scalars.
        unsafe {
            swe_jdut1_to_utc(
                local,
                i32::from(gregorian),
                &mut year,
                &mut month,
                &mut day,
                &mut hour,
                &mut minute,
                &mut second,
            )
        };
        if year <= 0 {
            year -= 1;
        }
        Ok(format!(
            "{year:02}-{month:02}-{day:02} {hour:02}:{minute:02}:{:02}",
            second as i64
        ))
    }
}
fn sidereal_mode(display: &Value, params: &Value) -> SiderealMode {
    let p = &display["params"];
    let mode = crate::india_kernel::normalize_ayanamsa(
        p.get("ayanamsa").unwrap_or(&params["indiaAyanamsa"]),
    )["mode"]
        .as_i64()
        .unwrap_or(1) as i32;
    SiderealMode {
        mode,
        t0: 0.0,
        ayan_t0: 0.0,
    }
}
pub fn kp_placidus_cusps(display: &Value, params: &Value) -> Option<Vec<f64>> {
    let birth = BirthTime::from(display).ok()?;
    let session = EphemerisSession::new(Some(sidereal_mode(display, params))).ok()?;
    session
        .houses(birth.jd, birth.lat, birth.lon, b'P', SIDEREAL)
        .ok()
        .map(|h| h.cusps.iter().map(|v| primitive::norm(*v)).collect())
}
fn kp_display_cusps(display: &Value) -> Option<Vec<f64>> {
    let houses = chart(display)["houses"].as_array()?;
    let mut out = Vec::with_capacity(12);
    for i in 1..=12 {
        let id = format!("House{i}");
        let house = houses.iter().find(|h| h["id"].as_str() == Some(id.as_str()))?;
        out.push(primitive::norm(number(&house["lon"]).ok()?));
    }
    (out.len() == 12).then_some(out)
}
fn compute_kp(display: &Value, params: &Value, d1: &Value, is_varga_view: bool) -> Result<Value, String> {
    let pa_basis = if primitive::panel_basis(params) == "d1" {
        "d1"
    } else {
        "display"
    };
    let pa_chart = if pa_basis == "d1" { d1 } else { display };
    let mut sublords = Map::new();
    for id in primitive::JYOTISH_PLANETS.into_iter().chain(["Asc"]) {
        if let Some(obj) = object(pa_chart, id) {
            sublords.insert(id.into(), kp_sublord(number(&obj["lon"])?)?);
        }
    }
    let mut result = json!({"ayanamsa":d1["params"].get("ayanamsaLabel").cloned().unwrap_or(json!("Lahiri / Horosa sidereal context")),
        "ayanamsaKey":d1["params"].get("ayanamsa").cloned().unwrap_or(json!("lahiri")),"basis":pa_basis,"sublords":sublords});
    // Original wraps the entire deep enhancement in one try/except, keeping
    // earlier keys if a later dependency (e.g. missing Moon) fails.
    let mut levels = Map::new();
    for id in primitive::JYOTISH_PLANETS.into_iter().chain(["Asc"]) {
        if let Some(obj) = object(pa_chart, id) {
            let Ok(lon) = number(&obj["lon"]) else {
                return Ok(result);
            };
            let Ok(level) = kp_levels(lon, 6) else {
                return Ok(result);
            };
            levels.insert(id.into(), level);
        }
    }
    result["kpLevels"] = Value::Object(levels);
    let Some(asc) = object(pa_chart, "Asc") else {
        return Ok(result);
    };
    let (cusps, mode) = if pa_basis == "display" && is_varga_view {
        if let Some(c) = kp_display_cusps(display) {
            (c, "display_chart")
        } else if let Some(c) = kp_placidus_cusps(d1, params) {
            (c, "placidus_sidereal")
        } else {
            let Ok(lon) = number(&asc["lon"]) else {
                return Ok(result);
            };
            (
                (0..12)
                    .map(|i| primitive::norm(lon + i as f64 * 30.0))
                    .collect(),
                "equal_from_asc",
            )
        }
    } else if let Some(c) = kp_placidus_cusps(d1, params) {
        (c, "placidus_sidereal")
    } else {
        let Ok(lon) = number(&asc["lon"]) else {
            return Ok(result);
        };
        (
            (0..12)
                .map(|i| primitive::norm(lon + i as f64 * 30.0))
                .collect(),
            "equal_from_asc",
        )
    };
    let Ok(csl) = cuspal_sublords(&cusps.iter().map(|n| json!(n)).collect::<Vec<_>>()) else {
        return Ok(result);
    };
    result["cuspalSubLords"] = csl;
    result["cuspMode"] = json!(mode);
    let Some(moon) = object(pa_chart, "Moon") else {
        result["partialErrors"] = json!(["kpDeep"]);
        return Ok(result);
    };
    let Ok(asc_sign) = sign_index(asc) else {
        return Ok(result);
    };
    let Ok(moon_sign) = sign_index(moon) else {
        return Ok(result);
    };
    let weekday = BirthTime::from(d1).map(|birth| {
        primitive::vedic_weekday(birth.jd, birth.lat, birth.lon, birth.offset).0
    }).unwrap_or(1);
    let asc_nak = &result["sublords"]["Asc"]["nakshatra"]["lord"];
    let moon_nak = &result["sublords"]["Moon"]["nakshatra"]["lord"];
    result["rulingPlanets"] = ruling_planets(
        asc_sign as i64 + 1,
        asc_nak,
        moon_sign as i64 + 1,
        moon_nak,
        (weekday - 1).rem_euclid(7),
    );
    if let Ok((sig, proxy, _)) = crate::india_prashna_rules::question_time_significators(&cusps, chart(pa_chart)) {
        let remapped = sig.as_object().unwrap().iter().map(|(key,value)| {
            let id = match key.as_str() { "Rahu" => "North Node", "Ketu" => "South Node", id => id };
            (id.to_string(), value.clone())
        }).collect::<Map<_,_>>();
        result["significators"] = Value::Object(remapped);
        result["nodeProxy"] = proxy;
        result["houseBasis"] = json!("cusp");
    }
    Ok(result)
}
fn interval(
    birth: &BirthTime,
    sunrise: &FlatDatetime,
    slot_hours: f64,
    slot: i64,
) -> Result<Value, String> {
    let start = sunrise.jd + (slot - 1) as f64 * slot_hours / 24.0;
    Ok(json!({"start":birth.format(start)?,"end":birth.format(start+slot_hours/24.0)?}))
}
pub(crate) fn hora_lord(weekday: i64, hour: i64) -> &'static str {
    const CHALDEAN: [&str; 7] = [
        "Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon",
    ];
    let vara = primitive::SEVEN[weekday.rem_euclid(7) as usize];
    let first = CHALDEAN.iter().position(|s| *s == vara).unwrap();
    CHALDEAN[(first as i64 + hour).rem_euclid(7) as usize]
}
fn hora_with_session(birth: &BirthTime, session: &EphemerisSession) -> Result<Value, String> {
    let (sr, ss, ns) = birth.window(session, birth.jd)?;
    if !(ss > sr && ns > ss) {
        return Ok(Value::Null);
    }
    let weekday = birth.weekday(sr);
    let mut rows = Vec::new();
    for i in 0..24 {
        let day = i < 12;
        let slot = (if day { ss - sr } else { ns - ss }) / 12.0;
        let begin = (if day { sr } else { ss }) + (if day { i } else { i - 12 }) as f64 * slot;
        let lord = hora_lord(weekday, i);
        rows.push(json!({"index":i+1,"period":if day {"day"}else{"night"},"lord":lord,"lordCN":crate::india_basics::planet_label(lord),
            "start":birth.format(begin)?,"end":birth.format(begin+slot)?}));
    }
    Ok(json!({"weekday":weekday,"vedicDate":birth.civil_date(sr),"rows":rows}))
}
/// Authoritative Choghadia cycle (key, Chinese label, nature, planet), shared
/// with the India election scan engine instead of duplicating the table.
pub(crate) const CHOGHADIA_CYCLE: [(&str, &str, &str, &str); 7] = [
    ("Udveg", "扰", "bad", "Sun"),
    ("Char", "动", "good", "Venus"),
    ("Labh", "利", "good", "Mercury"),
    ("Amrit", "甘露", "good", "Moon"),
    ("Kaal", "时", "bad", "Saturn"),
    ("Shubh", "吉", "good", "Jupiter"),
    ("Rog", "病", "bad", "Mars"),
];
/// Day-first cycle index keyed by weekday 0=Sunday.
pub(crate) const CHOGHADIA_DAY_FIRST: [usize; 7] = [0, 3, 6, 2, 5, 1, 4];
fn choghadia_with_session(birth: &BirthTime, session: &EphemerisSession) -> Result<Value, String> {
    let (sr, ss, ns) = birth.window(session, birth.jd)?;
    if !(ss > sr && ns > ss) {
        return Ok(Value::Null);
    }
    let weekday = birth.weekday(sr);
    let first = CHOGHADIA_DAY_FIRST[weekday.rem_euclid(7) as usize];
    let mut rows = Vec::new();
    for day in [true, false] {
        let base = if day { first } else { (first + 5) % 7 };
        let slot = (if day { ss - sr } else { ns - ss }) / 8.0;
        for i in 0..8 {
            let (key, cn, nature, planet) = CHOGHADIA_CYCLE[(base + i * if day { 1 } else { 5 }) % 7];
            let begin = (if day { sr } else { ss }) + i as f64 * slot;
            rows.push(json!({"index":i+1,"period":if day {"day"}else{"night"},"key":key,"cn":cn,"nature":nature,"planet":planet,
                "start":birth.format(begin)?,"end":birth.format(begin+slot)?}));
        }
    }
    Ok(json!({"weekday":weekday,"vedicDate":birth.civil_date(sr),"rows":rows}))
}
fn compute_muhurta(display: &Value, params: &Value, d1: &Value) -> Result<Value, String> {
    let birth = BirthTime::from(d1)?;
    let session = EphemerisSession::new(None)?;
    let (sr, ss, ns) = match birth.window(&session, birth.jd) {
        Ok(bounds) => bounds,
        Err(_) => return Ok(json!({"available":false,"reason":"sunrise_unavailable"})),
    };
    let sunrise = birth.from_jd(sr)?;
    let day_length = (ss - sr) * 24.0;
    let slot_hours = day_length / 8.0;
    let weekday = birth.weekday(sr) as usize;
    let mut result = json!({"vedicDate":birth.civil_date(sr),"vedicWeekday":weekday,"dayBasis":"birth_vedic_day",
        "sunrise":sunrise.format()?,"sunset":birth.format(ss)?,
        "rahuKalam":interval(&birth,&sunrise,slot_hours,[8,2,7,5,6,4,3][weekday])?,
        "yamaganda":interval(&birth,&sunrise,slot_hours,[5,4,3,2,1,7,6][weekday])?,
        "gulika":interval(&birth,&sunrise,slot_hours,[7,6,5,4,3,2,1][weekday])?});
    result["birthMuhurta"] = birth_muhurta_with_weekday(Some(birth.jd), Some(sr), Some(ss), Some(ns), Some(weekday as i64));
    result["muhurtaTable"] = all_muhurtas();
    result["horaTable"] = hora_with_session(&birth, &session).unwrap_or(Value::Null);
    result["choghadia"] = choghadia_with_session(&birth, &session).unwrap_or(Value::Null);
    // Release the session before invoking a dependency that may later acquire
    // its own Swiss context. This also makes the integration deadlock-proof.
    drop(session);
    let ta_chart = if primitive::panel_basis(params) == "display" {
        display
    } else {
        d1
    };
    if let Ok(pan) =
        crate::india_basics::compute_india_basic_method("panchanga", display, params, Some(d1))
    {
        if let (Some(tithi), Some(vara), Some(nak), Some(asc)) = (
            pan["tithi"]["index"].as_i64(),
            pan["vara"]["index"].as_i64(),
            pan["nakshatra"]["index"].as_i64(),
            object(ta_chart, "Asc"),
        ) {
            if let Ok(lagna) = sign_index(asc) {
                if tithi != 0 && nak != 0 {
                    let rem = (tithi + vara + 1 + nak + lagna as i64 + 1).rem_euclid(9);
                    let (kind, label) = match rem {
                        1 => (Some("Mrityu"), "死忌"),
                        2 => (Some("Agni"), "火忌"),
                        4 => (Some("Raja"), "王忌"),
                        6 => (Some("Chora"), "盗忌"),
                        8 => (Some("Roga"), "病忌"),
                        _ => (None, "无忌(吉)"),
                    };
                    result["panchaka"] = json!({"remainder":rem,"isPanchaka":kind.is_some(),"type":kind,"typeLabel":label,
                        "note":"(Tithi+Vara+Nakshatra+Lagna)%9(Vara 周日=1,吠陀日);余1死/2火/4王/6盗/8病为忌,余0/3/5/7吉。"});
                }
            }
        }
    }
    result["abhijit"] = json!({"muhurtaIndex":8,"auspicious":weekday!=3,"note":"第 8 昼须臾(正午前后)通用大吉、破诸障;周三除外。"});
    Ok(result)
}
pub fn compute_india_kp_muhurta(
    display: &Value,
    params: &Value,
    d1: Option<&Value>,
) -> Result<Value, String> {
    chart(display)["objects"]
        .as_array()
        .ok_or("India chart objects must be an array")?;
    let is_varga_view = display["params"]["chartnum"].as_i64().unwrap_or(1) != 1 && d1.is_some();
    let natal = d1.unwrap_or(display);
    let kp = compute_kp(display, params, natal, is_varga_view)?;
    let muhurta = compute_muhurta(display, params, natal)
        .unwrap_or_else(|error| json!({"available":false,"reason":error}));
    Ok(json!({"kp":kp,"muhurta":muhurta}))
}
pub fn compute_india_kp_muhurta_method(
    method: &str,
    display: &Value,
    params: &Value,
    d1: Option<&Value>,
) -> Result<Value, String> {
    let is_varga_view = display["params"]["chartnum"].as_i64().unwrap_or(1) != 1 && d1.is_some();
    let natal = d1.unwrap_or(display);
    match method {
        "kp" => compute_kp(display, params, natal, is_varga_view),
        "muhurta" => Ok(compute_muhurta(display, params, natal)
            .unwrap_or_else(|error| json!({"available":false,"reason":error}))),
        "horaTable" | "choghadia" => {
            let result = BirthTime::from(d1.unwrap_or(display)).and_then(|birth| {
                let session = EphemerisSession::new(None)?;
                if method == "horaTable" {
                    hora_with_session(&birth, &session)
                } else {
                    choghadia_with_session(&birth, &session)
                }
            });
            Ok(result.unwrap_or(Value::Null))
        }
        _ => Err(format!("Unsupported India KP/Muhurta method {method}")),
    }
}
pub fn compute_india_kp_muhurta_pure(
    method: &str,
    args: &[Value],
    kwargs: &Value,
) -> Result<Value, String> {
    let (names, required): (&[&str], usize) = match method {
        "kp_sublord" => (&["lon"], 1),
        "kp_subdivide" | "kp_levels" => (&["lon", "depth"], 1),
        "kp_249_table" | "day_muhurtas" | "night_muhurtas" | "all_muhurtas" => (&[], 0),
        "cuspal_sublords" => (&["cusp_lons"], 1),
        "significators" => (&["planet_data", "house_occupancy"], 1),
        "sign_lord" => (&["sign_no"], 1),
        "ruling_planets" => (
            &[
                "lagna_sign",
                "lagna_nak_lord",
                "moon_sign",
                "moon_nak_lord",
                "weekday",
            ],
            5,
        ),
        "ruling_planets_extended" => (
            &[
                "lagna_sign",
                "lagna_nak_lord",
                "moon_sign",
                "moon_nak_lord",
                "weekday",
                "lagna_sub_lord",
                "moon_sub_lord",
            ],
            5,
        ),
        "birth_muhurta" => (
            &["birth_jd", "sunrise_jd", "sunset_jd", "next_sunrise_jd", "vedic_weekday"],
            4,
        ),
        _ => return Err(format!("Unsupported KP/Muhurta pure function {method}")),
    };
    let supplied = kwargs
        .as_object()
        .ok_or("KP keyword arguments must be an object")?;
    if args.len() > names.len() {
        return Err(format!("Too many arguments for {method}"));
    }
    for key in supplied.keys() {
        let position = names
            .iter()
            .position(|name| *name == key)
            .ok_or_else(|| format!("Unknown {method} keyword {key}"))?;
        if position < args.len() {
            return Err(format!("Duplicate {method} argument {key}"));
        }
    }
    for (index, name) in names.iter().take(required).enumerate() {
        if index >= args.len() && !supplied.contains_key(*name) {
            return Err(format!("Missing {method} argument {name}"));
        }
    }
    let arg = |i: usize, name: &str| {
        args.get(i)
            .or_else(|| kwargs.get(name))
            .unwrap_or(&Value::Null)
    };
    match method {
        "kp_sublord" => {
            let lon = arg(0, "lon");
            // Legacy engine norm performs lon % 360 without float(lon).
            if !lon.is_number() && !lon.is_boolean() {
                return Err("Legacy KP longitude must be numeric".into());
            }
            kp_sublord(number(lon)?)
        }
        "kp_subdivide" | "kp_levels" => {
            let depth = match args.get(1).or_else(|| kwargs.get("depth")) {
                None => 6,
                Some(Value::Bool(b)) => i64::from(*b),
                Some(Value::Number(n)) => {
                    let n_float = n.as_f64().ok_or("Invalid KP depth")?;
                    if n_float < 1.0 {
                        1
                    } else if n_float > 6.0 {
                        6
                    } else {
                        n.as_i64().ok_or("KP depth must be an integer")?
                    }
                }
                _ => return Err("KP depth must be numeric".into()),
            };
            if method == "kp_levels" {
                kp_levels(number(arg(0, "lon"))?, depth)
            } else {
                kp_subdivide(number(arg(0, "lon"))?, depth)
            }
        }
        "kp_249_table" => Ok(kp_249_table()),
        "cuspal_sublords" => cuspal_sublords(
            arg(0, "cusp_lons")
                .as_array()
                .ok_or("cusp_lons must be an array")?,
        ),
        "sign_lord" => Ok(json!(sign_lord(primitive::source_integer_modulo(arg(0, "sign_no"),12)?))),
        "significators" => significators(
            arg(0, "planet_data"),
            args.get(1)
                .or_else(|| kwargs.get("house_occupancy"))
                .filter(|v| !v.is_null()),
        ),
        "ruling_planets" | "ruling_planets_extended" => {
            let ls = primitive::source_integer_modulo(arg(0, "lagna_sign"),12)?;
            let ms = primitive::source_integer_modulo(arg(2, "moon_sign"),12)?;
            let wd = primitive::source_integer_modulo(arg(4, "weekday"),7)?;
            Ok(if method == "ruling_planets" {
                ruling_planets(
                    ls,
                    arg(1, "lagna_nak_lord"),
                    ms,
                    arg(3, "moon_nak_lord"),
                    wd,
                )
            } else {
                ruling_planets_extended(
                    ls,
                    arg(1, "lagna_nak_lord"),
                    ms,
                    arg(3, "moon_nak_lord"),
                    wd,
                    arg(5, "lagna_sub_lord"),
                    arg(6, "moon_sub_lord"),
                )
            })
        }
        "birth_muhurta" => Ok(birth_muhurta_with_weekday(
            number(arg(0, "birth_jd")).ok(),
            number(arg(1, "sunrise_jd")).ok(),
            number(arg(2, "sunset_jd")).ok(),
            number(arg(3, "next_sunrise_jd")).ok(),
            integer(arg(4, "vedic_weekday")).ok(),
        )),
        "day_muhurtas" => Ok(muhurta_rows(true)),
        "night_muhurtas" => Ok(muhurta_rows(false)),
        "all_muhurtas" => Ok(all_muhurtas()),
        _ => Err(format!("Unsupported KP/Muhurta pure function {method}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Once;
    fn init() {
        static INIT: Once = Once::new();
        INIT.call_once(|| {
            if let Err(error) = xuanyu_ephe::set_data_path(
                std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                    .join("../../web/src-tauri/resources/ephe"),
            ) {
                assert_eq!(error, "Ephemeris data path already configured");
            }
        });
    }
    fn fixture() -> Value {
        serde_json::from_str(include_str!("../test-data/india-kp-muhurta-oracle.json")).unwrap()
    }
    fn compare(actual: &Value, expected: &Value, path: &str) {
        match (actual, expected) {
            (Value::Object(a), Value::Object(e)) => {
                assert_eq!(
                    a.len(),
                    e.len(),
                    "{path} field count: actual={:?} expected={:?}",
                    a.keys(),
                    e.keys()
                );
                for (key, expected) in e {
                    compare(
                        a.get(key).unwrap_or_else(|| panic!("{path}.{key} missing")),
                        expected,
                        &format!("{path}.{key}"),
                    );
                }
            }
            (Value::Array(a), Value::Array(e)) => {
                assert_eq!(a.len(), e.len(), "{path} length");
                for (i, (a, e)) in a.iter().zip(e).enumerate() {
                    compare(a, e, &format!("{path}[{i}]"));
                }
            }
            (Value::Number(a), Value::Number(e)) => {
                let (a, e) = (a.as_f64().unwrap(), e.as_f64().unwrap());
                assert!(
                    (a - e).abs() <= if path.ends_with("Jd") { 2e-8 } else { 2e-9 },
                    "{path}: {a} != {e}"
                );
            }
            _ => assert_eq!(actual, expected, "{path}"),
        }
    }
    #[test]
    fn india_kp_muhurta_actual_original_complete_field_shape() {
        init();
        let data = fixture();
        for case in data["cases"].as_array().unwrap() {
            let result =
                compute_india_kp_muhurta(&case["display"], &case["params"], Some(&case["d1"]));
            let id = case["id"].as_str().unwrap();
            if case.get("expectedError").is_some() {
                assert!(result.is_err(), "{id}: expected error");
            } else {
                compare(
                    &result.unwrap_or_else(|err| panic!("{id}: {err}")),
                    &case["expected"],
                    id,
                );
            }
        }
    }
    #[test]
    fn india_kp_muhurta_actual_original_all_pure_boundaries() {
        let data = fixture();
        for (i, case) in data["pureCases"].as_array().unwrap().iter().enumerate() {
            let name = case["name"].as_str().unwrap();
            let result = compute_india_kp_muhurta_pure(
                name,
                case["args"].as_array().unwrap(),
                &case["kwargs"],
            );
            let id = format!("{i}-{name}");
            if case.get("expectedError").is_some() {
                assert!(result.is_err(), "{id}: expected error");
            } else {
                compare(
                    &result.unwrap_or_else(|err| panic!("{id}: {err}")),
                    &case["expected"],
                    &id,
                );
            }
        }
    }
    #[test]
    fn india_kp_muhurta_native_kernel_ephemeris_vargas_integrated() {
        init();
        let data = fixture();
        for case in data["cases"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|c| c["nativeKernel"] == true)
        {
            let id = case["id"].as_str().unwrap();
            let d1 = crate::india_kernel::compute_india_kernel(&case["params"])
                .unwrap_or_else(|err| panic!("{id}: {err}"));
            let mut display = d1.clone();
            let chartnum = case["display"]["params"]["chartnum"].as_i64().unwrap();
            if chartnum != 1 {
                let variants =
                    crate::india_varga::normalize_varga_variants(&case["params"]["vargaVariant"]);
                crate::india_kernel::apply_india_varga(
                    &mut display,
                    chartnum,
                    variants.get(&chartnum).map(String::as_str),
                )
                .unwrap();
            }
            let actual = compute_india_kp_muhurta(&display, &case["params"], Some(&d1))
                .unwrap_or_else(|err| panic!("{id}: {err}"));
            compare(&actual, &case["expected"], id);
        }
    }
}
