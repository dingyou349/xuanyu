//! Shared time-zone display projection: four exact HTTP samples and the
//! unchanged, directly executed reference formatter. Only named text fields
//! are updated; the original test assertions continue to compare every field.
use flate2::read::GzDecoder;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;
#[path = "json_numeric_equal.rs"]
mod json_numeric_equal;

const AI_SHA: &str = "215458db6b6201d1591a0d310592af7d9797a499bb9ca757deabf98300eba88c";
const QZ_SHA: &str = "829af70cc4ddf97249ea289323f08e2a0f3c91447bf86677e4061cc148804dd0";
const CIVIL_SHA: &str = "50cc39ccd3909680a9dfbf2ac758d38a0b80e31856ec06cd9cc76c8b743509cc";
const CAPTURE_SHA: &str = "da45031cccf5ba040a9636e75e5fe7fe5f2bad6964167acdbf23a8a0d2cae29d";
const HELPER_SHA: &str = "893a8a7bdb91819a14ff0bd798c6e888ede4447920fdfeddad181e24a2224e2b";

fn checked(bytes: &[u8], hash: &str, label: &str) {
    let actual: String = Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect();
    assert_eq!(actual, hash, "{label} changed");
}

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let ai_bytes = include_bytes!("../../../../web/tests/fixtures/ai-kinastro-mount-v313-oracle.json");
        let qz_bytes = include_bytes!("../data/ai-qizhengkin-mount-v313.json");
        let civil_bytes = include_bytes!("../data/v312-kinastro-civil.json.gz");
        let capture_bytes = include_bytes!("../../test-data/ai-kinastro-timezone-current-source.json.gz");
        let helper_bytes = include_bytes!("../../test-data/kinastro-timezone-helper-current-source.json");
        checked(ai_bytes, AI_SHA, "historical AI fixture");
        checked(qz_bytes, QZ_SHA, "historical qizhengkin fixture");
        checked(civil_bytes, CIVIL_SHA, "historical civil fixture");
        checked(capture_bytes, CAPTURE_SHA, "current HTTP recording");
        checked(helper_bytes, HELPER_SHA, "current source-helper recording");
        let ai: Value = serde_json::from_slice(ai_bytes).unwrap();
        let qz: Value = serde_json::from_slice(qz_bytes).unwrap();
        let capture: Value = serde_json::from_reader(GzDecoder::new(&capture_bytes[..])).unwrap();
        let helper: Value = serde_json::from_slice(helper_bytes).unwrap();
        assert_eq!(capture["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
        assert_eq!(helper["git"]["head"], capture["git"]["head"]);
        assert_eq!(capture["sourceBuildVerified"], false);
        assert_eq!(helper["serviceBuildVerified"], false);
        assert_eq!(capture["oldFixtureHashes"]["kinastro"], AI_SHA);
        assert_eq!(capture["oldFixtureHashes"]["qizhengkin"], QZ_SHA);
        assert_eq!(capture["recorderSha256"], "78f5541791ec81ddcaa494ecd8e5ef8677453a426e95fd9818727233293d82f3");
        assert_eq!(helper["recorderSha256"], "bae2d5afe3d93c4b3ec4869a5b25f3fbda7de275458a7678abee9d087991d436");
        for (path, hash) in helper["sourceHashes"].as_object().unwrap() {
            assert_eq!(capture["sourceHashes"].get(path), Some(hash), "source file changed: {path}");
        }
        for kind in ["beiji", "fendjing", "nanji", "chunzi", "qizhengkin"] {
            assert!(helper["handlers"][kind]["callLine"].as_u64().is_some(), "missing formatter call: {kind}");
        }
        let zones = [
            ("+08:00", "UTC+08:00"), ("+05:30", "UTC+05:30"), ("-03:30", "UTC-03:30"),
            ("-00:00", "UTC+00:00"), ("+00:53", "UTC+00:53"), ("+05:45", "UTC+05:45"),
            ("+00:00", "UTC+00:00"), ("-12:00", "UTC-12:00"), ("+14:00", "UTC+14:00"),
        ];
        let source_zones = helper["cases"].as_array().unwrap();
        assert_eq!(source_zones.len(), zones.len());
        for (case, (input, label)) in source_zones.iter().zip(zones) {
            assert_eq!(case["input"], input);
            assert_eq!(case["label"], label);
        }
        let records = capture["cases"].as_array().unwrap();
        assert_eq!(records.len(), 4);
        for (record, (kind, index)) in records.iter().zip([("fendjing", 0), ("nanji", 4), ("chunzi", 8), ("qizhengkin", 0)]) {
            assert_eq!(record["kind"], kind);
            assert_eq!(record["index"].as_u64(), Some(index as u64));
            let original = if kind == "qizhengkin" { &qz["cases"][index] } else { &ai["cases"][index] };
            assert_eq!(record["params"], original["params"]);
            assert_eq!(record["options"], original["options"]);
            assert_eq!(record["httpStatus"], 200);
            let raw = record["responseText"].as_str().unwrap();
            checked(raw.as_bytes(), record["responseSha256"].as_str().unwrap(), "raw HTTP response");
            let body: Value = serde_json::from_str(raw).unwrap();
            json_numeric_equal::assert_same(&body, &record["body"], "/body");
            assert_eq!(body["ResultCode"], 0);
            let result = &body["Result"];
            assert_eq!(result["timezoneText"], "UTC+08:00");
            let mut sections = original["pan"]["sections"].clone();
            update_sections(&mut sections);
            json_numeric_equal::assert_same(&sections, &result["sections"], "/sections");
            let snapshot = update_snapshot(original["snapshot"].as_str().unwrap());
            assert_eq!(result["snapshot"], snapshot);
            let approved = record["approved"].as_array().unwrap();
            assert_eq!(approved.len(), 2);
            assert!(approved.iter().any(|item| item["path"] == "/pan/sections/0/rows/2/value" && item["before"] == "UTC+8" && item["after"] == "UTC+08:00"));
            assert!(approved.iter().any(|item| item["path"] == "/snapshot" && item["before"] == original["snapshot"] && item["after"] == snapshot));
            // Qizheng's signed-zero and three trigram differences are recorded
            // separately. They are not accepted as time-zone changes.
            let other = record["unexpected"].as_array().unwrap();
            assert_eq!(other.len(), if kind == "qizhengkin" { 5 } else { 0 });
        }
        capture
    })
}

