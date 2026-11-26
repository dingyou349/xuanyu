use horosa_contract::kinds::c_python_core::composite::composite_flat;
use serde_json::json;

#[test]
fn composite_polar_fallback_keeps_upper_meridian_marker() {
    let result = composite_flat(&json!({"relative":1, "hsys":3, "zodiacal":0,
        "inner":{"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00", "lat":75, "lon":119.31666666666666},
        "outer":{"date":"1987/03/15", "time":"12:00:00", "zone":"+08:00", "lat":26.066666666666666, "lon":119.31666666666666}})).unwrap();
    assert!(result["compositeHouseNote"].as_str().unwrap().contains("极区"));
    assert!(result["chart"]["houses"].as_array().unwrap().iter().all(|h| h["polarMc"] == "upperMeridian"));
}
