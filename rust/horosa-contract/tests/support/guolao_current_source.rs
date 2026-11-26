//! Narrowly adapt the historical Guolao expectations to current Python source.
//!
//! The original fixture and request set remain authoritative for coverage.
//! Only the enumerated, independently recorded coordinate consequences are
//! replaced, after checking file hashes, request identity and old/new values.
//! This is PerChart evidence, not a Java-controller recording.
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashSet;

const OLD: &[u8] = include_bytes!("../../test-data/guolao-chart-input-v3132.json");
const CURRENT: &[u8] = include_bytes!("../../test-data/backend-guolao-chart-current-source.json.gz");
const OLD_SHA: &str = "87991b84e481ed5c7e322f6dee1f8df756dd401b104ec07abc014c87d4b61fa9";
const CURRENT_SHA: &str = "768f9723b9fa00f4a31552aae3383637642c360f591d96664a3357ab663f9f3c";

// Both sunrise variants exercise each row. Mode 4's object assertions remain
// excluded by the existing test; its rows are still checked for source drift.
const OBJECT_CHANGES: &[(&str, i64, &str, &str, &str)] = &[
    ("2024/06/21", 0, "Asc", "毕", "参"),
    ("2024/06/21", 0, "IC", "翼", "张"),
    ("2024/06/21", 1, "Asc", "毕", "觜"),
    ("2024/06/21", 1, "IC", "张", "星"),
    ("2024/06/21", 4, "Purple Clouds", "张", "柳"),
    ("2024/06/21", 4, "Pars Fortuna", "尾", "斗"),
    ("2024/06/21", 5, "Asc", "毕", "参"),
    ("2024/06/21", 5, "IC", "翼", "张"),
    ("2024/06/21", 8, "IC", "角", "轸"),
    ("2000/01/01", 0, "MC", "觜", "毕"),
    ("2000/01/01", 0, "Asc", "翼", "张"),
    ("2000/01/01", 0, "Desc", "室", "危"),
    ("2000/01/01", 1, "Asc", "张", "星"),
    ("2000/01/01", 1, "Desc", "室", "危"),
    ("2000/01/01", 4, "Purple Clouds", "角", "轸"),
    ("2000/01/01", 5, "MC", "觜", "毕"),
    ("2000/01/01", 5, "Asc", "翼", "张"),
    ("2000/01/01", 5, "Desc", "室", "危"),
    ("2000/01/01", 7, "Asc", "角", "轸"),
    ("2000/01/01", 7, "Desc", "娄", "奎"),
    ("2000/01/01", 8, "Asc", "角", "轸"),
    ("2000/01/01", 8, "Desc", "娄", "奎"),
];

fn sha(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn unique_ids<'a>(values: &'a [Value], key: &str, case: &str) -> HashSet<&'a str> {
    let ids: Vec<&str> = values.iter().map(|value|
        value[key].as_str().unwrap_or_else(|| panic!("{case}: missing {key}"))).collect();
    let unique: HashSet<_> = ids.iter().copied().collect();
    assert_eq!(unique.len(), ids.len(), "{case}: duplicate {key}");
    unique
}

