use serde_json::{json, Value};

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-regio-zodiacal-v313.json")).unwrap();
    let original=data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-regio-zodiacal", original).clone()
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
    regio_0=>"regio-mode-0", regio_1=>"regio-mode-1", regio_2=>"regio-mode-2", regio_3=>"regio-mode-3", regio_4=>"regio-mode-4",
    campanus_0=>"campanus-mode-0", campanus_1=>"campanus-mode-1", campanus_2=>"campanus-mode-2", campanus_3=>"campanus-mode-3", campanus_4=>"campanus-mode-4",
    classic=>"classic", neo_left=>"neo-left", right_mode_2=>"right-mode-2", mode_1_ignore=>"mode-1-ignore",
    mode_4_position=>"mode-4-position", extras=>"extras", sydney=>"sydney", sidereal=>"sidereal",
    future=>"future", bce=>"bce", long_years=>"long-years", gouchon=>"gouchon",
    ignore_sig=>"ignore-sig", ignore_both=>"ignore-both", direct_only=>"direct-only", converse_only=>"converse-only",
    without_conjunction=>"without-conjunction", other_frame=>"other-frame", method_core=>"method-core",
    seconds_coordinates=>"seconds-coordinates", classic_neo=>"classic-neo",
}

#[test]
fn sky_and_event_points_follow_installed_source() {
    for name in ["regio-mode-0", "regio-mode-1", "regio-mode-4", "campanus-mode-4", "neo-left", "mode-4-position", "extras", "other-frame", "method-core", "seconds-coordinates"] {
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
