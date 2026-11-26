use serde_json::{json, Value};

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-aspect-latitude-v313.json")).unwrap();
    let original = data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-aspect-latitude", original).clone()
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
    core_0=>"core-0", core_1=>"core-1", core_2=>"core-2", core_3=>"core-3", core_4=>"core-4",
    meridian_house=>"meridian-house", porphyry_house=>"porphyry-house", equal_house=>"equal-house",
    hour_house=>"hour-house", along_cosine=>"along-cosine", along_house=>"along-house",
    edmund_linear=>"edmund-linear", edmund_house=>"edmund-house", core_ignore=>"core-ignore",
    core_position=>"core-position", core_extras=>"core-extras", southern_house=>"southern-house",
    sidereal_cosine=>"sidereal-cosine", future_linear=>"future-linear", bce_house=>"bce-house",
    mundane_inert=>"mundane-inert",
}

#[test]
fn sky_and_event_points_follow_installed_source() {
    for name in ["core-2", "core-4", "core-position", "core-extras", "along-cosine", "edmund-linear"] {
        let c = case(name);
        let result = crate::astro_primary_sky_geometry::compute(&c["params"]).unwrap();
        let rows: Vec<Value> = result["rows"].as_array().unwrap().iter()
            .map(|r| json!([r["arc"], r["prom"], r["sig"], r["cat"], r["date"]])).collect();
        super::mundane_alcabitius_v313_tests::assert_rows(name, &rows, c["rows"].as_array().unwrap());
        let points = result["points"].as_object().unwrap();
        let expected = c["points"].as_object().unwrap();
        assert_eq!(points.keys().collect::<Vec<_>>(), expected.keys().collect::<Vec<_>>(), "{name} point roster");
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
