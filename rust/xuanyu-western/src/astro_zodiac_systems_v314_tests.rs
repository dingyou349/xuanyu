use super::transform_v314_tests::assert_reference;
use serde_json::Value;
use std::sync::OnceLock;

static FIXTURE: OnceLock<Value> = OnceLock::new();
fn fixture() -> &'static Value {
    FIXTURE.get_or_init(|| {
        serde_json::from_str(include_str!("../test-data/zodiac-systems-v314.json")).unwrap()
    })
}

#[test]
fn zodiac_systems_all_versions_match_full_reference() {
    let mut failures = Vec::new();
    for case in fixture()["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let outcome = std::panic::catch_unwind(|| {
            let actual = super::zodiacsystems(&case["params"])
                .unwrap_or_else(|error| panic!("{name}: {error}"));
            assert_reference(name, &actual, &case["result"]);
            for key in ["rows", "around", "year"] {
                let ids = |value: &Value| {
                    value[key]
                        .as_array()
                        .unwrap()
                        .iter()
                        .map(|row| row["id"].as_str().unwrap().to_owned())
                        .collect::<Vec<_>>()
                };
                assert_eq!(
                    ids(&actual),
                    ids(&case["result"]),
                    "{name}.{key}: source order"
                );
            }
        });
        if outcome.is_err() {
            failures.push(name);
        }
    }
    assert!(
        failures.is_empty(),
        "Reference mismatches: {}",
        failures.join(", ")
    );
}

#[test]
fn zodiac_division_edges_match_reference() {
    use super::zodiac_systems_v314 as kernel;
    let data = fixture();
    for (i, case) in data["boundaries"]["locations"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
    {
        let version = kernel::catalog()
            .versions
            .iter()
            .find(|v| v.key == case["version"].as_str().unwrap())
            .unwrap();
        let (index, deg, equal) = kernel::locate(
            version,
            case["lon"].as_f64().unwrap(),
            case["jd"].as_f64().unwrap(),
        );
        assert_reference(
            &format!("locations[{i}]"),
            &serde_json::json!({"index":index,"deg":deg,"equalDeg":equal}),
            &serde_json::json!({"index":case["index"],"deg":case["deg"],"equalDeg":case["equalDeg"]}),
        );
    }
    for (i, case) in data["boundaries"]["houses13"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
    {
        let asc = case["asc"].as_f64().unwrap();
        assert_reference(
            &format!("houses13[{i}].cusps"),
            &serde_json::json!(kernel::thirteen_cusps(asc)),
            &case["cusps"],
        );
        assert_reference(
            &format!("houses13[{i}]"),
            &kernel::thirteen_house(case["lon"].as_f64().unwrap(), asc),
            &case["result"],
        );
    }
}

#[test]
fn zodiac_iau_boundaries_and_j2000_coordinates_match_reference() {
    use super::zodiac_systems_v314 as kernel;
    let data = fixture();
    for (i, case) in data["boundaries"]["iau"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
    {
        assert_eq!(
            kernel::constellation(case["ra"].as_f64().unwrap(), case["dec"].as_f64().unwrap()),
            case["con"].as_str().unwrap(),
            "IAU boundary {i}"
        );
    }
    let session = xuanyu_ephe::EphemerisSession::new(None).unwrap();
    for (i, case) in data["boundaries"]["equatorial"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
    {
        let (ra, dec) = kernel::point_equatorial(
            &session,
            case["jd"].as_f64().unwrap(),
            case["lon"].as_f64().unwrap(),
            case["lat"].as_f64().unwrap(),
            case["eps"].as_f64().unwrap(),
        );
        assert_reference(
            &format!("equatorial[{i}]"),
            &serde_json::json!({"ra":ra,"dec":dec}),
            &serde_json::json!({"ra":case["ra"],"dec":case["dec"]}),
        );
    }
    for (i, case) in data["boundaries"]["centers"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
    {
        assert_reference(
            &format!("centers[{i}]"),
            &serde_json::json!(kernel::galactic_center(
                &session,
                case["jd"].as_f64().unwrap()
            )),
            &case["lon"],
        );
    }
}
