use serde_json::Value;

pub fn fixture() -> Value {
    serde_json::from_str(include_str!("../fixtures/historical-changes-v3132.json")).unwrap()
}

fn clock_seconds(value: &Value) -> i32 {
    let text = value.as_str().expect("clock string");
    let parts: Vec<i32> = text.split(':').map(|part| part.parse().expect("clock part")).collect();
    assert_eq!(parts.len(), 3, "invalid clock {text}");
    parts[0] * 3600 + parts[1] * 60 + parts[2]
}

fn check_clock(actual: &Value, source: &Value, case_id: &str, field: &str) {
    let delta = (clock_seconds(actual) - clock_seconds(source)).abs();
    assert!(delta.min((86400 - delta).abs()) <= 2,
        "{case_id} {field}: native={actual}, v3.13.2={source}");
}

pub fn replace_eros(expected_lots: &mut Value, source: &Value) {
    let lots = expected_lots.as_array_mut().expect("historical lots");
    let old = lots.iter_mut().find(|lot| lot["id"] == "Pars Eros").expect("historical Pars Eros");
    assert_eq!(source["id"], "Pars Eros");
    *old = source.clone();
}

/// Check the newer clocks against upstream, then retain the old exact comparison
/// for every other field. The two-second allowance covers clock rounding only.
pub fn overlay_chart(expected: &mut Value, actual: &Value, source: &Value, case_id: &str) {
    for field in ["sunRiseTime", "sunSetTime"] {
        check_clock(&actual["chart"][field], &source[field], case_id, field);
        expected["chart"][field] = actual["chart"][field].clone();
    }
    replace_eros(&mut expected["lots"], &source["eros"]);
}
