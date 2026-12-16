use serde_json::Value;
use std::sync::OnceLock;

fn fixture() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| serde_json::from_str(include_str!("../test-data/timelords-v314.json")).unwrap())
}

fn compare(path: &str, actual: &Value, expected: &Value) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(b)) => {
            let (a, b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
            assert!((a - b).abs() < 1e-5, "{path}: actual {a}, expected {b}");
        }
        (Value::String(a), Value::String(b)) => {
            let parse = |s: &str| chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S").ok();
            if let (Some(a), Some(b)) = (parse(a), parse(b)) {
                assert!((a - b).num_seconds().abs() <= 2, "{path}: actual {a}, expected {b}");
            } else {
                assert_eq!(a, b, "{path}");
            }
        }
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "{path} array length");
            for (index, (x, y)) in a.iter().zip(b).enumerate() {
                compare(&format!("{path}[{index}]"), x, y);
            }
        }
        (Value::Object(a), Value::Object(b)) => {
            for (key, expected) in b {
                compare(&format!("{path}.{key}"), a.get(key).unwrap_or_else(|| panic!("{path} missing {key}")), expected);
            }
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

fn case(name: &str) {
    let item = fixture()["cases"].as_array().unwrap().iter().find(|case| case["name"] == name).unwrap();
    let actual = crate::astro_direction_swiss_original::calculate("timelords", &item["params"]).unwrap();
    compare(name, &actual, &item["expected"]);
}

#[test]
fn moon_nine_matches_reference_in_both_hemispheres_and_variants() {
    for name in ["moonnine-north", "moonnine-south", "moon-nine-classic"] { case(name); }
}

#[test]
fn lunar_quarters_and_single_degree_match_reference() {
    for name in ["quarters-north", "quarters-south", "quarters-fortune", "quarters-spirit", "quarters-syzygy", "monomoiria-north", "monomoiria-south"] { case(name); }
}

#[test]
fn turn_and_orb_use_the_reference_birth_hour_and_sequences() {
    for name in ["turn-north", "turn-south", "turn-hour-chaldean", "turn-house", "turn-astronomical", "orb-north", "orb-south", "orb-cycle"] { case(name); }
}

#[test]
fn nine_parts_match_classic_ascension_and_polar_reference() {
    for name in ["nineparts-north", "nineparts-south", "nine-ascension", "nine-classic", "nine-polar"] { case(name); }
}

#[test]
fn developmental_and_diurnal_ages_match_reference() {
    for name in ["devages-north", "devages-south", "dev-house-classic", "diurnal-north", "diurnal-south", "diurnal-seven-classic", "diurnal-quadrant"] { case(name); }
}

#[test]
fn moving_and_logarithmic_events_match_reference() {
    for name in ["moving-north", "moving-south", "moving-syzygy", "lifetime-north", "lifetime-south"] { case(name); }
}

#[test]
fn solar_returns_and_lunar_arrivals_match_reference() {
    for name in ["annual-north", "annual-south", "annual-return-b", "moondays-north", "moondays-south", "moon-days-classic"] { case(name); }
}
