//! Controlled current-reference overlays for the historical BFF cases.
//!
//! The independently recorded Python responses are reduced by the audited
//! extractors in `scripts/audit/extract-backend-{base,arcs}-current-source.py`.
//! Their old inputs, old values and reviewed identities are checked before
//! applying any change in memory. Java-only additions remain historical BFF
//! values; these overlays are not a new Java/BFF recording.

use flate2::read::GzDecoder;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
use std::sync::OnceLock;

const RECORDING_SHA: &str = "9b297d5d98235423bb1fec30307856c8ae42c2bdcf7cda58153b12c7b9489e6a";
const SOURCE_HEAD: &str = "1f86099610876ae7a4ba6d8c36840a483d57c916";
const BASE_SHA: &str = "e7f5567be4035693ce46648df8c4ab811a6abcb13cd02c81df9527d1fb302849";
const ARC_SHA: &str = "0530d47bf3e24ca606364a0a2f4dd38772badc0f394a525c1e5c88c47a594a43";

pub(super) fn source(kind: &str) -> &'static Value {
    static BASE: OnceLock<Value> = OnceLock::new();
    static ARC: OnceLock<Value> = OnceLock::new();
    let (slot, bytes, sha): (&OnceLock<Value>, &[u8], &str) = match kind {
        "astrology" | "synastry" => (
            &BASE,
            include_bytes!(
                "../../../xuanyu-contract/test-data/backend-base-current-source-overlays.json.gz"
            ),
            BASE_SHA,
        ),
        "profection" | "solararc" => (
            &ARC,
            include_bytes!(
                "../../../xuanyu-contract/test-data/backend-arcs-current-source.json.gz"
            ),
            ARC_SHA,
        ),
        _ => panic!("unreviewed kinperchart golden kind {kind}"),
    };
    slot.get_or_init(|| {
        assert_eq!(
            format!("{:x}", Sha256::digest(bytes)),
            sha,
            "source overlay changed"
        );
        let value: Value = serde_json::from_reader(GzDecoder::new(bytes))
            .expect("decode independently recorded current-source overlay");
        assert_eq!(value["recordingSha256"], RECORDING_SHA);
        assert_eq!(value["git"]["head"], SOURCE_HEAD);
        assert_eq!(value["swissephVersion"], "2.10.03");
        value
    })
}

#[allow(dead_code)]
pub(super) fn golden_cases(kind: &str) -> Vec<Value> {
    load(kind)["cases"].as_array().expect("cases").clone()
}

#[allow(dead_code)]
pub(super) fn request_args_of(case: &Value) -> Value {
    let p = &case["request"]["params"];
    serde_json::json!({
        "date": p["date"], "time": p["time"], "zone": p["zone"],
        "lat": p["latitude"], "lon": p["longitude"],
        "hsys": p["hsys"], "zodiacal": p["zodiacal"],
    })
}

#[allow(dead_code)]
pub(super) fn direction(value: f64, lat: bool) -> String {
    let minutes = (value.abs() * 60.0).round() as i64;
    let suffix = if lat {
        if value < 0.0 { "s" } else { "n" }
    } else if value < 0.0 {
        "w"
    } else {
        "e"
    };
    format!("{}{}{:02}", minutes / 60, suffix, minutes % 60)
}

#[allow(dead_code)]
pub(super) fn java_args_of(params: &Value) -> Value {
    let lat = params["latitude"].as_f64().unwrap_or(0.0);
    let lon = params["longitude"].as_f64().unwrap_or(0.0);
    serde_json::json!({
        "date": params["date"].clone(),
        "time": params["time"].clone(),
        "zone": params["zone"].clone(),
        "lat": direction(lat, true),
        "lon": direction(lon, false),
        "gender": params["gender"].as_str() == Some("male"),
        "hsys": params["hsys"].as_i64().unwrap_or(0),
        "zodiacal": params["zodiacal"].as_i64().unwrap_or(0),
        "ad": 1,
    })
}

#[allow(dead_code)]
pub(super) fn compare(expected: &Value, actual: &Value, path: &str, out: &mut Vec<String>) {
    if out.len() >= 40 {
        return;
    }
    match (expected, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for (key, value) in e {
                match a.get(key) {
                    Some(found) => compare(value, found, &format!("{path}/{key}"), out),
                    None => out.push(format!("{path}/{key}: 缺失")),
                }
            }
            for key in a.keys().filter(|k| !e.contains_key(*k)) {
                out.push(format!("{path}/{key}: 多余"));
            }
        }
        (Value::Array(e), Value::Array(a)) => {
            if e.len() != a.len() {
                out.push(format!("{path}: 长度 {} != 金标 {}", a.len(), e.len()));
            }
            for (index, (left, right)) in e.iter().zip(a.iter()).enumerate() {
                compare(left, right, &format!("{path}/{index}"), out);
            }
        }
        (Value::Number(e), Value::Number(a)) => {
            let same = matches!((e.as_f64(), a.as_f64()), (Some(x), Some(y)) if x == y);
            if !same {
                out.push(format!("{path}: {actual} != 金标 {expected}"));
            }
        }
        _ if expected == actual => {}
        _ => out.push(format!("{path}: {actual} != 金标 {expected}")),
    }
}

