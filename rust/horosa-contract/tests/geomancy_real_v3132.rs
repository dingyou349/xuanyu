use horosa_contract::{calculate_legacy, validate};
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

fn compare(expected: &Value, actual: &Value, path: &str, id: &str) {
    match (expected, actual) {
        (Value::Number(a), Value::Number(b)) if a.is_f64() || b.is_f64() => {
            let (a, b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
            assert!((a - b).abs() < 1e-7, "{id} {path}: {a} != {b}");
        }
        (Value::Object(a), Value::Object(b)) => {
            assert_eq!(a.len(), b.len(), "{id} {path}: keys differ");
            for (key, value) in a {
                compare(value, b.get(key).unwrap_or_else(|| panic!("{id} {path}: missing {key}")), &format!("{path}/{key}"), id);
            }
        }
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "{id} {path}: lengths differ");
            for (i, (x, y)) in a.iter().zip(b).enumerate() { compare(x, y, &format!("{path}/{i}"), id); }
        }
        _ => assert_eq!(expected, actual, "{id} {path}"),
    }
}

#[test]
fn real_ascendant_and_body_houses_match_reference_at_actual_moment_and_place() {
    let original_bytes = include_bytes!("../test-data/geomancy-real-v3132.json");
    let fixture: Value = serde_json::from_slice(original_bytes).unwrap();
    // Independent current Python service responses, including untouched raw
    // envelopes and provenance. Preserve the old source fixture and compare
    // the same projected fields and tolerance against both sources.
    let source: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../test-data/backend-geomancy-real-current-source.json.gz"
    )[..])).expect("current reference recording");
    let old_hash = format!("{:x}", Sha256::digest(original_bytes));
    assert_eq!(old_hash, "5f0f1ec7af4976d77a52e653f2b0f073c8542a963e374940f9bb82e8f2418ab5");
    assert_eq!(source["metadata"]["historicalFixtureSha256"], old_hash);
    assert_eq!(source["metadata"]["sourceErrorCount"], 0);
    assert_eq!(source["metadata"]["referenceHead"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    let cases = fixture["cases"].as_array().unwrap();
    let current_cases = source["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 24);
    assert_eq!(current_cases.len(), cases.len());
    for (case, current) in cases.iter().zip(current_cases) {
        let id = case["id"].as_str().unwrap();
        assert_eq!(case["id"], current["id"], "source case identity");
        assert_eq!(case["params"], current["legacyParams"], "{id}: source params");
        assert_eq!(case["options"], current["legacyOptions"], "{id}: source options");
        assert_eq!(current["sourceError"], false, "{id}: source error");
        assert_eq!(current["sourceResponse"]["ResultCode"], 0, "{id}: source result");
        let source_reading = &current["sourceResponse"]["Result"]["reading"];
        let source_expected = json!({"settings":source_reading["settings"],"astroErection":source_reading["astroErection"],
            "ascendantSign":source_reading["ascendantSign"],
            "houses":source_reading["houses"].as_array().unwrap().iter().map(|h| json!({"house":h["house"],"sign":h["sign"],"signZh":h["signZh"]})).collect::<Vec<_>>(),
            "planetPlacement":source_reading["planetPlacement"],"planetPlacementReal":source_reading.get("planetPlacementReal").unwrap_or(&Value::Null),
            "realChart":source_reading.get("realChart").unwrap_or(&Value::Null),"planetPlacementByTwelves":source_reading.get("planetPlacementByTwelves").unwrap_or(&Value::Null),
            "planetaryChart":source_reading.get("planetaryChart").unwrap_or(&Value::Null),
            "figures16":source_reading["figures16"].as_array().unwrap().iter().map(|f| json!({"nameEn":f["nameEn"],"dots":f["dots"]})).collect::<Vec<_>>()});
        compare(&case["expected"], &source_expected, "current-source", id);
        let mut params = case["params"].as_object().unwrap().clone();
        params.insert("gender".into(), json!("male"));
        params.insert("hsys".into(), json!(0));
        params.insert("zodiacal".into(), json!(0));
        let mut options = case["options"].as_object().unwrap().clone();
        options.insert("question".into(), json!("audit"));
        params.insert("options".into(), Value::Object(options));
        let valid = validate(&json!({"kind":"geomancy", "name":"audit", "params":params}))
            .unwrap_or_else(|e| panic!("{id}: validation: {e:?}"));
        let result = calculate_legacy(&valid).unwrap_or_else(|e| panic!("{id}: calculation: {e:?}"));
        let r = &result["reading"];
        let actual = json!({"settings":r["settings"],"astroErection":r["astroErection"],"ascendantSign":r["ascendantSign"],
            "houses":r["houses"].as_array().unwrap().iter().map(|h| json!({"house":h["house"],"sign":h["sign"],"signZh":h["signZh"]})).collect::<Vec<_>>(),
            "planetPlacement":r["planetPlacement"],"planetPlacementReal":r.get("planetPlacementReal").unwrap_or(&Value::Null),
            "realChart":r.get("realChart").unwrap_or(&Value::Null),"planetPlacementByTwelves":r.get("planetPlacementByTwelves").unwrap_or(&Value::Null),
            "planetaryChart":r.get("planetaryChart").unwrap_or(&Value::Null),
            "figures16":r["figures16"].as_array().unwrap().iter().map(|f| json!({"nameEn":f["nameEn"],"dots":f["dots"]})).collect::<Vec<_>>()});
        compare(&case["expected"], &actual, "reading", id);
    }
}

#[test]
fn unavailable_time_or_place_is_explicitly_reported_as_figure_fallback() {
    let input = json!({"kind":"geomancy","name":"fallback","params":{
        "date":"1990-01-01","time":"12:00:00","zone":"+08:00",
        "latitude":30.0,"longitude":120.0,"gender":"male",
        "options":{"seed":42,"ascSource":"real_chart","houseProjection":"real_ephemeris","houseSystem":"quadrant"}
    }});
    let mut valid = validate(&input).unwrap();
    // Exercise the kernel's unavailable-input path without changing process-wide
    // ephemeris settings or interfering with other concurrent tests.
    valid.params["latitude"] = Value::Null;
    let result = calculate_legacy(&valid).unwrap();
    let reading = &result["reading"];
    assert_eq!(reading["settings"]["real_chart_requested"], true);
    assert_eq!(reading["settings"]["real_chart_available"], false);
    assert_eq!(reading["astroErection"]["asc_source"], "h1_figure");
    assert_eq!(reading["astroErection"]["real_chart_requested"], true);
    assert!(reading["astroErection"]["real_chart_unavailable"].as_str().unwrap().contains("回落"));
    assert!(reading["astroErection"]["degenerate_to_whole_sign"].as_bool().unwrap());
    assert!(reading["planetPlacement"].as_object().is_some_and(|p| !p.is_empty()));
    assert!(reading.get("planetPlacementReal").is_none());
    assert!(reading.get("realChart").is_none());
}
