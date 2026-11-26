//! Source-backed updates to the original kernel and native-strength cases.
//!
//! The historical files remain the basis of every assertion. For each exact
//! original input, independently recorded current Python values replace only
//! reviewed fields. Any new difference, missing field, or identity change fails
//! the suite instead of silently replacing the whole expected response.

use flate2::read::GzDecoder;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

const HEAD: &str = "1f86099610876ae7a4ba6d8c36840a483d57c916";
const KERNEL_SHA: &str = "f6302851f10d3978524704570a6a322c420b8e12d9732fa072330968417879dd";
const STRENGTH_SHA: &str = "94facbe6a50a1d2a6d5e5521b3d61357bd20faa351dfb41ae21eec4b8c4cef37";
const SOURCE_SHA: &str = "1c00513f53ff47db717ce9c0e143dbf8331d098309ed1d8d6bf3c25827f3d71e";

fn sha256(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        for (file, expected) in [
            ("test-data/india-kernel-oracle.json", KERNEL_SHA),
            ("test-data/india-strengths-oracle.json", STRENGTH_SHA),
        ] {
            let bytes = std::fs::read(root.join(file)).expect("historical fixture");
            assert_eq!(sha256(&bytes), expected, "historical fixture drift: {file}");
        }
        let bytes = include_bytes!("../test-data/india-historical-current-source-full.json.gz");
        assert_eq!(sha256(bytes), SOURCE_SHA, "independent source recording drift");
        let data: Value = serde_json::from_reader(GzDecoder::new(&bytes[..]))
            .expect("complete independent India source recording");
        assert_eq!(data["schemaVersion"], 1);
        assert_eq!(data["git"]["head"], HEAD);
        assert_eq!(data["git"]["trackedChangesUnderReference"], "");
        assert_eq!(data["swissephVersion"], "2.10.03");
        assert_eq!(data["recorderSha256"], "22e4af63de6bb2348773be7e31a65f0c7899d2731528438cf4e1bac7b625bd76");
        assert_eq!(data["oldFixtureHashes"]["rust/horosa-india/test-data/india-kernel-oracle.json"], KERNEL_SHA);
        assert_eq!(data["oldFixtureHashes"]["rust/horosa-india/test-data/india-strengths-oracle.json"], STRENGTH_SHA);
        assert_eq!(data["kernel"].as_array().unwrap().len(), 151);
        assert_eq!(data["strength"].as_array().unwrap().len(), 176);
        data
    })
}

/// Reorder historical values by the independently recorded source IDs, while
/// preserving every field attached to each original point.
fn align_points(old: &mut Value, current: &Value, path: &str, case_id: &str) {
    let previous = old.pointer(path).and_then(Value::as_array).expect("old point list").clone();
    let now = current.pointer(path).and_then(Value::as_array).expect("source point list");
    assert_eq!(previous.len(), now.len(), "{case_id}{path} count changed");
    let ids = |points: &[Value]| -> Vec<String> {
        points.iter().map(|p| p["id"].as_str().expect("point id").to_owned()).collect()
    };
    let old_ids = ids(&previous);
    let new_ids = ids(now);
    let old_set: std::collections::BTreeSet<_> = old_ids.iter().collect();
    let new_set: std::collections::BTreeSet<_> = new_ids.iter().collect();
    assert_eq!(old_set.len(), old_ids.len(), "{case_id}{path} duplicate old IDs");
    assert_eq!(new_set.len(), new_ids.len(), "{case_id}{path} duplicate source IDs");
    assert_eq!(old_set, new_set, "{case_id}{path} point identities changed");
    if path == "/chart/objects" && case_id != "seeded-3" {
        assert_eq!(old_ids, new_ids, "{case_id} object order changed");
    }
    if path == "/lots" && case_id != "seeded-3" {
        let without_eros = |items: &[String]| -> Vec<String> {
            items.iter().filter(|id| id.as_str() != "Pars Eros").cloned().collect()
        };
        assert_eq!(without_eros(&old_ids), without_eros(&new_ids), "{case_id} non-Eros lot order changed");
    }
    let ordered: Vec<Value> = new_ids.iter().map(|id| {
        previous.iter().find(|point| point["id"].as_str() == Some(id.as_str())).unwrap().clone()
    }).collect();
    *old.pointer_mut(path).expect("old point list") = Value::Array(ordered);
}

fn day_boundary_lot(member: Option<&str>) -> bool {
    matches!(member, Some("Pars Mother" | "Pars Daughters" | "Pars Sons Valens" |
        "Pars Wedding Dorothean" | "Pars Mars" | "Pars Courage" | "Pars Spirit" |
        "Pars Faith" | "Pars Horsemanship" | "Pars Praxis" | "Pars Mercury" |
        "Pars Necessity" | "Pars Exaltation" | "Pars Venus" | "Pars Jupiter" |
        "Pars Victory" | "Pars Diseases" | "Pars Sons" | "Pars Saturn" |
        "Pars Nemesis" | "Pars Father"))
}

