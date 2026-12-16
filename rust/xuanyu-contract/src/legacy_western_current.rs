//! Test-only, source-backed changes to existing return and civil regressions.
//! The original fixtures, assertions, array order, clocks and tolerances remain
//! in force; only recorded field deltas with matching old values are applied.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::sync::OnceLock;

const OVERLAY_SHA: &str = "91bed1c27adb84c69c47ab87b31507751656b5c59555fa6fddcb377668723b9c";
const RETURN_SHA: &str = "df33458a360bfdcf2c1036d90f9ff9c32c6d612f31a590c1be94da672e882209";
const CIVIL_SHA: &str = "ebf1daa81e39a7cf6d294bf43871abec29ab69c93ebc8bd2e7030e505afbe800";
const DECIMAL_OLD_SHA: &str = "c8017884488ed80d634af492e4c61522d56ed92a9028fef94b4ad93f89d57ec0";
const CIVIL_OLD_SHA: &str = "208551295f5e0e5c566a6aa63609430298b483cee29a66f5efaa9389f48ddd82";
const CIVIL_V313_SHA: &str = "214bbf6347bc286b9987d4be7284bf8d35318ff5945cc455bc973b4de9c8c743";
const OLD_RETURN_MODULE_SHA: &str = "de2ad9026f0e0e5bea9c8c649318fd5bbf5b18bf85ff5089338d1523988a4d2b";
const SOURCE_HEAD: &str = "1f86099610876ae7a4ba6d8c36840a483d57c916";

fn digest(bytes: &[u8], expected: &str, label: &str) {
    assert_eq!(Sha256::digest(bytes).iter().map(|b|format!("{b:02x}")).collect::<String>(), expected, "{label} changed");
}

fn decode(bytes: &[u8]) -> Value {
    serde_json::from_reader(flate2::read::GzDecoder::new(bytes)).expect("decode source recording")
}

fn overlay() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-legacy-western-current-source-overlays.json.gz");
        digest(bytes, OVERLAY_SHA, "legacy source overlay");
        digest(include_bytes!("../tests/fixtures/ai-return-decimal-reference-v3132.json.gz"), DECIMAL_OLD_SHA, "decimal old fixture");
        digest(include_bytes!("../tests/fixtures/release-v312-western-civil.json"), CIVIL_OLD_SHA, "civil old fixture");
        digest(include_bytes!("../tests/fixtures/historical-changes-v3132.json"), CIVIL_V313_SHA, "civil old overlay");
        let data = decode(bytes);
        assert_eq!(data["metadata"]["head"], SOURCE_HEAD);
        assert_eq!(data["metadata"]["returnTestModuleSha256"], OLD_RETURN_MODULE_SHA);
        assert_eq!(data["metadata"]["extractorSha256"], "a9b898fdf293488244603e5c351ac9202f79472d02654619c7f9ae8dd407181c");
        let hashes = &data["metadata"]["inputSha256"];
        assert_eq!(hashes["rust/xuanyu-contract/test-data/backend-return-adapter-current-source.json.gz"], RETURN_SHA);
        assert_eq!(hashes["rust/xuanyu-contract/test-data/western-civil-current-source.json.gz"], CIVIL_SHA);
        assert_eq!(hashes["rust/xuanyu-contract/tests/fixtures/ai-return-decimal-reference-v3132.json.gz"], DECIMAL_OLD_SHA);
        assert_eq!(hashes["rust/xuanyu-contract/tests/fixtures/release-v312-western-civil.json"], CIVIL_OLD_SHA);
        assert_eq!(hashes["rust/xuanyu-contract/tests/fixtures/historical-changes-v3132.json"], CIVIL_V313_SHA);
        for (group, count) in [("decimal", 6), ("civil", 10)] {
            let cases = data[group].as_array().expect("source overlay cases");
            assert_eq!(cases.len(), count, "{group} count");
            let ids: BTreeSet<_> = cases.iter().map(|case| case["id"].as_str().expect("case ID")).collect();
            assert_eq!(ids.len(), count, "{group} duplicate IDs");
        }
        data
    })
}

