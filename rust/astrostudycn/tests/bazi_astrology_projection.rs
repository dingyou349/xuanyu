use astrostudycn::bazi;
use serde_json::{json, Value};

#[test]
fn astrology_projection_matches_serialized_legacy_without_small_direction() {
    let cases = [
        (
            "male-forward",
            json!({
                "date": "1990/05/18", "time": "16:30:25", "zone": "+08:00",
                "lat": "39.9", "lon": "116.4", "gender": true,
                "timeAlg": 0, "nongliTimeAlg": 1, "adjustJieqi": false
            }),
        ),
        (
            "female-backward",
            json!({
                "date": "1990/05/18", "time": "16:30:25", "zone": "+08:00",
                "lat": "39.9", "lon": "116.4", "gender": false,
                "timeAlg": 1, "nongliTimeAlg": 0, "adjustJieqi": true
            }),
        ),
        (
            "late-zi-next-day",
            json!({
                "date": "1984/02/02", "time": "23:15:00", "zone": "+08:00",
                "lat": "39.9", "lon": "116.4", "gender": true, "timeAlg": 1,
                "after23NewDay": true, "lateZiHourUseNextDay": true
            }),
        ),
        (
            "late-zi-same-day",
            json!({
                "date": "1984/02/02", "time": "23:15:00", "zone": "+08:00",
                "lat": "39.9", "lon": "116.4", "gender": false, "timeAlg": 1,
                "after23NewDay": false, "lateZiHourUseNextDay": false
            }),
        ),
        (
            "late-zi-next-hour-only",
            json!({
                "date": "1984/02/02", "time": "23:15:00", "zone": "+08:00",
                "lat": "39.9", "lon": "116.4", "gender": true, "timeAlg": 1,
                "after23NewDay": false, "lateZiHourUseNextDay": true
            }),
        ),
        (
            "bce",
            json!({
                "date": "-300/07/05", "time": "10:00:00", "zone": "+08:00",
                "lat": "39.9", "lon": "116.4", "gender": false, "timeAlg": 2
            }),
        ),
        (
            "leap-day-negative-zone",
            json!({
                "date": "2000/02/29", "time": "00:00:01", "zone": "-12:00",
                "lat": "-17.7", "lon": "-149.4", "gender": true, "timeAlg": 3
            }),
        ),
        (
            "year-boundary-positive-zone",
            json!({
                "date": "2024/12/31", "time": "23:59:59", "zone": "+14:00",
                "lat": "1.9", "lon": "-157.4", "gender": false, "timeAlg": 1,
                "after23NewDay": true, "lateZiHourUseNextDay": true
            }),
        ),
        (
            "nested-phase-and-god-options",
            json!({
                "date": "1990/05/18", "time": "16:30:25", "zone": "+08:00",
                "lat": "39.9", "lon": "116.4", "gender": true, "timeAlg": 1,
                "options": {"phaseType": 2, "godKeyPos": "日"}
            }),
        ),
        (
            "top-level-options-override-nested-invalid-values",
            json!({
                "date": "1990/05/18", "time": "16:30:25", "zone": "+08:00",
                "lat": "39.9", "lon": "116.4", "gender": false, "timeAlg": 1,
                "phaseType": 1, "godKeyPos": "年",
                "options": {"phaseType": "invalid", "godKeyPos": true}
            }),
        ),
    ];

    for (name, args) in cases {
        let mut full = bazi::legacy(&args).unwrap_or_else(|error| panic!("{name}: {error}"));
        let bazi = full["bazi"].as_object_mut().expect("legacy bazi object");
        let small = bazi
            .shift_remove("smallDirection")
            .expect("legacy smallDirection");
        assert_eq!(small.as_array().map(Vec::len), Some(91), "{name}");

        let projection =
            bazi::astrology_projection(&args).unwrap_or_else(|error| panic!("{name}: {error}"));
        assert!(
            projection.pointer("/bazi/smallDirection").is_none(),
            "{name}"
        );
        assert_eq!(
            serde_json::to_string(&projection).unwrap(),
            serde_json::to_string(&full).unwrap(),
            "serialized projection differs from full legacy for {name}"
        );
    }
}

