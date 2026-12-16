//! Replay the source-confirmed v3.15 differences on complete historical results.
use flate2::read::GzDecoder;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

pub const PYTHON_BASE: &str = "backend-modern-relative-original.json.gz";
pub const PYTHON_SCOPED: &str = "backend-modern-relative-scoped-python-original.json.gz";
pub const PYTHON_ERA: &str = "backend-modern-relative-era-python-original.json.gz";
pub const PYTHON_VOC: &str = "backend-modern-relative-voc-python-original.json.gz";
pub const JAVA_BASE: &str = "backend-modern-relative-java-original.json.gz";
pub const JAVA_BOUNDARIES: &str = "backend-modern-relative-java-boundaries-original.json.gz";

fn digest(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

fn is_digest(value: &Value) -> bool {
    value
        .as_str()
        .is_some_and(|text| text.len() == 64 && text.bytes().all(|b| b.is_ascii_hexdigit()))
}

pub fn read_projections(endpoint: &str, bytes: &[u8], fixtures: &[(&str, &[u8], usize)]) -> Value {
    let recorded: Value =
        serde_json::from_reader(GzDecoder::new(bytes)).expect("v3.15 source projections");
    assert_eq!(
        recorded["commit"],
        "b4c252f0d8aa7844c2983baf4bc727f72e2670fc"
    );
    assert_eq!(recorded["referenceVersion"], "v3.15.0");
    assert_eq!(recorded["endpoint"], endpoint);
    assert!(is_digest(&recorded["httpArchiveSha256"]));
    assert_eq!(
        recorded["fixtures"].as_object().unwrap().len(),
        fixtures.len()
    );
    for &(name, fixture, count) in fixtures {
        let rows = &recorded["fixtures"][name];
        assert_eq!(
            rows["sha256"].as_str().unwrap(),
            digest(fixture),
            "historical fixture {name}"
        );
        assert_eq!(
            rows["cases"].as_object().unwrap().len(),
            count,
            "source coverage for {name}"
        );
    }
    recorded
}

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes =
            include_bytes!("../../test-data/backend-modern-relative-v315-projections.json.gz");
        read_projections(
            "/modern/relative",
            bytes,
            &[
                (
                    PYTHON_BASE,
                    include_bytes!("../../test-data/backend-modern-relative-original.json.gz")
                        .as_slice(),
                    27,
                ),
                (
                    PYTHON_SCOPED,
                    include_bytes!(
                        "../../test-data/backend-modern-relative-scoped-python-original.json.gz"
                    )
                    .as_slice(),
                    17,
                ),
                (
                    PYTHON_ERA,
                    include_bytes!(
                        "../../test-data/backend-modern-relative-era-python-original.json.gz"
                    )
                    .as_slice(),
                    4,
                ),
                (
                    PYTHON_VOC,
                    include_bytes!(
                        "../../test-data/backend-modern-relative-voc-python-original.json.gz"
                    )
                    .as_slice(),
                    17,
                ),
                (
                    JAVA_BASE,
                    include_bytes!("../../test-data/backend-modern-relative-java-original.json.gz")
                        .as_slice(),
                    15,
                ),
                (
                    JAVA_BOUNDARIES,
                    include_bytes!(
                        "../../test-data/backend-modern-relative-java-boundaries-original.json.gz"
                    )
                    .as_slice(),
                    6,
                ),
            ],
        )
    })
}

pub fn current_expected(fixture: &str, case: &Value) -> Value {
    let id = case["id"]
        .as_str()
        .or_else(|| case["name"].as_str())
        .expect("source case identifier");
    let mut expected = case["expected"].clone();
    apply_projection(source(), fixture, id, &case["request"], &mut expected);
    expected
}

pub fn case_changes<'a>(source: &'a Value, fixture: &str, id: &str, request: &Value) -> &'a Value {
    let record = &source["fixtures"][fixture]["cases"][id];
    assert_eq!(
        request, &record["request"],
        "v3.15 recording input for {fixture}/{id}"
    );
    assert!(is_digest(&record["referenceResponseSha256"]));
    &record["changes"]
}

pub fn apply_projection(
    source: &Value,
    fixture: &str,
    id: &str,
    request: &Value,
    expected: &mut Value,
) {
    for (path, value) in case_changes(source, fixture, id, request)
        .as_object()
        .expect("source-confirmed paths")
    {
        let relative_path = path
            .strip_prefix("/inner")
            .or_else(|| path.strip_prefix("/outer"))
            .unwrap_or(path);
        let original = expected
            .pointer_mut(path)
            .unwrap_or_else(|| panic!("historical field {fixture}/{id}{path}"));
        match relative_path {
            "/params/pdSyncRev" => {
                assert_eq!(original, "pd_method_sync_v28");
                assert_eq!(value, "pd_method_sync_v29");
            }
            "/declParallel/parallel" => assert!(original.is_array() && value.is_array()),
            _ => {
                let (group, point) = path
                    .strip_prefix('/')
                    .and_then(|path| path.split_once('/'))
                    .expect("source midpoint target path");
                assert!(
                    matches!(group, "inToOutMidpoint" | "outToInMidpoint")
                        && !point.is_empty()
                        && !point.contains('/')
                );
                assert!(original.is_array() && value.is_array());
            }
        }
        assert_ne!(
            original, value,
            "unchanged projection for {fixture}/{id}{path}"
        );
        *original = value.clone();
    }
}
