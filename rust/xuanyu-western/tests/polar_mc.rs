use xuanyu_western::astro_engine::compute_western_chart;
use serde_json::json;

#[test]
fn polar_chart_preserves_actual_cusps_and_marks_upper_meridian() {
    for (hsys, cusp10) in [(2, 269.9890272593149), (9, 89.98902725931492)] {
        let result = compute_western_chart(&json!({"date":"2000/06/21", "time":"12:00:00", "zone":"+00:00",
            "lat":"70s00", "lon":"0e00", "hsys":hsys, "zodiacal":0})).unwrap();
        let chart = &result["chart"];
        let mc = chart["objects"].as_array().unwrap().iter().find(|p| p["id"] == "MC").unwrap();
        assert!((mc["lon"].as_f64().unwrap() - 89.98902725931492).abs() < 0.0001);
        let houses = chart["houses"].as_array().unwrap();
        assert!(houses.iter().all(|h| h["polarMc"] == "upperMeridian"));
        let tenth = houses.iter().find(|h| h["id"] == "House10").unwrap();
        assert!((tenth["lon"].as_f64().unwrap() - cusp10).abs() < 0.0001);
    }
    let ordinary = compute_western_chart(&json!({"date":"2000/06/21", "time":"12:00:00", "zone":"+00:00",
        "lat":"70n00", "lon":"0e00", "hsys":2, "zodiacal":0})).unwrap();
    assert!(ordinary["chart"]["houses"].as_array().unwrap().iter().all(|h| h.get("polarMc").is_none()));
}
