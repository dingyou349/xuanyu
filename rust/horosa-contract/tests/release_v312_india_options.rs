use horosa_contract::{validate, map_arguments};
use serde_json::json;

#[test]
fn v312_india_settings_reach_the_native_engine() {
    let request=json!({"kind":"india","name":"设置回归","params":{"date":"1990-01-01","time":"12:00:00",
        "zone":"+08:00","latitude":30,"longitude":120,"gender":"male",
        "options":{"chartnum":9,"indiaAyanamsa":"krishnamurti","dashaSystem":"yogini","dashaYearLength":360,
            "vargaVariant":"{\"5\":\"parashara\"}","dashaVariants":"{\"deeptadiKhala\":\"debilitation\"}"}}});
    let validated=validate(&request).expect("declared India options");
    let args=map_arguments(&validated);
    assert_eq!(args["chartnum"],9);
    assert_eq!(args["dashaSystem"],"yogini");
    assert_eq!(args["dashaYearLength"],360);
    assert_eq!(args["vargaVariant"],request["params"]["options"]["vargaVariant"]);
}

#[test]
fn india_house_choices_pass_both_contract_fields_and_reach_the_engine() {
    let mut request = json!({"kind":"india","name":"宫制回归","params":{
        "date":"1990-01-01","time":"12:00:00","zone":"+08:00",
        "latitude":39.9,"longitude":116.4,"gender":"male",
        "hsys":0,"options":{"indiaHsys":0}
    }});
    for house in [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24] {
        request["params"]["hsys"] = json!(house);
        request["params"]["options"]["indiaHsys"] = json!(house);
        let validated = validate(&request).unwrap_or_else(|_| panic!("India house {house} rejected"));
        assert_eq!(map_arguments(&validated)["indiaHsys"], house);
    }
    let validated = validate(&request).expect("Equal 2 validates");
    let chart = horosa_contract::domains::destiny::india::calculate_india(&validated, (2026, 11, 12))
        .expect("Equal 2 calculation");
    assert_eq!(chart["params"]["hsys"], 24);
    request["params"]["hsys"] = json!(25);
    request["params"]["options"]["indiaHsys"] = json!(25);
    assert!(validate(&request).is_err());
    request["kind"] = json!("astrology");
    request["params"]["hsys"] = json!(13);
    request["params"]["options"] = json!({});
    assert!(validate(&request).is_err());
    request["params"]["hsys"] = json!(12);
    assert!(validate(&request).is_ok());
}
