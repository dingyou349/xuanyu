//! Results from the installed 3.13 PerChart and PerPredict engines.
use super::*;

fn difference(actual: &Value, expected: &Value, path: &str) -> Option<String> {
    match (actual, expected) {
        (Value::Number(a), Value::Number(b)) => {
            let (a, b) = (a.as_f64()?, b.as_f64()?);
            ((a - b).abs() > 1e-8).then(|| format!("{path}: {a} != {b}"))
        }
        (Value::Array(a), Value::Array(b)) => {
            if a.len() != b.len() {
                return Some(format!("{path}: length {} != {}", a.len(), b.len()));
            }
            a.iter().zip(b).enumerate().find_map(|(i, (a, b))| difference(a, b, &format!("{path}[{i}]")))
        }
        (Value::Object(a), Value::Object(b)) => b.iter().find_map(|(key, value)| {
            a.get(key).map_or_else(|| Some(format!("{path}.{key}: missing")),
                |actual| difference(actual, value, &format!("{path}.{key}")))
        }),
        _ => (actual != expected).then(|| format!("{path}: {actual} != {expected}")),
    }
}

#[test]
fn distributions_v314_southern_reading_matches_reference() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/distributions-v314.json")).unwrap();
    let mut differences=Vec::new();
    for case in fixture["cases"].as_array().unwrap() {
        let name=case["name"].as_str().unwrap();
        let actual=compute(&case["params"]).unwrap_or_else(|e|panic!("{name}: {e}"));
        if let Some(diff)=difference(&actual,&case["expected"],name){differences.push(diff);}
    }
    assert!(differences.is_empty(),"{} cases differ: {}",differences.len(),differences.join("; "));
}

#[test]
fn distributions_v313_match_installed_reference_options() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/distributions-v313-oracle.json")).unwrap();
    let profiles = fixture["profiles"].as_array().unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 157);
    for case in cases {
        let profile = profiles.iter().find(|p| p["name"] == case["profile"]).unwrap();
        let mut params = profile["params"].clone();
        for (key, value) in case["settings"].as_object().unwrap() { params[key] = value.clone(); }
        let result = compute(&params).unwrap();
        if let Some(diff) = difference(&result, &case["expected"], "distribution") {
            panic!("profile={} settings={} {diff}", case["profile"], case["settings"]);
        }
    }
}

#[test]
fn special_releasers_are_derived_even_if_chart_exposes_different_virtual_points() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/distributions-v313-oracle.json")).unwrap();
    for profile in ["hangzhou", "sydney-sidereal"] {
        let source=fixture["profiles"].as_array().unwrap().iter().find(|p|p["name"]==profile).unwrap();
        for releaser in ["Vertex", "Spirit", "Syzygy"] {
            let mut params=source["params"].clone();
            params["distReleaser"]=json!(releaser);
            let expected=compute(&params).unwrap();
            params["objects"].as_array_mut().unwrap().iter_mut()
                .find(|p|p["id"]==releaser).unwrap()["lon"]=json!(1.2345);
            let actual=compute(&params).unwrap();
            assert_eq!(actual["distSettings"]["releaserLon"], expected["distSettings"]["releaserLon"],
                "{profile} {releaser} must use the independent source calculation");
        }
    }
}
