use xuanyu_contract::kinds::b_vendor_python::tieban::tieban_native;
use serde_json::{json, Value};

fn request() -> Value {
    json!({"date":"1990-01-01","time":"12:00:00","zone":"+08:00","gender":"female"})
}

#[test]
fn parent_witnesses_and_star_sections_follow_real_calculation() {
    let plain = tieban_native(&request()).unwrap();
    let mut only_father = request();
    only_father["fatherBirthYear"] = json!(1960);
    only_father["fatherDeathYear"] = json!(2010);
    let father = tieban_native(&only_father).unwrap();
    let mut only_mother = request();
    only_mother["motherBirthYear"] = json!(1962);
    only_mother["motherDeathYear"] = json!(2020);
    let mother = tieban_native(&only_mother).unwrap();
    let p = &plain["tieban"]["kunji"];
    let f = &father["tieban"]["kunji"];
    let m = &mother["tieban"]["kunji"];
    assert_eq!(f["ke"], (p["ke"].as_i64().unwrap() + 6).rem_euclid(8));
    assert_eq!(f["fen"], p["fen"]);
    assert_eq!(m["ke"], p["ke"]);
    assert_eq!(m["fen"], (p["fen"].as_i64().unwrap() + 8).rem_euclid(15));
    assert_eq!(mother["gender"], "女");
    let sections = mother["sections"].as_array().unwrap();
    let witness = sections.iter().find(|s| s["title"] == "六亲佐证").unwrap();
    assert!(witness["rows"].as_array().unwrap().iter().any(|row| row["label"] == "母亲生年" && row["value"] == "1962"));
    let stars = sections.iter().find(|s| s["title"] == "紫微安星").unwrap();
    assert!(!stars["rows"].as_array().unwrap().is_empty());
}

#[test]
fn native_keeps_high_years_in_parent_witnesses() {
    let plain = tieban_native(&request()).unwrap();
    let mut params = request();
    params["fatherBirthYear"] = json!(10000);
    params["motherDeathYear"] = json!(16799);
    let high = tieban_native(&params).unwrap();
    assert_eq!(high["tieban"]["witness"]["fatherBirthYear"], "10000");
    assert_eq!(high["tieban"]["witness"]["motherDeathYear"], "16799");
    assert_eq!(high["tieban"]["kunji"], plain["tieban"]["kunji"]);
}

#[test]
fn invalid_years_or_missing_birth_input_do_not_get_fabricated() {
    for invalid in [json!(0), json!(16800), json!(-1), json!(1960.5), json!("1960")] {
        let mut params = request();
        params["fatherBirthYear"] = invalid;
        assert!(tieban_native(&params).is_err());
    }
    assert!(tieban_native(&json!({})).is_err());
    let mut extra = request();
    extra["method"] = json!("suanpan");
    assert!(tieban_native(&extra).is_err());
    let mut override_pillar = request();
    override_pillar["yearGz"] = json!("庚午");
    assert_eq!(tieban_native(&override_pillar).unwrap()["pillars"][0]["ganzhi"], "庚午");
    override_pillar["yearGz"] = json!("甲丑");
    assert!(tieban_native(&override_pillar).is_err());
}
