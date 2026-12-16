use serde_json::Value;

#[test]
fn ptolemy_zodiacal_aspect_sides_match_installed_v313() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/primary-zodiacal-side-v313.json")).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let got = super::compute(&case["params"]).expect(name);
        super::mundane_alcabitius_v313_tests::assert_rows(name,
            got["pdlist"].as_array().unwrap(), case["rows"].as_array().unwrap());
    }
}

#[test]
fn ptolemy_zodiacal_aspect_side_sky_matches_installed_v313() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/primary-zodiacal-side-v313.json")).unwrap();
    for case in fixture["cases"].as_array().unwrap().iter().take(2) {
        let name = case["name"].as_str().unwrap();
        let got = crate::astro_primary_sky_geometry::compute(&case["params"]).expect(name);
        let rows: Vec<Value> = got["rows"].as_array().unwrap().iter().map(|r| serde_json::json!([
            r["arc"], r["prom"], r["sig"], r["cat"], r["date"]
        ])).collect();
        super::mundane_alcabitius_v313_tests::assert_rows(name, &rows, case["rows"].as_array().unwrap());
    }
}

#[test]
fn ptolemy_zodiacal_star_aspects_have_source_sky_points() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/primary-zodiacal-side-v313.json")).unwrap();
    for name in ["stars-right", "stars-sidereal", "stars-south"] {
        let case = fixture["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
        let got = crate::astro_primary_sky_geometry::compute(&case["params"]).unwrap();
        let rows: Vec<Value> = got["rows"].as_array().unwrap().iter().map(|r| serde_json::json!([
            r["arc"], r["prom"], r["sig"], r["cat"], r["date"]
        ])).collect();
        super::mundane_alcabitius_v313_tests::assert_rows(name, &rows, case["rows"].as_array().unwrap());
        let expected = case["starPoints"].as_object().unwrap();
        assert!(!expected.is_empty());
        for (id, point) in expected {
            let actual = &got["points"][id];
            assert!(actual.is_object(), "{name} missing {id}");
            for key in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
                let a=actual[key].as_f64().unwrap();
                let b=point[key].as_f64().unwrap();
                assert!((a-b).abs()<1e-7, "{name} {id} {key}: {a} != {b}");
            }
            assert_eq!(actual["kind"], point["kind"], "{name} {id} kind");
        }
    }
}

#[test]
fn ptolemy_zodiacal_star_aspect_event_uses_the_source_point() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/primary-zodiacal-side-v313.json")).unwrap();
    for (name, prefix) in [("stars-right", "FSD_"), ("stars-sidereal", "FSS_"), ("stars-south", "FSD_")] {
        let case = fixture["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
        let row = case["rows"].as_array().unwrap().iter()
            .find(|r| r[1].as_str().unwrap().starts_with(prefix)).unwrap();
        let id = row[1].as_str().unwrap();
        let expected = &case["starPoints"][id];
        let mut q = case["params"].clone();
        q["eventArc"] = row[0].clone();
        q["eventPromittorId"] = row[1].clone();
        q["eventSignificatorId"] = row[2].clone();
        q["eventCategory"] = row[3].clone();
        q["spherePointIds"] = serde_json::json!([id]);
        let output = crate::astro_primary_event_chart::compute(&q).unwrap();
        let marker = output["eventPoints"].as_array().unwrap().iter().find(|p| p["id"] == id).unwrap();
        assert!(output["sourcePoints"].as_array().unwrap().iter().any(|p|p["id"]==id));
        for key in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
            let a=marker["natal"][key].as_f64().unwrap();
            let b=expected[key].as_f64().unwrap();
            assert!((a-b).abs()<1e-7, "{name} {id} {key}: {a} != {b}");
        }
    }
}