fn allowed_kernel(path: &str, case_id: &str, member: Option<&str>) -> bool {
    let parts: Vec<_> = path.trim_start_matches('/').split('/').collect();
    match parts.as_slice() {
        ["chart", "houses", _, "ra" | "decl"] => true,
        ["chart", "objects", _, field] if matches!(*field,
            "ra" | "decl" | "raspeed" | "declspeed" | "azimuth" | "altitudeTrue" | "altitudeAppa") => true,
        ["chart", "objects", _, "lat"] => matches!(member, Some("Asc" | "Desc" | "MC" | "IC" | "South Node")),
        ["chart", "objects", _, "latspeed"] => member == Some("South Node"),
        ["chart", "objects", _, "lon" | "sign" | "signlon" | "house"] => case_id == "seeded-3" && member == Some("Pars Fortuna"),
        ["chart", "objects", _, "dignities", field] if matches!(*field,
            "ruler" | "exalt" | "exile" | "fall" | "dayTrip" | "nightTrip" | "partTrip" | "term" | "face") => {
            case_id == "seeded-3" && member == Some("Pars Fortuna")
        }
        ["chart", "isDiurnal"] => case_id == "seeded-3",
        ["lots", _, "lon" | "sign" | "signlon" | "house"] => {
            member == Some("Pars Eros") || (case_id == "seeded-3" && day_boundary_lot(member))
        }
        ["lots", _, "dignities", field] if matches!(*field,
            "ruler" | "exalt" | "exile" | "fall" | "dayTrip" | "nightTrip" | "partTrip" | "term" | "face") => {
            member == Some("Pars Eros") || (case_id == "seeded-3" && day_boundary_lot(member))
        }
        _ => false,
    }
}

fn allowed_strength(path: &str) -> bool {
    let parts: Vec<_> = path.trim_start_matches('/').split('/').collect();
    match parts.as_slice() {
        ["shadbalaBphs", planet, "kala", "ayana" | "virupa"]
        | ["shadbalaBphs", planet, "totalVirupa" | "rupas" | "strengthRatio"] => {
            matches!(*planet, "Sun" | "Moon" | "Mercury" | "Venus" | "Mars" | "Jupiter" | "Saturn")
        }
        ["shadbalaBphs", "Sun", "ishtaKashta", "ishta" | "kashta"]
        | ["shadbalaBphs", "Sun", "ishta" | "kashta"] => true,
        ["bhavaBala", "houses", _, "bhavadhipatiBala" | "occupantBala" | "totalVirupa" | "rupas"] => true,
        _ => false,
    }
}

fn overlay(old: &mut Value, current: &Value, group: &str, case_id: &str, path: &str, member: Option<&str>) {
    if &*old == current || matches!((&*old, current), (Value::Number(a), Value::Number(b)) if a.as_f64() == b.as_f64()) {
        return;
    }
    match (&mut *old, current) {
        (Value::Object(old), Value::Object(now)) => {
            for key in old.keys() {
                assert!(now.contains_key(key), "{group}/{case_id}{path}/{key}: source removed a field");
            }
            for (key, value) in now {
                let child = format!("{path}/{key}");
                if let Some(before) = old.get_mut(key) {
                    overlay(before, value, group, case_id, &child, member);
                } else {
                    assert!(group == "kernel" && key == "eastPointLon" && member == Some("Asc")
                        && path.starts_with("/chart/objects/"), "{group}/{case_id}{child}: unexpected new field");
                    old.insert(key.clone(), value.clone());
                }
            }
        }
        (Value::Array(old), Value::Array(now)) => {
            if old.len() != now.len() {
                let approved = group == "kernel" && case_id == "seeded-3" &&
                    ((path == "/chart/houses/1/planets" && *old == vec![json!("Pars Fortuna")] && now.is_empty()) ||
                     (path == "/chart/houses/11/planets" && *old == vec![json!("Chiron")] && *now == vec![json!("Chiron"), json!("Pars Fortuna")]));
                assert!(approved, "{group}/{case_id}{path}: unexpected array length change");
                old.clone_from(now);
            } else {
                for (index, (before, after)) in old.iter_mut().zip(now).enumerate() {
                    let item_id = if path == "/chart/objects" || path == "/lots" {
                        Some(after["id"].as_str().expect("source point identity"))
                    } else { member };
                    overlay(before, after, group, case_id, &format!("{path}/{index}"), item_id);
                }
            }
        }
        (old, now) => {
            let allowed = if group == "kernel" { allowed_kernel(path, case_id, member) } else { allowed_strength(path) };
            assert!(allowed, "{group}/{case_id}{path}: unreviewed source difference {old} != {now}");
            if path == "/chart/isDiurnal" {
                assert_eq!((*old).clone(), json!(false));
                assert_eq!(*now, json!(true));
            }
            *old = now.clone();
        }
    }
}

