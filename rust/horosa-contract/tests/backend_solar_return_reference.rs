//! Solar-return time and location for the original BFF requests.
//!
//! The fixture holds all 22 independent current Python handler responses,
//! their original BFF requests, reconstructed controller inputs, and hashes.
//! The Java predictive controller passes these response fields through; this
//! test does not claim to compare the whole Java/BFF envelope.
use flate2::read::GzDecoder;
use serde_json::Value;

#[test]
fn solar_return_dates_and_locations_match_current_source_for_original_requests() {
    let bytes = include_bytes!("../test-data/backend-solar-return-current-source.json.gz");
    let fixture: Value = serde_json::from_reader(GzDecoder::new(&bytes[..]))
        .expect("current solar-return source recording");
    assert_eq!(fixture["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    assert_eq!(fixture["swissephVersion"], "2.10.03");
    let cases = fixture["cases"].as_array().expect("recorded cases");
    assert_eq!(cases.len(), 22, "retain every original solar-return request");
    for id in ["b04", "b01-t1", "b01-t2", "b01-tloc"] {
        assert!(cases.iter().any(|case| case["id"] == id), "missing source case {id}");
    }

    let paths = [
        "/date", "/pos/lat", "/pos/lon", "/dirParams/date", "/dirParams/time",
        "/dirParams/zone", "/dirParams/lat", "/dirParams/lon", "/dirParams/hsys",
        "/dirParams/zodiacal", "/dirParams/siderealAyanamsa",
    ];
    let mut differences = Vec::new();
    for case in cases {
        let id = case["id"].as_str().expect("case id");
        assert_eq!(case["ok"], true, "source case {id} must have succeeded");
        let validated = horosa_contract::validate(&case["oldRequest"])
            .unwrap_or_else(|error| panic!("{id}: invalid original BFF request: {error:?}"));
        let actual = match horosa_contract::calculate_legacy_at(&validated, (2026, 10, 23)) {
            Ok(result) => result,
            Err(error) => {
                differences.push(format!("{id}: unexpected error {error:?}"));
                continue;
            }
        };
        let expected = &case["pythonResponse"];
        for path in paths {
            let expected = expected.pointer(path).unwrap_or_else(|| panic!("{id}: source lacks {path}"));
            match actual.pointer(path) {
                Some(found) if found == expected => {}
                Some(found) => differences.push(format!("{id} {path}: {found} != source {expected}")),
                None => differences.push(format!("{id}: result lacks {path}")),
            }
        }
    }
    assert!(differences.is_empty(), "solar-return source differences:\n{}", differences.join("\n"));
}