fn case<'a>(data: &'a Value, group: &str, id: &str) -> &'a Value {
    let matches: Vec<_> = data[group].as_array().expect("source cases").iter()
        .filter(|case| case["id"] == id).collect();
    assert_eq!(matches.len(), 1, "missing or duplicate source case {group}/{id}");
    matches[0]
}

// The original fixtures and extracted patch JSON may spell the same float as
// `1e-8` or `1e-08`. Match the existing exact comparator's f64 semantics while
// still checking every old key, element, value and order before replacement.
fn same_old(left: &Value, right: &Value, label: &str) {
    match (left, right) {
        (Value::Number(a), Value::Number(b)) => assert_eq!(a.as_f64(), b.as_f64(), "old number {label}"),
        (Value::Object(a), Value::Object(b)) => {
            assert_eq!(a.len(), b.len(), "old object keys {label}");
            for (key, value) in a {
                let other = b.get(key).unwrap_or_else(|| panic!("missing old key {label}/{key}"));
                same_old(value, other, &format!("{label}/{key}"));
            }
        }
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "old array length {label}");
            for (index, (value, other)) in a.iter().zip(b).enumerate() {
                same_old(value, other, &format!("{label}/{index}"));
            }
        }
        _ => assert_eq!(left, right, "old value {label}"),
    }
}

fn apply(target: &mut Value, patches: &Value, label: &str) {
    let mut paths = BTreeSet::new();
    for patch in patches.as_array().expect("source patch list") {
        let path = patch["path"].as_str().expect("source patch path");
        assert!(paths.insert(path), "duplicate source patch {label}{path}");
        if let Some(object_path) = patch.get("objectPath").and_then(Value::as_str) {
            let object = target.pointer(object_path).expect("source object still exists");
            assert_eq!(object.get("id"), Some(&patch["objectId"]), "object identity {label}{object_path}");
        }
        match patch["op"].as_str() {
            Some("replace") => {
                let value = target.pointer_mut(path).unwrap_or_else(|| panic!("missing original value {label}{path}"));
                same_old(value, &patch["before"], &format!("{label}{path}"));
                *value = patch["after"].clone();
            }
            Some("add") | Some("remove") => {
                let (parent, encoded) = path.rsplit_once('/').expect("patch parent");
                let key = encoded.replace("~1", "/").replace("~0", "~");
                let object = target.pointer_mut(parent).and_then(Value::as_object_mut)
                    .unwrap_or_else(|| panic!("missing original object {label}{parent}"));
                if patch["op"] == "add" {
                    assert!(!object.contains_key(&key), "original field exists {label}{path}");
                    object.insert(key, patch["after"].clone());
                } else {
                    let value = object.remove(&key).unwrap_or_else(|| panic!("missing original field {label}{path}"));
                    same_old(&value, &patch["before"], &format!("{label}{path}"));
                }
            }
            _ => panic!("invalid source patch operation {label}{path}"),
        }
    }
}

pub fn apply_decimal(old: &Value, expected: &mut Value) {
    let id = old["name"].as_str().expect("decimal case name");
    let source = case(overlay(), "decimal", id);
    assert_eq!(old["nativeParams"], source["nativeRequest"], "native request {id}");
    assert_eq!(old["referenceParams"], source["historicalJavaRequest"], "old Java request {id}");
    apply(expected, &source["patches"], id);
}

pub fn apply_civil(old: &Value, expected: &mut Value) {
    let id = old["id"].as_str().expect("civil case ID");
    let source = case(overlay(), "civil", id);
    assert_eq!(old["kind"], source["kind"], "case kind {id}");
    assert_eq!(old["request"], source["nativeRequest"], "native request {id}");
    assert_eq!(old["referenceParams"], source["historicalJavaRequest"], "old Java request {id}");
    apply(expected, &source["patches"], id);
}

