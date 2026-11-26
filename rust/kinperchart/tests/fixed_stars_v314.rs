//! Fixed-star samples executed from upstream v3.14.0 PerChart.
use kinperchart::PerChart;
use serde_json::Value;

#[test]
fn chart_serialization_preserves_the_reference_east_point_for_asc() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../horosa-western/test-data/coordinates-v314.json"
    )).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let case_id = case["id"].as_str().unwrap();
        let expected = case["points"]["Asc"]["eastPointLon"].as_f64().unwrap();
        let pc = PerChart::new(&case["params"]).unwrap();
        let chart = pc.chart_obj().unwrap();
        let angles = pc.org_angles();
        for (label, objects) in [("chart", &chart["objects"]), ("original angles", &angles)] {
            let objects = objects.as_array().unwrap();
            let asc = objects.iter().find(|object| object["id"] == "Asc").unwrap();
            let actual = asc["eastPointLon"].as_f64()
                .unwrap_or_else(|| panic!("{case_id} {label}: missing Asc.eastPointLon"));
            let delta = ((actual - expected + 180.0).rem_euclid(360.0) - 180.0).abs();
            assert!(delta < 0.00002, "{case_id} {label}: {actual} vs {expected}");
            assert!(objects.iter().filter(|object| object["id"] != "Asc")
                .all(|object| object.get("eastPointLon").is_none()),
                "{case_id} {label}: eastPointLon belongs only to Asc");
        }
    }
}

#[test]
fn fixed_stars_use_the_physical_sky_in_both_zodiac_frames() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../horosa-western/test-data/coordinates-v314.json"
    )).unwrap();
    let mut errors = Vec::new();
    for case in fixture["cases"].as_array().unwrap() {
        let case_id = case["id"].as_str().unwrap();
        let pc = PerChart::new(&case["params"]).unwrap();
        let (_, fixed, mansion) = kinperchart::fixed_stars::build(&pc).unwrap();
        for (label, actual, expected) in [
            ("fixedStars", &fixed, &case["fixedStars"]),
            ("mansionStars", &mansion, &case["mansionStars"]),
        ] {
            let actual = actual.as_array().unwrap();
            let expected = expected.as_array().unwrap();
            assert_eq!(actual.len(), expected.len(), "{case_id} {label} count");
            for star in expected {
                let star_id = star["id"].as_str().unwrap();
                let found = actual.iter().find(|s| s["id"] == star_id)
                    .unwrap_or_else(|| panic!("{case_id} {label}: missing {star_id}"));
                for key in ["lon", "lat", "ra", "decl", "azimuth", "altitudeTrue"] {
                    let a = found[key].as_f64().unwrap();
                    let e = star[key].as_f64().unwrap();
                    let delta = if ["lon", "ra", "azimuth"].contains(&key) {
                        ((a - e + 180.0).rem_euclid(360.0) - 180.0).abs()
                    } else { (a - e).abs() };
                    if delta > 0.00002 {
                        errors.push(format!("{case_id} {label} {star_id}.{key}: {a} vs {e}"));
                    }
                }
            }
        }
    }
    assert!(errors.is_empty(), "{}", errors.join("\n"));
}

#[test]
fn polar_stars_use_the_physical_sky_in_both_zodiac_frames() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../horosa-western/test-data/coordinates-v314.json"
    )).unwrap();
    let mut errors = Vec::new();
    for case in fixture["cases"].as_array().unwrap() {
        let case_id = case["id"].as_str().unwrap();
        let pc = PerChart::new(&case["params"]).unwrap();
        let (beidou, beiji) = kinperchart::fixed_stars::beidou_beiji(&pc).unwrap();
        for (label, actual, expected) in [
            ("beidou", &beidou, &case["beidou"]),
            ("beiji", &beiji, &case["beiji"]),
        ] {
            let actual = actual.as_array().unwrap();
            let expected = expected.as_array().unwrap();
            assert_eq!(actual.len(), expected.len(), "{case_id} {label} count");
            for (found, star) in actual.iter().zip(expected) {
                let star_id = star["id"].as_str().unwrap();
                assert_eq!(found["id"], star_id, "{case_id} {label} order");
                for key in ["lon", "lat", "ra", "decl", "azimuth", "altitudeTrue"] {
                    let a = found[key].as_f64().unwrap();
                    let e = star[key].as_f64().unwrap();
                    let delta = if ["lon", "ra", "azimuth"].contains(&key) {
                        ((a - e + 180.0).rem_euclid(360.0) - 180.0).abs()
                    } else { (a - e).abs() };
                    if delta > 0.00002 {
                        errors.push(format!("{case_id} {label} {star_id}.{key}: {a} vs {e}"));
                    }
                }
            }
        }
    }
    assert!(errors.is_empty(), "{}", errors.join("\n"));
}
