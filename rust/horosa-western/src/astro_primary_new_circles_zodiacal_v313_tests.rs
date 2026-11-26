use serde_json::{json, Value};

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-new-circles-zodiacal-v313.json")).unwrap();
    let original = data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-new-circles-zodiacal", original).clone()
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
    morinus_mode_0=>"morinus-mode-0",
    morinus_mode_1=>"morinus-mode-1",
    morinus_mode_2=>"morinus-mode-2",
    morinus_mode_3=>"morinus-mode-3",
    morinus_mode_4=>"morinus-mode-4",
    morinus_classic=>"morinus-classic",
    morinus_neo_left=>"morinus-neo-left",
    morinus_right_mode_2=>"morinus-right-mode-2",
    morinus_mode_1_ignore=>"morinus-mode-1-ignore",
    morinus_mode_4_position=>"morinus-mode-4-position",
    morinus_extras=>"morinus-extras",
    morinus_sydney=>"morinus-sydney",
    morinus_sidereal=>"morinus-sidereal",
    morinus_future=>"morinus-future",
    morinus_bce=>"morinus-bce",
    morinus_long_years=>"morinus-long-years",
    morinus_ignore_both=>"morinus-ignore-both",
    morinus_direct_only=>"morinus-direct-only",
    morinus_converse_only=>"morinus-converse-only",
    morinus_without_conjunction=>"morinus-without-conjunction",
    morinus_other_frame=>"morinus-other-frame",
    morinus_seconds_coordinates=>"morinus-seconds-coordinates",
    morinus_classic_neo=>"morinus-classic-neo",
    morinus_high_north=>"morinus-high-north",
    morinus_high_south=>"morinus-high-south",
    horizontal_mode_0=>"horizontal-mode-0",
    horizontal_mode_1=>"horizontal-mode-1",
    horizontal_mode_2=>"horizontal-mode-2",
    horizontal_mode_3=>"horizontal-mode-3",
    horizontal_mode_4=>"horizontal-mode-4",
    horizontal_classic=>"horizontal-classic",
    horizontal_neo_left=>"horizontal-neo-left",
    horizontal_right_mode_2=>"horizontal-right-mode-2",
    horizontal_mode_1_ignore=>"horizontal-mode-1-ignore",
    horizontal_mode_4_position=>"horizontal-mode-4-position",
    horizontal_extras=>"horizontal-extras",
    horizontal_sydney=>"horizontal-sydney",
    horizontal_sidereal=>"horizontal-sidereal",
    horizontal_future=>"horizontal-future",
    horizontal_bce=>"horizontal-bce",
    horizontal_long_years=>"horizontal-long-years",
    horizontal_ignore_both=>"horizontal-ignore-both",
    horizontal_direct_only=>"horizontal-direct-only",
    horizontal_converse_only=>"horizontal-converse-only",
    horizontal_without_conjunction=>"horizontal-without-conjunction",
    horizontal_other_frame=>"horizontal-other-frame",
    horizontal_seconds_coordinates=>"horizontal-seconds-coordinates",
    horizontal_classic_neo=>"horizontal-classic-neo",
    horizontal_high_north=>"horizontal-high-north",
    horizontal_high_south=>"horizontal-high-south",
    koch_mode_0=>"koch-mode-0",
    koch_mode_1=>"koch-mode-1",
    koch_mode_2=>"koch-mode-2",
    koch_mode_3=>"koch-mode-3",
    koch_mode_4=>"koch-mode-4",
    koch_classic=>"koch-classic",
    koch_neo_left=>"koch-neo-left",
    koch_right_mode_2=>"koch-right-mode-2",
    koch_mode_1_ignore=>"koch-mode-1-ignore",
    koch_mode_4_position=>"koch-mode-4-position",
    koch_extras=>"koch-extras",
    koch_sydney=>"koch-sydney",
    koch_sidereal=>"koch-sidereal",
    koch_future=>"koch-future",
    koch_bce=>"koch-bce",
    koch_long_years=>"koch-long-years",
    koch_ignore_both=>"koch-ignore-both",
    koch_direct_only=>"koch-direct-only",
    koch_converse_only=>"koch-converse-only",
    koch_without_conjunction=>"koch-without-conjunction",
    koch_other_frame=>"koch-other-frame",
    koch_seconds_coordinates=>"koch-seconds-coordinates",
    koch_classic_neo=>"koch-classic-neo",
    koch_high_north=>"koch-high-north",
    koch_high_south=>"koch-high-south",
    legacy_morinus=>"legacy-morinus",
    legacy_morinus_neo=>"legacy-morinus-neo",
    legacy_morinus_field=>"legacy-morinus-field",
}

fn assert_sky_case(name: &str) {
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

macro_rules! sky_cases { ($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test() { assert_sky_case($name); }
)+}; }
sky_cases! {
    sky_morinus_mode_0=>"morinus-mode-0",
    sky_morinus_mode_1=>"morinus-mode-1",
    sky_morinus_mode_4=>"morinus-mode-4",
    sky_morinus_neo_left=>"morinus-neo-left",
    sky_morinus_mode_4_position=>"morinus-mode-4-position",
    sky_morinus_extras=>"morinus-extras",
    sky_morinus_other_frame=>"morinus-other-frame",
    sky_morinus_seconds_coordinates=>"morinus-seconds-coordinates",
    sky_horizontal_mode_0=>"horizontal-mode-0",
    sky_horizontal_mode_1=>"horizontal-mode-1",
    sky_horizontal_mode_4=>"horizontal-mode-4",
    sky_horizontal_neo_left=>"horizontal-neo-left",
    sky_horizontal_mode_4_position=>"horizontal-mode-4-position",
    sky_horizontal_extras=>"horizontal-extras",
    sky_horizontal_other_frame=>"horizontal-other-frame",
    sky_horizontal_seconds_coordinates=>"horizontal-seconds-coordinates",
    sky_koch_mode_0=>"koch-mode-0",
    sky_koch_mode_1=>"koch-mode-1",
    sky_koch_mode_4=>"koch-mode-4",
    sky_koch_neo_left=>"koch-neo-left",
    sky_koch_mode_4_position=>"koch-mode-4-position",
    sky_koch_extras=>"koch-extras",
    sky_koch_other_frame=>"koch-other-frame",
    sky_koch_seconds_coordinates=>"koch-seconds-coordinates",
    sky_legacy_morinus=>"legacy-morinus",
    sky_legacy_morinus_neo=>"legacy-morinus-neo",
    sky_legacy_morinus_field=>"legacy-morinus-field",
}
