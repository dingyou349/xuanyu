use xuanyu_contract::kinds::c_python_core::astrology::astrology_flat;
use serde_json::Value;

#[path = "support/guolao_current_source.rs"]
mod guolao_current_source;
#[path = "support/json_numeric_equal.rs"]
mod json_numeric_equal;

fn seconds(value: &Value) -> i32 {
    let parts = value.as_str().unwrap().split(':').map(|s| s.parse::<i32>().unwrap()).collect::<Vec<_>>();
    parts[0] * 3600 + parts[1] * 60 + parts[2]
}

#[test]
fn guolao_life_degree_matches_full_python_and_java_oracle() {
    let oracle: Value = serde_json::from_str(include_str!("../test-data/guolao-full-life-v3132.json")).unwrap();
    let cases = oracle["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 14);
    for case in cases {
        if case["controllerOnly"] == true { continue; }
        let id = case["id"].as_str().unwrap();
        let params = &case["params"];
        let result = astrology_flat(params).unwrap_or_else(|err| panic!("{id}: {err:?}"));
        let life = result["chart"]["objects"].as_array().unwrap().iter()
            .find(|x| x["id"] == "LifeMasterDeg74").expect("calculated life degree");
        let expected = &case["expected"];
        for key in ["lon", "ra", "signlon"] {
            let diff = (life[key].as_f64().unwrap() - expected[key].as_f64().unwrap()).abs();
            assert!(diff.min((360.0 - diff).abs()) < 0.0003, "{id}: {key} diff {diff}; local {}, source {}", life[key], expected[key]);
        }
        for key in ["sign", "house", "su"] {
            assert_eq!(life[key], expected[key], "{id}: {key}");
        }
        assert_eq!(life["su28"], expected["su28"], "{id}: su28");
        if params["doubingSu28"] == 4 {
            assert_eq!(life["su28Mode"], expected["su28Mode"], "{id}: mansion mode");
            assert_eq!(result["chart"]["fixedStarSu28"], case["controllerStars"], "{id}: controller mansion boundaries");
            assert_eq!(result["chart"]["su28Mode"], case["controllerMode"], "{id}: controller mode");
            assert_eq!(result["chart"]["su28ModeName"], case["controllerModeName"], "{id}: controller mode name");
            let diff = (result["chart"]["su28Ayanamsha"].as_f64().unwrap() - case["controllerAyanamsha"].as_f64().unwrap()).abs();
            assert!(diff < 1e-10, "{id}: controller ayanamsha diff {diff}");
        }
    }
}

#[test]
fn guolao_full_chart_uses_source_mansion_coordinates_and_sunrise() {
    let historical: Value = serde_json::from_str(include_str!("../test-data/guolao-chart-input-v3132.json")).unwrap();
    let oracle = guolao_current_source::adapted(&historical);
    let cases = oracle["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 36);
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let result = astrology_flat(&case["params"]).unwrap_or_else(|err| panic!("{id}: {err:?}"));
        let chart = &result["chart"];
        assert_eq!(chart["displayCoord"], case["displayCoord"], "{id}: coordinate mode");
        assert!((seconds(&chart["sunRiseTime"]) - seconds(&case["sunRiseTime"])).abs() <= 2, "{id}: sunrise");
        assert_eq!(result["params"]["guolaoSunRiseTime"], chart["sunRiseTime"], "{id}: echoed sunrise");
        let objects = chart["objects"].as_array().unwrap();
        let sun = objects.iter().find(|x| x["id"] == "Sun").unwrap();
        let life = objects.iter().find(|x| x["id"] == "LifeMasterDeg74").expect("calculated life degree");
        for key in ["lon", "ra"] {
            assert!((sun[key].as_f64().unwrap() - case["sun"][key].as_f64().unwrap()).abs() < 0.0003, "{id}: sun {key}");
            assert!(life[key].as_f64().unwrap().is_finite(), "{id}: life {key}");
        }
        let stars = chart["fixedStarSu28"].as_array().unwrap();
        let expected = case["stars"].as_array().unwrap();
        assert_eq!(stars.len(), expected.len(), "{id}: star count");
        for source in expected {
            let local = stars.iter().find(|x| x["name"] == source["name"]).unwrap_or_else(|| panic!("{id}: missing {}", source["name"]));
            let keys: &[&str] = if case["params"]["doubingSu28"] == 4 { &["ra"] } else { &["ra", "lon"] };
            for &key in keys {
                let diff = (local[key].as_f64().unwrap() - source[key].as_f64().unwrap()).abs();
                assert!(diff.min((360.0 - diff).abs()) < 0.0003, "{id}: {} {key} diff {diff}", source["name"]);
            }
        }
        if case["params"]["doubingSu28"] != 4 {
            for source in case["objects"].as_array().unwrap() {
                let id = source["id"].as_str().unwrap();
                let local = objects.iter().find(|x| x["id"] == id).unwrap_or_else(|| panic!("{id}: missing object"));
                assert_eq!(local["su28"], source["su28"], "{}: object {id}", case["id"]);
            }
        }
        let ring = chart["signsRaDoubingSu28"].as_array().unwrap();
        let expected_ring = case["doubingSigns"].as_array().unwrap();
        assert_eq!(ring.len(), expected_ring.len(), "{id}: dou-bing ring length");
        for (actual, expected) in ring.iter().zip(expected_ring) {
            assert_eq!(actual["id"], expected["id"], "{id}: dou-bing sign");
            assert!((actual["ra"].as_f64().unwrap() - expected["ra"].as_f64().unwrap()).abs() < 0.0003,
                "{id}: dou-bing {}", actual["id"]);
        }
    }
}

#[test]
fn guolao_sunrise_and_nongli_time_basis_change_the_actual_life_sign() {
    use serde_json::json;
    let base = json!({"date":"2024/06/21","time":"04:53:00","zone":"+08:00",
        "lat":"31n14","lon":"121e28","hsys":0,"ad":1,"doubingSu28":2,
        "guolaoLifeMode":"yumao","sunriseMode":"center","nongliTimeAlg":1,"timeAlg":0});
    let sign = |params: &Value| {
        let result = astrology_flat(params).unwrap();
        result["chart"]["objects"].as_array().unwrap().iter()
            .find(|x| x["id"] == "LifeMasterDeg74").unwrap()["sign"].as_str().unwrap().to_string()
    };
    let direct = sign(&base);
    let mut apparent = base.clone(); apparent["sunriseMode"] = json!("apparent");
    let mut solar = base.clone(); solar["nongliTimeAlg"] = json!(0); solar["timeAlg"] = json!(1);
    assert_eq!(direct, "Gemini");
    assert_eq!(sign(&apparent), "Cancer");
    assert_eq!(sign(&solar), "Cancer");
}

#[test]
fn su28_mode_coercion_matches_source() {
    use serde_json::json;
    let base = json!({"date":"2024/06/21","time":"04:50:00","zone":"+08:00",
        "lat":"31n14","lon":"121e28","hsys":0,"ad":1,"guolaoLifeMode":"asc"});
    let run = |mode: Value| {
        let mut p = base.clone(); p["doubingSu28"] = mode;
        astrology_flat(&p).unwrap()["chart"].clone()
    };
    let doubing = run(json!(1));
    assert_eq!(doubing["signsRaDoubingSu28"].as_array().unwrap().len(), 12);
    for mode in [json!(true), json!("true"), json!(1.0)] {
        let actual = run(mode);
        assert_eq!(actual["fixedStarSu28"], doubing["fixedStarSu28"]);
        assert_eq!(actual["signsRaDoubingSu28"], doubing["signsRaDoubingSu28"]);
    }
    let invalid = run(json!("doubing"));
    assert!(invalid["signsRaDoubingSu28"].as_array().unwrap().is_empty());

    let mut zheng = base.clone();
    zheng["doubingSu28"] = json!(4);
    zheng["guolaoLifeMode"] = json!("yumao");
    zheng["nongliTimeAlg"] = json!(0);
    let source = astrology_flat(&zheng).unwrap()["chart"].clone();
    for mode in [json!(4.0), json!("4")] {
        zheng["doubingSu28"] = mode;
        let actual = astrology_flat(&zheng).unwrap()["chart"].clone();
        let life = |chart: &Value| chart["objects"].as_array().unwrap().iter()
            .find(|obj| obj["id"] == "LifeMasterDeg74").unwrap().clone();
        assert_eq!(life(&actual), life(&source));
        assert_eq!(actual["su28Mode"], source["su28Mode"]);
    }
}

#[test]
fn all_mansion_modes_preserve_fast_source_star_batches() {
    use flate2::read::GzDecoder;
    use sha2::{Digest, Sha256};
    let bytes = include_bytes!("../test-data/backend-guolao-chart-fast-source.json.gz");
    assert_eq!(format!("{:x}", Sha256::digest(bytes)),
        "1610a4555135cce9aed6db46a6950b3fb552d1b505573321f30037c540be40a8");
    let source: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap();
    let previous: Value = serde_json::from_reader(GzDecoder::new(
        &include_bytes!("../test-data/backend-guolao-chart-current-source.json.gz")[..])).unwrap();
    let old_bytes = include_bytes!("../test-data/guolao-chart-input-v3132.json");
    let old: Value = serde_json::from_slice(old_bytes).unwrap();
    assert_eq!(source["ephemerisFastpath"], "1");
    assert_eq!(source["oldFixtureSha256"], format!("{:x}", Sha256::digest(old_bytes)));
    assert_eq!(source["importedReferenceModuleHashes"], previous["importedReferenceModuleHashes"]);
    assert_eq!(source["ephemerisFilesSha256"], previous["ephemerisFilesSha256"]);
    assert_eq!(source["swissephModuleSha256"], previous["swissephModuleSha256"]);
    let cases = source["cases"].as_array().unwrap();
    let originals = old["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 36);
    assert_eq!(originals.len(), cases.len());
    let mut modes = [0; 9];
    for (case, original) in cases.iter().zip(originals) {
        let id = case["id"].as_str().unwrap();
        assert_eq!(case["id"], original["id"]);
        assert_eq!(case["params"], original["params"], "{id}: preserve source request");
        assert_eq!(case["ok"], true, "{id}: successful source observation");
        let mode = case["params"]["doubingSu28"].as_u64().unwrap() as usize;
        modes[mode] += 1;
        let actual = xuanyu_ephe::with_reference_ephemeris_request(
            xuanyu_ephe::ReferenceEphemerisPolicy::Fast,
            || kinperchart::PerChart::new(&case["sourceParams"])?.chart_obj(),
        ).unwrap_or_else(|error| panic!("{id}: {error}"));
        for key in ["fixedStarSu28", "su28Virtual", "beidou", "beiji"] {
            json_numeric_equal::assert_same(&actual[key], &case["sourceChart"][key],
                &format!("{id}/{key}"));
        }
    }
    assert_eq!(modes, [4; 9], "retain every recorded mansion mode and sunrise variant");
}
