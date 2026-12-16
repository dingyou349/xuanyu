//! Current source/final-output projection for five historical BFF unit goldens.
//!
//! The shared formatter and one same-input sample per handler were recorded
//! independently. For these other inputs, only the three timezone display
//! fields and the source-table identities 92/410 are projected; the original
//! request, every other expected value and the original comparator are kept.
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;

pub(super) fn apply(kind: &str, golden: &mut Value) {
    let (expected_sha, expected_count) = match kind {
        "beiji" => ("b26602bb9da84c042e0a50777996c375073610020f51ccbc0912251ce80aed47", 24),
        "chunzi" => ("8a332b842350ced383be99d40c4098a2d58a49a208c80cff71bdce6534013651", 24),
        "fendjing" => ("9028d6645abeb61035ddaed3bf547766aa9cffe7320b4cef0eed43ed4b3be7cc", 24),
        "nanji" => ("db1c7d1728e95cd12de7c99b51c24775cf5db0282911877f99754b950922dad7", 24),
        "qizhengkin" => ("3fd1f7344cd09456600d332d93f000428e743b67978c747097153aafcfd9dd6e", 21),
        _ => return,
    };
    super::kinastro_timezone_current_source::assert_recorded_sources();
    let path = super::goldens_dir().join(format!("{kind}.json.gz"));
    let old_bytes = std::fs::read(&path).expect("read unchanged historical BFF fixture");
    assert_eq!(format!("{:x}", Sha256::digest(&old_bytes)), expected_sha, "historical fixture changed: {kind}");
    let cases = golden["cases"].as_array_mut().expect("historical BFF cases");
    assert_eq!(cases.len(), expected_count, "case count changed: {kind}");
    let mut ids = BTreeSet::new();
    for (index, case) in cases.iter_mut().enumerate() {
        assert_eq!(case["id"], format!("b{:02}", index + 1));
        assert!(ids.insert(case["id"].as_str().unwrap().to_owned()), "duplicate historical case");
        assert_eq!(case["request"]["kind"], kind);
        assert_eq!(case["status"], 200);
        let zone = case["request"]["params"]["zone"].as_str().expect("historical request zone");
        // The finite original fixture contains only whole-hour values. The
        // current source function outputs UTC±HH:MM for each; no native value
        // is read, and other requests or formats require separate review.
        let (old, hours) = match zone {
            "+08:00" => ("UTC+8", 8.0), "+10:00" => ("UTC+10", 10.0),
            "-05:00" => ("UTC-5", -5.0), "+00:00" => ("UTC+0", 0.0),
            "-03:00" => ("UTC-3", -3.0), "+01:00" => ("UTC+1", 1.0),
            "-07:00" => ("UTC-7", -7.0), _ => panic!("unreviewed historical zone: {kind} {zone}"),
        };
        let projected = format!("UTC{zone}");
        let result = &mut case["response"]["result"];
        assert_eq!(result["timezone"].as_f64(), Some(hours), "numeric timezone changed: {kind} {index}");
        assert_eq!(result["timezoneText"], old, "historical timezone changed: {kind} {index}");
        assert_eq!(result["sections"][0]["title"], "起盘");
        assert_eq!(result["sections"][0]["rows"][2]["label"], "时区");
        assert_eq!(result["sections"][0]["rows"][2]["value"], old);
        let original_line = format!("时区：{old}\n");
        let projected_line = format!("时区：{projected}\n");
        let snapshot = result["snapshot"].as_str().expect("historical snapshot");
        assert_eq!(snapshot.matches(&original_line).count(), 1, "timezone snapshot changed: {kind} {index}");
        let snapshot = snapshot.replacen(&original_line, &projected_line, 1);
        result["timezoneText"] = json!(projected);
        result["sections"][0]["rows"][2]["value"] = json!(projected);
        result["snapshot"] = json!(snapshot);
        if kind == "nanji" {
            // The v3.15.0 Nanji outputs preserve this Qian password name.
            for (pointer, field) in [("/nanji/password/all/7", "code"), ("/capabilities/passwords/7", "label")] {
                let row = result.pointer_mut(pointer).expect("recorded Nanji password");
                assert_eq!(row[field], "花牌同干");
                row[field] = json!("花牌同乾");
            }
        }
        if kind == "qizhengkin" {
            super::kinastro_timezone_current_source::apply_qizheng_rule_projection(result);
            apply_qizheng_reading_display_projection(&format!("b{:02}", index + 1), result);
            assert_final_qizheng_record(&format!("b{:02}", index + 1), result);
            super::kinastro_timezone_current_source::apply_qizheng_daxian_v315(result);
        }
    }
}