// Match the tests' exact numeric comparison, including equivalent signed zero.
#[allow(dead_code)]
pub(super) fn same(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            let (x, y) = (x.as_f64(), y.as_f64());
            matches!((x, y), (Some(x), Some(y)) if x == y)
        }
        (Value::Array(x), Value::Array(y)) => {
            x.len() == y.len() && x.iter().zip(y).all(|(x, y)| same(x, y))
        }
        (Value::Object(x), Value::Object(y)) => {
            x.len() == y.len() && x.iter().all(|(k, x)| y.get(k).is_some_and(|y| same(x, y)))
        }
        _ => a == b,
    }
}

fn array_ids(value: &Value) -> BTreeMap<String, usize> {
    let mut result = BTreeMap::new();
    for item in value.as_array().expect("reviewed object array") {
        let id = item["id"].as_str().expect("reviewed object id");
        *result.entry(id.to_owned()).or_default() += 1;
    }
    result
}

// Arc overlays predate the explicit objectPath metadata used by the base
// extractor. The digest covers every (case, JSON parent path, source object id)
// in patch order; it was derived from the recorded Python responses themselves.
fn arc_parent(path: &str) -> String {
    let parts: Vec<_> = path.trim_start_matches('/').split('/').collect();
    let object_fields = [
        "ra",
        "decl",
        "lat",
        "azimuth",
        "altitudeTrue",
        "altitudeAppa",
        "oobDelta",
        "declspeed",
        "outOfBounds",
        "aboveHorizon",
        "eastPointLon",
    ];
    match parts.as_slice() {
        ["chart", "objects", index, field]
            if index.parse::<usize>().is_ok() && object_fields.contains(field) =>
        {
            format!("/chart/objects/{index}")
        }
        ["natalChart", "chart", "objects", index, field]
            if index.parse::<usize>().is_ok() && object_fields.contains(field) =>
        {
            format!("/natalChart/chart/objects/{index}")
        }
        ["natalChart", "chart", "houses", index, field]
            if index.parse::<usize>().is_ok() && ["ra", "decl"].contains(field) =>
        {
            format!("/natalChart/chart/houses/{index}")
        }
        ["lots", index, field]
            if index.parse::<usize>().is_ok()
                && ["sign", "signlon", "lon", "house"].contains(field) =>
        {
            format!("/lots/{index}")
        }
        _ => panic!("unreviewed predictive source patch {path}"),
    }
}

pub fn load(kind: &str) -> Value {
    let expected_count = match kind {
        "astrology" => 25,
        "synastry" => 18,
        "profection" => 28,
        "solararc" => 25,
        _ => panic!("unreviewed kinperchart golden kind {kind}"),
    };
    let fixture = source(kind);
    let name = format!("rust/server-rs/tests/goldens/{kind}.json.gz");
    let old_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("server-rs")
        .join("tests")
        .join("goldens")
        .join(format!("{kind}.json.gz"));
    let old_bytes = std::fs::read(&old_path).expect("read original BFF fixture");
    let old_sha = fixture["oldFixtureHashes"][&name]
        .as_str()
        .expect("old fixture digest");
    assert_eq!(
        format!("{:x}", Sha256::digest(&old_bytes)),
        old_sha,
        "historical golden changed: {kind}"
    );
    let mut golden: Value = serde_json::from_reader(GzDecoder::new(&old_bytes[..]))
        .expect("decode historical BFF fixture");
    apply(kind, &mut golden, fixture, expected_count);
    golden
}

