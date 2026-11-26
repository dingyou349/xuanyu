use serde_json::{json, Value};

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-under-pole-zodiacal-v313.json")).unwrap();
    let original=data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-under-pole-zodiacal", original).clone()
}

fn assert_case(name: &str) {
    let c = case(name);
    let actual = super::compute(&c["params"]).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name, actual["pdlist"].as_array().unwrap(), c["rows"].as_array().unwrap());
}

pub(super) fn assert_prior_case(name: &str, request: &Value) {
    let c = case(name);
    assert_eq!(&c["params"], request, "recapture must match the prior request");
    let actual = super::compute(request).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name, actual["pdlist"].as_array().unwrap(), c["rows"].as_array().unwrap());
}

macro_rules! cases { ($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test() { assert_case($name); }
)+}; }
cases! {
    mode_0=>"placidus_under_pole-mode-0",
    mode_1=>"placidus_under_pole-mode-1",
    mode_2=>"placidus_under_pole-mode-2",
    mode_3=>"placidus_under_pole-mode-3",
    mode_4=>"placidus_under_pole-mode-4",
    classic=>"placidus_under_pole-classic",
    neo_left=>"placidus_under_pole-neo-left",
    right_mode_2=>"placidus_under_pole-right-mode-2",
    mode_1_ignore=>"placidus_under_pole-mode-1-ignore",
    mode_4_position=>"placidus_under_pole-mode-4-position",
    extras=>"placidus_under_pole-extras",
    sydney=>"placidus_under_pole-sydney",
    sidereal=>"placidus_under_pole-sidereal",
    future=>"placidus_under_pole-future",
    bce=>"placidus_under_pole-bce",
    long_years=>"placidus_under_pole-long-years",
    ignore_both=>"placidus_under_pole-ignore-both",
    direct_only=>"placidus_under_pole-direct-only",
    converse_only=>"placidus_under_pole-converse-only",
    without_conjunction=>"placidus_under_pole-without-conjunction",
    other_frame=>"placidus_under_pole-other-frame",
    seconds_coordinates=>"placidus_under_pole-seconds-coordinates",
    classic_neo=>"placidus_under_pole-classic-neo",
    high_north=>"placidus_under_pole-high-north",
    high_south=>"placidus_under_pole-high-south",
}

#[test]
fn sky_and_event_points_follow_installed_source() {
    for name in ["placidus_under_pole-mode-0", "placidus_under_pole-mode-1", "placidus_under_pole-mode-4", "placidus_under_pole-neo-left", "placidus_under_pole-mode-4-position", "placidus_under_pole-extras", "placidus_under_pole-other-frame", "placidus_under_pole-seconds-coordinates", "placidus_under_pole-high-north", "placidus_under_pole-high-south"] {
        let c = case(name);
        let result = crate::astro_primary_sky_geometry::compute(&c["params"]).unwrap();
        let rows: Vec<Value> = result["rows"].as_array().unwrap().iter()
            .map(|r| json!([r["arc"], r["prom"], r["sig"], r["cat"], r["date"]])).collect();
        super::mundane_alcabitius_v313_tests::assert_rows(name, &rows, c["rows"].as_array().unwrap());
        let points = result["points"].as_object().unwrap();
        let expected = c["points"].as_object().unwrap();
        assert_eq!(points.keys().collect::<Vec<_>>(), expected.keys().collect::<Vec<_>>(), "{name} point roster");
        assert_eq!(result["circles"].as_object().unwrap().keys().collect::<Vec<_>>(),
            c["circles"].as_object().unwrap().keys().collect::<Vec<_>>(), "{name} circle roster");
        for (id, circle) in c["circles"].as_object().unwrap() {
            assert_eq!(result["circles"][id]["type"], circle["type"], "{name} {id} circle type");
            if circle["type"] == "sampled" {
                let actual = result["circles"][id]["points"].as_array().unwrap();
                let expected = circle["points"].as_array().unwrap();
                assert_eq!(actual.len(), expected.len(), "{name} {id} circle segments");
                for (segment, reference) in actual.iter().zip(expected) {
                    let segment = segment.as_array().unwrap();
                    let reference = reference.as_array().unwrap();
                    assert_eq!(segment.len(), reference.len(), "{name} {id} circle samples");
                    for (point, reference) in segment.iter().zip(reference) {
                        for key in ["ra", "decl", "lon", "lat"] {
                            let a = point[key].as_f64().unwrap();
                            let b = reference[key].as_f64().unwrap();
                            assert!((a-b).abs() < 1e-6, "{name} {id} circle {key}: {a} != {b}");
                        }
                    }
                }
            }
        }
        for key in ["armc", "phi", "eps", "epsMean", "jd"] {
            let a = result["frame"][key].as_f64().unwrap();
            let b = c["frame"][key].as_f64().unwrap();
            assert!((a-b).abs() < 1e-7, "{name} frame {key}: {a} != {b}");
        }
        for (id, point) in expected {
            assert_eq!(points[id]["kind"], point["kind"], "{name} {id} kind");
            for key in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
                let a = points[id][key].as_f64().unwrap();
                let b = point[key].as_f64().unwrap();
                assert!((a-b).abs() < 1e-7, "{name} {id} {key}: {a} != {b}");
            }
        }
        let row = c["rows"].as_array().unwrap().iter().find(|r|
            r[1].as_str().unwrap().contains("Moon") && expected.contains_key(r[1].as_str().unwrap())
            && expected.contains_key(r[2].as_str().unwrap())).unwrap();
        let mut params = c["params"].clone();
        params["eventArc"] = row[0].clone();
        params["eventPromittorId"] = row[1].clone();
        params["eventSignificatorId"] = row[2].clone();
        params["eventCategory"] = row[3].clone();
        params["spherePointIds"] = json!([row[1],row[2]]);
        let event = crate::astro_primary_event_chart::compute(&params).unwrap();
        for id in [row[1].as_str().unwrap(),row[2].as_str().unwrap()] {
            let marker = event["eventPoints"].as_array().unwrap().iter().find(|p| p["id"] == id).unwrap();
            for key in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
                let a = marker["natal"][key].as_f64().unwrap();
                let b = expected[id][key].as_f64().unwrap();
                assert!((a-b).abs() < 1e-7, "{name} event {id} {key}: {a} != {b}");
            }
        }
    }
}