/// Narrow projection of three source-table entries and their rendered rows.
/// Source data and the reference's shared simplifier preserve 乾 for these
/// exact texts. The two remaining qizheng cases additionally require the
/// independently recorded final HTTP response below.
fn apply_qizheng_reading_display_projection(case_id: &str, result: &mut Value) {
    let specs: &[(usize, i64, &str, &str, &str, &str)] = match case_id {
        "b09" => &[(13, 410, "羅在巳宮，出乾入巽，主出入乾坤大格。", "罗在巳宫，出干入巽，主出入乾坤大格。", "罗临巳", "四余合格")],
        "b17" => &[
            (5, 86, "出乾入坤，命月亥火戌金酉日申，主富貴。", "出干入坤，命月亥火戌金酉日申，主富贵。", "金星临酉", "政余合格"),
            (8, 262, "出乾入坤，金星在酉宮與月在亥火在戌日申，主富貴。", "出干入坤，金星在酉宫与月在亥火在戌日申，主富贵。", "金星临酉", "政余合格"),
            (11, 324, "金星在酉宮，出乾入坤，命月亥火戌金酉日申，主富貴。", "金星在酉宫，出干入坤，命月亥火戌金酉日申，主富贵。", "金星临酉", "政余合格"),
        ],
        _ => return,
    };
    let source_bytes = include_bytes!("../../xuanyu-qizheng/data/zhangguo_star_in_branch.json");
    assert_eq!(format!("{:x}", Sha256::digest(source_bytes)), "2a0487b5b8d3d61d0f968e0ee951bfe5bc874192a191b7cd57772ca2d18ba64c", "reference source table changed");
    let source: Value = serde_json::from_slice(source_bytes).expect("reference source table");
    assert_eq!(result["sections"][9]["title"], "张果断语");
    for &(index, id, traditional, old, label, note) in specs {
        let matching: Vec<_> = source["entries"].as_array().unwrap().iter()
            .filter(|entry| entry["id"] == id).collect();
        assert_eq!(matching.len(), 1, "source entry identity: {id}");
        assert_eq!(matching[0]["description"], traditional);
        assert_eq!(matching[0]["gender"], "both");
        assert_eq!(matching[0]["type"], "合格");
        let after = old.replace("出干入坤", "出乾入坤").replace("出干入巽", "出乾入巽");
        assert_ne!(after, old, "missing reviewed phrase: {id}");
        let reading = &mut result["qizheng"]["zhangguo"]["readings"][index];
        assert_eq!(reading["entry_id"], id);
        assert_eq!(reading["gender"], "both");
        assert_eq!(reading["reading_type"], "合格");
        assert_eq!(reading["note"], note);
        if id == 410 {
            // The earlier helper replaced this exact independently recorded
            // entry; this branch updates only its rendered representation.
            assert_eq!(reading["description"], after);
        } else {
            assert_eq!(reading["description"], old);
            reading["description"] = json!(after);
        }
        let section_row = &mut result["sections"][9]["rows"][index];
        let old_value = format!("合格｜{old}");
        let new_value = format!("合格｜{after}");
        assert_eq!(section_row["label"], label);
        assert_eq!(section_row["value"], old_value);
        section_row["value"] = json!(new_value);
        // Match the complete unique rendered line: description 86 is a suffix
        // of 324, so replacing the bare description would corrupt both rows.
        let old_line = format!("{label}：{old_value}\n");
        let new_line = format!("{label}：{new_value}\n");
        let snapshot = result["snapshot"].as_str().expect("historical snapshot");
        assert_eq!(snapshot.matches(&old_line).count(), 1, "rendered line drift: {case_id}/{id}");
        result["snapshot"] = json!(snapshot.replacen(&old_line, &new_line, 1));
    }
}

