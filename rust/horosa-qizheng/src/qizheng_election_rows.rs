//! Original qizheng_election_scan.scan source minute-inward alignment and
//! pick offset (source lines 491-520). Pure Julian-Day computations; caller
//! supplies genuine scanner intervals, no alternate astronomy or stored fixture.
use serde_json::{json, Value};
fn minute_label(jd: f64, offset_minutes: i32) -> Result<String, String> {
    if !jd.is_finite() {
        return Err("original reversed Julian day not finite".into());
    }
    // Reference date_time_from_jd uses the civil calendar: Julian before
    // 1582-10-15, historical BCE year numbering, and midnight carry.
    let local = horosa_ephe::civil_calendar::local_datetime(jd, offset_minutes as f64 / 60.);
    let date = local["date"].as_str().ok_or("civil date missing")?;
    let time = local["time"].as_str().ok_or("civil time missing")?;
    Ok(format!("{date} {}", &time[..5]))
}
pub fn minute_rows(
    intervals: &[(f64, f64)],
    end_jd: f64,
    offset_minutes: i32,
) -> Result<Vec<Value>, String> {
    minute_rows_with_offsets(intervals, end_jd, offset_minutes, offset_minutes)
}

/// The reference uses `zone_days` for the minute grid and `zone_value` for
/// display. An explicitly empty zone defaults those two helpers differently.
pub(crate) fn minute_rows_with_offsets(
    intervals: &[(f64, f64)],
    end_jd: f64,
    grid_offset_minutes: i32,
    display_offset_minutes: i32,
) -> Result<Vec<Value>, String> {
    if !end_jd.is_finite()
        || grid_offset_minutes.abs() >= 24 * 60
        || display_offset_minutes.abs() >= 24 * 60
        || intervals
            .iter()
            .any(|&(s, e)| !s.is_finite() || !e.is_finite() || e < s)
    {
        return Err("source scan rows require finite valid JD and UTC offset".into());
    }
    let off = grid_offset_minutes as f64 / 1440.;
    let clip = (((end_jd + off) * 1440. + 1e-6).floor() / 1440.) - off;
    let mut result = Vec::new();
    for &(s, e) in intervals {
        // Identical original source 1e-6 day tolerance and wall-clock ceiling,
        // clipped to requested end boundary, under-minute windows dropped.
        let s2 = (((s + off) * 1440. - 1e-6).ceil() / 1440.) - off;
        let e2 = (((e + off) * 1440. - 1e-6).ceil() / 1440. - off).min(clip);
        if e2 - s2 < 0.5 / 1440. {
            continue;
        }
        let eps = (90.0_f64 / 86400.0).min((e - s2).max(0.0) / 4.0);
        result.push(json!({"start":minute_label(s2,display_offset_minutes)?,
            "end":minute_label(e2,display_offset_minutes)?,
            "pick":minute_label(s2+eps,display_offset_minutes)?}));
    }
    Ok(result)
}
pub fn compute(req: &Value) -> Result<Value, String> {
    let e = req["endJd"].as_f64().ok_or("endJd number missing")?;
    let offset = req["offsetMinutes"]
        .as_i64()
        .ok_or("offsetMinutes integer missing")?;
    if offset <= -1440 || offset >= 1440 {
        return Err("invalid original offsetMinutes".into());
    }
    let intervals = req["intervals"]
        .as_array()
        .ok_or("interval pairs missing")?;
    if intervals.len() > 1000 {
        return Err("source original interval upper bound exceeded".into());
    }
    let mut pairs = Vec::new();
    for pair in intervals {
        let values = pair
            .as_array()
            .filter(|v| v.len() == 2)
            .ok_or("interval must be pair")?;
        pairs.push((
            values[0].as_f64().ok_or("start JD number missing")?,
            values[1].as_f64().ok_or("end JD number missing")?,
        ))
    }
    Ok(json!(minute_rows(&pairs, e, offset as i32)?))
}
#[cfg(test)]
mod tests {
    use super::*;
    fn offset(zone: &str) -> i32 {
        let sign = if zone.starts_with('-') { -1 } else { 1 };
        let parts: Vec<_> = zone[1..].split(':').collect();
        sign * (parts[0].parse::<i32>().unwrap() * 60 + parts[1].parse::<i32>().unwrap())
    }
    #[test]
    fn original_unmodified_scan_minute_rows_510_cases() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/qizheng-election-minute-rows-original-oracle.json"
        ))
        .unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 510);
        let mut saw_empty = 0;
        for (i, case) in cases.iter().enumerate() {
            let zone = case["zone"].as_str().unwrap();
            let s = case["s"].as_f64().unwrap();
            let e = case["e"].as_f64().unwrap();
            let end = case["endJd"].as_f64().unwrap();
            let actual = minute_rows(&[(s, e)], end, offset(zone))
                .unwrap_or_else(|err| panic!("case {i} {err}"));
            if actual.is_empty() {
                saw_empty += 1
            }
            assert_eq!(
                json!(actual),
                case["expected"],
                "original Python scan rows case {i} {zone}"
            );
        }
        assert!(saw_empty > 100);
    }
    #[test]
    fn minute_rows_public_rpc_and_validation() {
        let req = json!({"intervals":[[2461325.5001,2461325.5101]],
        "endJd":2461326.,"offsetMinutes":480});
        let value = compute(&req).unwrap();
        assert_eq!(value.as_array().unwrap().len(), 1);
        assert!(
            compute(&json!({"intervals":[["bad",2]],"endJd":2461326.,"offsetMinutes":480}))
                .is_err()
        );
    }
}
