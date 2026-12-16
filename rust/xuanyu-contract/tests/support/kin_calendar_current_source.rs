//! v3.15.0 projections for the calendar fields that changed in old captures.
use serde_json::{json, Value};
use std::sync::OnceLock;

fn fixture() -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    FIXTURE.get_or_init(|| {
        let fixture: Value = serde_json::from_str(include_str!(
            "../../test-data/kin-calendar-current-source.json"
        )).unwrap();
        assert_eq!(fixture["sourceCommit"], "b4c252f0d8aa7844c2983baf4bc727f72e2670fc");
        fixture
    })
}

fn snapshot_section(section: &Value) -> String {
    let title = section["title"].as_str().unwrap();
    let mut lines = vec![format!("[{title}]")];
    lines.extend(section["rows"].as_array().unwrap().iter().map(|row| {
        format!("{}：{}", row["label"].as_str().unwrap(), row["value"].as_str().unwrap())
    }));
    lines.join("\n")
}

fn set_section(result: &mut Value, index: usize, current: &Value) {
    let before = &result["sections"][index];
    assert_eq!(before["title"], current["title"]);
    if let Some(snapshot) = result["snapshot"].as_str() {
        let before_text = snapshot_section(before);
        assert_eq!(snapshot.matches(&before_text).count(), 1, "{before_text}");
        result["snapshot"] = json!(snapshot.replacen(&before_text, &snapshot_section(current), 1));
    }
    result["sections"][index] = current.clone();
}

fn apply_wangji(result: &mut Value) {
    use sha2::{Digest, Sha256};

    // Four sections differ from the archived BFF book. The hashes below come
    // from the complete v3.15.0 `/wangji/pan` and `/wangji/classic` responses.
    if result["classics"]["selectedKey"] == "huangji_jingshi_shu" {
        for (index, restored, count, sha) in [
            (152, "千", 1, "129ceae78be9adb8a8e843cd515e063f6849986a4131a8c34a169748059399fc"),
            (154, "千", 1, "8ba44428a9c7b9a35c49ad0d2a0aa2e638709c6207d914d067143487c6d39440"),
            (155, "千", 1, "6365f21e3c8e1f625924ec4388102fa5096504980934cec662eaf5b53d78841e"),
            (161, "乾", 161, "eb14e63dc7b256a66c9d92aaa6dc574dc666c9dc9fce33aa14edf4c94b554def"),
        ] {
            let content = &mut result["classics"]["sections"][index]["content"];
            let before = content.as_str().unwrap();
            assert_eq!(before.matches('干').count(), count);
            let text = before.replace('干', restored);
            assert_eq!(format!("{:x}", Sha256::digest(text.as_bytes())), sha);
            *content = json!(text);
        }
    }
    let source = &fixture()["wangji"];
    if result["dateStr"] != source["request"]["date"] || result["timeStr"] != source["request"]["time"] {
        return;
    }
    if let Some(raw) = result.get_mut("raw") {
        assert_eq!(*raw, source["beforeRaw"]);
        *raw = source["raw"].clone();
    }
    if let Some(text) = result.get_mut("fullText") {
        *text = source["fullText"].clone();
    }
    for (offset, index) in [0, 3].into_iter().enumerate() {
        assert_eq!(result["sections"][index], source["beforeSections"][offset]);
        set_section(result, index, &source["sections"][offset]);
    }
}

fn apply_shaozi(result: &mut Value) {
    let date = result["dateStr"].as_str().unwrap();
    let pillar = result["pillars"][0]["ganzhi"].as_str().unwrap();
    let key = format!("{date}|{pillar}");
    let source = fixture()["shaozi"].get(&key).unwrap_or_else(|| panic!("Missing Shaozi reference for {key}"));
    let section_index = result["sections"].as_array().unwrap().iter()
        .position(|section| section["title"] == "元会运世").unwrap();
    let rows = result["sections"][section_index]["rows"].as_array().unwrap();
    assert_eq!(rows[0]["label"], "推定年份");
    assert_eq!(rows[0]["value"], source["beforeYear"], "{key}");
    assert_eq!(rows[4]["label"], "错误");
    if let Some(full) = result.get_mut("full") {
        assert_eq!(full["yuanhui"]["birth_year"].to_string(), source["beforeYear"].as_str().unwrap());
        full["yuanhui"] = source["yuanhui"].clone();
    }
    set_section(result, section_index, &json!({"title":"元会运世","rows":source["rows"]}));
}

fn apply_tieban(result: &mut Value) {
    // v3.15.0 labels the verse number. Historical Suanpan captures lacked
    // the age and number in the rendered row but kept both in the raw result.
    let suanpan = result["tieban"]["method"] == "suanpan";
    let dayun = result["tieban"]["dayun"].as_array().unwrap();
    let section_index = result["sections"].as_array().unwrap().iter()
        .position(|section| section["title"] == "大运").unwrap();
    let mut section = result["sections"][section_index].clone();
    let rows = section["rows"].as_array_mut().unwrap();
    assert_eq!(rows.len(), dayun.len());
    for (row, raw) in rows.iter_mut().zip(dayun) {
        let (before_number, verse) = row["value"].as_str().unwrap().split_once('｜').unwrap();
        let (label, number) = if suanpan {
            assert_eq!(row["label"], "岁");
            assert!(before_number.is_empty());
            (format!("{}岁", raw["dayun_number"].as_i64().unwrap()), raw["total_number"].as_i64().unwrap())
        } else {
            let number = raw["tiaowen_number"].as_i64().unwrap();
            assert_eq!(before_number, number.to_string());
            (row["label"].as_str().unwrap().to_owned(), number)
        };
        *row = json!({"label": label, "value": format!("条文 {number}｜{verse}")});
    }
    set_section(result, section_index, &section);
}

pub fn apply(kind: &str, result: &mut Value) {
    match kind {
        "wangji" => apply_wangji(result),
        "shaozi" => apply_shaozi(result),
        "tieban" => apply_tieban(result),
        _ => {}
    }
}

pub fn apply_shenyishu(case: &Value, result: &mut Value) {
    let id = case["id"].as_str().unwrap();
    let Some(source) = fixture()["shenyishu"].get(id) else { return };
    assert_eq!(case["request"], source["request"]);
    assert_eq!(result["shenyishu"]["pillars"], source["beforePillars"]);
    for (key, value) in source["after"].as_object().unwrap() {
        assert!(matches!(key.as_str(), "shenyishu" | "sections" | "snapshot"));
        result[key] = value.clone();
    }
}
