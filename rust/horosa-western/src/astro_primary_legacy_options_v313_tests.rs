use serde_json::Value;
use std::sync::OnceLock;

fn case(name:&str)->&'static Value {
    static CASES:OnceLock<Value>=OnceLock::new();
    CASES.get_or_init(||serde_json::from_str(include_str!("../test-data/primary-legacy-options-v314.json")).unwrap())
        ["cases"].as_array().unwrap().iter().find(|c|c["name"]==name).unwrap()
}
fn rows(name:&str){
    let c=case(name);let actual=super::compute(&c["params"]).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name,actual["pdlist"].as_array().unwrap(),c["rows"].as_array().unwrap());
}
macro_rules! cases {($($test:ident=>$name:literal),+ $(,)?)=>{$(#[test] fn $test(){rows($name);})+};}
cases!{default=>"default",right=>"right",left=>"left",neo_left=>"neo-left",neo_converse=>"neo-converse",
    ignore_sig=>"ignore-sig",ignore_prom=>"ignore-prom",parallax=>"parallax",true_position=>"true-position",
    combined=>"combined",old_method=>"old-method",old_method_right=>"old-method-right",old_method_options=>"old-method-options",
    sydney=>"sydney",future=>"future",seconds=>"seconds",sidereal=>"sidereal"}
macro_rules! skies {($($test:ident=>$name:literal),+ $(,)?)=>{$(#[test] fn $test(){super::new_circles_mundane_v313_tests::assert_sky_data($name,case($name));})+};}
skies!{sky_default=>"default",sky_right=>"right",sky_left=>"left",sky_neo_left=>"neo-left",
    sky_ignore_sig=>"ignore-sig",sky_ignore_prom=>"ignore-prom",sky_parallax=>"parallax",sky_true=>"true-position",
    sky_combined=>"combined",sky_old_method=>"old-method",sky_old_right=>"old-method-right",sky_old_options=>"old-method-options",
    sky_sydney=>"sydney",sky_future=>"future",sky_seconds=>"seconds",sky_sidereal=>"sidereal"}

#[test]
fn sky_label_turn_matches_v314_reading() {
    for name in ["default", "sydney"] {
        let c = case(name);
        let result = crate::astro_primary_sky_geometry::compute(&c["params"]).unwrap();
        let expected = c["labelTurn"].as_f64().unwrap();
        assert_eq!(result.get("labelTurn").and_then(Value::as_f64).unwrap_or(0.0), expected, "{name}");
        if expected == 0.0 { assert!(result.get("labelTurn").is_none(), "{name}"); }
    }
}
