use serde_json::{json, Value};

// The v3132 recordings predate the reference's format_timezone_label change.
// Keep their other original assertions, but update their two recorded offsets
// to the current reference format; backend_cetian_classic tests fresh pans.
fn current_reference_timezone(text: &str) -> String {
    text.replace("UTC+8.0", "UTC+08:00")
        .replace("UTC-5.0", "UTC-05:00")
}

#[test]
fn complete_cetian_body_matches_real_reference_row_by_row() {
    let live: Value = serde_json::from_str(include_str!(
        "../../horosa-cnyibu/test-data/ai-cetian-reference-v3132.json"
    ))
    .unwrap();
    let variants: Value = serde_json::from_str(include_str!(
        "../../horosa-cnyibu/test-data/ai-cetian-source-variants-v3132.json"
    ))
    .unwrap();
    for (index, case) in live["cases"]
        .as_array()
        .unwrap()
        .iter()
        .chain(variants["cases"].as_array().unwrap())
        .enumerate()
    {
        let expected = &case["expected"];
        let got = horosa_contract::cetian_mount::compute(&case["params"])
            .unwrap_or_else(|e| panic!("case {index}: {e}"));
        for (key, want) in expected["cetian"].as_object().unwrap() {
            let have = &got["cetian"][key];
            if ["julian_day", "timezone", "latitude", "longitude"].contains(&key.as_str()) {
                assert!(
                    (have.as_f64().unwrap() - want.as_f64().unwrap()).abs() < 1e-7,
                    "case {index} chart {key}"
                );
            } else {
                assert_eq!(have, want, "case {index} chart {key}");
            }
        }
        if let Some(expected_yiyu) = expected.get("yiyu") {
            for (key, want) in expected_yiyu.as_object().unwrap() {
                assert_eq!(&got["yiyu"][key], want, "case {index} yiyu {key}");
            }
        }
        let actual_sections = got["sections"].as_array().expect("sections");
        let expected_sections = expected["sections"].as_array().expect("reference sections");
        assert_eq!(
            actual_sections.len(),
            expected_sections.len(),
            "case {index} section count"
        );
        for (i, (actual, expected)) in actual_sections.iter().zip(expected_sections).enumerate() {
            assert_eq!(
                actual["title"], expected["title"],
                "case {index} section {i}"
            );
            let a = actual["rows"].as_array().unwrap();
            let e = expected["rows"].as_array().unwrap();
            assert_eq!(
                a.len(),
                e.len(),
                "case {index} section {i} {} row count",
                expected["title"]
            );
            for (j, (a, e)) in a.iter().zip(e).enumerate() {
                let mut expected_row = e.clone();
                if expected["title"] == "起盘" && e["label"] == "时区" {
                    expected_row["value"] = json!(current_reference_timezone(e["value"].as_str().unwrap()));
                }
                assert_eq!(
                    a, &expected_row,
                    "case {index} section {i} {} row {j}",
                    expected["title"]
                );
            }
        }
        assert_eq!(
            got["snapshot"].as_str().unwrap(), current_reference_timezone(expected["snapshot"].as_str().unwrap()),
            "case {index} full body"
        );
    }
}

#[test]
fn unavailable_calendar_or_missing_birth_information_cannot_make_a_body() {
    for params in [
        json!({"gender":"male"}),
        json!({"date":"4000-01-01","time":"00:00:00","zone":"+08:00","latitude":30,"longitude":120,"gender":"male","liunianYear":2026}),
        json!({"date":"2000-02-20","time":"12:00:00","zone":"+08:00","gender":"male"}),
        json!({"date":"2000-02-20","time":"12:00:00","zone":"+08:00","latitude":0,"longitude":120,"gender":"male","liunianYear":2026}),
        json!({"date":"2000-02-20","time":"12:00:00","zone":"+08:00","latitude":30,"longitude":0,"gender":"male","liunianYear":2026}),
    ] {
        assert!(
            horosa_contract::cetian_mount::compute(&params).is_err(),
            "{params}"
        );
    }
}

#[test]
fn inactive_options_from_other_method_do_not_change_body() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../horosa-cnyibu/test-data/ai-cetian-reference-v3132.json"
    ))
    .unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    let mut book = cases[0]["params"].clone();
    book["lunarMode"] = json!("classic");
    book["starOrder"] = json!("forward");
    let book_result = horosa_contract::cetian_mount::compute(&book).unwrap();
    assert_eq!(book_result["snapshot"].as_str().unwrap(), current_reference_timezone(cases[0]["expected"]["snapshot"].as_str().unwrap()));
    assert_eq!(book_result["cetian"]["lunar_mode"], "sxtwl");
    assert_eq!(book_result["cetian"]["star_order"], "reverse");

    let mut original = cases[2]["params"].clone();
    original["brightnessSchool"] = json!("quanji");
    original["shenGongMode"] = json!("literal");
    original["daxianMode"] = json!("legacy");
    let original_result = horosa_contract::cetian_mount::compute(&original).unwrap();
    assert_eq!(original_result["snapshot"].as_str().unwrap(), current_reference_timezone(cases[2]["expected"]["snapshot"].as_str().unwrap()));
    assert_eq!(original_result["cetian"]["brightness_school"], "yiyu");
    assert_eq!(original_result["cetian"]["shen_gong_mode"], "yizheng");
    assert_eq!(original_result["cetian"]["daxian_mode"], "yiyu");
}
