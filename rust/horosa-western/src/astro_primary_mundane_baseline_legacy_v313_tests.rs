use serde_json::Value;
use std::sync::OnceLock;

static CASES: OnceLock<Value> = OnceLock::new();
fn case(name: &str) -> &'static Value {
    let original = CASES.get_or_init(|| serde_json::from_str(include_str!("../test-data/primary-mundane-baseline-legacy-method-v313.json")).unwrap())
        ["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-mundane-baseline-legacy-method", original)
}
macro_rules! cases { ($($table:ident,$sky:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $table() {
        let c=case($name);
        let actual=super::compute(&c["params"]).unwrap();
        super::mundane_alcabitius_v313_tests::assert_rows($name,actual["pdlist"].as_array().unwrap(),c["rows"].as_array().unwrap());
    }
    #[test] fn $sky() { super::new_circles_mundane_v313_tests::assert_sky_data($name,case($name)); }
)+}; }
cases! {
    default,sky_default => "default",
    neo_left_direct,sky_neo_left_direct => "neo-left-direct",
    point_options,sky_point_options => "point-options",
    extras,sky_extras => "extras",
    seconds_coordinates,sky_seconds_coordinates => "seconds-coordinates",
}
