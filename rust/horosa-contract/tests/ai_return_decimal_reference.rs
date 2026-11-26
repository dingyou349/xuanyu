use flate2::read::GzDecoder;
use horosa_contract::astro_predictive::return_native;
use serde_json::{json, Value};
use std::io::Read;
#[path = "../src/legacy_western_current.rs"]
mod legacy_western_current;

fn cases() -> Vec<Value> {
    let mut source=String::new();
    GzDecoder::new(&include_bytes!("fixtures/ai-return-decimal-reference-v3132.json.gz")[..])
        .read_to_string(&mut source).unwrap();
    serde_json::from_str::<Value>(&source).unwrap()["cases"].as_array().unwrap().clone()
}

fn compare(expected:&Value,actual:&Value,path:&str) {
    match (expected,actual) {
        (Value::Object(a),Value::Object(b)) => {
            assert_eq!(a.len(),b.len(),"keys at {path}");
            for (key,value) in a {
                compare(value,b.get(key).unwrap_or_else(||panic!("missing {path}/{key}")),&format!("{path}/{key}"));
            }
        }
        (Value::Array(a),Value::Array(b)) => {
            assert_eq!(a.len(),b.len(),"length at {path}");
            for (index,(left,right)) in a.iter().zip(b).enumerate() {compare(left,right,&format!("{path}/{index}"));}
        }
        (Value::Number(a),Value::Number(b)) => {
            let left=a.as_f64().unwrap(); let right=b.as_f64().unwrap();
            assert!((left-right).abs()<1e-8,"{path}: reference {left}, native {right}");
        }
        _ => assert_eq!(expected,actual,"value at {path}"),
    }
}

fn check_reference_cases(suffix:&str) {
    let selected:Vec<_>=cases().into_iter().filter(|row|row["name"].as_str().unwrap().ends_with(suffix)).collect();
    assert_eq!(selected.len(),2,"solar and lunar reference cases");
    for case in selected {
        let name=case["name"].as_str().unwrap();
        let actual=return_native(&case["nativeParams"]).unwrap_or_else(|error|panic!("{name}: {error:?}"));
        let mut expected=case["expected"].clone();
        legacy_western_current::apply_decimal(&case,&mut expected);
        compare(&expected,&actual,name);
    }
}

#[test]
fn decimal_birth_coordinates_match_reference_solar_and_lunar_returns() {check_reference_cases("birth-decimal");}

#[test]
fn decimal_return_coordinates_and_cross_year_match_reference() {check_reference_cases("return-decimal-cross-year");}

#[test]
fn decimal_birth_and_return_coordinates_match_reference() {check_reference_cases("both-decimal");}

#[test]
fn numeric_legacy_return_coordinates_still_round_to_arcminutes() {
    for kind in ["solar","lunar"] {
        let args=json!({"date":"1990/05/18","time":"16:30:00","zone":"+08:00",
            "lat":39.9042,"lon":116.4074,"hsys":1,"zodiacal":0,"returnType":kind,
            "targetDate":"2026/01/01","targetTime":"00:15:00","returnZone":"-05:00",
            "returnLat":40.7128,"returnLon":-74.0060});
        let result=return_native(&args).unwrap();
        assert!((result["pos"]["lat"].as_f64().unwrap()-(40.0+43.0/60.0)).abs()<1e-10);
        assert!((result["pos"]["lon"].as_f64().unwrap()+74.0).abs()<1e-10);
        assert_eq!(result["dirParams"]["lat"],"40n43");
        assert_eq!(result["dirParams"]["lon"],"74w00");
    }
}

#[test]
fn invalid_natal_and_return_coordinates_are_rejected() {
    let base=json!({"date":"1990/05/18","time":"16:30:00","zone":"+08:00",
        "lat":"39n54","lon":"116e24","hsys":1,"zodiacal":0,"returnType":"solar",
        "targetDate":"2026/01/01","targetTime":"00:15:00","returnZone":"-05:00",
        "returnLat":"40n43","returnLon":"74w00"});
    for (field,bad) in [("lat","91"),("lon","181"),("returnLat","-90.0001"),
        ("returnLon","-180.0001"),("returnLat","39n60"),("returnLon","invalid")] {
        let mut args=base.clone();args[field]=json!(bad);
        assert!(return_native(&args).is_err(),"must reject {field}={bad}");
    }
}