pub(crate) fn kernel_expected(index: usize, original: &Value) -> Value {
    let current = &source()["kernel"][index];
    let id = original["id"].as_str().unwrap();
    assert_eq!(current["id"], id, "kernel input identity");
    for field in ["params", "chartnum", "variant"] {
        assert_eq!(current[field], original[field], "kernel/{id} {field}");
    }
    let mut expected = original["expected"].clone();
    align_points(&mut expected, &current["expected"], "/chart/objects", id);
    align_points(&mut expected, &current["expected"], "/lots", id);
    overlay(&mut expected, &current["expected"], "kernel", id, "", None);
    expected
}

pub(crate) fn strength_expected(index: usize, original: &Value) -> Value {
    let current = &source()["strength"][index];
    let id = original["id"].as_str().unwrap();
    assert_eq!(current["id"], id, "strength input identity");
    assert_eq!(current["params"], original["params"], "strength/{id} params");
    assert_eq!(current["chartnum"], original["display"]["params"]["chartnum"], "strength/{id} chartnum");
    assert_eq!(current["variant"], original["display"]["params"]["varga"]["variant"], "strength/{id} variant");
    let mut expected = original["expected"].clone();
    overlay(&mut expected, &current["expected"], "strength", id, "", None);
    expected
}

/// Keep all historical Prashna inputs and fields, overlaying only the six
/// independently verified Saham leaves for the two polar boundary inputs.
pub(crate) fn prashna_expected(original: &Value) -> Value {
    static RECORDING: OnceLock<Value> = OnceLock::new();
    let recording = RECORDING.get_or_init(|| {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let old = std::fs::read(root.join("test-data/india-prashna-oracle.json")).unwrap();
        assert_eq!(sha256(&old), "4e8b166702430f024434581298ec819b2c5bd4029513b4f5d210053c86855670");
        let bytes = include_bytes!("../test-data/india-prashna-current-source.json.gz");
        assert_eq!(sha256(bytes), "5d5abed85625ee4bb542979d488f523fc1f7a594653b0b5cb37dfc8337f86816");
        let data: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap();
        assert_eq!(data["schemaVersion"], 1);
        assert_eq!(data["git"]["head"], HEAD);
        assert_eq!(data["git"]["trackedChangesUnderReference"], "");
        assert_eq!(data["swissephVersion"], "2.10.03");
        assert_eq!(data["oldFixtureSha256"], "4e8b166702430f024434581298ec819b2c5bd4029513b4f5d210053c86855670");
        assert_eq!(data["recorderSha256"], "f8ab8db46f7eb5139968a143cd778cf33ff6d7c9442f02210fab6c09db504409");
        assert_eq!(data["clockBasis"], "2026-10-11 12:34:56.123456 datetime and jyotish_engine.datetime");
        assert_eq!(data["cases"].as_array().unwrap().len(), 413);
        data
    });
    let id = original["id"].as_str().unwrap();
    let matching: Vec<_> = recording["cases"].as_array().unwrap().iter().filter(|case| case["id"] == id).collect();
    assert_eq!(matching.len(), 1, "Prashna/{id}: source identity");
    let current = matching[0];
    for field in ["data", "chartnum", "native", "nowLocal"] {
        assert_eq!(current[field], original[field], "Prashna/{id}: {field}");
    }
    assert_eq!(current["natalAbsent"], original["natal"].is_null(), "Prashna/{id}: natal presence");
    let mut expected = original["expected"].clone();
    let approved = match id {
        "grammar-lat-398" => { assert_eq!(current["pageInfo"]["isDiurnal"], false); true },
        "grammar-lat-399" => { assert_eq!(current["pageInfo"]["isDiurnal"], true); true },
        _ => false,
    };
    if approved {
        for path in ["/tajika/saham/lon", "/tajika/saham/sign", "/tajika/saham/signLon"] {
            let before = expected.pointer_mut(path).expect("historical Saham field");
            let after = current["response"].pointer(path).expect("source Saham field");
            assert_ne!(&*before, after, "Prashna/{id}{path}: expected verified change");
            *before = after.clone();
        }
    }
    // Whole response equality here rejects any new source change outside those
    // six leaves. The actual Rust comparison retains its original tolerance.
    assert_eq!(expected, current["response"], "Prashna/{id}: unexpected current source change");
    expected
}
