//! Date-based boundary of the reference `qizheng_election_scan` service.
//!
//! Values are the original function results, including structured `{err,detail}`
//! failures. The HTTP/RPC caller supplies the reference `{ResultCode,Result}`
//! envelope. The older JD-based partial endpoint remains separately available.
use crate::{qizheng_election_dynamic as dynamic, qizheng_election_interval as interval};
use horosa_ephe::civil_calendar as civil;
use serde_json::{json, Value};

pub fn conditiontypes() -> Value {
    json!({"types":["asc_gong","body_in_gong","body_in_xiu","body_rel",
        "combust","day_night","deg_lord","dignity","dignity_seven",
        "hua_lu","speed_state"],"groups":["all","any","not","xor"]})
}

fn error(kind: &str, detail: impl AsRef<str>) -> Value {
    json!({"err":kind,"detail":detail.as_ref()})
}

fn numeric(value: &Value) -> Option<f64> {
    value
        .as_f64()
        .or_else(|| value.as_str().and_then(|s| s.trim().parse().ok()))
        .or_else(|| value.as_bool().map(|b| if b { 1.0 } else { 0.0 }))
}

fn py_int(text: &str) -> Result<i32, String> {
    text.trim()
        .parse()
        .map_err(|_| format!("invalid literal for int() with base 10: '{text}'"))
}

fn ad(request: &Value) -> Result<i64, String> {
    match request.get("ad") {
        None | Some(Value::Null) | Some(Value::Bool(false)) => Ok(1),
        Some(Value::Bool(true)) => Ok(1),
        Some(Value::Number(n)) => Ok(n
            .as_i64()
            .or_else(|| n.as_f64().map(|v| v as i64))
            .unwrap_or(1)),
        Some(Value::Array(v)) if v.is_empty() => Ok(1),
        Some(Value::Object(v)) if v.is_empty() => Ok(1),
        Some(Value::String(s)) if s.is_empty() => Ok(1),
        Some(Value::String(s)) => s
            .trim()
            .parse()
            .map_err(|_| format!("invalid literal for int() with base 10: '{s}'")),
        _ => Err("invalid ad".into()),
    }
}

fn value_text(value: &Value) -> String {
    match value {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        _ => value.to_string(),
    }
}

fn zone(request: &Value) -> Result<(i32, i32, String), String> {
    let Some(value) = request.get("zone") else {
        return Ok((480, 480, "+08:00".into()));
    };
    // Reference `zone_value(zone)` defaults a false value to UTC, whereas
    // `zone_days(zone)` (used by sampling and row alignment) defaults to +08.
    if value.is_null()
        || value.as_bool() == Some(false)
        || value.as_f64() == Some(0.0)
        || value.as_str() == Some("")
    {
        return Ok((0, 480, "+08:00".into()));
    }
    let text = value_text(value);
    let minutes = dynamic::parse_fixed_zone(Some(&text))?;
    Ok((minutes, minutes, text))
}

fn engine_error(detail: String, method: &str) -> Value {
    if detail.contains("Swiss Ephemeris")
        || detail.contains("Swiss ephemeris")
        || detail.starts_with(dynamic::SOURCE_ATTRIBUTE_ERROR)
    {
        // The reference service catches an uncaught Swiss exception outside
        // the source function and returns this stable envelope payload.
        error("internal", format!("{method} failed"))
    } else {
        error("invalid_conditions", detail)
    }
}

