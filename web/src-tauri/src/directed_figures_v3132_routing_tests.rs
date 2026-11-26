//! Exercise the Tauri command dispatcher using synthetic 3.13.2 oracle inputs.
use super::astro_predictive_native;
use serde_json::Value;

#[test]
fn directed_figures_are_available_through_tauri_command() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../rust/horosa-western/test-data/directed-figures-v3132.json"
    )).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    for name in ["michon_default", "neroman_default", "bezza_default", "jay_default"] {
        let case = cases.iter().find(|case| case["name"] == name).unwrap();
        let method = case["method"].as_str().unwrap();
        let params = case["params"].clone();
        let expected = horosa_western::astro_direction_swiss_original::calculate(method, &params).unwrap();
        let actual = astro_predictive_native(method.to_owned(), params).unwrap();
        assert_eq!(actual, expected, "{name}: command must return the engine result");
    }
}

#[test]
fn v314_tables_are_available_through_tauri_command() {
    let details: Value = serde_json::from_str(include_str!("../../../rust/horosa-western/test-data/chart-details-v314.json")).unwrap();
    let timelords: Value = serde_json::from_str(include_str!("../../../rust/horosa-western/test-data/timelords-v314.json")).unwrap();
    for (method, params) in [("chartdetails", details["cases"][0]["params"].clone()),
                             ("timelords", timelords["cases"][0]["params"].clone())] {
        let expected = horosa_western::astro_direction_swiss_original::calculate(method, &params).unwrap();
        let actual = astro_predictive_native(method.to_owned(), params).unwrap();
        assert_eq!(actual, expected, "{method}");
    }
}

#[test]
fn unsafe_directed_parameters_return_an_error_through_tauri() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../rust/horosa-western/test-data/directed-figures-v3132.json"
    )).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    for (name, method, key, value) in [
        ("neroman_default", "neroman", "nerK", serde_json::json!(1e308)),
        ("jay_default", "jayprofection", "jayFrom", serde_json::json!(2147483647)),
    ] {
        let mut params = cases.iter().find(|case| case["name"] == name).unwrap()["params"].clone();
        params[key] = value;
        assert!(astro_predictive_native(method.to_owned(), params).is_err(), "{name}");
    }
}