/// Preserve the historical input and output shape, changing only fields
/// proven different in a matching current-source observation.
pub fn adapted(old: &Value) -> Value {
    assert_eq!(sha(OLD), OLD_SHA, "historical Guolao fixture changed");
    assert_eq!(sha(CURRENT), CURRENT_SHA, "current Guolao source recording changed");
    let decoded_old: Value = serde_json::from_slice(OLD).expect("historical Guolao fixture");
    assert_eq!(old, &decoded_old, "caller must use the original fixture");
    let source: Value = serde_json::from_reader(GzDecoder::new(CURRENT))
        .expect("current Guolao source recording");
    assert_eq!(source["oldFixtureSha256"], OLD_SHA);
    assert_eq!(source["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    assert_eq!(source["git"]["trackedChangesUnderReference"], "");
    assert_eq!(source["swissephVersion"], "2.10.03");
    assert_eq!(source["importedReferenceModuleHashes"]["flatlib-ctrad2/flatlib/ephem/swe.py"],
        "fd00311f1ba5ce282422d441ec87baedddc33ba4abfe5e4c4e30e62bf201c1b5");
    assert_eq!(source["importedReferenceModuleHashes"]["astropy/astrostudy/perchart_parts/su28.py"],
        "7268b056202eac615ebf8f1837a04db64f39bfe58bcd25cf65df47b98183a8e3");

    let observed = source["cases"].as_array().expect("current source cases");
    let mut result = old.clone();
    let cases = result["cases"].as_array_mut().expect("historical cases");
    assert_eq!(cases.len(), 36);
    assert_eq!(observed.len(), cases.len());
    assert_eq!(unique_ids(cases, "id", "historical cases"), unique_ids(observed, "id", "current cases"));
    let mut object_counts = vec![0_usize; OBJECT_CHANGES.len()];
    let mut sun_count = 0;

    for (case, observation) in cases.iter_mut().zip(observed) {
        let name = case["id"].as_str().expect("case id").to_owned();
        assert_eq!(observation["id"], name, "{name}: case order");
        assert_eq!(observation["ok"], true, "{name}: source must succeed");
        assert_eq!(case["params"], observation["params"], "{name}: original request");
        let mut source_params = case["params"].clone();
        source_params["tradition"] = json!(false);
        source_params["predictive"] = json!(false);
        assert_eq!(source_params, observation["sourceParams"], "{name}: source defaults");
        let date = case["params"]["date"].as_str().expect("date").to_owned();
        let mode = case["params"]["doubingSu28"].as_i64().expect("mode");
        let fields = &observation["legacyFields"];
        let chart = &observation["sourceChart"];

        // Prove the compact projections are taken from the full source chart.
        assert_eq!(fields["displayCoord"], chart["displayCoord"], "{name}: source display");
        assert_eq!(fields["sunRiseTime"], chart["sunRiseTime"], "{name}: source sunrise");
        assert_eq!(fields["doubingSigns"], chart["signsRaDoubingSu28"], "{name}: source ring");
        let stars = chart["fixedStarSu28"].as_array().expect("source stars");
        let star_projection: Vec<Value> = stars.iter().map(|star| json!({
            "name": star["name"], "ra": star["ra"], "lon": star["lon"]
        })).collect();
        assert_eq!(fields["stars"], json!(star_projection), "{name}: source stars");
        let chart_objects = chart["objects"].as_array().expect("source objects");
        let object_projection: Vec<Value> = chart_objects.iter().map(|object| json!({
            "id": object["id"], "su28": object.get("su28").unwrap_or(&Value::Null)
        })).collect();
        assert_eq!(fields["objects"], json!(object_projection), "{name}: source objects");
        let sun = chart_objects.iter().find(|object| object["id"] == "Sun").expect("source Sun");
        assert_eq!(fields["sun"], json!({"lon": sun["lon"], "ra": sun["ra"]}), "{name}: source Sun");

        for key in ["displayCoord", "sunRiseTime", "stars", "doubingSigns"] {
            assert_eq!(case[key], fields[key], "{name}: unexpected source change in {key}");
        }
        assert_eq!(case["sun"]["lon"], fields["sun"]["lon"], "{name}: source Sun longitude");
        if case["sun"]["ra"] != fields["sun"]["ra"] {
            let (old_ra, current_ra) = match (date.as_str(), mode) {
                ("2024/06/21", 4) => (90.00036554463007, 89.9992790062786),
                ("2000/01/01", 4) => (281.30571904342634, 281.3013932793782),
                _ => panic!("{name}: unexpected source Sun RA change"),
            };
            assert_eq!(case["sun"]["ra"].as_f64(), Some(old_ra), "{name}: old Sun RA");
            assert_eq!(fields["sun"]["ra"].as_f64(), Some(current_ra), "{name}: source Sun RA");
            case["sun"]["ra"] = fields["sun"]["ra"].clone();
            sun_count += 1;
        }

        let current_objects = fields["objects"].as_array().expect("source objects");
        let objects = case["objects"].as_array_mut().expect("historical objects");
        assert_eq!(unique_ids(objects, "id", &name), unique_ids(current_objects, "id", &name),
            "{name}: object identities");
        for object in objects {
            let id = object["id"].as_str().expect("object id").to_owned();
            let current = current_objects.iter().find(|value| value["id"] == id).expect("matched object");
            if object["su28"] == current["su28"] { continue; }
            let index = OBJECT_CHANGES.iter().position(|row| row.0 == date && row.1 == mode && row.2 == id)
                .unwrap_or_else(|| panic!("{name}: unexpected source object change {id}"));
            assert_eq!(object["su28"], OBJECT_CHANGES[index].3, "{name}: old {id} su28");
            assert_eq!(current["su28"], OBJECT_CHANGES[index].4, "{name}: source {id} su28");
            object["su28"] = current["su28"].clone();
            object_counts[index] += 1;
        }
    }
    assert_eq!(sun_count, 4, "retain both sunrise modes for both sidereal births");
    assert!(object_counts.iter().all(|count| *count == 2), "each source change must cover both sunrise modes: {object_counts:?}");
    result
}
