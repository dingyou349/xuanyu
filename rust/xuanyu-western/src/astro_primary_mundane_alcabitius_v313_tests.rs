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

pub(crate) fn assert_sky_and_event_case(
    name: &str,
    c: &Value,
    check_frame_and_circles: bool,
    check_sampled_circles: bool,
) {
    let result = crate::astro_primary_sky_geometry::compute(&c["params"]).unwrap();
    let rows: Vec<Value> = result["rows"]
        .as_array()
        .unwrap()
        .iter()
        .map(|r| serde_json::json!([r["arc"], r["prom"], r["sig"], r["cat"], r["date"]]))
        .collect();
    assert_rows(name, &rows, c["rows"].as_array().unwrap());
    let points = result["points"].as_object().unwrap();
    let expected = c["points"].as_object().unwrap();
    assert_eq!(
        points.keys().collect::<Vec<_>>(),
        expected.keys().collect::<Vec<_>>(),
        "{name} point roster"
    );
    if check_frame_and_circles {
        assert_eq!(
            result["circles"].as_object().unwrap().keys().collect::<Vec<_>>(),
            c["circles"].as_object().unwrap().keys().collect::<Vec<_>>(),
            "{name} circle roster"
        );
        for (id, circle) in c["circles"].as_object().unwrap() {
            assert_eq!(result["circles"][id]["type"], circle["type"], "{name} {id} circle type");
            if check_sampled_circles && circle["type"] == "sampled" {
                let actual = result["circles"][id]["points"].as_array().unwrap();
                let expected_circles = circle["points"].as_array().unwrap();
                assert_eq!(actual.len(), expected_circles.len(), "{name} {id} circle segments");
                for (segment, reference) in actual.iter().zip(expected_circles) {
                    let segment = segment.as_array().unwrap();
                    let reference = reference.as_array().unwrap();
                    assert_eq!(segment.len(), reference.len(), "{name} {id} circle samples");
                    for (point, reference) in segment.iter().zip(reference) {
                        for key in ["ra", "decl", "lon", "lat"] {
                            let a = point[key].as_f64().unwrap();
                            let b = reference[key].as_f64().unwrap();
                            assert!((a - b).abs() < 1e-6, "{name} {id} circle {key}: {a} != {b}");
                        }
                    }
                }
            }
        }
        for key in ["armc", "phi", "eps", "epsMean", "jd"] {
            let a = result["frame"][key].as_f64().unwrap();
            let b = c["frame"][key].as_f64().unwrap();
            assert!((a - b).abs() < 1e-7, "{name} frame {key}: {a} != {b}");
        }
    }
    for (id, point) in expected {
        assert_eq!(points[id]["kind"], point["kind"], "{name} {id} kind");
        for key in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
            let a = points[id][key].as_f64().unwrap();
            let b = point[key].as_f64().unwrap();
            assert!((a - b).abs() < 1e-7, "{name} {id} {key}: {a} != {b}");
        }
    }
    let row = c["rows"]
        .as_array()
        .unwrap()
        .iter()
        .find(|r| {
            r[1].as_str().unwrap().contains("Moon")
                && expected.contains_key(r[1].as_str().unwrap())
                && expected.contains_key(r[2].as_str().unwrap())
        })
        .unwrap();
    let mut params = c["params"].clone();
    params["eventArc"] = row[0].clone();
    params["eventPromittorId"] = row[1].clone();
    params["eventSignificatorId"] = row[2].clone();
    params["eventCategory"] = row[3].clone();
    params["spherePointIds"] = serde_json::json!([row[1], row[2]]);
    let event = crate::astro_primary_event_chart::compute(&params).unwrap();
    for id in [row[1].as_str().unwrap(), row[2].as_str().unwrap()] {
        let marker = event["eventPoints"]
            .as_array()
            .unwrap()
            .iter()
            .find(|p| p["id"] == id)
            .unwrap();
        for key in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
            let a = marker["natal"][key].as_f64().unwrap();
            let b = expected[id][key].as_f64().unwrap();
            assert!((a - b).abs() < 1e-7, "{name} event {id} {key}: {a} != {b}");
        }
    }
}