fn update_sections(sections: &mut Value) {
    assert_eq!(sections[0]["title"], "起盘");
    assert_eq!(sections[0]["rows"][2]["label"], "时区");
    assert_eq!(sections[0]["rows"][2]["value"], "UTC+8");
    sections[0]["rows"][2]["value"] = Value::from("UTC+08:00");
}

fn update_snapshot(snapshot: &str) -> String {
    assert_eq!(snapshot.matches("时区：UTC+8\n").count(), 1);
    snapshot.replacen("时区：UTC+8\n", "时区：UTC+08:00\n", 1)
}

pub(super) fn apply_ai(case: &mut Value) {
    let kind = case["kind"].as_str().unwrap_or("qizhengkin");
    if !["fendjing", "nanji", "chunzi", "qizhengkin"].contains(&kind) { return; }
    source();
    assert_eq!(case["params"]["zone"], "+08:00");
    update_sections(&mut case["pan"]["sections"]);
    case["snapshot"] = Value::from(update_snapshot(case["snapshot"].as_str().unwrap()));
}

pub(super) fn apply_civil(case: &Value, expected: &mut Value) {
    let kind = case["request"]["kind"].as_str().unwrap();
    if !["fendjing", "nanji", "chunzi", "qizhengkin"].contains(&kind) { return; }
    source();
    assert_eq!(case["request"]["params"]["zone"], "+08:00");
    assert_eq!(expected["timezoneText"], "UTC+8");
    expected["timezoneText"] = Value::from("UTC+08:00");
    update_sections(&mut expected["sections"]);
    expected["snapshot"] = Value::from(update_snapshot(expected["snapshot"].as_str().unwrap()));
}

