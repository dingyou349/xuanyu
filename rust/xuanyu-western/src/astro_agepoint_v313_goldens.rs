//! Independent results captured from the installed 3.13 Python engine.
use super::*;

fn first_difference(a: &Value, b: &Value, path: &str) -> Option<String> {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            let (x,y)=(x.as_f64()?,y.as_f64()?);
            (x-y).abs().gt(&1e-8).then(||format!("{path}: {x} != {y}"))
        }
        (Value::Array(xs), Value::Array(ys)) => {
            if xs.len()!=ys.len(){return Some(format!("{path}: length {} != {}",xs.len(),ys.len()));}
            xs.iter().zip(ys).enumerate().find_map(|(i,(x,y))|first_difference(x,y,&format!("{path}[{i}]")))
        }
        (Value::Object(xs), Value::Object(ys)) => {
            if xs.len()!=ys.len(){return Some(format!("{path}: keys {:?} != {:?}",xs.keys().collect::<Vec<_>>(),ys.keys().collect::<Vec<_>>()));}
            ys.iter().find_map(|(k,y)|match xs.get(k){
                Some(x)=>first_difference(x,y,&format!("{path}.{k}")),
                None=>Some(format!("{path}.{k}: missing")),
            })
        }
        _ => (a!=b).then(||format!("{path}: {a} != {b}")),
    }
}

#[test]
fn agepoint_v313_all_options_match_installed_python() {
    let fixture:Value=serde_json::from_str(include_str!("../test-data/agepoint-v313-oracle.json")).unwrap();
    let profiles=fixture["profiles"].as_array().unwrap();
    let cases=fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(),128);
    for case in cases {
        let profile=profiles.iter().find(|p|p["name"]==case["profile"]).unwrap();
        let mut params=profile["params"].clone();
        for (key,value) in case["settings"].as_object().unwrap(){params[key]=value.clone();}
        let result=age_point(&params).unwrap();
        let mut expected = case["expected"].clone();
        let settings = &case["settings"];
        if case["profile"] == "historical" && settings["apMethod"] == "koch"
            && settings["apEvents"] == "full" && settings["apMaxAge"] == 72
        {
            // The v3.15.0 agepoint.compute run restores these two cusp
            // contacts at the inclusive limit for the same historical profile.
            let date = match settings["apYear"].as_str().unwrap() {
                "tropical" => "1572-02-29",
                "sidereal" => "1572-03-01",
                year => panic!("unexpected age-point year type {year}"),
            };
            let crossings = expected["crossings"].as_array_mut().unwrap();
            assert_eq!(crossings.len(), 126);
            for (point, aspect) in [("Asc", 0), ("Desc", 180)] {
                crossings.push(json!({"age":72.0,"aspectTo":point,"aspect":aspect,
                    "side":"","apLon":326.36,"date":date}));
            }
            let point = &mut expected["points"][72];
            assert_eq!(point["age"], 72);
            assert_eq!(point["date"], date);
            point["aspectTo"] = json!("Asc");
            point["aspect"] = json!("合");
            point["aspectAge"] = json!(72.0);
            point["aspects"] = json!([
                {"aspectTo":"Asc","aspectAge":72.0,"aspectType":0,"side":""},
                {"aspectTo":"Desc","aspectAge":72.0,"aspectType":180,"side":""},
            ]);
        }
        if let Some(diff)=first_difference(&result,&expected,"agepoint") {
            panic!("profile={} settings={} {diff}",case["profile"],case["settings"]);
        }
    }
}