/// Unmodified reference `_jd_from` semantics, using the shared civil kernel.
fn jd_from(date: &str, time: &str, offset_minutes: i32, era: i64) -> Result<f64, String> {
    let normalized = date
        .trim()
        .split(' ')
        .next()
        .unwrap_or("")
        .replace('/', "-");
    let negative = normalized.starts_with('-');
    let parts: Vec<_> = normalized.trim_start_matches('-').split('-').collect();
    let part = |index| py_int(parts.get(index).copied().ok_or("list index out of range")?);
    let mut year = part(0)?;
    let month = part(1)?;
    let day = part(2)?;
    if year == 0 {
        return Err("历史纪年没有公元 0 年".into());
    }
    if negative || era < 0 {
        year = year
            .checked_abs()
            .ok_or("year outside supported range")?
            .saturating_neg();
    }
    let (month, day) = (
        u32::try_from(month).unwrap_or(0),
        u32::try_from(day).unwrap_or(0),
    );
    if !civil::ymd_valid(year, month, day) {
        return Err(format!(
            "日期不存在: {}(1582-10-05 至 10-14 为改历缺口)",
            date.trim()
        ));
    }
    let time = if time.is_empty() { "00:00:00" } else { time };
    let mut parts = time.split(':').collect::<Vec<_>>();
    parts.extend(["0", "0"]);
    let hour = py_int(parts[0])?;
    let minute = if parts[1].is_empty() {
        0
    } else {
        py_int(parts[1])?
    };
    let second = if parts[2].is_empty() {
        0
    } else {
        py_int(parts[2])?
    };
    let local = civil::julday(
        civil::astro_year(year),
        month,
        day,
        hour as f64 + minute as f64 / 60.0 + second as f64 / 3600.0,
    );
    Ok(local - offset_minutes as f64 / 1440.0)
}

/// Reference flatlib `angle.strSlist`: directionless colon-separated integer
/// components use the leading sign and absolute degree/minute/second values.
fn directionless_dms(text: &str) -> Option<f64> {
    if !text.contains(':') || text.contains(['N', 'S', 'E', 'W', 'n', 's', 'e', 'w']) {
        return None;
    }
    let parts: Vec<i64> = text
        .split(':')
        .map(|part| part.trim().parse::<i64>().ok()?.checked_abs())
        .collect::<Option<_>>()?;
    let degrees = *parts.first()? as f64;
    let minutes = parts.get(1).copied().unwrap_or(0) as f64;
    let seconds = parts.get(2).copied().unwrap_or(0) as f64;
    let result = degrees + minutes / 60.0 + seconds / 3600.0;
    Some(if text.starts_with('-') {
        -result
    } else {
        result
    })
}

fn validate_geo(request: &Value) -> Option<Value> {
    for (key, limit) in [("gpsLat", 90.0), ("gpsLon", 180.0)] {
        if let Some(value) = request.get(key).and_then(numeric) {
            if !value.is_finite() || value.abs() > limit {
                return Some(error(
                    "invalid_coordinates",
                    format!(
                        "{key} must be within [-{}, {}], got {value:?}",
                        limit as i32, limit as i32
                    ),
                ));
            }
        }
    }
    // The source guard also checks optional display coordinates, although the
    // Swiss scanner itself consumes gpsLat/gpsLon. Use the shared DMS parser.
    for (key, limit) in [("lat", 90.0), ("lon", 180.0)] {
        if let Some(value) = request
            .get(key)
            .filter(|v| !v.is_null() && v.as_str() != Some(""))
        {
            let coordinate = value
                .as_str()
                .and_then(directionless_dms)
                .or_else(|| {
                    value.as_str().and_then(|text| {
                        // flatlib also accepts decimal degrees with a trailing
                        // direction, such as `26N`, without a minutes component.
                        let text = text.trim();
                        let last = text.chars().last()?;
                        let direction = last.to_ascii_uppercase();
                        if !matches!(direction, 'N' | 'S' | 'E' | 'W') {
                            return None;
                        }
                        let number = text.strip_suffix(last)?;
                        if number.starts_with('+') || number.starts_with('-') {
                            return None;
                        }
                        let number = number.parse::<f64>().ok()?;
                        Some(if matches!(direction, 'S' | 'W') {
                            -number
                        } else {
                            number
                        })
                    })
                })
                .map(Ok)
                .unwrap_or_else(|| {
                    horosa_ephe::chart_parameters::coordinate(Some(value), 0.0, 1e12)
                });
            match coordinate {
                Ok(n) if n.abs() <= limit => {}
                Ok(n) => {
                    return Some(error(
                        "invalid_coordinates",
                        format!("{key} must be within [-{limit:?}, {limit:?}], got {n:?}"),
                    ))
                }
                Err(_) => {
                    return Some(error(
                        "invalid_coordinates",
                        format!(
                            "{key} is not a parsable coordinate: {}",
                            match value.as_str() {
                                Some(s) => format!("'{s}'"),
                                None => value.to_string(),
                            }
                        ),
                    ))
                }
            }
        }
    }
    None
}

