use serde_json::Value;
use std::collections::BTreeMap;

type EventKey = (String, String, String);

fn source_cases() -> Value {
    super::geometry_v314_tests::upgraded_fixture("primary-mundane-alcabitius",
        include_str!("../test-data/primary-mundane-alcabitius-v313.json"))
}

fn grouped(rows: &[Value]) -> BTreeMap<EventKey, Vec<(f64, String)>> {
    let mut out: BTreeMap<EventKey, Vec<(f64, String)>> = BTreeMap::new();
    for row in rows {
        let key = (row[1].as_str().unwrap().into(), row[2].as_str().unwrap().into(), row[3].as_str().unwrap().into());
        out.entry(key).or_default().push((row[0].as_f64().unwrap(), row[4].as_str().unwrap().into()));
    }
    for values in out.values_mut() { values.sort_by(|a,b| a.0.total_cmp(&b.0)); }
    out
}

pub(crate) fn assert_rows(name: &str, got: &[Value], expected: &[Value]) {
    assert_eq!(got.len(), expected.len(), "{name} event count");
    let got = grouped(got);
    let expected = grouped(expected);
    assert_eq!(got.len(), expected.len(), "{name} event keys");
    for (key, want) in expected {
        let actual = got.get(&key).unwrap_or_else(|| panic!("{name} missing {key:?}"));
        assert_eq!(actual.len(), want.len(), "{name} {key:?} recurrence count");
        for ((arc, date), (want_arc, want_date)) in actual.iter().zip(want) {
            assert!((arc-want_arc).abs() < 1e-7, "{name} {key:?}: {arc} != {want_arc}");
            assert_eq!(date, &want_date, "{name} {key:?} date");
        }
    }
}

fn assert_cases(names: &[&str]) {
    let fixture = source_cases();
    for name in names {
        let case = fixture["cases"].as_array().unwrap().iter().find(|c| c["name"] == *name).unwrap();
        let actual = super::compute(&case["params"]).expect(name);
        assert_rows(name, actual["pdlist"].as_array().unwrap(), case["rows"].as_array().unwrap());
    }
}

#[test]
fn v313_alcabitius_mundane_defaults() {
    assert_cases(&["default-hangzhou", "default-sydney", "default-sidereal", "default-bce",
                   "only-conjunction", "without-conjunction", "direct", "converse", "recurrent"]);
}

#[test]
fn v313_alcabitius_mundane_extended_points_and_parallels() {
    assert_cases(&["extensions", "extras"]);
}

#[test]
fn v313_alcabitius_mundane_geometry_and_direction_options() {
    assert_cases(&["classic", "neo", "neo-right", "left"]);
}

#[test]
fn v313_alcabitius_mundane_extra_options() {
    assert_cases(&["ignored-significator-latitude", "ignored-promissor-latitude", "ignored-both-latitudes",
        "true-position", "lunar-parallax", "true-and-parallax", "neo-regressive-sun",
        "nonconjunction-extensions", "stars", "lots-and-syzygy"]);
}

#[test]
fn v313_alcabitius_mundane_polar_and_sect_edges() {
    assert_cases(&["seconds-coordinates", "polar-north", "polar-south",
        "dawn-ptolemy5-true-position", "dawn-apparent-true-position"]);
}

#[test]
fn v313_alcabitius_mundane_sky_uses_the_same_rows() {
    let fixture = source_cases();
    let case = fixture["cases"].as_array().unwrap().iter().find(|c| c["name"] == "default-hangzhou").unwrap();
    let actual = crate::astro_primary_sky_geometry::compute(&case["params"]).unwrap();
    let rows: Vec<Value> = actual["rows"].as_array().unwrap().iter().map(|r| serde_json::json!([
        r["arc"], r["prom"], r["sig"], r["cat"], r["date"]
    ])).collect();
    assert_rows("sky", &rows, case["rows"].as_array().unwrap());
}
