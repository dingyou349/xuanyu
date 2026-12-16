use serde_json::Value;
#[path = "support/release_historical_current_source.rs"]
mod release_historical_current_source;
#[path = "support/release_historical_final_java.rs"]
mod release_historical_final_java;
#[path = "support/historical_astrology_v315.rs"]
mod historical_astrology_v315;
fn compare(actual: &Value, expected: &Value, path: &str, errors: &mut Vec<String>) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(b)) if a.as_f64() == b.as_f64() => {}
        (Value::Object(a), Value::Object(b)) => {
            for key in a.keys().chain(b.keys()).collect::<std::collections::BTreeSet<_>>() {
                if a.get(key) == b.get(key) { continue; }
                match (a.get(key), b.get(key)) {
                    (Some(x), Some(y)) => compare(x,y,&format!("{path}/{key}"),errors),
                    _ => if errors.len()<100 {errors.push(format!("{path}/{key}: key set differs"));}
                }
            }
        }
        (Value::Array(a), Value::Array(b)) => {
            if a.len()!=b.len() { errors.push(format!("{path}: array lengths {} != {}",a.len(),b.len())); }
            for (i,(x,y)) in a.iter().zip(b).enumerate(){compare(x,y,&format!("{path}/{i}"),errors);}
        }
        (a,b) if a!=b => if errors.len()<100 {errors.push(format!("{path}: actual={a}, source={b}"));},
        _ => {}
    }
}
#[test]
fn v312_historical_shared_modules_match_live_source_exactly() {
    let fixture:Value=serde_json::from_str(include_str!("../test-data/release-v312-historical-shared.json")).unwrap();
    let mut errors=Vec::new();
    for (index,case) in fixture["cases"].as_array().unwrap().iter().enumerate(){
        let id=case["id"].as_str().unwrap();
        if std::env::var("XUANYU_HISTORICAL_KIND").ok().is_some_and(|kind|case["request"]["kind"]!=kind){continue;}
        let value=xuanyu_contract::validate(&case["request"]).and_then(|v|xuanyu_contract::calculate_legacy(&v));
        match value {
            Ok(actual)=>{
                let mut expected=case["expected"].clone();
                if case["request"]["kind"]=="astrology" {
                    release_historical_current_source::apply_shared(&mut expected,case,index);
                    release_historical_final_java::apply_shared(&mut expected,case,index);
                    historical_astrology_v315::apply(&mut expected, id, &case["sourceRequest"]);
                }
                let mut diffs=Vec::new();compare(&actual,&expected,id,&mut diffs);errors.extend(diffs);
            },
            Err(e)=>errors.push(format!("{id}: {e:?}"))
        }
    }
    assert!(errors.is_empty(),"{}",errors.join("\n"));
}
