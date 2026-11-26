use horosa_contract::kinds::c_python_core::astrology::astrology_flat;
use serde_json::{json, Value};

fn seconds(value: &Value) -> i32 {
    let parts = value.as_str().unwrap().split(':')
        .map(|s| s.parse::<i32>().unwrap()).collect::<Vec<_>>();
    assert_eq!(parts.len(), 3);
    parts[0] * 3600 + parts[1] * 60 + parts[2]
}

#[test]
fn full_astrology_request_carries_sunrise_mode_to_chart_and_echo() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../../horosa-western/test-data/sunrise-v3132.json"
    )).unwrap();
    let mut output = Vec::new();
    for mode in ["center", "apparent"] {
        let id = format!("shanghai-summer-{mode}");
        let case = oracle["cases"].as_array().unwrap().iter()
            .find(|c| c["id"] == id).unwrap();
        let mut params = case["params"].clone();
        params["guolaoLifeMode"] = json!("asc");
        let actual = astrology_flat(&params).unwrap();
        assert_eq!(actual["params"]["sunriseMode"], mode);
        for key in ["sunRiseTime", "sunSetTime"] {
            let a = &actual["chart"][key];
            let b = &case["expected"][key];
            assert!((seconds(a) - seconds(b)).abs() <= 2, "{id} {key}: {a} vs {b}");
        }
        output.push(actual);
    }
    assert!(seconds(&output[1]["chart"]["sunRiseTime"]) < seconds(&output[0]["chart"]["sunRiseTime"]));
    assert!(seconds(&output[1]["chart"]["sunSetTime"]) > seconds(&output[0]["chart"]["sunSetTime"]));
}
