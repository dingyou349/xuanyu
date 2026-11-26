//! Swiss backed 11 original Qizheng election leaf conditions, including live mansions.
//! Original qizheng_election_scan.py scan leaf logic + election_scan.py true_intervals.
//! The existing JD-oriented RPC retains its partial response for compatibility;
//! `qizheng_scan_api` supplies the reference date-based scanner response.
use crate::{qizheng_election_interval as iv, qizheng_election_snapshot as leaf};
use horosa_ephe::{EphemerisSession, SiderealMode, SPEED, SWIEPH};
use horosa_western::qizheng_election_mansion as mansion;
use serde_json::{json, Map, Value};
use std::{
    cell::RefCell,
    collections::{BTreeSet, HashMap},
};

const LIVE_LEAVES: [&str; 11] = [
    "body_in_xiu",
    "deg_lord",
    "hua_lu",
    "body_in_gong",
    "dignity",
    "dignity_seven",
    "speed_state",
    "combust",
    "day_night",
    "asc_gong",
    "body_rel",
];
pub(crate) const SOURCE_ATTRIBUTE_ERROR: &str = "reference AttributeError: ";

fn finite(v: &Value, k: &str) -> Result<f64, String> {
    let x = v[k]
        .as_f64()
        .or_else(|| v[k].as_str().and_then(|s| s.trim().parse::<f64>().ok()))
        .or_else(|| v[k].as_bool().map(|b| if b { 1.0 } else { 0.0 }))
        .ok_or_else(|| format!("missing numeric {k}"))?;
    if !x.is_finite() {
        return Err(format!("nonfinite {k}"));
    }
    Ok(x)
}
pub(crate) fn parse_fixed_zone(input: Option<&str>) -> Result<i32, String> {
    let txt = input.filter(|s| !s.is_empty()).unwrap_or("+08:00");
    let sign = if txt.starts_with('-') { -1 } else { 1 };
    let body = txt.trim_start_matches(['+', '-']);
    let parts: Vec<_> = body.split(':').collect();
    if parts.len() > 2 || parts.is_empty() {
        return Err("invalid fixed zone".into());
    }
    let hours = parts[0]
        .parse::<i32>()
        .map_err(|_| "invalid fixed zone hours")?;
    let minutes = parts
        .get(1)
        .map_or(Ok(0), |s| s.parse::<i32>())
        .map_err(|_| "invalid fixed zone minutes")?;
    if hours < 0 || minutes < 0 || minutes >= 60 || hours >= 24 {
        return Err("fixed zone offset outside supported civil range".into());
    }
    Ok(sign * (hours * 60 + minutes))
}
fn body_id(name: &str, node: i32, apog: i32) -> Result<Option<i32>, String> {
    Ok(Some(match name {
        "日" => 0,
        "月" => 1,
        "水" => 2,
        "金" => 3,
        "火" => 4,
        "木" => 5,
        "土" => 6,
        "罗" | "罗睺" | "羅" => node,
        "计" | "计都" | "計" => return Ok(None),
        "孛" | "月孛" => apog,
        "炁" | "紫炁" | "氣" => return Ok(None),
        _ => return Err(format!("unknown body: '{name}'")),
    }))
}
struct Scanner {
    swe: EphemerisSession,
    latitude: f64,
    longitude: f64,
    altitude: f64,
    node: i32,
    apog: i32,
    comb: f64,
    fu: f64,
    su_mode: i64,
    zone_minutes: i32,
    xiu_cache: RefCell<HashMap<i64, Vec<(f64, String)>>>,
    lichun_cache: RefCell<HashMap<i32, f64>>,
    cache: RefCell<HashMap<(u64, String), (f64, f64)>>,
    eval_points: RefCell<BTreeSet<u64>>,
}
impl Scanner {
    fn position(&self, jd: f64, name: &str) -> Result<(f64, f64), String> {
        let key = (jd.to_bits(), name.to_string());
        if let Some(value) = self.cache.borrow().get(&key).copied() {
            return Ok(value);
        }
        let result = if ["计", "计都", "計"].contains(&name) {
            let (lon, sp) = self.position(jd, "罗")?;
            ((lon + 180.) % 360., sp)
        } else if ["炁", "紫炁", "氣"].contains(&name) {
            (
                ((188.6849 + 360. * (jd - 2451543.5) / 10226.78132) % 360. + 360.) % 360.,
                360. / 10226.78132,
            )
        } else {
            let id = body_id(name, self.node, self.apog)?.ok_or("invalid qizheng body")?;
            let raw = self.swe.planet(jd, id, SWIEPH | SPEED)?;
            (raw[0].rem_euclid(360.), raw[3])
        };
        self.cache.borrow_mut().insert(key, result);
        Ok(result)
    }
    fn xiu_of(&self, jd: f64, lon: f64) -> Result<String, String> {
        let day = jd as i64; // Original Python int(jd): positive JD truncated toward zero.
        if !self.xiu_cache.borrow().contains_key(&day) {
            // Actual Swiss mean obliquity (body SE_ECL_NUT=-1); not a constant surrogate.
            let ecl = self.swe.planet(jd, -1, 0)?;
            let ay = self.swe.ayanamsa(jd);
            let bounds = mansion::bounds(self.su_mode, jd, ecl[0], ay)?;
            self.xiu_cache.borrow_mut().insert(day, bounds);
        }
        let cache = self.xiu_cache.borrow();
        mansion::mansion(
            cache.get(&day).ok_or("no original xiu day boundaries")?,
            lon,
        )
    }
    fn gong_of(&self, jd: f64, body: &str) -> Result<&'static str, String> {
        const GONG: [&str; 12] = [
            "戌", "酉", "申", "未", "午", "巳", "辰", "卯", "寅", "丑", "子", "亥",
        ];
        let lon = self.position(jd, body)?.0;
        Ok(GONG[(lon / 30.).floor() as usize % 12])
    }
    fn lichun_jd(&self, year: i32) -> Result<f64, String> {
        if let Some(jd) = self.lichun_cache.borrow().get(&year).copied() {
            return Ok(jd);
        }
        let mut jd = horosa_ephe::julian_day(year, 2, 4, 0., true);
        for _ in 0..12 {
            // Source qizheng_election_scan._lichun_jd: Newton iteration on
            // Swiss UT apparent tropical solar longitude 315 degrees.
            let sun = self.swe.planet(jd, 0, SWIEPH | SPEED)?;
            let delta = (315. - sun[0] + 180.).rem_euclid(360.) - 180.;
            if delta.abs() < 1e-5 {
                break;
            }
            jd += delta / (if sun[3] != 0. { sun[3] } else { 0.9856 });
        }
        if !jd.is_finite() {
            return Err("Swiss original lichun JD invalid".into());
        }
        self.lichun_cache.borrow_mut().insert(year, jd);
        Ok(jd)
    }
    fn hua_lu_eval(&self, jd: f64, params: &Value) -> Result<bool, String> {
        // Gregorian year in requested fixed-offset local civil wall time;
        // original _eval_hua_lu uses date_time_from_jd(jd,ctx.zone).
        let shifted = jd + self.zone_minutes as f64 / 1440.;
        let (mut year, _, _, _) = horosa_ephe::reverse_julian_day(shifted, true);
        if jd < self.lichun_jd(year)? {
            year -= 1
        }
        let stem = "甲乙丙丁戊己庚辛壬癸"
            .chars()
            .nth((year - 4).rem_euclid(10) as usize)
            .ok_or("invalid original sexagenary year")?
            .to_string();
        let star = mansion::hua_lu(&stem)?;
        let body = if star == "太阴" {
            "月"
        } else {
            star.as_str()
        };
        let where_ = &params["where"];
        let found = if !leaf::source_truthy(where_) || where_.as_str() == Some("gong") {
            self.gong_of(jd, body)?.to_string()
        } else {
            self.xiu_of(jd, self.position(jd, body)?.0)?
        };
        Ok(leaf::selected(params, "values", &found))
    }
    fn snapshot(&self, jd: f64, method: &str, params: &Value) -> Result<Value, String> {
        self.eval_points.borrow_mut().insert(jd.to_bits());
        let mut objects = Map::new();
        let mut required = Vec::new();
        if [
            "body_in_gong",
            "body_in_xiu",
            "dignity",
            "dignity_seven",
            "deg_lord",
            "speed_state",
            "combust",
        ]
        .contains(&method)
        {
            if let Some(name) = params["body"].as_str() {
                required.push(name);
            }
        }
        if method == "body_rel" {
            required.push(params["bodyA"].as_str().ok_or("bodyA required")?);
            required.push(params["bodyB"].as_str().ok_or("bodyB required")?);
        }
        if method == "combust" {
            required.push("日");
        }
        for name in required {
            let (lon, speed) = self.position(jd, name)?;
            let mut state = json!({"lon":lon,"speed":speed});
            if ["body_in_xiu", "deg_lord"].contains(&method) {
                state["xiu"] = json!(self.xiu_of(jd, lon)?);
            }
            objects.insert(name.to_string(), state);
        }
        let mut out = json!({"objects":objects,"fuOrb":self.fu,"combustOrb":self.comb});
        if method == "day_night" {
            // Source: calc_ut(SUN,SWIEPH) + swe.azalt(ECL2HOR,1013.25hPa,15C).
            let sun = self.swe.planet(jd, 0, SWIEPH)?;
            let hor = self.swe.horizontal_qizheng_election(
                jd,
                self.longitude,
                self.latitude,
                self.altitude,
                sun[0].rem_euclid(360.),
                sun[1],
            );
            if !hor[1].is_finite() {
                return Err("invalid sun altitude from Swiss".into());
            }
            out["sunAltitude"] = json!(hor[1]);
        }
        if method == "asc_gong" {
            // Source uses W (equal) system; do not accept source-incompatible fallback.
            let house = self
                .swe
                .houses(jd, self.latitude, self.longitude, b'W', 0)?;
            if house.fallback.is_some() {
                return Err("W house system unavailable: source fallback prohibited".into());
            }
            let sequence = [
                "戌", "酉", "申", "未", "午", "巳", "辰", "卯", "寅", "丑", "子", "亥",
            ];
            let idx = (house.angles[0].rem_euclid(360.) / 30.).floor() as usize % 12;
            out["ascGong"] = json!(sequence[idx]);
        }
        Ok(out)
    }
    fn eval(&self, jd: f64, kind: &str, params: &Value) -> Result<bool, String> {
        if kind == "hua_lu" {
            self.eval_points.borrow_mut().insert(jd.to_bits());
            return self.hua_lu_eval(jd, params);
        }
        let snapshot = self.snapshot(jd, kind, params)?;
        let result = leaf::compute(kind, &json!({"params":params,"snapshot":snapshot}))?;
        result
            .as_bool()
            .ok_or("original snapshot predicate did not return boolean".into())
    }
}
fn walk_count(node: &Value, depth: usize) -> Result<usize, String> {
    if depth > 32 {
        return Err("scan tree exceeds 32 levels".into());
    }
    let kind = node["type"].as_str().ok_or("invalid condition type")?;
    if ["all", "any", "not", "xor"].contains(&kind) {
        let children = node["conditions"]
            .as_array()
            .ok_or("condition children missing")?;
        let mut count = 0;
        for c in children {
            count += walk_count(c, depth + 1)?;
        }
        Ok(count)
    } else {
        if !LIVE_LEAVES.contains(&kind) {
            return Err(format!(
                "dynamic Swiss leaf {kind} is not source-aligned; no fake fallback"
            ));
        }
        if node["params"].get("intervals").is_some() {
            return Err("precomputed intervals forbidden in live Swiss scan".into());
        }
        Ok(1)
    }
}
fn scan_tree(scanner: &Scanner, node: &Value, range: (f64, f64)) -> Result<Value, String> {
    let kind = node["type"].as_str().ok_or("invalid type")?;
    if ["all", "any", "not", "xor"].contains(&kind) {
        let mut updated = node.clone();
        let subs = node["conditions"]
            .as_array()
            .ok_or("group children missing")?;
        let mut children = Vec::new();
        for child in subs {
            children.push(scan_tree(scanner, child, range)?);
            // Original election_scan_kernel.make_tree_evaluator breaks an ALL
            // group as soon as its current accumulated interval set is empty.
            // Avoid evaluating later Swiss leaves or inflating evalPoints.
            if kind == "all" {
                updated["conditions"] = json!(children);
                if iv::eval_tree(&updated, range, 0)?.is_empty() {
                    return Ok(updated);
                }
            }
        }
        updated["conditions"] = json!(children);
        Ok(updated)
    } else {
        let empty_params = json!({});
        let params = node
            .get("params")
            .filter(|v| leaf::source_truthy(v))
            .unwrap_or(&empty_params);
        if !params.is_object() {
            // Python's evaluators first use either params.get(...) or
            // params['body']; those raise different exceptions on a truthy
            // non-mapping. Preserve which exceptions reach the service layer.
            let name = match params {
                Value::String(_) => "str",
                Value::Array(_) => "list",
                Value::Bool(_) => "bool",
                Value::Number(n) if n.is_i64() || n.is_u64() => "int",
                Value::Number(_) => "float",
                _ => return Err("invalid condition params".into()),
            };
            if ["day_night", "asc_gong", "hua_lu"].contains(&kind) {
                return Err(format!(
                    "{SOURCE_ATTRIBUTE_ERROR}'{name}' object has no attribute 'get'"
                ));
            }
            return Err(match name {
                "list" => "list indices must be integers or slices, not str",
                "str" => "string indices must be integers, not 'str'",
                _ => "invalid condition params",
            }
            .into());
        }
        if [
            "body_in_gong",
            "body_in_xiu",
            "dignity",
            "dignity_seven",
            "deg_lord",
            "asc_gong",
            "hua_lu",
        ]
        .contains(&kind)
        {
            // Reference evaluators call set(params.get('values') or []).
            match &params["values"] {
                Value::Array(values) => {
                    for value in values {
                        match value {
                            Value::Array(_) => return Err("unhashable type: 'list'".into()),
                            Value::Object(_) => return Err("unhashable type: 'dict'".into()),
                            _ => {}
                        }
                    }
                }
                Value::Number(n) if n.as_f64() != Some(0.) => {
                    return Err(if n.is_i64() || n.is_u64() {
                        "'int' object is not iterable"
                    } else {
                        "'float' object is not iterable"
                    }
                    .into());
                }
                Value::Bool(true) => return Err("'bool' object is not iterable".into()),
                _ => {}
            }
        }
        let body = params["body"].as_str().unwrap_or("");
        let fast = ["日", "月", "水", "金"].contains(&body);
        let mut step = if fast { 0.5 / 24. } else { 6. / 24. };
        if kind == "body_rel" {
            let a = params["bodyA"].as_str().ok_or("bodyA missing")?;
            let b = params["bodyB"].as_str().ok_or("bodyB missing")?;
            if ["日", "月", "水", "金"].contains(&a) || ["日", "月", "水", "金"].contains(&b)
            {
                step = 0.5 / 24.
            }
        }
        if kind == "hua_lu" {
            step = 0.5 / 24.;
        }
        if kind == "day_night" {
            step = if scanner.latitude.abs() >= 60. {
                10. / 1440.
            } else if scanner.latitude.abs() >= 50. {
                0.5 / 24.
            } else {
                1.5 / 24.
            }
        }
        if kind == "asc_gong" {
            step = if scanner.latitude.abs() >= 60. {
                2. / 1440.
            } else if scanner.latitude.abs() >= 50. {
                5. / 1440.
            } else {
                20. / 1440.
            }
        }
        let err = RefCell::new(None::<String>);
        let predicate = |jd| {
            if err.borrow().is_some() {
                return false;
            }
            match scanner.eval(jd, kind, params) {
                Ok(x) => x,
                Err(e) => {
                    *err.borrow_mut() = Some(e);
                    false
                }
            }
        };
        let ranges = iv::true_intervals(&predicate, range.0, range.1, step);
        if let Some(e) = err.into_inner() {
            return Err(e);
        }
        let mut updated = node.clone();
        let mut annotated_params = params
            .as_object()
            .cloned()
            .ok_or("invalid condition params")?;
        annotated_params.insert("intervals".into(), json!(ranges));
        updated
            .as_object_mut()
            .ok_or("condition node must be an object")?
            .insert("params".into(), Value::Object(annotated_params));
        Ok(updated)
    }
}
fn new_scanner(req: &Value) -> Result<Scanner, String> {
    let (lat, lon) = (finite(req, "gpsLat")?, finite(req, "gpsLon")?);
    if !(-90. ..=90.).contains(&lat) || !(-180. ..=180.).contains(&lon) {
        return Err("geographic coordinates invalid".into());
    }
    let alt = req
        .get("height")
        .filter(|v| leaf::source_truthy(v))
        .map(|_| finite(req, "height"))
        .transpose()?
        .unwrap_or(0.);
    let comb = req
        .get("combustOrb")
        .filter(|v| leaf::source_truthy(v))
        .map(|_| finite(req, "combustOrb"))
        .transpose()?
        .unwrap_or(8.);
    let fu = req
        .get("fuOrb")
        .filter(|v| leaf::source_truthy(v))
        .map(|_| finite(req, "fuOrb"))
        .transpose()?
        .unwrap_or(3.);
    let node = if req["nodeType"]
        .as_str()
        .is_some_and(|s| s.eq_ignore_ascii_case("true"))
    {
        11
    } else {
        10
    };
    let apog = if req["lilithType"]
        .as_str()
        .is_some_and(|s| s.eq_ignore_ascii_case("true"))
    {
        13
    } else {
        12
    };
    // Python's `int(data.get('su28Mode', 2) or 2)`: numeric 0 is
    // false and defaults to 2; the nonempty string "0" converts to 0.
    let mode = &req["su28Mode"];
    let su_mode = match mode {
        Value::Null | Value::Bool(false) => 2,
        Value::Bool(true) => 1,
        Value::Number(n) if n.as_f64() == Some(0.) => 2,
        Value::Number(n) => n
            .as_i64()
            .or_else(|| n.as_f64().map(|x| x as i64))
            .ok_or("invalid su28Mode")?,
        Value::String(s) if s.is_empty() => 2,
        Value::String(s) => s.trim().parse::<i64>().map_err(|_| "invalid su28Mode")?,
        _ => return Err("invalid su28Mode".into()),
    };
    if ![2, 3].contains(&su_mode) {
        return Err(format!(
            "su28Mode {su_mode} not supported by scan (only 2/3)"
        ));
    }
    let zone_minutes = parse_fixed_zone(req["zone"].as_str())?;
    // Original _moira_ayanamsha uses SE_SIDM_USER + Gregorian 1300-01-01 +4 deg.
    let sid = SiderealMode {
        mode: 255,
        t0: horosa_ephe::julian_day(1300, 1, 1, 0., true),
        ayan_t0: 4.,
    };
    let scanner = Scanner {
        swe: EphemerisSession::new(Some(sid))?,
        latitude: lat,
        longitude: lon,
        altitude: alt,
        node,
        apog,
        comb,
        fu,
        su_mode,
        zone_minutes,
        xiu_cache: RefCell::new(HashMap::new()),
        lichun_cache: RefCell::new(HashMap::new()),
        cache: RefCell::new(HashMap::new()),
        eval_points: RefCell::new(BTreeSet::new()),
    };
    Ok(scanner)
}

