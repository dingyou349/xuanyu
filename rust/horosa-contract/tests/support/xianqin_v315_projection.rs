//! Apply the four captured v3.15 presentation rows to archived full-result fixtures.
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

const LABELS: [&str; 4] = ["贵格", "贱格", "福禄上格", "贫贱下命"];

fn source() -> &'static Value {
    static CAPTURE: OnceLock<Value> = OnceLock::new();
    CAPTURE.get_or_init(|| {
        let value: Value = serde_json::from_str(include_str!("../fixtures/ai-xianqin-reference-v315.json"))
            .expect("pinned Xianqin reference");
        assert_eq!(value["source"]["commit"], "b4c252f0d8aa7844c2983baf4bc727f72e2670fc");
        for (key, history, count) in [
            ("civil", include_bytes!("../data/v312-kinastro-civil.json.gz").as_slice(), 2),
            ("bff", include_bytes!("../../../server-rs/tests/goldens/xianqin.json.gz").as_slice(), 21),
        ] {
            let group = &value["historicalProjections"][key];
            assert_eq!(
                format!("{:x}", Sha256::digest(history)),
                group["historicalFixtureSha256"].as_str().unwrap(),
                "historical Xianqin {key} fixture",
            );
            assert_eq!(group["cases"].as_array().unwrap().len(), count);
        }
        value
    })
}

pub(super) fn apply(group: &str, id: &str, params: &Value, expected: &mut Value) {
    let recording = source()["historicalProjections"][group]["cases"].as_array().unwrap().iter()
        .find(|case| case["id"] == id).unwrap_or_else(|| panic!("no reference Xianqin {group}/{id}"));
    for (key, value) in recording["params"].as_object().unwrap() {
        assert_eq!(params.get(key), Some(value), "reference Xianqin input {group}/{id}/{key}");
    }
    let reference_gender = recording["referenceGender"].as_str().unwrap_or(params["gender"].as_str().unwrap());
    assert_eq!(expected["gender"], if reference_gender == "female" { "女" } else { "男" });
    let mut snapshot = expected["snapshot"].as_str().unwrap().to_owned();
    let section = expected["sections"].as_array_mut().unwrap().iter_mut()
        .find(|section| section["title"] == "情性与格局").unwrap();
    let rows = section["rows"].as_array_mut().unwrap();
    for label in LABELS {
        let row = rows.iter_mut().find(|row| row["label"] == label).unwrap();
        let before = format!("{label}：{}\n", row["value"].as_str().unwrap());
        let value = recording["literatureRows"][label].as_str().unwrap();
        assert_eq!(snapshot.matches(&before).count(), 1, "Xianqin snapshot {group}/{id}/{label}");
        snapshot = snapshot.replacen(&before, &format!("{label}：{value}\n"), 1);
        row["value"] = Value::from(value);
    }
    assert_eq!(
        format!("{:x}", Sha256::digest(snapshot.as_bytes())),
        recording["snapshotSha256"].as_str().unwrap(),
        "complete Xianqin reference {group}/{id}",
    );
    expected["snapshot"] = Value::from(snapshot);
}
