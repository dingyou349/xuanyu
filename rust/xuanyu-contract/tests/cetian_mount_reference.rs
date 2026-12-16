use serde_json::{json, Value};

fn cetian_reference() -> Value {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../xuanyu-cnyibu/test-data/ai-cetian-reference-v3161.json"
    )).unwrap();
    assert_eq!(fixture["meta"]["gitHead"], "3ce47211ae9a433cc4a621d9c0496c980a8a4750");
    assert_eq!(fixture["cases"].as_array().unwrap().len(), 9);
    fixture
}

#[test]
fn complete_cetian_body_matches_real_reference_row_by_row() {
    let live = cetian_reference();
    for (index, case) in live["cases"].as_array().unwrap().iter().enumerate() {
        let expected = &case["expected"];
        let got = xuanyu_contract::cetian_mount::compute(&case["params"])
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
                assert_eq!(
                    a, e,
                    "case {index} section {i} {} row {j}",
                    expected["title"]
                );
            }
        }
        assert_eq!(
            got["snapshot"].as_str().unwrap(), expected["snapshot"].as_str().unwrap(),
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
            xuanyu_contract::cetian_mount::compute(&params).is_err(),
            "{params}"
        );
    }
}

#[test]
fn inactive_options_from_other_method_do_not_change_body() {
    let fixture = cetian_reference();
    let cases = fixture["cases"].as_array().unwrap();
    let mut book = cases[0]["params"].clone();
    book["lunarMode"] = json!("classic");
    book["starOrder"] = json!("forward");
    let book_result = xuanyu_contract::cetian_mount::compute(&book).unwrap();
    assert_eq!(book_result["snapshot"].as_str().unwrap(), cases[0]["expected"]["snapshot"].as_str().unwrap());
    assert_eq!(book_result["cetian"]["lunar_mode"], "sxtwl");
    assert_eq!(book_result["cetian"]["star_order"], "reverse");

    let mut original = cases[2]["params"].clone();
    original["brightnessSchool"] = json!("quanji");
    original["shenGongMode"] = json!("literal");
    original["daxianMode"] = json!("legacy");
    let original_result = xuanyu_contract::cetian_mount::compute(&original).unwrap();
    assert_eq!(original_result["snapshot"].as_str().unwrap(), cases[2]["expected"]["snapshot"].as_str().unwrap());
    assert_eq!(original_result["cetian"]["brightness_school"], "yiyu");
    assert_eq!(original_result["cetian"]["shen_gong_mode"], "yizheng");
    assert_eq!(original_result["cetian"]["daxian_mode"], "yiyu");
}