pub(super) fn qizheng_record() -> &'static Value {
    &source()["cases"][3]["body"]["Result"]
}

pub(super) fn assert_recorded_sources() {
    let _ = source();
}

/// Replay the v3.15 formatter over unchanged historical dasha objects.
pub(super) fn apply_qizheng_daxian_v315(pan: &mut Value) {
    let current = &pan["qizheng"]["dasha"]["current"];
    if !current.is_object() {
        return;
    }
    static SOURCE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    let capture = SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../../test-data/qizheng-daxian-v315.json");
        let capture: Value = serde_json::from_slice(bytes).expect("v3.15 dasha source capture");
        assert_eq!(capture["sourceCommit"], "b4c252f0d8aa7844c2983baf4bc727f72e2670fc");
        assert_eq!(capture["rows"].as_array().unwrap().len(), 22);
        capture
    });
    let source = capture["rows"].as_array().unwrap().iter()
        .find(|entry| &entry["current"] == current).expect("missing v3.15 dasha source row");
    let text = source["text"].as_str().expect("v3.15 dasha source text");
    let section = pan["sections"].as_array_mut().unwrap().iter_mut()
        .find(|section| section["title"] == "年限").expect("historical dasha section");
    let row = section["rows"].as_array_mut().unwrap().iter_mut()
        .find(|row| row["label"] == "当前大限").expect("historical dasha row");
    let old_line = format!("当前大限：{}\n", row["value"].as_str().unwrap());
    row["value"] = Value::from(text);
    if let Some(snapshot) = pan.get_mut("snapshot") {
        let body = snapshot.as_str().unwrap();
        assert_eq!(body.matches(&old_line).count(), 1, "historical dasha snapshot row");
        *snapshot = Value::from(body.replacen(&old_line, &format!("当前大限：{text}\n"), 1));
    }
}

/// Two source-table identities were observed in the first exact qizheng AI
/// input. Their values are input-independent source data; for other inputs
/// this is an explicit identity-checked projection, not a full HTTP capture.
pub(super) fn apply_qizheng_rule_projection(expected: &mut Value) {
    let current = qizheng_record();
    let reference = &current["qizheng"]["zhangguo"];
    let pattern = &reference["patternsByCategory"]["政余"][7];
    assert_eq!(pattern["pattern_id"], 92);
    assert_eq!(pattern["name"], "通元赋-出乾入坤");
    assert_eq!(pattern["note"], "出乾入坤");
    let old = &mut expected["qizheng"]["zhangguo"]["patternsByCategory"]["政余"][7];
    assert_eq!(old["pattern_id"], 92);
    assert_eq!(old["name"], "通元赋-出干入坤");
    assert_eq!(old["note"], "出干入坤");
    old["name"] = pattern["name"].clone();
    old["note"] = pattern["note"].clone();
    json_numeric_equal::assert_same(old, pattern, "/pattern/92");
    let reading = &reference["readings"][27];
    assert_eq!(reading["entry_id"], 410);
    assert_eq!(reading["description"], "罗在巳宫，出乾入巽，主出入乾坤大格。");
    let mut matches = expected["qizheng"]["zhangguo"]["readings"].as_array_mut().unwrap()
        .iter_mut().filter(|item| item["entry_id"] == 410);
    if let Some(old) = matches.next() {
        assert_eq!(old["description"], "罗在巳宫，出干入巽，主出入乾坤大格。");
        old["description"] = reading["description"].clone();
        json_numeric_equal::assert_same(old, reading, "/reading/410");
        assert!(matches.next().is_none(), "duplicate source reading 410");
    }
}
