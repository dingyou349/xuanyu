//! Planetary hours (astroextra.py `compute_planetary_hours`), moved out of the
//! Tauri shell so `kinperchart` no longer links the desktop crate.
//!
//! Behavior is a line-for-line port: sunrise/sunset via Swiss `rise_trans`,
//! unequal/equal24 hour modes, and the original fallback when a rise cannot be
//! found (returns `Ok(None)` rather than inventing times).
use horosa_ephe as ephemeris;
use horosa_ephe::chart_parameters;
use serde_json::{json, Value};
use std::os::raw::{c_double, c_int};

extern "C" {
    fn swe_day_of_week(jd: c_double) -> c_int;
}

fn py_float(value: &Value) -> Option<f64> {
    match value {
        Value::Number(number) => number.as_f64(),
        Value::String(text) => text.trim().parse::<f64>().ok(),
        Value::Bool(flag) => Some(if *flag { 1.0 } else { 0.0 }),
        _ => None,
    }
}

fn safe_float(value: Option<&Value>, default: f64) -> f64 {
    value
        .and_then(py_float)
        .filter(|v| v.is_finite())
        .unwrap_or(default)
}

fn field_float(map: &Value, key: &str, default: f64) -> f64 {
    safe_float(map.get(key), default)
}

fn zone_value(zone: &str) -> f64 {
    let text = if zone.trim().is_empty() { "+00:00" } else { zone };
    let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
    let body = text.trim_start_matches(['+', '-']);
    let mut parts = body.split(':');
    let hours: f64 = parts.next().and_then(|p| p.parse().ok()).unwrap_or(0.0);
    let minutes: f64 = parts.next().and_then(|p| p.parse().ok()).unwrap_or(0.0);
    sign * (hours + minutes / 60.0)
}

fn zone_str_of(params: &Value) -> String {
    params
        .get("zone")
        .and_then(Value::as_str)
        .map(str::to_string)
        .unwrap_or_else(|| "+00:00".into())
}

fn geo_to_degree(value: Option<&Value>, positive: char, negative: char) -> f64 {
    match value {
        Some(Value::Number(number)) => number.as_f64().unwrap_or(0.0),
        other => {
            let text = match other.and_then(Value::as_str) {
                Some(text) => text.trim().to_lowercase(),
                None => "0".to_string(),
            };
            let neg = text.contains(negative);
            let cleaned = text
                .replace(positive, " ")
                .replace(negative, " ")
                .replace(':', " ");
            let parts: Vec<&str> = cleaned.split_whitespace().collect();
            let deg = parts.first().and_then(|p| p.parse::<f64>().ok()).unwrap_or(0.0);
            let minute = parts.get(1).and_then(|p| p.parse::<f64>().ok()).unwrap_or(0.0);
            let second = parts.get(2).and_then(|p| p.parse::<f64>().ok()).unwrap_or(0.0);
            let sign = if neg { -1.0 } else { 1.0 };
            sign * (deg.abs() + minute / 60.0 + second / 3600.0)
        }
    }
}

fn date_time_from_jd(jd: f64, zone: &str) -> Value {
    ephemeris::civil_calendar::local_datetime(jd, zone_value(zone))
}

pub fn compute_planetary_hours(params: &Value) -> Result<Option<Value>, String> {
    compute_planetary_hours_inner(params, None)
}

/// Reuse a caller's Swiss lock and configuration instead of acquiring it twice.
pub(crate) fn compute_planetary_hours_with_session(
    session: &ephemeris::EphemerisSession,
    params: &Value,
) -> Result<Option<Value>, String> {
    compute_planetary_hours_inner(params, Some(session))
}