#[test]
fn projection_and_legacy_return_the_same_validation_errors() {
    let base = json!({
        "date": "1984/02/02", "time": "12:00:00", "zone": "+08:00",
        "lat": "39.9", "lon": "116.4", "gender": true, "timeAlg": 1
    });
    let cases: [(&str, Value, &str); 8] = [
        (
            "invalid-time-algorithm",
            json!({"timeAlg": 4}),
            "Invalid timeAlg: expected 0, 1, 2, or 3",
        ),
        (
            "invalid-zone",
            json!({"zone": "+25:00"}),
            "Invalid zone: expected UTC offset within 24 hours",
        ),
        (
            "invalid-date",
            json!({"date": "2001/02/29"}),
            "Invalid date: day does not exist in the selected historical calendar",
        ),
        (
            "invalid-top-level-phase",
            json!({"phaseType": "invalid", "options": {"phaseType": 1}}),
            "Invalid phaseType: expected an integer",
        ),
        (
            "invalid-nested-phase",
            json!({"options": {"phaseType": "invalid"}}),
            "Invalid phaseType: expected an integer",
        ),
        (
            "invalid-top-level-god-key",
            json!({"godKeyPos": true, "options": {"godKeyPos": "年"}}),
            "Invalid godKeyPos: expected pillar label",
        ),
        (
            "invalid-nested-god-key",
            json!({"options": {"godKeyPos": true}}),
            "Invalid godKeyPos: expected pillar label",
        ),
        (
            "nested-natal-only-god-key",
            json!({"options": {"godKeyPos": "1"}}),
            "Invalid godKeyPos 1",
        ),
    ];

    for (name, changes, expected_error) in cases {
        let mut args = base.clone();
        args.as_object_mut()
            .unwrap()
            .extend(changes.as_object().unwrap().clone());
        let full_error = bazi::legacy(&args).expect_err(name);
        let projection_error = bazi::astrology_projection(&args).expect_err(name);
        assert_eq!(full_error, expected_error, "{name}");
        assert_eq!(projection_error, full_error, "{name}");
    }
}

#[test]
fn astrology_projection_accepts_reference_mixed_late_zi() {
    // Reference /chart accepts the independent day/hour switches; /bazi/direct
    // rejects this combination in its separate luck-direction validation.
    let args = json!({
        "date": "1988/05/20", "time": "23:30:00", "zone": "+08:00",
        "lat": "31n12", "lon": "121e30", "gender": false, "timeAlg": 0,
        "after23NewDay": true, "lateZiHourUseNextDay": false
    });
    assert_eq!(bazi::legacy(&args).unwrap_err(), "timegan.error");
    let projection = bazi::astrology_projection(&args).unwrap();
    assert_eq!(projection.pointer("/bazi/fourColumns/day/ganzi"), Some(&json!("丙子")));
    assert_eq!(projection.pointer("/bazi/fourColumns/time/ganzi"), Some(&json!("丙子")));
}

#[test]
fn selected_male_and_female_cases_cover_both_luck_directions() {
    let mut args = json!({
        "date": "1990/05/18", "time": "16:30:25", "zone": "+08:00",
        "lat": "39.9", "lon": "116.4", "gender": true, "timeAlg": 0
    });
    let male = xuanyu_bazi::metaphysics::compute_java_bazi(&args).unwrap();
    args["gender"] = json!(false);
    let female = xuanyu_bazi::metaphysics::compute_java_bazi(&args).unwrap();
    assert_eq!(male.pointer("/calendar/luck/forward"), Some(&json!(true)));
    assert_eq!(
        female.pointer("/calendar/luck/forward"),
        Some(&json!(false))
    );
}
