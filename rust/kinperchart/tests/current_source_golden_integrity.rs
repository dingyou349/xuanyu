//! Check that current-source overlays retain the old inputs and fail closed.
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;

use flate2::read::GzDecoder;
use serde_json::{json, Value};

fn old(kind: &str) -> Value {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("server-rs")
        .join("tests")
        .join("goldens")
        .join(format!("{kind}.json.gz"));
    serde_json::from_reader(GzDecoder::new(std::fs::File::open(path).unwrap())).unwrap()
}

fn case<'a>(fixture: &'a Value, id: &str) -> &'a Value {
    fixture["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|case| case["id"] == id)
        .unwrap()
}

#[test]
fn all_original_inputs_are_present_with_only_recorded_changes() {
    for (kind, count) in [
        ("astrology", 25),
        ("synastry", 18),
        ("profection", 28),
        ("solararc", 25),
    ] {
        let original = old(kind);
        let current = current_source_goldens::load(kind);
        assert_eq!(original["cases"].as_array().unwrap().len(), count);
        assert_eq!(current["cases"].as_array().unwrap().len(), count);
        for (before, after) in original["cases"]
            .as_array()
            .unwrap()
            .iter()
            .zip(current["cases"].as_array().unwrap())
        {
            assert_eq!(before["id"], after["id"]);
            assert_eq!(before["request"], after["request"]);
        }
    }
    let original = old("astrology");
    let current = current_source_goldens::load("astrology");
    assert_eq!(
        case(&original, "b17")["response"]["result"]["chart"]["timerStar"],
        "Venus"
    );
    assert_eq!(
        case(&current, "b17")["response"]["result"]["chart"]["timerStar"],
        "Venus"
    );
    assert_eq!(
        current_source_goldens::marked_timer_star(case(&current, "b17")),
        "Sun"
    );
    assert_eq!(
        case(&original, "b01")["response"]["result"]["receptions"],
        case(&current, "b01")["response"]["result"]["receptions"]
    );
    assert_ne!(
        case(&original, "b01")["response"]["result"]["declParallel"],
        case(&current, "b01")["response"]["result"]["declParallel"]
    );
}

#[test]
fn changed_input_old_value_and_object_identity_are_rejected() {
    let fixture = current_source_goldens::source("astrology");
    let first = fixture["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|case| case["group"] == "astrology")
        .unwrap();
    let patches = first["patches"].as_array().unwrap();

    let mut changed = old("astrology");
    changed["cases"][0]["request"]["params"]["date"] = json!("2001-01-01");
    assert!(std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        current_source_goldens::apply("astrology", &mut changed, fixture, 25)
    }))
    .is_err());

    let mut changed = old("astrology");
    let path = patches
        .iter()
        .find(|patch| patch["op"] == "replace")
        .unwrap()["path"]
        .as_str()
        .unwrap();
    *changed["cases"][0]["response"]["result"]
        .pointer_mut(path)
        .unwrap() = Value::Null;
    assert!(std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        current_source_goldens::apply("astrology", &mut changed, fixture, 25)
    }))
    .is_err());

    let mut changed = old("astrology");
    let patch = patches
        .iter()
        .find(|patch| patch.get("objectPath").is_some())
        .unwrap();
    let parent = patch["objectPath"].as_str().unwrap();
    let key = patch["objectIdKey"].as_str().unwrap();
    changed["cases"][0]["response"]["result"]
        .pointer_mut(parent)
        .unwrap()[key] = json!("wrong-id");
    assert!(std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        current_source_goldens::apply("astrology", &mut changed, fixture, 25)
    }))
    .is_err());
}

#[test]
fn predictive_object_identity_is_checked_against_recorded_source() {
    let fixture = current_source_goldens::source("profection");
    let mut changed = old("profection");
    // This changes no compared numerical field; the source identity digest must
    // still reject substituting a different object at the same array position.
    changed["cases"][0]["response"]["result"]["chart"]["objects"][1]["id"] = json!("wrong-id");
    assert!(std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        current_source_goldens::apply("profection", &mut changed, fixture, 28)
    }))
    .is_err());
}
