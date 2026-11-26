use serde_json::{json, Value};

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-semiarc-zodiacal-v313.json")).unwrap();
    let original=data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-semiarc-zodiacal", original).clone()
}

pub(crate) fn prior_case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-zodiacal-position-prior-v313.json")).unwrap();
    let original=data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-zodiacal-position-prior", original).clone()
}

pub(crate) fn assert_prior_rows(name: &str, params: &Value, actual: &[Value]) {
    let c = prior_case(name);
    assert_eq!(params, &c["params"], "{name} original request");
    super::mundane_alcabitius_v313_tests::assert_rows(name, actual, c["rows"].as_array().unwrap());
}

pub(crate) fn assert_prior_case(name: &str, params: &Value) {
    let actual = super::compute(params).unwrap();
    assert_prior_rows(name, params, actual["pdlist"].as_array().unwrap());
}

pub(crate) fn assert_prior_sky(name: &str, params: &Value, actual: &Value) {
    let c = prior_case(name);
    assert_eq!(params, &c["params"], "{name} original request");
    let rows: Vec<Value> = actual["rows"].as_array().unwrap().iter()
        .map(|r| json!([r["arc"], r["prom"], r["sig"], r["cat"], r["date"]])).collect();
    super::mundane_alcabitius_v313_tests::assert_rows(name, &rows, c["rows"].as_array().unwrap());
    let points = actual["points"].as_object().unwrap();
    let expected = c["points"].as_object().unwrap();
    assert_eq!(points.keys().collect::<Vec<_>>(), expected.keys().collect::<Vec<_>>(), "{name} point roster");
    for (id, reference) in expected {
        assert_eq!(points[id]["kind"], reference["kind"], "{name} {id} kind");
        for key in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
            let a = points[id][key].as_f64().unwrap();
            let b = reference[key].as_f64().unwrap();
            assert!((a-b).abs() < 1e-7, "{name} {id} {key}: {a} != {b}");
        }
    }
    let circles = actual["circles"].as_object().unwrap();
    let expected = c["circles"].as_object().unwrap();
    assert_eq!(circles.keys().collect::<Vec<_>>(), expected.keys().collect::<Vec<_>>(), "{name} circle roster");
    for (id, reference) in expected {
        assert_eq!(circles[id]["type"], reference["type"], "{name} {id} circle type");
        if reference["type"] != "sampled" { continue; }
        let segments = circles[id]["points"].as_array().unwrap();
        let expected = reference["points"].as_array().unwrap();
        assert_eq!(segments.len(), expected.len(), "{name} {id} circle segments");
        for (segment, reference) in segments.iter().zip(expected) {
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

fn assert_case(name: &str) {
    let c = case(name);
    let actual = super::compute(&c["params"]).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name, actual["pdlist"].as_array().unwrap(), c["rows"].as_array().unwrap());
}

macro_rules! cases { ($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test() { assert_case($name); }
)+}; }
cases! {
    placidus_mode_0=>"placidus-mode-0",
    placidus_mode_1=>"placidus-mode-1",
    placidus_mode_2=>"placidus-mode-2",
    placidus_mode_3=>"placidus-mode-3",
    placidus_mode_4=>"placidus-mode-4",
    placidus_classic=>"placidus-classic",
    placidus_neo_left=>"placidus-neo-left",
    placidus_right_mode_2=>"placidus-right-mode-2",
    placidus_mode_1_ignore=>"placidus-mode-1-ignore",
    placidus_mode_4_position=>"placidus-mode-4-position",
    placidus_extras=>"placidus-extras",
    placidus_sydney=>"placidus-sydney",
    placidus_sidereal=>"placidus-sidereal",
    placidus_future=>"placidus-future",
    placidus_bce=>"placidus-bce",
    placidus_long_years=>"placidus-long-years",
    placidus_ignore_both=>"placidus-ignore-both",
    placidus_direct_only=>"placidus-direct-only",
    placidus_converse_only=>"placidus-converse-only",
    placidus_without_conjunction=>"placidus-without-conjunction",
    placidus_other_frame=>"placidus-other-frame",
    placidus_seconds_coordinates=>"placidus-seconds-coordinates",
    placidus_classic_neo=>"placidus-classic-neo",
    topocentric_mode_0=>"topocentric-mode-0",
    topocentric_mode_1=>"topocentric-mode-1",
    topocentric_mode_2=>"topocentric-mode-2",
    topocentric_mode_3=>"topocentric-mode-3",
    topocentric_mode_4=>"topocentric-mode-4",
    topocentric_classic=>"topocentric-classic",
    topocentric_neo_left=>"topocentric-neo-left",
    topocentric_right_mode_2=>"topocentric-right-mode-2",
    topocentric_mode_1_ignore=>"topocentric-mode-1-ignore",
    topocentric_mode_4_position=>"topocentric-mode-4-position",
    topocentric_extras=>"topocentric-extras",
    topocentric_sydney=>"topocentric-sydney",
    topocentric_sidereal=>"topocentric-sidereal",
    topocentric_future=>"topocentric-future",
    topocentric_bce=>"topocentric-bce",
    topocentric_long_years=>"topocentric-long-years",
    topocentric_ignore_both=>"topocentric-ignore-both",
    topocentric_direct_only=>"topocentric-direct-only",
    topocentric_converse_only=>"topocentric-converse-only",
    topocentric_without_conjunction=>"topocentric-without-conjunction",
    topocentric_other_frame=>"topocentric-other-frame",
    topocentric_seconds_coordinates=>"topocentric-seconds-coordinates",
    topocentric_classic_neo=>"topocentric-classic-neo",
}

#[test]
fn sky_and_event_points_follow_installed_source() {
    for name in ["placidus-mode-0", "placidus-mode-1", "placidus-mode-4", "placidus-neo-left", "placidus-mode-4-position", "placidus-extras", "placidus-other-frame", "placidus-seconds-coordinates", "topocentric-mode-0", "topocentric-mode-1", "topocentric-mode-4", "topocentric-neo-left", "topocentric-mode-4-position", "topocentric-extras", "topocentric-other-frame", "topocentric-seconds-coordinates"] {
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
