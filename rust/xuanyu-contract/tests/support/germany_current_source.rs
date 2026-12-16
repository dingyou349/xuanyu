//! Apply independently recorded v3.15 Germany changes to historical results.
use serde_json::Value;
use std::sync::OnceLock;

fn source() -> &'static Value {
    static DELTA: OnceLock<Value> = OnceLock::new();
    DELTA.get_or_init(|| {
        let source: Value = serde_json::from_str(include_str!(
            "../../test-data/backend-germany-v315-delta.json"
        ))
        .expect("independent v3.15 Germany capture changes");
        assert_eq!(source["version"], "v3.15.0");
        assert_eq!(
            source["tagCommit"],
            "b4c252f0d8aa7844c2983baf4bc727f72e2670fc"
        );
        source
    })
}

pub fn v315_changes(group: &str, name: &str) -> &'static [Value] {
    let changes = &source()["changes"][group];
    let changes = changes.as_object().expect("Germany source group");
    changes.get(name).map_or(&[], |case| {
        case.as_array().expect("source-confirmed changes")
    })
}

pub fn apply_v315_changes(group: &str, name: &str, result: &mut Value) {
    apply_changes(v315_changes(group, name), result);
}

pub fn apply_changes(changes: &[Value], result: &mut Value) {
    for change in changes {
        let path = change["path"].as_str().unwrap();
        let target = result
            .pointer_mut(path)
            .unwrap_or_else(|| panic!("Germany source projection missing historical field {path}"));
        if let Some(value) = change.get("value") {
            *target = value.clone();
        } else {
            let start = change["start"].as_u64().unwrap() as usize;
            let delete = change["delete"].as_u64().unwrap() as usize;
            target.as_array_mut().unwrap().splice(
                start..start + delete,
                change["items"].as_array().unwrap().iter().cloned(),
            );
        }
    }
}