fn returns() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-return-adapter-current-source.json.gz");
        digest(bytes, RETURN_SHA, "return source recording");
        let data = decode(bytes);
        assert_eq!(data["metadata"]["git"]["head"], SOURCE_HEAD);
        assert_eq!(data["metadata"]["returnTestModuleSha256"], OLD_RETURN_MODULE_SHA);
        assert_eq!(data["metadata"]["recorderSha256"], "bbe709f96427d4ea4d88dad2e04ee8924a2d01c4bb4d3d88bff076c75e3bc5a8");
        assert_eq!(data["metadata"]["swissephVersion"], "2.10.03");
        assert_eq!(data["metadata"]["caseCount"], 20);
        assert_eq!(data["metadata"]["errorCount"], 0);
        let cases = data["cases"].as_array().expect("return cases");
        assert_eq!(cases.len(), 20);
        let ids: BTreeSet<_> = cases.iter().map(|c| c["id"].as_str().expect("return ID")).collect();
        assert_eq!(ids.len(), 20);
        data
    })
}

pub fn return_source(id: &str, args: &Value) -> &'static Value {
    let cases = returns()["cases"].as_array().unwrap();
    let matches: Vec<_> = cases.iter().filter(|item| item["id"] == id).collect();
    assert_eq!(matches.len(), 1, "return source case {id}");
    let item = matches[0];
    assert_eq!(item["nativeRequest"], *args, "return native input {id}");
    assert_eq!(item["ok"], true, "return source error {id}");
    &item["pythonResponse"]
}

fn old_assertion(id: &str, field: &str) -> &'static str {
    match (id, field) {
        ("historical-solar", "date") => "-0043-01-02 23:11:50",
        ("historical-lunar", "date") => "-0044-03-18 05:44:42",
        ("location-precise", "date") => "2026-12-31 22:37:37",
        ("hellenistic-return-location", "date") => "2027-01-11 03:10:55",
        ("sidereal-lahiri-solar", "date") => "2026-01-01 17:35:13",
        ("sidereal-lahiri-lunar", "date") => "2026-01-21 13:30:49",
        ("sidereal-raman-solar", "date") => "2026-01-03 03:39:38",
        ("sidereal-raman-lunar", "date") => "2026-01-21 16:11:32",
        ("sidereal-user-solar", "date") => "2027-01-01 08:39:02",
        ("latitude-ecliptic", "house:Uranus") => "House12",
        ("latitude-withLatitude", "house:Uranus") => "House11",
        ("location-with-latitude", "house:Neptune" | "house:Saturn") => "House7",
        ("location-with-latitude", "house:Uranus") => "House9",
        ("location-with-latitude", "house:Jupiter" | "house:Mars") => "House12",
        ("location-with-latitude", "house:Moon") => "House2",
        ("location-with-latitude", "house:Venus") => "House3",
        ("location-with-latitude", "house:Mercury" | "house:Sun") => "House4",
        ("location-with-latitude", "house:Pluto") => "House5",
        _ => panic!("unreviewed historical return assertion {id}/{field}"),
    }
}

pub fn return_assertion(id: &str, args: &Value, field: &str, old: &str) -> Value {
    assert_eq!(old, old_assertion(id, field), "historical assertion changed {id}/{field}");
    let source = return_source(id, args);
    if field == "date" {
        return source["date"].clone();
    }
    let object_id = field.strip_prefix("house:").expect("return assertion field");
    let objects = source["dirChart"]["chart"]["objects"].as_array().expect("return objects");
    let matches: Vec<_> = objects.iter().filter(|row| row["id"] == object_id).collect();
    assert_eq!(matches.len(), 1, "return object identity {id}/{object_id}");
    matches[0]["house"].clone()
}

pub fn return_house(id: &str, args: &Value, object_id: &str) -> Value {
    let source = return_source(id, args);
    let objects = source["dirChart"]["chart"]["objects"].as_array().expect("return objects");
    let matches: Vec<_> = objects.iter().filter(|row| row["id"] == object_id).collect();
    assert_eq!(matches.len(), 1, "return object identity {id}/{object_id}");
    matches[0]["house"].clone()
}
