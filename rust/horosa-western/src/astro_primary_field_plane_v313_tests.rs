use serde_json::{json, Value};

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-field-plane-v313.json")).unwrap();
    let original = data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-field-plane", original).clone()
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
    ptolemy_default=>"ptolemy-default",
    placidus_default=>"placidus-default",
    regiomontanus_default=>"regiomontanus-default",
    campanus_default=>"campanus-default",
    topocentric_default=>"topocentric-default",
    placidus_under_pole_default=>"placidus_under_pole-default",
    zodiacal_default=>"zodiacal-default",
    ra_direct_default=>"ra_direct-default",
    in_zodiaco_lon_default=>"in_zodiaco_lon-default",
    in_zodiaco_abs_default=>"in_zodiaco_abs-default",
    morinus_default=>"morinus-default",
    horizontal_default=>"horizontal-default",
    koch_default=>"koch-default",
    ptolemy_classic=>"ptolemy-classic",
    placidus_classic=>"placidus-classic",
    regiomontanus_classic=>"regiomontanus-classic",
    edmund_classic=>"edmund-classic",
    ignore_prom=>"ignore-prom",
    classic_ignore_prom=>"classic-ignore-prom",
    ignore_sig=>"ignore-sig",
    true_position=>"true-position",
    neo_left=>"neo-left",
    right=>"right",
    extras=>"extras",
    sydney=>"sydney",
    sidereal=>"sidereal",
    future=>"future",
    bce=>"bce",
    long_years=>"long-years",
    without_conjunction=>"without-conjunction",
    direct_only=>"direct-only",
    converse_only=>"converse-only",
    high_north=>"high-north",
    high_south=>"high-south",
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
    sky_ptolemy=>"ptolemy-default", sky_placidus=>"placidus-default",
    sky_regiomontanus=>"regiomontanus-default", sky_classic=>"ptolemy-classic",
    sky_edmund=>"edmund-classic", sky_ignore_prom=>"ignore-prom",
    sky_true_position=>"true-position", sky_neo=>"neo-left", sky_extras=>"extras",
    sky_sydney=>"sydney", sky_high_north=>"high-north",
}
