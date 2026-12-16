//! Test-only current reference updates shared by all golden consumers.
//! Historical input, old value, identity and source guards remain mandatory.
#![cfg(test)]

#[path = "goldens_base_current_source.rs"]
mod base_current_source;
#[path = "goldens_final_astrology_java.rs"]
mod final_astrology_java;
#[path = "../tests/support/kinastro_timezone_current_source.rs"]
mod kinastro_timezone_current_source;
#[path = "../tests/support/kin_calendar_current_source.rs"]
mod kin_calendar_current_source;
#[path = "goldens_kinastro_current_source.rs"]
mod kinastro_current_source;

#[path = "goldens_final_components.rs"]
mod final_components;

use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::path::PathBuf;

fn goldens_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("server-rs")
        .join("tests")
        .join("goldens")
}

fn same_number(a: &Value, b: &Value) -> bool {
    let num = |v: &Value| v.as_f64().or_else(|| v.to_string().parse::<f64>().ok());
    match (num(a), num(b)) {
        (Some(x), Some(y)) => x == y || (x == 0.0 && y == 0.0),
        _ => false,
    }
}

fn compare(
    expected: &Value,
    actual: &Value,
    path: &str,
    skip: &BTreeSet<String>,
    out: &mut Vec<String>,
) {
    if out.len() >= 12 || skip.contains(path) {
        return;
    }
    match (expected, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for (key, value) in e {
                match a.get(key) {
                    Some(found) => compare(value, found, &format!("{path}/{key}"), skip, out),
                    None => out.push(format!("{path}/{key}: 缺失（金标 {}）", brief(value))),
                }
            }
            for key in a.keys().filter(|k| !e.contains_key(*k)) {
                out.push(format!("{path}/{key}: 多余 {}", brief(&a[key])));
            }
        }
        (Value::Array(e), Value::Array(a)) => {
            if e.len() != a.len() {
                out.push(format!("{path}: 长度 {} != 金标 {}", a.len(), e.len()));
            }
            for (index, (left, right)) in e.iter().zip(a.iter()).enumerate() {
                compare(left, right, &format!("{path}/{index}"), skip, out);
            }
        }
        (Value::Number(_), Value::Number(_)) => {
            if !same_number(expected, actual) {
                out.push(format!("{path}: {actual} != 金标 {expected}"));
            }
        }
        _ if expected == actual => {}
        _ => out.push(format!("{path}: {} != 金标 {}", brief(actual), brief(expected))),
    }
}

fn brief(v: &Value) -> String {
    let text = v.to_string();
    if text.chars().count() > 100 {
        format!("{}…", text.chars().take(100).collect::<String>())
    } else {
        text
    }
}

fn apply_current_domain_terms(kind: &str, golden: &mut Value) {
    if !matches!(kind, "shaozi" | "tieban" | "beiji" | "xianqin") { return; }
    let overlay: Value = serde_json::from_str(include_str!("../test-data/shusuan-domain-term-overlays.json"))
        .expect("independent reference domain terms");
    for item in overlay["cases"].as_array().expect("reference cases").iter().filter(|item| item["kind"] == kind) {
        let case = golden["cases"].as_array_mut().unwrap().iter_mut()
            .find(|case| case["id"] == item["id"]).expect("unchanged original golden case");
        let mut input_diffs = Vec::new();
        compare(&case["request"], &item["request"], "/request", &BTreeSet::new(), &mut input_diffs);
        assert!(input_diffs.is_empty(), "domain term overlay input drift: {input_diffs:?}");
        for patch in item["overlays"].as_array().expect("string patches") {
            let before = patch["before"].as_str().unwrap();
            let after = patch["after"].as_str().unwrap();
            assert_ne!(before, after);
            assert_eq!(before.chars().count(),after.chars().count());
            assert!(before.chars().zip(after.chars()).all(|(a,b)| a == b || (a == '干' && b == '乾')));
            let value = case["response"].pointer_mut(patch["path"].as_str().unwrap()).expect("unchanged display path");
            assert_eq!(value.as_str(),Some(before),"domain term original value drift");
            *value = json!(after);
        }
    }
}

