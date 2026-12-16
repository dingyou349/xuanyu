use xuanyu_bazi::bazi_calendar;

use serde_json::{json, Value};

// This isolated integration test imports the modules by path; explicitly
// retain the native archive that build.rs normally links to the library.
#[link(name = "swisseph", kind = "static")]
extern "C" {}

fn current_expected(case:&Value)->Value {
    use sha2::{Digest,Sha256};
    use std::sync::OnceLock;
    static SOURCE:OnceLock<(Value,Value)>=OnceLock::new();
    let (current,basis)=SOURCE.get_or_init(|| {
        let old=include_bytes!("../test-data/bazi-calendar-oracle.json");
        assert_eq!(Sha256::digest(old).iter().map(|b|format!("{b:02x}")).collect::<String>(),"bea39e715777f68cd19a17dd7eac84b8df6f6bb6c557112cb088d9ef4b2260e7");
        let a=include_bytes!("../test-data/native-base-current-source-oracle.json.gz");
        let b=include_bytes!("../test-data/bazi-basis-jdn-source.json.gz");
        assert_eq!(Sha256::digest(a).iter().map(|b|format!("{b:02x}")).collect::<String>(),"0cec5ec2dab4ffa1d5e0b3051b309e72021f11de90c1a1ac22ee006eae0b5561");
        assert_eq!(Sha256::digest(b).iter().map(|b|format!("{b:02x}")).collect::<String>(),"6a18888974101796c50d916dc5273fb849ea7e7c1f0c9279ced3bca0e5cde72b");
        let a:Value=serde_json::from_reader(flate2::read::GzDecoder::new(&a[..])).unwrap();
        let b:Value=serde_json::from_reader(flate2::read::GzDecoder::new(&b[..])).unwrap();
        assert_eq!(a["bazi"].as_array().unwrap().len(),83);assert_eq!(b["cases"].as_array().unwrap().len(),83);(a,b)
    });
    let id=&case["id"];
    let a=current["bazi"].as_array().unwrap().iter().find(|c|&c["id"]==id).unwrap();
    let b=basis["cases"].as_array().unwrap().iter().find(|c|&c["id"]==id).unwrap();
    assert_eq!(a["request"],case["params"]);assert_eq!(b["params"],case["params"]);
    assert_eq!(b["basis"]["decoded"]["ResultCode"],0);
    let mut expected=case["expected"].clone();
    expected["basisTime"]=b["basis"]["decoded"]["Result"]["date"].clone();
    if a["resultCode"]==0 {assert_eq!(a["httpStatus"],200);for field in ["clockTime","solarTime"] {expected[field]=a["bazi"]["nongli"][field].clone();}}
    else {assert_eq!(a["httpStatus"],500);assert!(["late-zi-1-0","gps-coordinate-fallback","adjust-jieqi-north"].contains(&id.as_str().unwrap()));}
    expected
}

#[test]
fn bazi_calendar_matches_reference_pillars_offsets_terms_and_luck() {
    let oracle: Value =
        serde_json::from_str(include_str!("../test-data/bazi-calendar-oracle.json")).unwrap();
    for case in oracle["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let expected = current_expected(case);
        let actual = bazi_calendar::compute_calendar(&case["params"])
            .unwrap_or_else(|e| panic!("{id}: {e}"));
        for name in ["year", "month", "day", "hour"] {
            assert_eq!(
                actual[name]["ganzi"], expected["pillars"][name],
                "{id} {name}"
            );
        }
        for field in [
            "timeOffset",
            "realSolarOffset",
            "meanSolarOffset",
            "clockTime",
            "basisTime",
            "solarTime",
        ] {
            assert_eq!(actual[field], expected[field], "{id} {field}");
        }
        for (path, field) in [
            ("/jd", "jd"),
            ("/basisJd", "basisJd"),
            ("/prevJie/jd", "prevJieJd"),
            ("/nextJie/jd", "nextJieJd"),
            ("/lichun/jd", "lichunJd"),
        ] {
            let got = actual.pointer(path).unwrap().as_f64().unwrap();
            let want = expected[field].as_f64().unwrap();
            assert!((got - want).abs() < 1e-7, "{id} {field}: {got} != {want}");
        }
        let luck = &actual["luck"];
        for field in ["forward", "jieSeconds", "startAge"] {
            assert_eq!(luck[field], expected[field], "{id} {field}");
        }
        for field in ["directAge", "directTimeJd"] {
            assert!(
                (luck[field].as_f64().unwrap() - expected[field].as_f64().unwrap()).abs() < 1e-7,
                "{id} {field}"
            );
        }
        assert_eq!(luck["direction"].as_array().unwrap().len(), 9, "{id}");
        for (got, want) in luck["direction"]
            .as_array()
            .unwrap()
            .iter()
            .zip(expected["direction"].as_array().unwrap())
        {
            for field in ["ganzi", "age", "startYear"] {
                assert_eq!(got[field], want[field], "{id} direction {field}");
            }
        }
    }
}

#[test]
fn bazi_calendar_rejects_invalid_inputs_instead_of_fabricating_births() {
    for (override_params, error_field) in [
        (json!({"date":"2026-02-30"}), "date"),
        (json!({"date":"0000-01-01"}), "date"),
        (json!({"date":"1582-10-10"}), "date"),
        (json!({"time":"24:00:00"}), "time"),
        (json!({"zone":"junk"}), "zone"),
        (json!({"lon":"181e00"}), "lon"),
        (json!({"timeAlg":9}), "timeAlg"),
    ] {
        let mut params = complete_birth();
        params
            .as_object_mut()
            .unwrap()
            .extend(override_params.as_object().unwrap().clone());
        let error = bazi_calendar::compute_calendar(&params).unwrap_err();
        assert!(error.contains(error_field), "{params}: {error}");
    }
}

fn complete_birth() -> Value {
    json!({"date":"1990-05-18", "time":"23:30:00", "zone":"+08:00", "lon":"118e27", "lat":"31n38", "timeAlg":1})
}

#[test]
fn bazi_calendar_requires_reference_spacetime_fields_for_every_time_basis() {
    for alg in 0..=3 {
        for name in ["date", "time", "zone", "lon", "lat"] {
            let mut params = complete_birth();
            params["timeAlg"] = json!(alg);
            params.as_object_mut().unwrap().remove(name);
            let error = bazi_calendar::compute_calendar(&params).unwrap_err();
            assert!(error.contains(name), "missing {name}: {error}");
        }
    }
}

#[test]
fn bazi_calendar_legacy_era_zero_uses_bce_like_the_reference_controller() {
    let oracle: Value =
        serde_json::from_str(include_str!("../test-data/bazi-calendar-oracle.json")).unwrap();
    let case = oracle["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["id"] == "bce-caesar")
        .unwrap();
    let mut params = case["params"].clone();
    params["ad"] = json!(0);
    let actual = bazi_calendar::compute_calendar(&params).unwrap();
    for field in ["year", "month", "day", "hour"] {
        assert_eq!(
            actual[field]["ganzi"], case["expected"]["pillars"][field],
            "legacy ad=0 {field}"
        );
    }
    assert_eq!(actual["jd"], case["expected"]["jd"]);
}