fn prepare(request: &Value, zone_text: &str) -> Result<Value, String> {
    let mut result = request.clone();
    let obj = result.as_object_mut().ok_or("request must be an object")?;
    obj.insert("zone".into(), json!(zone_text));
    // QizhengScanContext converts these numbers with float().
    // Preserve the original representation of orb inputs: Python's `or`
    // treats numeric 0 as default but a nonempty string "0" as explicit 0.
    for key in ["gpsLat", "gpsLon", "height"] {
        if let Some(value) = obj.get(key).and_then(numeric) {
            if !value.is_finite() {
                return Err(format!("nonfinite {key}"));
            }
            obj.insert(key.into(), json!(value));
        }
    }
    Ok(result)
}

/// Original `scan(data)`: dates and times are local wall time in `zone`.
pub fn scan(request: &Value) -> Value {
    if let Some(err) = validate_geo(request) {
        return err;
    }
    let (offset, grid_offset, zone_text) = match zone(request) {
        Ok(value) => value,
        Err(detail) => return error("invalid_range", detail),
    };
    let era = match ad(request) {
        Ok(v) => v,
        Err(e) => return error("internal", e),
    };
    let parse = |date_key: &str, time_key: &str, default_time: &str| -> Result<f64, String> {
        let date = request
            .get(date_key)
            .ok_or_else(|| format!("'{date_key}'"))?;
        let date = value_text(date);
        let time = request
            .get(time_key)
            .map(value_text)
            .unwrap_or_else(|| default_time.into());
        jd_from(&date, &time, offset, era)
    };
    let start = match parse("startDate", "startTime", "00:00:00") {
        Ok(v) => v,
        Err(e) => return error("invalid_range", e),
    };
    let end = match parse("endDate", "endTime", "23:59:59") {
        Ok(v) => v,
        Err(e) => return error("invalid_range", e),
    };
    if end <= start {
        return error("invalid_range", "end must be after start");
    }
    if end - start > 93.0 {
        return error(
            "span_too_large",
            format!("span {:.1}d exceeds 93.0d; split the request", end - start),
        );
    }
    let tree = request.get("conditions").unwrap_or(&Value::Null);
    if let Err(detail) = interval::validate(tree, 0) {
        return error("invalid_conditions", detail);
    }
    let mut normalized = match prepare(request, &zone_text) {
        Ok(v) => v,
        Err(e) => return error("invalid_conditions", e),
    };
    normalized["startJd"] = json!(start);
    normalized["endJd"] = json!(end);
    match dynamic::scan(&normalized) {
        Ok(result) => {
            let rows = if offset == grid_offset {
                result["minuteRows"].clone()
            } else {
                let Some(raw) = result["intervals"].as_array() else {
                    return error("internal", "scan failed");
                };
                let pairs: Option<Vec<(f64, f64)>> = raw
                    .iter()
                    .map(|pair| Some((pair[0].as_f64()?, pair[1].as_f64()?)))
                    .collect();
                let Some(pairs) = pairs else {
                    return error("internal", "scan failed");
                };
                match crate::qizheng_election_rows::minute_rows_with_offsets(
                    &pairs,
                    end,
                    grid_offset,
                    offset,
                ) {
                    Ok(rows) => json!(rows),
                    Err(_) => return error("internal", "scan failed"),
                }
            };
            json!({"intervals":rows, "truncated":result["truncated"],
                "stats":{"evalPoints":result["stats"]["evalPoints"], "suMode":result["stats"]["suMode"]}})
        }
        Err(detail) => engine_error(detail, "scan"),
    }
}

