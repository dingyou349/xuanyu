use xuanyu_western::{astro_engine::compute_western_chart, perchart_timing};
use serde_json::{json, Value};

fn seconds(value: &str) -> i32 {
    let parts: Vec<i32> = value.split(':').map(|part| part.parse().unwrap()).collect();
    parts[0] * 3600 + parts[1] * 60 + parts[2]
}

#[test]
fn sunrise_sunset_and_hour_ruler_match_v3132_perchart() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/sunrise-v3132.json")).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let params = &case["params"];
        let chart = compute_western_chart(params).unwrap_or_else(|error| panic!("{id}: {error}"));
        for (key, actual) in [
            ("sunRiseTime", perchart_timing::sun_rise_time(params, &chart).unwrap()),
            ("sunSetTime", perchart_timing::sun_set_time(params, &chart).unwrap()),
        ] {
            let expected = case["expected"][key].as_str().unwrap();
            let diff = (seconds(&actual) - seconds(expected)).abs();
            assert!(diff <= 2, "{id} {key}: {actual} vs {expected}");
        }
        assert_eq!(perchart_timing::timer_star(params, &chart).unwrap(),
            case["expected"]["timerStar"].as_str().unwrap(), "{id} timerStar");
    }
}

#[test]
fn missing_or_unknown_mode_uses_center() {
    let params = json!({"date":"2024/06/21","time":"12:00:00","zone":"+08:00",
        "lat":"31n14","lon":"121e28","hsys":0});
    let chart = compute_western_chart(&params).unwrap();
    let default_rise = perchart_timing::sun_rise_time(&params, &chart).unwrap();
    let default_set = perchart_timing::sun_set_time(&params, &chart).unwrap();
    for mode in ["center", "invalid"] {
        let mut alternate = params.clone();
        alternate["sunriseMode"] = json!(mode);
        assert_eq!(perchart_timing::sun_rise_time(&alternate, &chart).unwrap(), default_rise);
        assert_eq!(perchart_timing::sun_set_time(&alternate, &chart).unwrap(), default_set);
    }
    let mut apparent = params.clone();
    apparent["sunriseMode"] = json!("apparent");
    assert!(seconds(&perchart_timing::sun_rise_time(&apparent, &chart).unwrap()) < seconds(&default_rise));
    assert!(seconds(&perchart_timing::sun_set_time(&apparent, &chart).unwrap()) > seconds(&default_set));
}