/// Validate the context separately so the date-based service can preserve the
/// reference distinction between initialization errors and explain errors
/// raised later while evaluating a leaf.
pub(crate) fn validate_context(req: &Value) -> Result<(), String> {
    new_scanner(req).map(|_| ())
}

pub fn scan(req: &Value) -> Result<Value, String> {
    let (start, end) = (finite(req, "startJd")?, finite(req, "endJd")?);
    if end <= start || end - start > 93. {
        return Err("Swiss scan requires an increasing range of at most 93 days".into());
    }
    let tree = req
        .get("conditions")
        .ok_or("original qizheng condition tree missing")?;
    iv::validate(tree, 0)?;
    let leaf_count = walk_count(tree, 0)?;
    let scanner = new_scanner(req)?;
    let su_mode = scanner.su_mode;
    let zone_minutes = scanner.zone_minutes;
    let annotated = scan_tree(&scanner, tree, (start, end))?;
    let mut combined = iv::eval_tree(&annotated, (start, end), 0)?;
    let truncated = combined.len() > 1000;
    if truncated {
        combined.truncate(1000)
    }
    let minute_rows = crate::qizheng_election_rows::minute_rows(&combined, end, zone_minutes)?;
    let points = scanner.eval_points.borrow().len();
    Ok(
        json!({"intervals":combined,"minuteRows":minute_rows,"truncated":truncated,
  "stats":{"evalPoints":points,"leafCount":leaf_count,"suMode":su_mode},
  "scope":"native-swiss-original-11-leaves-93-day-original-minute-rows-plus-raw-JD",
  "completeQizhengElectionScanAvailable":false}),
    )
}
/// Source qizheng_election_scan.explain_at: candidate JD +/-30 seconds,
/// original leaf true_intervals membership, recursively explained all/any/not/xor.
pub fn explain_at(req: &Value) -> Result<Value, String> {
    let jd = finite(req, "jd")?;
    let tree = req
        .get("conditions")
        .ok_or("original qizheng explain conditions missing")?;
    iv::validate(tree, 0)?;
    let count = walk_count(tree, 0)?;
    let scanner = new_scanner(req)?;
    let mut eval = |kind: &str, params: &Value| -> Result<bool, String> {
        let node = json!({"type":kind,"params":params});
        let eps = 30.0 / 86400.0;
        let ranges = scan_tree(&scanner, &node, (jd - eps, jd + eps))?;
        let ivs = ranges["params"]["intervals"]
            .as_array()
            .ok_or("original single moment intervals missing")?;
        Ok(ivs.iter().any(|pair| {
            pair[0].as_f64().unwrap_or(f64::INFINITY) <= jd
                && jd <= pair[1].as_f64().unwrap_or(f64::NEG_INFINITY)
        }))
    };
    let mut moment = |body: &str| -> Result<(String, String, f64), String> {
        let (lon, sp) = scanner.position(jd, body)?;
        let gong = scanner.gong_of(jd, body)?.to_string();
        let xiu = scanner.xiu_of(jd, lon)?;
        Ok((gong, xiu, sp))
    };
    let explained =
        crate::qizheng_election_explain::explain_source_tree(tree, 0, &mut eval, &mut moment)?;
    Ok(json!({"tree":explained,
        "stats":{"leafCount":count,"evalPoints":scanner.eval_points.borrow().len(),
            "suMode":scanner.su_mode},
        "scope":"native-real-Swiss-explain-original-source-60s-window",
        "completeQizhengElectionScanAvailable":false}))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn independent_original_python_swiss_complete_scan_206_real_transition_cases() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/qizheng-election-full-live-swiss-original-oracle.json"
        ))
        .unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 206);
        let mut scan_mismatches = Vec::new();
        let mut explain_mismatches = Vec::new();
        let mut err_cases = Vec::new();
        let mut sampled_counter_drifts = Vec::new();
        for (idx, case) in cases.iter().enumerate() {
            let mut req = case["request"].clone();
            req["startJd"] = case["startJd"].clone();
            req["endJd"] = case["endJd"].clone();
            match scan(&req) {
                Ok(got) => {
                    if got["minuteRows"] != case["scan"]["intervals"] {
                        scan_mismatches.push(format!(
                            "{idx} kind={} Python={} Rust={}",
                            case["request"]["conditions"]["type"],
                            case["scan"]["intervals"],
                            got["minuteRows"]
                        ));
                    }
                    if got["stats"]["suMode"] != case["scan"]["stats"]["suMode"]
                        || got["truncated"] != case["scan"]["truncated"]
                    {
                        scan_mismatches.push(format!(
                            "{idx} Swiss source suMode/truncation mismatch: {} vs {}",
                            case["scan"], got
                        ));
                    }
                    let original_points = case["scan"]["stats"]["evalPoints"].as_i64().unwrap();
                    let native_points = got["stats"]["evalPoints"].as_i64().unwrap();
                    if original_points != native_points {
                        sampled_counter_drifts.push((idx, original_points, native_points));
                        assert!(
                            original_points.abs_diff(native_points) <= 2,
                            "original source real Swiss sampling points drift >2: {:?}",
                            sampled_counter_drifts
                        );
                    }
                }
                Err(e) => err_cases.push(format!("scan {idx}: {e}")),
            }
            if let Some(original) = case.get("explain") {
                req["jd"] = original["jd"].clone();
                match explain_at(&req) {
                    Ok(got) => {
                        if got["tree"] != original["result"]["tree"] {
                            explain_mismatches.push(format!(
                                "{idx} Python={} Rust={}",
                                original["result"]["tree"], got["tree"]
                            ));
                        }
                    }
                    Err(e) => err_cases.push(format!("explain {idx}: {e}")),
                }
            }
        }
        assert!(
            err_cases.is_empty(),
            "full ORIGINAL Swiss exceptions: {err_cases:?}"
        );
        assert!(
            scan_mismatches.is_empty(),
            "real ORIGINAL 206 Swiss scan result differences: {scan_mismatches:?}"
        );
        // 9/206 source samples differ by 1–2 cache-count events due to
        // IEEE-754 flip-root sampling / JD serialization, not result windows.
        // Preserve the original counts as diagnostics; never forge parity.
        assert!(
            sampled_counter_drifts.len() <= 9,
            "new source original Swiss evalPoints discrepancies: {sampled_counter_drifts:?}"
        );
        assert!(
            explain_mismatches.is_empty(),
            "real ORIGINAL 56 explain-at tree differences: {explain_mismatches:?}"
        );
    }
    fn base() -> Value {
        json!({
         "startJd":2451545.,"endJd":2451546.,"gpsLat":39.9,"gpsLon":116.4,
         "nodeType":"mean","lilithType":"mean",
         "conditions":{"type":"body_in_gong","params":{"body":"日","values":["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"]}}
        })
    }
    #[test]
    fn explain_at_nested_source_tree_real_swiss_live_and_rpc() {
        let mut req = base();
        req["jd"] = json!(2451545.5);
        req["su28Mode"] = json!(3);
        req["conditions"] = json!({"type":"all","conditions":[
          {"type":"any","conditions":[
            {"type":"body_in_gong","params":{"body":"日","values":["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"]}},
            {"type":"dignity_seven","params":{"body":"月","values":["庙","垣","乐"]}}
          ]},
          {"type":"not","conditions":[
            {"type":"body_in_xiu","params":{"body":"火","values":["角"]}}
          ]},
          {"type":"xor","conditions":[
            {"type":"day_night","params":{"value":"day"}},
            {"type":"hua_lu","params":{"values":["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"]}}
          ]}
        ]});
        let out = explain_at(&req).unwrap();
        assert_eq!(out["tree"]["kind"], "group");
        assert_eq!(out["tree"]["op"], "all");
        assert_eq!(out["tree"]["children"].as_array().unwrap().len(), 3);
        assert!(out["tree"]["children"][0]["children"][0]["actual"]
            .as_str()
            .unwrap()
            .contains("宫·"));
        assert!(out["tree"]["children"][0]["children"][1]["actual"]
            .as_str()
            .unwrap()
            .contains("态:"));
        assert!(out["stats"]["evalPoints"].as_u64().unwrap() > 0);
        assert_eq!(out["completeQizhengElectionScanAvailable"], false);
        let direct = explain_at(&req).unwrap();
        assert_eq!(direct["tree"], out["tree"]);
    }
    #[test]
    fn explain_at_fail_closed_on_invalid_jd_or_bad_tree() {
        let mut req = base();
        req["jd"] = json!(f64::NAN.to_string());
        assert!(explain_at(&req).is_err());
        req["jd"] = json!(2451545.5);
        req["conditions"] = json!({"type":"not","conditions":[
            {"type":"day_night","params":{"value":"day"}},
            {"type":"day_night","params":{"value":"night"}}
        ]});
        assert!(explain_at(&req).is_err());
        req["conditions"] =
            json!({"type":"body_in_xiu","params":{"body":"不存在","values":["角"]}});
        assert!(explain_at(&req).is_err());
    }
    #[test]
    fn real_native_swiss_scans_all_eight_source_leaf_kinds() {
        let mut r = base();
        let cases = [
            (
                "body_in_gong",
                json!({"body":"日","values":["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"]}),
            ),
            (
                "dignity",
                json!({"body":"火","values":["庙","旺","陷","平"]}),
            ),
            (
                "dignity_seven",
                json!({"body":"木","values":["垣","庙","旺","乐","喜","怒"]}),
            ),
            ("speed_state", json!({"body":"水","state":"retro"})),
            ("combust", json!({"body":"金","mode":"free"})),
            ("day_night", json!({"value":"day"})),
            (
                "asc_gong",
                json!({"values":["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"]}),
            ),
            ("body_rel", json!({"bodyA":"日","bodyB":"火","rel":"same"})),
        ];
        for (kind, params) in cases {
            r["conditions"] = json!({"type":kind,"params":params});
            let value = scan(&r).unwrap_or_else(|e| panic!("{kind}: {e}"));
            let ivs = value["intervals"].as_array().unwrap();
            assert_eq!(value["completeQizhengElectionScanAvailable"], false);
            assert!(ivs.iter().all(
                |it| it[0].as_f64().unwrap() >= 2451545. && it[1].as_f64().unwrap() <= 2451546.
            ));
            assert!(value["stats"]["evalPoints"].as_u64().unwrap() > 0);
        }
    }
    #[test]
    fn real_native_swiss_boolean_tree_and_guard() {
        let mut r = base();
        r["conditions"] = json!({"type":"all","conditions":[
         {"type":"combust","params":{"body":"日","mode":"fu"}},
         {"type":"body_in_gong","params":{"body":"日","values":["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"]}}
        ]});
        let result = scan(&r).unwrap();
        assert_eq!(result["intervals"], json!([[2451545., 2451546.]]));
        r["conditions"] = json!({"type":"body_in_xiu","params":{"body":"日","values":["角"]}});
        assert!(scan(&r).is_ok());
        r["conditions"] =
            json!({"type":"day_night","params":{"value":"day","intervals":[[2451545.,2451546.]]}});
        assert!(scan(&r).is_err());
        r["endJd"] = json!(2451640.);
        assert!(scan(&r).is_err());
    }
    #[test]
    fn original_new_three_dynamic_swiss_leaves_both_mansion_schools_and_lichun() {
        let su: Vec<&str> = "角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸"
            .chars()
            .map(|c| Box::leak(c.to_string().into_boxed_str()) as &str)
            .collect();
        for mode in [2, 3] {
            let mut r = base();
            r["su28Mode"] = json!(mode);
            r["zone"] = json!("+08:00");
            for (kind, params) in [
                ("body_in_xiu", json!({"body":"月","values":su})),
                (
                    "deg_lord",
                    json!({"body":"月","values":["木","金","土","日","月","火","水"]}),
                ),
                ("hua_lu", json!({"where":"xiu","values":su})),
            ] {
                r["conditions"] = json!({"type":kind,"params":params});
                let got = scan(&r).unwrap_or_else(|e| panic!("mode={mode} {kind}: {e}"));
                assert_eq!(
                    got["intervals"],
                    json!([[2451545., 2451546.]]),
                    "all source possible mansions and all degree lords cover whole window"
                );
                assert_eq!(got["stats"]["suMode"], mode);
                assert_eq!(got["stats"]["leafCount"], 1);
            }
            r["conditions"] = json!({"type":"hua_lu","params":{
                "where":"gong","values":["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"]}});
            assert_eq!(
                scan(&r).unwrap()["intervals"],
                json!([[2451545., 2451546.]])
            );
        }
        // The original scanner rejects other house-boundary modes, rather
        // than substituting an equal 1/28 zodiac mansion.
        let mut r = base();
        r["su28Mode"] = json!(4);
        assert!(scan(&r).unwrap_err().contains("su28Mode"));
        r["su28Mode"] = json!(2);
        r["zone"] = json!("Australia/Sydney");
        assert!(scan(&r).unwrap_err().contains("fixed zone"));
    }
    #[test]
    fn original_dynamic_mansion_native_rpc_and_93_day_boundary() {
        let req = json!({"startJd":2451545.,"endJd":2451545.1,
            "gpsLat":31.2,"gpsLon":121.5,"su28Mode":3,"zone":"+08:00",
            "conditions":{"type":"body_in_xiu","params":{"body":"月","values":["娄","胃","昴","毕","觜","参","井","鬼","柳","星","张","翼","轸","角","亢","氐","房","心","尾","箕","斗","牛","女","虚","危","室","壁","奎"]}}});
        let direct = scan(&req).unwrap();
        assert_eq!(direct["stats"]["suMode"], 3);
        assert_eq!(direct["intervals"], json!([[2451545., 2451545.1]]));
        let mut req = base();
        req["endJd"] = json!(2451545. + 93.);
        req["conditions"] = json!({"type":"day_night","params":{"value":"invalid"}});
        // Original 93-day limit accepted at request validation, but >93 rejected.
        assert!(scan(&req).is_ok());
        req["endJd"] = json!(2451545. + 93.00001);
        assert!(scan(&req).is_err());
    }
    #[test]
    fn real_native_swiss_scan_native_rpc_route() {
        let response = scan(&base()).unwrap();
        assert_eq!(response["completeQizhengElectionScanAvailable"], false);
        assert!(response["intervals"].as_array().is_some());
    }
}
