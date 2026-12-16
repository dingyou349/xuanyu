//! Narrow, source-recorded changes for the three existing Beiji AI inputs.
//! The old oracle and the full section/snapshot assertions remain intact.
use flate2::read::GzDecoder;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::sync::OnceLock;
#[path = "json_numeric_equal.rs"]
mod json_numeric_equal;

const OLD_SHA: &str = "215458db6b6201d1591a0d310592af7d9797a499bb9ca757deabf98300eba88c";
const RECORDING_SHA: &str = "39a026765c6d25e16597139a4f873fe079af53fd24cf63020708e8ad7badb9d7";
const RECORDER_SHA: &str = "024924c6612cd01ce80d8ca9803197bf8e82456f248ff6088029676d48ff53c2";

fn recording() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let old = include_bytes!("../../../../web/tests/fixtures/ai-kinastro-mount-v313-oracle.json");
        assert_eq!(format!("{:x}", Sha256::digest(old)), OLD_SHA, "historical AI oracle changed");
        let bytes = include_bytes!("../../test-data/ai-kinastro-beiji-current-source.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)), RECORDING_SHA, "source recording changed");
        let source: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("decode Beiji source recording");
        assert_eq!(source["originalFixtureSha256"], OLD_SHA);
        assert_eq!(source["recorderSha256"], RECORDER_SHA);
        assert_eq!(source["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
        assert_eq!(source["sourceBuildVerified"], false);
        // The original recorder intentionally stopped on two differences per
        // case. They are reviewed and checked below, not silently discarded.
        assert_eq!(source["unexpectedCount"], 6);
        assert_eq!(source["cases"].as_array().unwrap().len(), 3);
        source
    })
}

fn replace_exactly(text: String, from: &str, to: &str, count: usize) -> String {
    assert_eq!(text.matches(from).count(), count, "unexpected snapshot context: {from}");
    text.replace(from, to)
}

pub(super) fn apply(index: usize, case: &mut Value) {
    if !(24..=26).contains(&index) { return; }
    let sample = &recording()["cases"][index - 24];
    assert_eq!(sample["index"].as_u64(), Some(index as u64));
    assert_eq!(case["kind"], "beiji");
    assert_eq!(sample["kind"], case["kind"]);
    assert_eq!(sample["params"], case["params"], "source input changed");
    assert_eq!(sample["options"], case["options"], "source options changed");
    assert_eq!(case["params"]["zone"], "+08:00");
    assert_eq!(sample["request"]["zone"], case["params"]["zone"]);
    assert_eq!(sample["httpStatus"], 200);
    let raw = sample["responseText"].as_str().expect("complete raw source response");
    assert_eq!(format!("{:x}", Sha256::digest(raw.as_bytes())), sample["responseSha256"].as_str().unwrap());
    let body: Value = serde_json::from_str(raw).expect("parse raw source response");
    json_numeric_equal::assert_same(&body, &sample["body"], "/body");
    assert_eq!(body["ResultCode"], 0);
    let result = &body["Result"];

    let complete_section = if index == 24 { 7 } else { 6 };
    let expected_paths: BTreeSet<String> = [
        "/pan/sections/3/rows/0/value".to_string(),
        "/pan/sections/3/rows/8/value".to_string(),
        format!("/pan/sections/{complete_section}/rows/0/value"),
        format!("/pan/sections/{complete_section}/rows/14/value"),
    ].into_iter().collect();
    let mut seen = BTreeSet::new();
    for patch in sample["patches"].as_array().expect("recorded palace changes") {
        let pointer = patch["path"].as_str().unwrap();
        assert!(expected_paths.contains(pointer) && seen.insert(pointer.to_owned()), "unexpected or duplicate source path {pointer}");
        let before = patch["before"].as_str().unwrap();
        assert!(before.starts_with("干宫 · 码 "), "not a palace label: {pointer}");
        let after = format!("乾{}", &before["干".len()..]);
        assert_eq!(patch["after"], after);
        assert_eq!(result.pointer(pointer.strip_prefix("/pan").unwrap()), Some(&patch["after"]));
        let old = case.pointer_mut(pointer).expect("historical palace field exists");
        assert_eq!(*old, patch["before"], "old palace field changed: {pointer}");
        *old = patch["after"].clone();
    }
    assert_eq!(seen, expected_paths, "missing recorded palace changes");

    let unexpected = sample["unexpected"].as_array().expect("reviewed additional changes");
    assert_eq!(unexpected.len(), 2);
    let by_path = |path: &str| unexpected.iter().find(|entry| entry["path"] == path).expect("reviewed source difference");
    let timezone = by_path("/pan/sections/0/rows/2/value");
    assert_eq!(timezone["before"], "UTC+8");
    assert_eq!(timezone["after"], "UTC+08:00");
    assert_eq!(case["pan"]["sections"][0]["rows"][2]["label"], "时区");
    assert_eq!(case.pointer("/pan/sections/0/rows/2/value"), Some(&timezone["before"]));
    assert_eq!(result.pointer("/sections/0/rows/2/value"), Some(&timezone["after"]));
    assert_eq!(result["timezoneText"], timezone["after"]);
    case["pan"]["sections"][0]["rows"][2]["value"] = timezone["after"].clone();

    let snapshot = by_path("/snapshot");
    assert_eq!(case["snapshot"], snapshot["before"]);
    let mut expected = snapshot["before"].as_str().unwrap().to_owned();
    expected = replace_exactly(expected, "时区：UTC+8\n", "时区：UTC+08:00\n", 1);
    expected = replace_exactly(expected, "父母属相寿亡：干宫 · 码 ", "父母属相寿亡：乾宫 · 码 ", 2);
    expected = replace_exactly(expected, "子息：干宫 · 码 ", "子息：乾宫 · 码 ", 2);
    assert_eq!(snapshot["after"], expected, "unreviewed snapshot text changed");
    assert_eq!(result["snapshot"], snapshot["after"]);
    case["snapshot"] = snapshot["after"].clone();

    // Every field originally compared by this test must still match the full
    // independent result; only the reviewed values above were overlaid.
    for (key, expected) in case["pan"].as_object().unwrap() {
        json_numeric_equal::assert_same(result.get(key).expect("source field exists"), expected, key);
    }
}