/// Original `explain_at(data)` accepts `t` as a local date and time.
pub fn explain(request: &Value) -> Value {
    let (offset, _, zone_text) = match zone(request) {
        Ok(v) => v,
        Err(e) => return error("invalid_time", e),
    };
    let era = match ad(request) {
        Ok(v) => v,
        Err(e) => return error("internal", e),
    };
    let text = request.get("t").map(value_text).unwrap_or_default();
    let parts = text.split(' ').collect::<Vec<_>>();
    if parts.len() != 2 {
        return error(
            "invalid_time",
            if parts.len() < 2 {
                format!(
                    "not enough values to unpack (expected 2, got {})",
                    parts.len()
                )
            } else {
                "too many values to unpack (expected 2)".into()
            },
        );
    }
    let jd = match jd_from(parts[0], parts[1], offset, era) {
        Ok(v) => v,
        Err(e) => return error("invalid_time", e),
    };
    let tree = request.get("conditions").unwrap_or(&Value::Null);
    if let Err(detail) = interval::validate(tree, 0) {
        return error("invalid_conditions", detail);
    }
    let mut normalized = match prepare(request, &zone_text) {
        Ok(v) => v,
        Err(e) => return error("invalid_conditions", e),
    };
    normalized["jd"] = json!(jd);
    if let Err(detail) = dynamic::validate_context(&normalized) {
        return engine_error(detail, "explain");
    }
    match dynamic::explain_at(&normalized) {
        Ok(result) => json!({"tree":result["tree"]}),
        // Source explain_at does not catch exceptions raised while evaluating
        // or rendering a leaf; the original service catches them as internal.
        Err(_) => error("internal", "explain failed"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn source() -> Value {
        serde_json::from_str(include_str!(
            "../test-data/backend-qizheng-scan-original.json"
        ))
        .expect("reference scanner fixture")
    }

    #[test]
    fn backend_qizheng_scan_reference_registry_and_date_requests() {
        let fixture = source();
        assert_eq!(conditiontypes(), fixture["conditiontypes"]);
        let mut successes = 0;
        let mut errors = 0;
        for case in fixture["cases"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let expected = &case["scan"];
            let actual = scan(&case["request"]);
            if expected.get("err").is_some() {
                errors += 1;
                assert_eq!(actual, *expected, "reference error: {name}");
                continue;
            }
            successes += 1;
            assert_eq!(actual["intervals"], expected["intervals"], "rows: {name}");
            assert_eq!(
                actual["truncated"], expected["truncated"],
                "truncation: {name}"
            );
            assert_eq!(
                actual["stats"]["suMode"], expected["stats"]["suMode"],
                "mode: {name}"
            );
            let a = actual["stats"]["evalPoints"]
                .as_u64()
                .expect("native sample count");
            let b = expected["stats"]["evalPoints"].as_u64().unwrap();
            // Existing independently recorded 206-case suite documents 1–2
            // sample-count variations around IEEE-754 bisection; rows must match.
            assert!(a.abs_diff(b) <= 2, "sample counts {name}: {a} vs {b}");
            let obj = actual.as_object().expect("reference response object");
            assert_eq!(
                obj.len(),
                3,
                "scan response contains only source fields: {name}"
            );
        }
        assert_eq!((successes, errors), (54, 14));
    }

    #[test]
    fn backend_qizheng_scan_reference_explain_and_invalid_times() {
        let fixture = source();
        let mut count = 0;
        for case in fixture["cases"].as_array().unwrap() {
            if let Some(explanation) = case.get("explain") {
                count += 1;
                assert_eq!(
                    explain(&explanation["request"]),
                    explanation["result"],
                    "reference explanation {}",
                    case["name"]
                );
            }
        }
        assert_eq!(count, 29);
        let mut req = fixture["cases"][0]["request"].clone();
        req["t"] = json!("bad");
        assert_eq!(explain(&req)["err"], "invalid_time");
        req["t"] = json!("1582-10-10 08:00");
        assert_eq!(explain(&req)["err"], "invalid_time");
    }

    #[test]
    fn backend_qizheng_scan_reference_missing_ephemeris_is_an_error() {
        let fixture = source();
        let missing = &fixture["missingEphemeris"];
        assert_eq!(missing["sourceException"]["type"], "Error");
        // webqizhengelectionscansrv.scan catches the reference Swiss exception
        // and returns the internal-error payload, never a simulated interval.
        assert_eq!(
            scan(&missing["request"]),
            json!({"err":"internal","detail":"scan failed"})
        );
    }

    #[test]
    fn backend_qizheng_scan_reference_explain_evaluation_errors_reach_service_boundary() {
        let fixture = source();
        let cases = fixture["explainExceptions"].as_array().unwrap();
        assert_eq!(cases.len(), 2);
        for case in cases {
            assert!(matches!(
                case["sourceException"]["type"].as_str(),
                Some("ValueError" | "TypeError")
            ));
            assert_eq!(
                explain(&case["request"]),
                json!({"err":"internal","detail":"explain failed"}),
                "reference service handles exception for {}",
                case["name"]
            );
        }
        let context = &fixture["explainInvalidContext"];
        assert_eq!(explain(&context["request"]), context["result"]);
    }

    #[test]
    fn backend_qizheng_scan_reference_parameter_shapes_do_not_panic() {
        let fixture = source();
        let cases = fixture["parameterCases"].as_array().unwrap();
        assert_eq!(cases.len(), 25);
        for case in cases {
            let name = case["name"].as_str().unwrap();
            let request = &case["request"];
            let scan_result = std::panic::catch_unwind(|| scan(request))
                .unwrap_or_else(|_| panic!("scan panicked on params {name}"));
            assert_eq!(scan_result, case["scan"]["result"], "scan params {name}");
            let explain_result = std::panic::catch_unwind(|| explain(request))
                .unwrap_or_else(|_| panic!("explain panicked on params {name}"));
            assert_eq!(
                explain_result, case["explain"]["result"],
                "explain params {name}"
            );
        }
    }

    #[test]
    fn backend_qizheng_scan_reference_truthiness_and_string_zero_orbs() {
        let fixture = source();
        let cases = fixture["truthyCases"].as_array().unwrap();
        assert_eq!(cases.len(), 40);
        for case in cases {
            let name = case["name"].as_str().unwrap();
            let request = &case["request"];
            let scan_result = std::panic::catch_unwind(|| scan(request))
                .unwrap_or_else(|_| panic!("scan panicked on value {name}"));
            assert_eq!(scan_result, case["scan"]["result"], "scan value {name}");
            let explain_result = std::panic::catch_unwind(|| explain(request))
                .unwrap_or_else(|_| panic!("explain panicked on value {name}"));
            assert_eq!(
                explain_result, case["explain"]["result"],
                "explain value {name}"
            );
        }
    }

    #[test]
    fn backend_qizheng_scan_reference_directionless_dms_coordinates() {
        let fixture = source();
        let cases = fixture["coordinateCases"].as_array().unwrap();
        assert_eq!(cases.len(), 5);
        for case in cases {
            let name = case["name"].as_str().unwrap();
            let request = &case["request"];
            assert_eq!(scan(request), case["scan"]["result"], "coordinate {name}");
            assert_eq!(
                explain(request),
                case["explain"]["result"],
                "explain coordinate {name}"
            );
        }
    }
}
