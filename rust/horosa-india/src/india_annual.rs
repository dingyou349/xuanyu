//! Annual service orchestration using the native IndiaChartKernel.
use horosa_ephe as ephemeris;
use crate::{india_dasha, india_kernel, india_primitives as p, india_transit};
use horosa_ephe::civil_calendar as civil;
use serde_json::{json, Map, Value};

const ADJUSTED: &str =
    "2/29 生日平年:以 2/28 同时刻为种子求真返照(实际时刻见 varshaMoment,常落 3/1)";
const SEVEN: [&str; 7] = [
    "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
];
fn truth(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64() != Some(0.),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}
fn object<'a>(chart: &'a Value, id: &str) -> Option<&'a Value> {
    chart["chart"]["objects"]
        .as_array()?
        .iter()
        .find(|o| o["id"] == id)
}
fn integer(v: &Value) -> Result<i64, String> {
    if let Some(s) = v.as_str() {
        crate::india_varga::parse_python_int(s).ok_or_else(|| {
            format!(
                "invalid literal for int() with base 10: {}",
                crate::india_virtual_points::python_repr(v)
            )
        })
    } else {
        p::source_number(v).map(|n| n.trunc() as i64)
    }
}
fn float(v: &Value) -> Result<f64, String> {
    if let Some(s) = v.as_str() {
        crate::india_varga::normalize_python_numeric_string(s)
            .and_then(|s| s.parse().ok())
            .ok_or_else(|| p::python_float_error(v))
    } else {
        v.as_f64()
            .or_else(|| v.as_bool().map(|b| if b { 1. } else { 0. }))
            .ok_or_else(|| p::python_float_error(v))
    }
}
fn year(data: &Value, now: &str) -> Result<i32, String> {
    let y = if truth(&data["tajakaYear"]) {
        integer(&data["tajakaYear"])?
    } else {
        now.split('-')
            .next()
            .ok_or("Missing current year")?
            .parse()
            .map_err(|_| "Bad current year")?
    };
    i32::try_from(y).map_err(|_| "year out of range".into())
}
fn date_parts(data: &Value) -> Result<(i64, u32, u32), String> {
    let date = data["date"].as_str().ok_or("Missing birth date")?;
    let (year, month, day) = civil::parse_date(date, data["ad"].as_i64().unwrap_or(1))?;
    Ok((i64::from(year), month, day))
}
fn build_at(data: &Value, date: &str, time: &str, relocate: bool) -> Result<Value, String> {
    let mut d = data.clone();
    let o = d.as_object_mut().ok_or("Annual params must be an object")?;
    o.insert("date".into(), json!(date));
    o.insert("time".into(), json!(time));
    o.remove("chartnum");
    if relocate && !data["varshaLat"].is_null() && !data["varshaLon"].is_null() {
        o.insert("lat".into(), data["varshaLat"].clone());
        o.insert("lon".into(), data["varshaLon"].clone());
    }
    civil::reset_ad_for_date(&mut d);
    india_kernel::compute_india_kernel(&d)
}
#[derive(Clone, Copy)]
struct CivilTime { jdn: i64, micros: i64 }
impl CivilTime {
    fn new(year: i32, month: u32, day: u32, hour: u32) -> Result<Self, String> {
        if !civil::ymd_valid(year, month, day) { return Err("Invalid anniversary".into()); }
        Ok(Self { jdn: (civil::julday_display(year, month, day, 0.0) + 0.5).floor() as i64,
            micros: i64::from(hour) * 3_600_000_000 })
    }
    fn add_micros(self, delta: i64) -> Result<Self, String> {
        const DAY: i64 = 86_400_000_000;
        let micros = self.micros.checked_add(delta).ok_or("timedelta overflow")?;
        Ok(Self { jdn: self.jdn.checked_add(micros.div_euclid(DAY)).ok_or("timedelta overflow")?,
            micros: micros.rem_euclid(DAY) })
    }
    fn add_days(self, days: f64) -> Result<Self, String> {
        self.add_micros(india_dasha::timedelta_microseconds(days)?)
    }
    fn date(self, separator: char) -> String {
        let (year, month, day, _) = civil::revjul(self.jdn as f64 - 0.5);
        civil::format_display_date(civil::display_year(year), month, day, separator)
    }
    fn time(self) -> String {
        let seconds = self.micros / 1_000_000;
        format!("{:02}:{:02}:{:02}", seconds / 3600, seconds / 60 % 60, seconds % 60)
    }
    fn datetime(self) -> String { format!("{} {}", self.date('-'), self.time()) }
    fn iso(self) -> String {
        let base = self.datetime();
        let micros = self.micros % 1_000_000;
        if micros == 0 { base } else { format!("{base}.{micros:06}") }
    }
}
fn build_time(data: &Value, dt: CivilTime, relocate: bool) -> Result<Value, String> {
    build_at(
        data,
        &dt.date('/'),
        &dt.time(),
        relocate,
    )
}
fn add_hours(dt: CivilTime, hours: f64) -> Result<CivilTime, String> {
    let seconds = hours * 3600.;
    if !seconds.is_finite() || seconds.abs() > 9e12 {
        return Err("timedelta overflow".into());
    }
    let whole = seconds.trunc() as i64;
    let micros = ((seconds - seconds.trunc()) * 1e6).round_ties_even() as i64;
    let delta = whole
        .checked_mul(1_000_000)
        .and_then(|v| v.checked_add(micros))
        .ok_or("timedelta overflow")?;
    dt.add_micros(delta)
}