fn apply_current_analysis_source(kind: &str, golden: &mut Value) {
    if kind != "analysis" { return; }
    let bytes = include_bytes!("../test-data/backend-analysis-current-source.json.gz");
    let source: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
        .expect("independent current analysis source overlay");
    assert_eq!(source["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    assert_eq!(source["swissephVersion"], "2.10.03");
    let overlays = source["cases"].as_array().expect("analysis source cases");
    let originals = golden["cases"].as_array_mut().expect("historical analysis cases");
    assert_eq!(overlays.len(), 31);
    assert_eq!(originals.len(), overlays.len());
    let mut seen = BTreeSet::new();
    for item in overlays {
        let id = item["id"].as_str().expect("source case id");
        assert!(seen.insert(id), "duplicate source case {id}");
        let original = originals.iter_mut().find(|case| case["id"] == id)
            .unwrap_or_else(|| panic!("missing original analysis case {id}"));
        let mut input_diffs = Vec::new();
        compare(&original["request"], &item["request"], "/request", &BTreeSet::new(), &mut input_diffs);
        assert!(input_diffs.is_empty(), "analysis source input drift {id}: {input_diffs:?}");
        let patches = item["patches"].as_array().expect("analysis source patches");
        assert_eq!(patches.len(), 3);
        let expected_paths: BTreeSet<_> = ["/extraLots/22/lon", "/extraLots/22/sign", "/extraLots/22/signlon"].into_iter().collect();
        let mut patch_paths = BTreeSet::new();
        for patch in patches {
            let path = patch["path"].as_str().expect("source patch path");
            assert!(expected_paths.contains(path) && patch_paths.insert(path), "unexpected analysis patch {id}{path}");
            let value = original["response"].pointer_mut(&format!("/result{path}"))
                .unwrap_or_else(|| panic!("missing original analysis field {id}{path}"));
            let mut before_diffs = Vec::new();
            compare(value, &patch["before"], path, &BTreeSet::new(), &mut before_diffs);
            assert!(before_diffs.is_empty(), "analysis original value drift {id}{path}: {before_diffs:?}");
            *value = patch["after"].clone();
        }
        assert_eq!(patch_paths, expected_paths);
    }
}

fn apply_current_arc_source(kind: &str, golden: &mut Value) {
    let count = match kind {
        "planetaryarc" => 31,
        "profection" => 28,
        "solararc" => 25,
        _ => return,
    };
    let bytes = include_bytes!("../test-data/backend-arcs-current-source.json.gz");
    let source: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
        .expect("independent current predictive source overlay");
    assert_eq!(source["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    assert_eq!(source["swissephVersion"], "2.10.03");
    let overlays: Vec<_> = source["cases"].as_array().unwrap().iter()
        .filter(|case| case["group"] == kind).collect();
    let originals = golden["cases"].as_array_mut().expect("historical predictive cases");
    assert_eq!(overlays.len(), count);
    assert_eq!(originals.len(), count);
    let mut seen = BTreeSet::new();
    for item in overlays {
        let id = item["id"].as_str().expect("source case id");
        assert!(seen.insert(id), "duplicate source case {kind}/{id}");
        let original = originals.iter_mut().find(|case| case["id"] == id)
            .unwrap_or_else(|| panic!("missing original case {kind}/{id}"));
        let mut input_diffs = Vec::new();
        compare(&original["request"], &item["request"], "/request", &BTreeSet::new(), &mut input_diffs);
        assert!(input_diffs.is_empty(), "predictive source input drift {kind}/{id}: {input_diffs:?}");
        let mut seen_paths = BTreeSet::new();
        for patch in item["patches"].as_array().expect("predictive source patches") {
            let path = patch["path"].as_str().expect("source patch path");
            assert!(seen_paths.insert(path), "duplicate predictive patch {kind}/{id}{path}");
            let parts: Vec<_> = path.trim_start_matches('/').split('/').collect();
            let object_fields = ["ra", "decl", "lat", "azimuth", "altitudeTrue", "altitudeAppa",
                "oobDelta", "declspeed", "outOfBounds", "aboveHorizon", "eastPointLon"];
            let allowed = match parts.as_slice() {
                ["chart", "objects", index, field] | ["natalChart", "chart", "objects", index, field] =>
                    index.parse::<usize>().is_ok() && object_fields.contains(field),
                ["natalChart", "chart", "houses", index, field] =>
                    index.parse::<usize>().is_ok() && ["ra", "decl"].contains(field),
                ["lots", index, field] =>
                    index.parse::<usize>().is_ok() && ["sign", "signlon", "lon", "house"].contains(field),
                _ => false,
            };
            assert!(allowed, "unexpected predictive patch {kind}/{id}{path}");
            let result = &mut original["response"]["result"];
            match patch["op"].as_str() {
                Some("replace") => {
                    let value = result.pointer_mut(path)
                        .unwrap_or_else(|| panic!("missing original field {kind}/{id}{path}"));
                    let mut diffs = Vec::new();
                    compare(value, &patch["before"], path, &BTreeSet::new(), &mut diffs);
                    assert!(diffs.is_empty(), "predictive original value drift {kind}/{id}{path}: {diffs:?}");
                    *value = patch["after"].clone();
                }
                Some("add") => {
                    let (parent_path, key) = path.rsplit_once('/').unwrap();
                    assert_eq!(key, "eastPointLon");
                    let parent = result.pointer_mut(parent_path).and_then(Value::as_object_mut)
                        .unwrap_or_else(|| panic!("missing original object {kind}/{id}{parent_path}"));
                    assert_eq!(parent.get("id"), Some(&json!("Asc")));
                    assert!(!parent.contains_key(key), "original field already exists {kind}/{id}{path}");
                    parent.insert(key.to_string(), patch["after"].clone());
                }
                _ => panic!("invalid source patch operation {kind}/{id}{path}"),
            }
        }
    }
}

fn apply_current_india_source(kind: &str, golden: &mut Value) {
    if kind != "india" { return; }
    let bytes = include_bytes!("../test-data/backend-india-current-source.json.gz");
    let source: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
        .expect("independent current India source overlay");
    assert_eq!(source["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    assert_eq!(source["swissephVersion"], "2.10.03");
    assert_eq!(source["clockBasis"], "2026-10-23T00:00:00 service datetime and dashas.now_at_zone");
    let overlays = source["cases"].as_array().expect("India source cases");
    let originals = golden["cases"].as_array_mut().expect("original India cases");
    assert_eq!(overlays.len(), 14);
    assert_eq!(originals.len(), overlays.len());
    let mut seen = BTreeSet::new();
    for item in overlays {
        let id = item["id"].as_str().expect("source case id");
        assert!(seen.insert(id), "duplicate India source case {id}");
        let original = originals.iter_mut().find(|case| case["id"] == id)
            .unwrap_or_else(|| panic!("missing original India case {id}"));
        let mut input_diffs = Vec::new();
        compare(&original["request"], &item["request"], "/request", &BTreeSet::new(), &mut input_diffs);
        assert!(input_diffs.is_empty(), "India source input drift {id}: {input_diffs:?}");
        let mut seen_paths = BTreeSet::new();
        for patch in item["patches"].as_array().expect("India source patches") {
            let path = patch["path"].as_str().expect("source patch path");
            assert!(seen_paths.insert(path), "duplicate India patch {id}{path}");
            let parts: Vec<_> = path.trim_start_matches('/').split('/').collect();
            let object_fields = ["ra", "decl", "lat", "azimuth", "altitudeTrue", "altitudeAppa",
                "declspeed", "raspeed", "latspeed", "eastPointLon"];
            let dignity_fields = ["ruler", "exalt", "fall", "exile", "dayTrip", "nightTrip", "partTrip", "term", "face"];
            let allowed = match parts.as_slice() {
                ["chart", "objects", index, field] => index.parse::<usize>().is_ok() && object_fields.contains(field),
                ["chart", "houses", index, field] => index.parse::<usize>().is_ok() && ["ra", "decl"].contains(field),
                ["lots", index, field] => index.parse::<usize>().is_ok() && ["id", "lon", "signlon", "sign", "house"].contains(field),
                ["lots", index, "dignities", field] => index.parse::<usize>().is_ok() && dignity_fields.contains(field),
                ["jyotish", branch, ..] => ["bhavaBala", "shadbalaBphs", "tajaka", "yogaTable", "extraTables"].contains(branch),
                _ => false,
            };
            assert!(allowed, "unexpected India source patch {id}{path}");
            let result = &mut original["response"]["result"];
            match patch["op"].as_str() {
                Some("replace") => {
                    let value = result.pointer_mut(path)
                        .unwrap_or_else(|| panic!("missing original India field {id}{path}"));
                    let mut diffs = Vec::new();
                    compare(value, &patch["before"], path, &BTreeSet::new(), &mut diffs);
                    assert!(diffs.is_empty(), "India original value drift {id}{path}: {diffs:?}");
                    *value = patch["after"].clone();
                }
                Some("add") => {
                    let (parent_path, key) = path.rsplit_once('/').unwrap();
                    assert!(matches!((parent_path, key), ("/jyotish", "yogaTable" | "extraTables"))
                        || (parent_path.starts_with("/chart/objects/") && key == "eastPointLon"),
                        "unexpected India added field {id}{path}");
                    let parent = result.pointer_mut(parent_path).and_then(Value::as_object_mut)
                        .unwrap_or_else(|| panic!("missing original India object {id}{parent_path}"));
                    if key == "eastPointLon" { assert_eq!(parent.get("id"), Some(&json!("Asc"))); }
                    assert!(!parent.contains_key(key), "original India field already exists {id}{path}");
                    parent.insert(key.to_string(), patch["after"].clone());
                }
                _ => panic!("invalid India source patch operation {id}{path}"),
            }
        }
    }
}

#[path = "../tests/support/xianqin_v315_projection.rs"]
mod xianqin_v315_projection;

#[path = "goldens_chart_entries_current_source.rs"]
mod chart_entries_current_source;

#[path = "goldens_v3161_source.rs"]
mod v3161_source;

pub fn apply(kind: &str, golden: &mut Value) {
    if kind == "india" {
        assert!(v3161_source::apply(kind, golden));
        return;
    }
    if matches!(kind, "solarreturn" | "lunarreturn" | "composite" | "synastry") {
        chart_entries_current_source::apply(kind, golden);
        return;
    }
    if kind == "zodiacalrelease" {
        // Preserve the historical Aries L2 trees as explicit inputs. The
        // current implicit Fortune L4 trees are recorded independently in
        // reference-public-zr-defaults.json and tested at the same entry.
        let mut converted = 0;
        for case in golden["cases"].as_array_mut().unwrap() {
            if case["status"] == 200 && case["request"]["params"].get("options").is_none() {
                let first = &case["response"]["result"]["zr"][0];
                assert_eq!(first["sign"], "Aries", "{}", case["id"]);
                let second = &first["sublevel"][0];
                assert_eq!(second["level"], 2, "{}", case["id"]);
                assert!(second.get("sublevel").is_none(), "{}", case["id"]);
                let options = json!({"startSign": "Aries", "stopLevelIdx": 1});
                case["request"]["params"]["options"] = options.clone();
                case["response"]["params"]["options"] = options;
                converted += 1;
            }
        }
        assert_eq!(converted, 24);
    }
    if kind == "chart3d" {
        // Historical BFF fixtures used an implicit 96-point grid. Replay
        // those exact calculation conditions as an explicit option; the
        // current raw Windows default (128) has its own endpoint regression.
        for case in golden["cases"].as_array_mut().unwrap() {
            if case["status"] == 200 && case["request"]["params"]["options"].get("orbitSamples").is_none() {
                let result = &case["response"]["result"];
                let orbit = result["orbits"].as_object().unwrap().values().find(|orbit| orbit["closed"] == true);
                assert!(orbit.is_some_and(|orbit| orbit["samples"].as_array().is_some_and(|rows| rows.len() == 96)),
                        "Unreviewed historical sampling for {}", case["id"]);
                case["request"]["params"]["options"]["orbitSamples"] = json!(96);
            }
        }
    }
    final_components::apply_kind(kind, golden);
    apply_current_domain_terms(kind, golden);
    kinastro_current_source::apply(kind, golden);
    if kind == "xianqin" {
        for case in golden["cases"].as_array_mut().unwrap() {
            if case["status"] == 200 {
                let id = case["id"].as_str().unwrap().to_owned();
                let params = case["request"]["params"].clone();
                xianqin_v315_projection::apply("bff", &id, &params, &mut case["response"]["result"]);
            }
        }
    }
    if matches!(kind, "wangji" | "shaozi" | "tieban") {
        for case in golden["cases"].as_array_mut().unwrap() {
            if case["status"] == 200 {
                kin_calendar_current_source::apply(kind, &mut case["response"]["result"]);
            }
        }
    }
    apply_current_analysis_source(kind, golden);
    apply_current_arc_source(kind, golden);
    apply_current_india_source(kind, golden);
    base_current_source::apply(kind, golden);
    final_astrology_java::apply(kind, golden);
    chart_entries_current_source::apply_archived_domains(kind, golden);
    v3161_source::apply(kind, golden);
}