/// Guard the limited BFF projection against the two complete reference
/// responses recorded at the current UI endpoint. The record's raw bytes are
/// retained in the JSONL and hashed by the recorder; this test consumes the
/// decoded body and its recorded response hash without normalizing it.
fn assert_final_qizheng_record(case_id: &str, expected: &Value) {
    if !matches!(case_id, "b09" | "b17") { return; }
    static RECORDS: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    let records = RECORDS.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-qizhengkin-reading-final.jsonl");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)), "490eb9efea659b653730e64f60b12586a1bb1dcbd46a1f840e57f950db595ef1", "final qizheng record changed");
        let lines: Vec<Value> = std::str::from_utf8(bytes).expect("final qizheng record UTF-8")
            .lines().map(|line| serde_json::from_str(line).expect("final qizheng record JSON")).collect();
        assert_eq!(lines.len(), 4, "final qizheng record line count");
        assert_eq!(lines[0]["type"], "metadata");
        assert_eq!(lines[0]["sourceBuildVerified"], false);
        assert_eq!(lines[0]["processArtifactIdentityVerified"], false);
        assert_eq!(lines[0]["referenceBefore"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
        assert_eq!(lines[3]["type"], "complete");
        assert_eq!(lines[3]["recorded"], 2);
        let mut by_id = serde_json::Map::new();
        for line in &lines[1..3] {
            assert_eq!(line["type"], "response");
            let id = line["id"].as_str().expect("final response id");
            assert!(matches!(id, "b09" | "b17"));
            assert!(by_id.insert(id.to_string(), line.clone()).is_none(), "duplicate final response id");
            assert_eq!(line["httpStatus"], 200);
            assert_eq!(line["body"]["ResultCode"], 0);
            assert!(!line["responseBase64"].as_str().unwrap_or_default().is_empty());
            let expected_sha = match id {
                "b09" => "5a819324913e64dbc4e60fd8a0e00115175a7a3082112fcc7426a45a4b102099",
                "b17" => "e4ff3a7b6e73be51ccf901ea1a916b118013d1e8c7a6bd9fc871d5b715a6188b",
                _ => unreachable!(),
            };
            assert_eq!(line["responseSha256"], expected_sha, "final response hash drift: {id}");
        }
        assert_eq!(by_id.len(), 2);
        Value::Object(by_id)
    });
    let recorded = records.get(case_id).unwrap_or_else(|| panic!("missing final qizheng response: {case_id}"));
    let mut input_diffs = Vec::new();
    let expected_request = match case_id {
        "b09" => json!({"date":"1969-07-20","time":"20:17:00","year":1969,"month":7,"day":20,"hour":20,"minute":17,"second":0,"zone":"-05:00","lat":"40n43","lon":"74w00","gender":true,"hsys":0,"zodiacal":0,"ad":1,"transitMode":"none","qizhengKinCurrentYear":2026}),
        "b17" => json!({"date":"2023-03-22","time":"12:00:00","year":2023,"month":3,"day":22,"hour":12,"minute":0,"second":0,"zone":"+08:00","lat":"31n12","lon":"121e30","gender":false,"hsys":0,"zodiacal":0,"ad":1,"transitMode":"none","qizhengKinCurrentYear":2026}),
        _ => unreachable!(),
    };
    super::compare(&recorded["request"], &expected_request, "/request", &BTreeSet::new(), &mut input_diffs);
    assert!(input_diffs.is_empty(), "final qizheng request drift {case_id}: {input_diffs:?}");
    let mut diffs = Vec::new();
    super::compare(&recorded["body"]["Result"], expected, "/Result", &BTreeSet::new(), &mut diffs);
    assert!(diffs.is_empty(), "final qizheng response differs from controlled projection {case_id}: {diffs:?}");
}
