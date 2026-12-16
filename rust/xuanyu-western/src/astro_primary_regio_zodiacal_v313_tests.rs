use serde_json::Value;

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-regio-zodiacal-v313.json")).unwrap();
    let original=data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-regio-zodiacal", original).clone()
}

fn assert_case(name: &str) {
    let c = case(name);
    let actual = super::compute(&c["params"]).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name, actual["pdlist"].as_array().unwrap(), c["rows"].as_array().unwrap());
}

macro_rules! cases { ($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test() { assert_case($name); }
)+}; }
cases! {
    regio_0=>"regio-mode-0", regio_1=>"regio-mode-1", regio_2=>"regio-mode-2", regio_3=>"regio-mode-3", regio_4=>"regio-mode-4",
    campanus_0=>"campanus-mode-0", campanus_1=>"campanus-mode-1", campanus_2=>"campanus-mode-2", campanus_3=>"campanus-mode-3", campanus_4=>"campanus-mode-4",
    classic=>"classic", neo_left=>"neo-left", right_mode_2=>"right-mode-2", mode_1_ignore=>"mode-1-ignore",
    mode_4_position=>"mode-4-position", extras=>"extras", sydney=>"sydney", sidereal=>"sidereal",
    future=>"future", bce=>"bce", long_years=>"long-years", gouchon=>"gouchon",
    ignore_sig=>"ignore-sig", ignore_both=>"ignore-both", direct_only=>"direct-only", converse_only=>"converse-only",
    without_conjunction=>"without-conjunction", other_frame=>"other-frame", method_core=>"method-core",
    seconds_coordinates=>"seconds-coordinates", classic_neo=>"classic-neo",
}

#[test]
fn sky_and_event_points_follow_installed_source() {
    for name in ["regio-mode-0", "regio-mode-1", "regio-mode-4", "campanus-mode-4", "neo-left", "mode-4-position", "extras", "other-frame", "method-core", "seconds-coordinates"] {
        super::mundane_alcabitius_v313_tests::assert_sky_and_event_case(name, &case(name), true, false);
    }
}
