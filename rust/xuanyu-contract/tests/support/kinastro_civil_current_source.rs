//! Reviewed changes for six existing historical kinastro inputs.
//! All other historical input and full-result comparisons are retained.
use flate2::read::GzDecoder;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::sync::OnceLock;
#[path = "json_numeric_equal.rs"]
mod json_numeric_equal;

const OLD_SHA: &str = "50cc39ccd3909680a9dfbf2ac758d38a0b80e31856ec06cd9cc76c8b743509cc";
const RECORDING_SHA: &str = "1b5dc1f881e917af1d057bad96d2801d1bbf2ee558381ce281cb8fd4fb1fcfcf";
const RECORDER_SHA: &str = "46ad4cd1b0c6eb6266ec6612f0702a9b5d49c65357fe65f6633c82195a2b69c8";
const IDS: [&str; 6] = [
    "shaozi-1500-02-29-none", "shaozi--0044-03-15-none",
    "tieban-1500-02-29-none", "tieban--0044-03-15-none",
    "beiji-1500-02-29-none", "beiji--0044-03-15-none",
];

fn recording() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let old = include_bytes!("../data/v312-kinastro-civil.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(old)), OLD_SHA, "historical fixture changed");
        let bytes = include_bytes!("../../test-data/v312-kinastro-civil-current-source.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)), RECORDING_SHA, "source recording changed");
        let source: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("decode civil source recording");
        assert_eq!(source["originalFixtureSha256"], OLD_SHA);
        assert_eq!(source["recorderSha256"], RECORDER_SHA);
        assert_eq!(source["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
        assert_eq!(source["sourceBuildVerified"], false);
        assert_eq!(source["unexpectedCount"], 6);
        let cases = source["cases"].as_array().unwrap();
        assert_eq!(cases.len(), IDS.len());
        for (i, item) in cases.iter().enumerate() {
            assert_eq!(item["index"].as_u64(), Some((i + 12) as u64));
            assert_eq!(item["id"], IDS[i]);
        }
        source
    })
}

fn replace_exactly(text: String, from: &str, to: &str, count: usize) -> String {
    assert_eq!(text.matches(from).count(), count, "unexpected snapshot context: {from}");
    text.replace(from, to)
}

pub(super) fn apply(case: &Value, expected: &mut Value) {
    let id = case["id"].as_str().expect("historical case id");
    let Some(index) = IDS.iter().position(|candidate| *candidate == id) else { return; };
    let sample = &recording()["cases"][index];
    assert_eq!(sample["request"], case["request"], "source request changed: {id}");
    assert_eq!(sample["sourceRequest"], case["sourceRequest"], "original reference request changed: {id}");
    assert_eq!(sample["httpStatus"], 200);
    let raw = sample["responseText"].as_str().expect("complete raw source response");
    assert_eq!(format!("{:x}", Sha256::digest(raw.as_bytes())), sample["responseSha256"].as_str().unwrap());
    let body: Value = serde_json::from_str(raw).expect("parse raw source response");
    json_numeric_equal::assert_same(&body, &sample["body"], "/body");
    assert_eq!(body["ResultCode"], 0);
    let result = &body["Result"];

    let paths: Vec<&str> = match index {
        0 => vec!["/sections/2/rows/3/value", "/snapshot"],
        1 => vec![],
        2 | 3 => vec!["/sections/4/rows/6/value", "/snapshot"],
        4 | 5 => vec![
            "/beiji/queries/0/palaceName", "/beiji/queries/7/palaceName",
            "/beiji/queryGroups/family/0/palaceName", "/beiji/queryGroups/family/4/palaceName",
            "/sections/3/rows/0/value", "/sections/3/rows/8/value",
            "/sections/6/rows/0/value", "/sections/6/rows/14/value",
        ],
        _ => unreachable!(),
    };
    let allowed: BTreeSet<_> = paths.into_iter().collect();
    let mut seen = BTreeSet::new();
    for patch in sample["patches"].as_array().expect("recorded changes") {
        let pointer = patch["path"].as_str().unwrap();
        assert!(allowed.contains(pointer) && seen.insert(pointer), "unexpected or duplicate source path {id}{pointer}");
        let before = patch["before"].as_str().unwrap();
        let after = match (index, pointer) {
            (0, "/sections/2/rows/3/value") => { assert_eq!(before, "1（干）"); "1（乾）".to_owned() },
            (0, "/snapshot") => replace_exactly(before.to_owned(), "时位：1（干）", "时位：1（乾）", 1),
            (2 | 3, "/sections/4/rows/6/value") => { assert_eq!(before, "得干初爻"); "得乾初爻".to_owned() },
            (2 | 3, "/snapshot") => replace_exactly(before.to_owned(), "九十六刻：得干初爻", "九十六刻：得乾初爻", 1),
            (4 | 5, path) if path.ends_with("/palaceName") => { assert_eq!(before, "干"); "乾".to_owned() },
            (4 | 5, _) => { assert!(before.starts_with("干宫 · 码 ")); format!("乾{}", &before["干".len()..]) },
            _ => unreachable!(),
        };
        assert_eq!(patch["after"], after, "source change not limited to the named trigram: {id}{pointer}");
        assert_eq!(result.pointer(pointer), Some(&patch["after"]));
        let old = expected.pointer_mut(pointer).expect("historical field exists");
        assert_eq!(*old, patch["before"], "historical field changed: {id}{pointer}");
        *old = patch["after"].clone();
    }
    assert_eq!(seen, allowed, "missing source changes: {id}");

    let unexpected = sample["unexpected"].as_array().unwrap();
    if index < 4 {
        assert!(unexpected.is_empty(), "unreviewed source changes: {id}");
    } else {
        assert_eq!(unexpected.len(), 3);
        let by_path = |path: &str| unexpected.iter().find(|entry| entry["path"] == path).expect("reviewed source difference");
        for pointer in ["/timezoneText", "/sections/0/rows/2/value"] {
            let change = by_path(pointer);
            assert_eq!(change["before"], "UTC+8");
            assert_eq!(change["after"], "UTC+08:00");
            assert_eq!(result.pointer(pointer), Some(&change["after"]));
            let old = expected.pointer_mut(pointer).expect("historical timezone field exists");
            assert_eq!(*old, change["before"]);
            *old = change["after"].clone();
        }
        assert_eq!(expected["sections"][0]["rows"][2]["label"], "时区");
        let change = by_path("/snapshot");
        assert_eq!(expected["snapshot"], change["before"]);
        let mut updated = change["before"].as_str().unwrap().to_owned();
        updated = replace_exactly(updated, "时区：UTC+8\n", "时区：UTC+08:00\n", 1);
        updated = replace_exactly(updated, "父母属相寿亡：干宫 · 码 ", "父母属相寿亡：乾宫 · 码 ", 2);
        updated = replace_exactly(updated, "子息：干宫 · 码 ", "子息：乾宫 · 码 ", 2);
        assert_eq!(change["after"], updated, "unreviewed snapshot text changed: {id}");
        assert_eq!(result["snapshot"], change["after"]);
        expected["snapshot"] = change["after"].clone();
    }
    json_numeric_equal::assert_same(expected, result, id);
}