fn solar(
    data: &Value,
    natal: &Value,
    y: i32,
    relocate: bool,
) -> Result<(CivilTime, bool), String> {
    let (_, m, mut d) = date_parts(data)?;
    let adjusted = m == 2 && d == 29 && !civil::ymd_valid(y, 2, 29);
    if adjusted {
        d = 28
    }
    let mut cur = CivilTime::new(y, m, d, 12)?;
    let target = float(&object(natal, "Sun").ok_or("Missing natal Sun")?["lon"])?;
    let rate = 360. / 365.25 / 24.;
    for _ in 0..3 {
        let k = build_time(data, cur, relocate)?;
        let Some(sun) = object(&k, "Sun") else {
            return Ok((cur, adjusted));
        };
        let diff = (float(&sun["lon"])? - target + 180.).rem_euclid(360.) - 180.;
        if diff.abs() < 1e-4 {
            break;
        }
        cur = add_hours(cur, -diff / rate)?;
    }
    Ok((cur, adjusted))
}

/// The original callback solver returns the nearest root, preserving its scan
/// and bisection order. The callback is supplied by the caller's ephemeris.
pub fn tithi_pravesh_moment<F: Fn(f64) -> Option<f64>>(
    elong_fn: F,
    natal_elongation: Option<f64>,
    anchor_jd: Option<f64>,
    _mode: &str,
    search_half_days: f64,
) -> (Option<f64>, Option<f64>) {
    let (Some(target), Some(anchor)) = (natal_elongation, anchor_jd) else {
        return (None, None);
    };
    let target = target.rem_euclid(360.);
    let f = |jd| elong_fn(jd).map(|e| (e - target + 180.).rem_euclid(360.) - 180.);
    let (lo, hi) = (anchor - search_half_days, anchor + search_half_days);
    let n = 64usize.max(((hi - lo) * 8.).trunc().max(0.) as usize);
    let (mut prev_jd, mut prev_v): (Option<f64>, Option<f64>) = (None, None);
    let mut roots: Vec<(f64, f64)> = Vec::new();
    for i in 0..=n {
        let jd = lo + (hi - lo) * i as f64 / n as f64;
        let Some(v) = f(jd) else {
            prev_jd = None;
            prev_v = None;
            continue;
        };
        if let (Some(pjd), Some(pv)) = (prev_jd, prev_v) {
            if (pv < 0.) != (v < 0.) && (v - pv).abs() < 180. {
                let (mut a, mut b, mut fa) = (pjd, jd, pv);
                for _ in 0..60 {
                    let m = (a + b) / 2.;
                    let Some(fm) = f(m) else { break };
                    if fm.abs() < 1e-7 {
                        a = m;
                        b = m;
                        break;
                    }
                    if (fa < 0.) != (fm < 0.) {
                        b = m
                    } else {
                        a = m;
                        fa = fm
                    }
                }
                let root = (a + b) / 2.;
                if let Some(v) = f(root) {
                    roots.push((root, v.abs()));
                }
            }
        }
        prev_jd = Some(jd);
        prev_v = Some(v);
    }
    roots
        .into_iter()
        .min_by(|a, b| (a.0 - anchor).abs().total_cmp(&(b.0 - anchor).abs()))
        .map(|(j, e)| (Some(j), Some(e)))
        .unwrap_or((None, None))
}
fn tithi_kernel(data: &Value, natal: &Value, day: &Value) -> Result<(Value, String), String> {
    let sun = float(&object(natal, "Sun").ok_or("Missing Sun")?["lon"])?;
    let moon = float(&object(natal, "Moon").ok_or("Missing Moon")?["lon"])?;
    let anchor = float(&day["chart"]["date"]["jd"])?;
    let root = {
        let session = ephemeris::EphemerisSession::new(None)?;
        tithi_pravesh_moment(
            |jd| {
                let m = session
                    .planet(jd, 1, ephemeris::SWIEPH | ephemeris::SPEED)
                    .ok()?[0];
                let s = session
                    .planet(jd, 0, ephemeris::SWIEPH | ephemeris::SPEED)
                    .ok()?[0];
                Some((m - s).rem_euclid(360.))
            },
            Some((moon - sun).rem_euclid(360.)),
            Some(anchor),
            "nearest_birthday",
            20.,
        )
        .0
        .ok_or("No tithi root")?
    };
    let epoch = CivilTime::new(2000, 1, 1, 12)?;
    let utc = epoch.add_days(root - 2451545.)?;
    let local = add_hours(utc, zone_hours(&data["zone"]))?;
    Ok((
        build_time(data, local, false)?,
        local.datetime(),
    ))
}
fn zone_hours(v: &Value) -> f64 {
    if let Some(n) = v.as_f64() {
        return n;
    }
    if let Some(s) = v.as_str() {
        let raw = s.trim();
        if let Some((h, m)) = raw.trim_start_matches(['+', '-']).split_once(':') {
            if let (Ok(h), Ok(m)) = (h.parse::<f64>(), m.parse::<f64>()) {
                return (if raw.starts_with('-') { -1. } else { 1. }) * (h + m / 60.);
            }
        }
        return raw.parse().unwrap_or(0.);
    }
    0.
}
pub fn natal_mudda_inputs(jyotish: &Value) -> Value {
    let attempt = || -> Result<Value, String> {
        let empty = json!({});
        let base = if truth(jyotish) { jyotish } else { &empty };
        let get = |v: &Value, key: &str| -> Result<Value, String> {
            v.as_object()
                .map(|m| m.get(key).cloned().unwrap_or(Value::Null))
                .ok_or_else(|| "Expected source mapping".into())
        };
        let d = get(base, "dasha")?;
        let d = if truth(&d) { d } else { empty.clone() };
        let vim = get(&d, "vimshottari")?;
        let vim = if truth(&vim) { vim } else { empty.clone() };
        let lord = get(&vim, "firstLord")?;
        let lord = if truth(&lord) { lord } else { empty.clone() };
        let key = if lord.is_object() {
            lord["key"].clone()
        } else {
            lord
        };
        let nak = get(&vim, "moonNakshatra")?;
        let ratio = if let Some(o) = nak.as_object() {
            o.get("remainingRatio")
                .or_else(|| o.get("progress"))
                .cloned()
                .unwrap_or(Value::Null)
        } else {
            Value::Null
        };
        let ratio = if ratio.is_null() {
            Value::Null
        } else {
            let n = float(&ratio)?;
            if (0.0..=1.0).contains(&n) {
                json!(n)
            } else {
                Value::Null
            }
        };
        Ok(json!([if truth(&key) { key } else { Value::Null }, ratio]))
    };
    attempt().unwrap_or(json!([null, null]))
}
pub fn compute_india_annual_basis(
    data: &Value,
    natal: &Value,
    natal_jyotish: &Value,
    now: &str,
) -> Option<Value> {
    let run = || -> Result<Value, String> {
        let y = year(data, now)?;
        let (by, m, d) = date_parts(data)?;
        let asc = object(natal, "Asc").ok_or("Missing natal Asc")?;
        object(natal, "Sun").ok_or("Missing natal Sun")?;
        let requested = if truth(&data["annualChartType"]) {
            match &data["annualChartType"] {
                Value::String(s) => s.clone(),
                Value::Bool(true) => "True".into(),
                v => v.to_string(),
            }
        } else {
            "varsha".into()
        };
        let mut typ = requested.clone();
        let mut k = build_at(data, &format!("{y}/{m}/{d}"), "12:00:00", true)?;
        let mut meta = json!({"tajakaYear":y,"annualType":typ});
        let mut moment = None;
        let mut adjusted = false;
        if typ == "tithi" {
            if let Ok((next, s)) = tithi_kernel(data, natal, &k) {
                k = next;
                moment = Some(s);
            } else {
                typ = "varsha".into();
            }
        }
        if typ == "varsha" {
            let (dt, a) = solar(data, natal, y, true)?;
            adjusted = a;
            k = build_time(data, dt, true)?;
        }
        meta["annualType"] = json!(typ);
        if adjusted {
            meta["anniversaryAdjusted"] = json!(ADJUSTED)
        }
        if let Some(s) = moment {
            meta["praveshMoment"] = json!(s)
        }
        if requested == "tithi" && typ == "varsha" {
            meta["annualTypeNote"] = json!("阴历返照求根失败,已回落太阳返照")
        }
        let mut positions = Map::new();
        let mut retro = Map::new();
        for id in SEVEN {
            if let Some(o) = object(&k, id) {
                positions.insert(id.into(), json!({"sign":o["sign"],"lon":o["lon"]}));
                retro.insert(id.into(), json!(o["movedir"] == "Retrograde"));
            }
        }
        let mut nodes = Map::new();
        for id in ["North Node", "South Node"] {
            if let Some(o) = object(&k, id) {
                nodes.insert(id.into(), json!({"sign":o["sign"],"lon":o["lon"]}));
            }
        }
        let aasc = object(&k, "Asc").ok_or("Missing annual Asc")?;
        let mudda = natal_mudda_inputs(natal_jyotish);
        Ok(
            json!({"inputs":{"annual_positions":positions,"natal_lagna_sign":asc["sign"],"annual_lagna_lon":aasc["lon"],"age_completed":i64::from(civil::astro_year(y))-by,"day_birth":k["chart"]["isDiurnal"].as_bool().or_else(||natal["chart"]["isDiurnal"].as_bool()).unwrap_or(true),"retro":retro,"d3_signs":null,"d9_signs":null,"natal_first_vimshottari_key":mudda[0],"natal_moon_remaining_ratio":mudda[1],"node_positions":nodes,"variants":data["dashaVariants"]},"meta":meta}),
        )
    };
    run().ok()
}
pub fn compute_india_tripataki(data: &Value, natal: &Value, now: &str) -> Option<Value> {
    let run = || -> Result<Value, String> {
        let y = year(data, now)?;
        let (dt, a) = solar(data, natal, y, false)?;
        let k = build_time(data, dt, false)?;
        let centers = json!({"moon":object(&k,"Moon").map(|o|o["sign"].clone()),"saturn":object(&k,"Saturn").map(|o|o["sign"].clone())});
        let mut months = Vec::new();
        for i in 0..12 {
            let day = dt.add_days(i as f64 * (365.2422 / 12.))?;
            let k = build_time(data, day, false)?;
            let mut signs = Map::new();
            for id in p::JYOTISH_PLANETS {
                if let Some(o) = object(&k, id) {
                    signs.insert(id.into(), o["sign"].clone());
                }
            }
            months.push(
                json!({"index":i+1,"label":day.date('-'),"signs":signs}),
            );
        }
        let variants = india_dasha::normalize_dasha_variants(&data["dashaVariants"]);
        let mut res = india_transit::compute_india_transit_pure(
            "build_tripataki",
            &json!({"months":months,"centers":centers,"vedha_blockers":variants["vedhaBlockers"]}),
        )?;
        res["tajakaYear"] = json!(y);
        res["varshaMoment"] = json!(dt.datetime());
        if a {
            res["anniversaryAdjusted"] = json!(ADJUSTED)
        }
        Ok(res)
    };
    run().ok()
}
pub fn compute_india_annual_helper(method: &str, q: &Value) -> Result<Value, String> {
    match method {
        "mudda" => Ok(natal_mudda_inputs(q)),
        "weekday" => {
            let jd = float(&q["jd"])?;
            let zone = float(&q["zone"])?;
            Ok(json!((p::local_weekday(jd, zone) - 1).rem_euclid(7)))
        }
        "tithiRoot" => {
            let anchor = float(&q["anchor"])?;
            let target = float(&q["target"])?;
            let half = float(&q["halfDays"])?;
            let kind = q["kind"].as_str().unwrap_or("");
            Ok(json!(tithi_pravesh_moment(
                |jd| {
                    if kind == "missing" || (kind == "hole" && (jd - anchor).abs() < 0.25) {
                        return None;
                    }
                    if kind == "constant" {
                        return Some(5.);
                    }
                    let d = jd - anchor;
                    Some(
                        (123.45 + d * 12.1907 + if kind == "curved" { 0.005 * d * d } else { 0. })
                            .rem_euclid(360.),
                    )
                },
                Some(target),
                Some(anchor),
                "nearest_birthday",
                half
            )))
        }
        "solar" => {
            let data = &q["data"];
            let (dt, a) = solar(
                data,
                &q["natal"],
                year(data, q["now"].as_str().unwrap_or(""))?,
                false,
            )?;
            Ok(json!({"moment":dt.iso(),"adjusted":a}))
        }
        _ => Err(format!("Unknown annual helper: {method}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Once;
    fn setup() {
        static INIT: Once = Once::new();
        INIT.call_once(|| {
            let p = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
            let root = if p.join("resources/ephe").is_dir() {
                p.to_path_buf()
            } else {
                p.join("../../web/src-tauri")
            };
            let _ = horosa_ephe::set_data_path(
                root.join("resources/ephe").canonicalize().unwrap(),
            );
        });
    }
    fn compare(actual: &Value, expected: &Value, path: &str) {
        match (expected, actual) {
            (Value::Object(e), Value::Object(a)) => {
                assert_eq!(a.len(), e.len(), "{path} keys");
                for (k, v) in e {
                    compare(&a[k], v, &format!("{path}/{k}"));
                }
            }
            (Value::Array(e), Value::Array(a)) => {
                assert_eq!(a.len(), e.len(), "{path} rows");
                for (i, v) in e.iter().enumerate() {
                    compare(&a[i], v, &format!("{path}/{i}"));
                }
            }
            (Value::Number(e), Value::Number(a)) => {
                assert!(
                    (e.as_f64().unwrap() - a.as_f64().unwrap()).abs() < 1e-8,
                    "{path}: {a} != {e}"
                );
            }
            _ => assert_eq!(actual, expected, "{path}"),
        }
    }
    #[test]
    fn root_annual_original_helpers() {
        setup();
        let oracle: Value =
            serde_json::from_str(include_str!("../test-data/india-annual-oracle.json")).unwrap();
        for (i, c) in oracle["helpers"].as_array().unwrap().iter().enumerate() {
            let result = compute_india_annual_helper(c["method"].as_str().unwrap(), &c["params"]);
            if let Some(error) = c.get("error") {
                assert_eq!(result.unwrap_err(), error.as_str().unwrap(), "helper{i}");
            } else {
                compare(&result.unwrap(), &c["expected"], &format!("helper{i}"));
            }
        }
    }
    #[test]
    fn root_annual_actual_native_service_basis() {
        setup();
        let oracle: Value =
            serde_json::from_str(include_str!("../test-data/india-annual-oracle.json")).unwrap();
        for c in oracle["cases"].as_array().unwrap() {
            let id = c["id"].as_str().unwrap();
            let data = &c["params"];
            let natal = crate::india_kernel::compute_india_kernel(data).unwrap();
            let basis = compute_india_annual_basis(
                data,
                &natal,
                &c["natalJyotish"],
                c["nowLocal"].as_str().unwrap(),
            );
            if c["annualInputs"].is_null() {
                assert!(basis.is_none(), "{id}: source annual failure");
            } else {
                let basis = basis.unwrap_or_else(|| panic!("{id}: native annual missing"));
                compare(
                    &basis["inputs"],
                    &c["annualInputs"],
                    &format!("{id}/inputs"),
                );
                compare(&basis["meta"], &c["annualMeta"], &format!("{id}/meta"));
            }
            compare(
                &compute_india_tripataki(data, &natal, c["nowLocal"].as_str().unwrap())
                    .unwrap_or(Value::Null),
                &c["tripataki"],
                &format!("{id}/tripataki"),
            );
            if let Some(solar) = c.get("solar").filter(|v| !v.is_null()) {
                let actual = compute_india_annual_helper(
                    "solar",
                    &json!({"data":data,"natal":natal,"now":c["nowLocal"]}),
                )
                .unwrap();
                compare(&actual, solar, &format!("{id}/solar"));
            }
        }
    }
}