fn compute_planetary_hours_inner(
    params: &Value,
    existing_session: Option<&ephemeris::EphemerisSession>,
) -> Result<Option<Value>, String> {
    let geo = [
        geo_to_degree(params.get("lon"), 'e', 'w'),
        geo_to_degree(params.get("lat"), 'n', 's'),
        field_float(params, "altitude", 0.0),
    ];
    let zone = zone_str_of(params);
    let Some(date) = params.get("date").and_then(Value::as_str) else {
        return Ok(None);
    };
    let time = params.get("time").and_then(Value::as_str).unwrap_or("12:00:00");
    let mut time_params = params.clone();
    time_params["date"] = json!(date);
    time_params["time"] = json!(time);
    let Ok(birth) = chart_parameters::chart_time(&time_params) else {
        return Ok(None);
    };
    let birth = birth.jd;
    // Preserve the source's invalid-date fallback before initializing resources.
    let owned_session = if existing_session.is_none() {
        Some(ephemeris::EphemerisSession::new(None)?)
    } else {
        None
    };
    let session = existing_session.or(owned_session.as_ref()).expect("Swiss session");
    let nxt = |jd: f64, flag: i32| session.rise_set_transit(jd, 0, flag, geo);
    let anchor = (birth - 0.5).floor() + 0.5 - 1.0;
    let (sr0, ss0, sr1, ss1, sr2) = match (|| -> Result<(f64, f64, f64, f64, f64), String> {
        let sr0 = nxt(anchor, 1)?;
        let ss0 = nxt(sr0, 2)?;
        let sr1 = nxt(ss0, 1)?;
        let ss1 = nxt(sr1, 2)?;
        let sr2 = nxt(ss1, 1)?;
        Ok((sr0, ss0, sr1, ss1, sr2))
    })() {
        Ok(values) => values,
        Err(_) => return Ok(None),
    };
    let (mut sr, mut ss, srn) = if sr1 <= birth && birth < sr2 {
        (sr1, ss1, sr2)
    } else {
        (sr0, ss0, sr1)
    };
    let day_ruler_by_dow = ["Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Sun"];
    let chaldean_desc = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
    let zone_hours = zone_value(&zone);
    let dow = unsafe { swe_day_of_week(sr + zone_hours / 24.0) }.rem_euclid(7) as usize;
    let mut day_ruler = day_ruler_by_dow[dow];
    let start_idx = chaldean_desc.iter().position(|r| *r == day_ruler).unwrap();
    let hour_mode = params
        .get("planetaryHourMethod")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .unwrap_or("sunrise");
    let mut hours = Vec::new();
    if hour_mode == "equal24" {
        let local_midnight = (birth + zone_hours / 24.0 - 0.5).floor() + 0.5 - zone_hours / 24.0;
        let dow0 = unsafe { swe_day_of_week(local_midnight + 0.5 + zone_hours / 24.0) }
            .rem_euclid(7) as usize;
        let ruler0 = day_ruler_by_dow[dow0];
        let idx0 = chaldean_desc.iter().position(|r| *r == ruler0).unwrap();
        day_ruler = ruler0;
        let (sr_d, ss_d) = match (nxt(local_midnight, 1), |sr_d: f64| nxt(sr_d, 2)) {
            (Ok(sr_d), fetch) => match fetch(sr_d) {
                Ok(ss_d) => (sr_d, ss_d),
                Err(_) => (sr, ss),
            },
            _ => (sr, ss),
        };
        sr = sr_d;
        ss = ss_d;
        for i in 0..24usize {
            let t0 = local_midnight + i as f64 / 24.0;
            let t1 = local_midnight + (i + 1) as f64 / 24.0;
            hours.push(json!({
                "index": i + 1,
                "ruler": chaldean_desc[(idx0 + i) % 7],
                "diurnal": sr <= t0 && t0 < ss,
                "start": date_time_from_jd(t0, &zone)["time"],
                "end": date_time_from_jd(t1, &zone)["time"],
                "current": t0 <= birth && birth < t1,
            }));
        }
    } else if hour_mode == "unequal" {
        let day_h = (ss - sr) / 12.0;
        let night_h = (srn - ss) / 12.0;
        for i in 0..24usize {
            let (t0, t1, diurnal) = if i < 12 {
                (sr + day_h * i as f64, sr + day_h * (i + 1) as f64, true)
            } else {
                let j = i - 12;
                (ss + night_h * j as f64, ss + night_h * (j + 1) as f64, false)
            };
            hours.push(json!({
                "index": i + 1,
                "ruler": chaldean_desc[(start_idx + i) % 7],
                "diurnal": diurnal,
                "start": date_time_from_jd(t0, &zone)["time"],
                "end": date_time_from_jd(t1, &zone)["time"],
                "current": t0 <= birth && birth < t1,
            }));
        }
    } else {
        for i in 0..24usize {
            let t0 = sr + i as f64 / 24.0;
            let mut t1 = sr + (i + 1) as f64 / 24.0;
            if i == 23 && srn > t1 {
                t1 = srn;
            }
            hours.push(json!({
                "index": i + 1,
                "ruler": chaldean_desc[(start_idx + i) % 7],
                "diurnal": t0 < ss,
                "start": date_time_from_jd(t0, &zone)["time"],
                "end": date_time_from_jd(t1, &zone)["time"],
                "current": t0 <= birth && birth < t1,
            }));
        }
    }
    Ok(Some(json!({
        "dayRuler": day_ruler,
        "hourMode": hour_mode,
        "sunrise": date_time_from_jd(sr, &zone)["time"],
        "sunset": date_time_from_jd(ss, &zone)["time"],
        "nextSunrise": date_time_from_jd(srn, &zone)["time"],
        "hours": hours,
    })))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn planetary_hours_wait_for_an_active_reference_request() {
        use std::sync::mpsc;
        use std::time::Duration;

        let (started_tx, started_rx) = mpsc::channel();
        let (finished_tx, finished_rx) = mpsc::channel();
        let mut worker = None;
        let early_result = ephemeris::with_reference_ephemeris_request(
            ephemeris::ReferenceEphemerisPolicy::Fast,
            || {
                // The request retains the Swiss lock between its sessions.
                // No FFI runs on this thread while the worker is observed.
                drop(ephemeris::EphemerisSession::new(None)?);
                worker = Some(std::thread::spawn(move || {
                    started_tx.send(()).expect("announce planetary-hours call");
                    let result = compute_planetary_hours(&json!({
                        "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                        "lat": 30.0, "lon": 120.0
                    }));
                    finished_tx.send(result).expect("return planetary hours");
                }));
                started_rx.recv_timeout(Duration::from_secs(5))
                    .expect("worker starts");
                Ok(finished_rx.recv_timeout(Duration::from_millis(250)).ok())
            },
        ).expect("reference request");
        let ran_inside_request = early_result.is_some();
        let result = early_result.or_else(|| finished_rx.recv_timeout(Duration::from_secs(5)).ok())
            .expect("planetary hours finish after the reference lock is released");
        worker.expect("worker created").join().expect("planetary-hours worker");
        assert!(result.expect("planetary hours").is_some());
        assert!(!ran_inside_request, "planetary hours called Swiss while another request held its lock");
    }

    #[test]
    fn invalid_dates_keep_the_fallback_without_acquiring_another_session() {
        ephemeris::with_reference_ephemeris_request(ephemeris::ReferenceEphemerisPolicy::Fast, || {
            let _session = ephemeris::EphemerisSession::new(None)?;
            assert_eq!(compute_planetary_hours(&json!({}))?, None);
            assert_eq!(compute_planetary_hours(&json!({"date": "invalid"}))?, None);
            Ok(())
        }).expect("invalid dates do not reenter the Swiss session");
    }

    #[test]
    fn sunrise_mode_returns_24_ordered_hours_and_one_current() {
        let value = compute_planetary_hours(&json!({
            "date": "1990-01-01",
            "time": "12:00:00",
            "zone": "+08:00",
            "lat": 30.0,
            "lon": 120.0
        }))
        .expect("planetary hours")
        .expect("sunrise data");
        let hours = value["hours"].as_array().expect("hours");
        assert_eq!(hours.len(), 24);
        assert_eq!(hours.iter().filter(|h| h["current"] == true).count(), 1);
        assert!(hours[0]["start"].as_str().unwrap() < hours[1]["start"].as_str().unwrap());
        assert_eq!(value["hourMode"], "sunrise");
    }
}
