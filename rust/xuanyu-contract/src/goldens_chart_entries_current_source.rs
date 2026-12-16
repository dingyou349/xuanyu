//! Current Windows results for unchanged historical typed chart requests.
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{path::Path, sync::OnceLock};

fn load(group: &str, sha: &str, count: usize) -> Value {
    let crate_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
    let root = crate_dir.ancestors().nth(2).expect("workspace root");
    let bytes = std::fs::read(root.join(format!("acceptance/reports/chart-entry-{group}-v315.json.gz")))
        .expect("reviewed chart capture");
    assert_eq!(format!("{:x}", Sha256::digest(&bytes)), sha);
    let value: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
        .expect("current Java chart captures");
    assert_eq!(value["referenceRevision"], "b4c252f0d8aa7844c2983baf4bc727f72e2670fc");
    assert_eq!(value["package"]["checkout"]["referenceRevision"], value["referenceRevision"]);
    assert_eq!(value["warmup"]["completedBeforeRequests"], true);
    assert_eq!(value["cases"].as_array().unwrap().len(), count);
    value
}

fn for_each_case(
    kind: &str, golden: &mut Value, reference: &Value, lane: &str, endpoint: &str,
    apply: impl Fn(&mut Value, &Value),
) {
    let archived = std::fs::read(super::goldens_dir().join(format!("{kind}.json.gz")))
        .expect("unchanged archived chart fixture");
    assert_eq!(format!("{:x}", Sha256::digest(&archived)), reference["archivedFixtureSha256"][kind].as_str().unwrap());
    let cases = golden["cases"].as_array_mut().expect("archived chart requests");
    let recorded = reference["cases"].as_array().unwrap().iter().filter(|row| row["kind"] == kind);
    assert_eq!(recorded.clone().count(), cases.len());
    for (old, current) in cases.iter_mut().zip(recorded) {
        assert_eq!(old["id"], current["archiveCase"]);
        assert_eq!(old["request"], current["publicRequest"]);
        assert_eq!(current["endpoint"], endpoint);
        assert_eq!(current["lane"], lane);
        assert_eq!(current["httpStatus"], 200);
        let request = current["requestText"].as_str().expect("completed original request");
        assert_eq!(format!("{:x}", Sha256::digest(request.as_bytes())), current["requestSha256"].as_str().unwrap());
        apply(&mut old["response"]["result"], current);
    }
}

pub(super) fn apply(kind: &str, golden: &mut Value) {
    static RETURNS: OnceLock<Value> = OnceLock::new();
    static RELATIONSHIPS: OnceLock<Value> = OnceLock::new();
    let (reference, endpoint) = match kind {
        "solarreturn" | "lunarreturn" => (RETURNS.get_or_init(|| load("returns",
            "aeace8cd0dfc72ba7ad40d3fd930726036f7eb6a3660f30afb341d1fcc0251a0", 44)), format!("/predict/{kind}")),
        "composite" | "synastry" => (RELATIONSHIPS.get_or_init(|| load("relationships",
            "0f9de23bdb244a3fc973c76d259049545f0f2387f48a22e593a5447f77b477b0", 36)), "/modern/relative".to_owned()),
        _ => unreachable!("no current archived chart evidence for {kind}"),
    };
    for_each_case(kind, golden, reference, "java-direct", &endpoint, |result, current| {
        let response = current["decodedText"].as_str().expect("full decoded response");
        assert_eq!(format!("{:x}", Sha256::digest(response.as_bytes())), current["decodedSha256"].as_str().unwrap());
        let body: Value = serde_json::from_str(response).expect("captured Java response");
        assert_eq!(body["ResultCode"], 0);
        assert!(body["Result"].is_object());
        *result = body["Result"].clone();
    });
}

pub(super) fn apply_archived_domains(kind: &str, golden: &mut Value) {
    static ARCHIVED_DOMAINS: OnceLock<Value> = OnceLock::new();
    let (lane, endpoint, paths): (&str, &str, &[&str]) = match kind {
        "astrology" => ("java-direct", "/chart", &["/params/pdSyncRev", "/declParallel"]),
        "india" => ("java-direct", "/india/chart", &["/jyotish/dasha/mula"]),
        "tieban" => ("python-direct", "/tieban/pan", &["/sections/大运"]),
        _ => return,
    };
    let reference = ARCHIVED_DOMAINS.get_or_init(|| load("archive-domains",
        "5abf4858b8f4da6156416fab803473f2e7b4f21e446315cee8f1fc6e87f9c40a", 63));
    for_each_case(kind, golden, reference, lane, endpoint, |result, current| {
        let fields = current["expected"].as_object().expect("recorded cut of the original result");
        assert_eq!(fields.len(), paths.len());
        for path in paths {
            let observed = &fields[*path];
            if kind == "tieban" {
                // The shared projection updates both the section and its rendered snapshot.
                let section = result["sections"].as_array().unwrap().iter()
                    .find(|section| section["title"] == "大运").expect("archived 大运 section");
                assert_eq!(section, observed, "recorded 铁板大运 for {}", current["archiveCase"]);
            } else {
                *result.pointer_mut(path).expect("archived chart result field") = observed.clone();
            }
        }
    });
}