/// `/chart` explicitly records doubingSu28=0. Its mere presence selects the
/// source's solar-time timer, whereas these direct PerChart tests omit the key.
/// This accessor supports a separate explicitly marked test; `load` preserves
/// the original unmarked timer assertion.
#[allow(dead_code)]
pub fn marked_timer_star(case: &Value) -> Value {
    let id = case["id"].as_str().expect("original case id");
    let fixture = source("astrology");
    let overlay = fixture["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|item| item["group"] == "astrology" && item["id"] == id)
        .expect("marked timer source case");
    assert!(same(&case["request"], &overlay["request"]));
    let old = &case["response"]["result"]["chart"]["timerStar"];
    let patch = overlay["patches"]
        .as_array()
        .unwrap()
        .iter()
        .find(|patch| patch["path"] == "/chart/timerStar");
    match patch {
        Some(patch) => {
            assert_eq!(patch["op"], "replace");
            assert!(same(old, &patch["before"]));
            patch["after"].clone()
        }
        None => old.clone(),
    }
}

pub(super) fn apply(kind: &str, golden: &mut Value, fixture: &Value, count: usize) {
    let originals = golden["cases"].as_array_mut().expect("original cases");
    let cases: Vec<_> = fixture["cases"]
        .as_array()
        .expect("source cases")
        .iter()
        .filter(|case| case["group"] == kind)
        .collect();
    assert_eq!(originals.len(), count, "original case count for {kind}");
    assert_eq!(cases.len(), count, "source case count for {kind}");
    let mut ids = BTreeSet::new();
    let mut arc_ids = Sha256::new();
    for (original, case) in originals.iter_mut().zip(cases) {
        let id = case["id"].as_str().expect("source case id");
        assert!(ids.insert(id), "duplicate case {kind}/{id}");
        assert_eq!(original["id"], id, "case order changed for {kind}");
        assert_eq!(
            original["status"], 200,
            "historical case failed: {kind}/{id}"
        );
        assert!(
            same(&original["request"], &case["request"]),
            "source input drift {kind}/{id}"
        );
        let result = &mut original["response"]["result"];
        let mut paths = BTreeSet::new();
        for patch in case["patches"].as_array().expect("source patches") {
            let path = patch["path"].as_str().expect("patch path");
            assert!(paths.insert(path), "duplicate patch {kind}/{id}{path}");
            if let Some(parent_path) = patch.get("objectPath").and_then(Value::as_str) {
                let key = patch["objectIdKey"].as_str().expect("object identity key");
                let object = result
                    .pointer(parent_path)
                    .expect("source object still exists");
                assert_eq!(
                    object.get(key),
                    Some(&patch["objectId"]),
                    "source object identity changed: {kind}/{id}{parent_path}"
                );
            }
            if matches!(kind, "profection" | "solararc") {
                let parent = arc_parent(path);
                let object = result.pointer(&parent).expect("predictive source object");
                let object_id = object["id"].as_str().expect("predictive source object id");
                if parent.starts_with("/lots/") {
                    assert_eq!(object_id, "Pars Eros");
                }
                arc_ids.update(format!("{id}\t{parent}\t{object_id}\n").as_bytes());
            }
            match patch["op"].as_str() {
                Some("replace") => {
                    let old = result
                        .pointer_mut(path)
                        .unwrap_or_else(|| panic!("missing old field {kind}/{id}{path}"));
                    assert!(
                        same(old, &patch["before"]),
                        "old value drift {kind}/{id}{path}"
                    );
                    // This source response has an explicit doubingSu28 marker;
                    // the direct PerChart tests have none. Keep their existing
                    // unmarked expectation and test the marked source separately.
                    if kind == "astrology" && path == "/chart/timerStar" {
                        continue;
                    }
                    if [
                        "/chart/objects",
                        "/chart/fixedStarSu28",
                        "/chart/su28Adjust",
                    ]
                    .iter()
                    .any(|suffix| path.ends_with(suffix))
                    {
                        assert_eq!(
                            array_ids(old),
                            array_ids(&patch["after"]),
                            "source array identity changed {kind}/{id}{path}"
                        );
                    }
                    *old = patch["after"].clone();
                }
                Some("add") => {
                    let (parent, key) = path.rsplit_once('/').expect("JSON pointer parent");
                    let key = key.replace("~1", "/").replace("~0", "~");
                    let object = result
                        .pointer_mut(parent)
                        .and_then(Value::as_object_mut)
                        .unwrap_or_else(|| panic!("missing old parent {kind}/{id}{parent}"));
                    if key == "eastPointLon" {
                        assert_eq!(object.get("id").and_then(Value::as_str), Some("Asc"));
                    }
                    assert!(
                        !object.contains_key(&key),
                        "added field exists {kind}/{id}{path}"
                    );
                    object.insert(key, patch["after"].clone());
                }
                _ => panic!("invalid source operation {kind}/{id}{path}"),
            }
        }
    }
    let expected_arc_ids = match kind {
        "profection" => Some("9eac857d918734bd6f3bee32779584dd5125102e889deb7892dace524f9ed0cb"),
        "solararc" => Some("08c16e7c81d39459381b0a1dc89da29a24bbea0c879795391a0cd9957d0ac2b1"),
        _ => None,
    };
    if let Some(expected) = expected_arc_ids {
        assert_eq!(
            format!("{:x}", arc_ids.finalize()),
            expected,
            "predictive object identities differ from independent source: {kind}"
        );
    }
}
