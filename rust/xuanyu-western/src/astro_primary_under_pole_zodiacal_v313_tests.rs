use serde_json::Value;

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-under-pole-zodiacal-v313.json")).unwrap();
    let original=data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-under-pole-zodiacal", original).clone()
}

fn assert_case(name: &str) {
    let c = case(name);
    let actual = super::compute(&c["params"]).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name, actual["pdlist"].as_array().unwrap(), c["rows"].as_array().unwrap());
}

pub(super) fn assert_prior_case(name: &str, request: &Value) {
    let c = case(name);
    assert_eq!(&c["params"], request, "recapture must match the prior request");
    let actual = super::compute(request).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name, actual["pdlist"].as_array().unwrap(), c["rows"].as_array().unwrap());
}

macro_rules! cases { ($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test() { assert_case($name); }
)+}; }
cases! {
    mode_0=>"placidus_under_pole-mode-0",
    mode_1=>"placidus_under_pole-mode-1",
    mode_2=>"placidus_under_pole-mode-2",
    mode_3=>"placidus_under_pole-mode-3",
    mode_4=>"placidus_under_pole-mode-4",
    classic=>"placidus_under_pole-classic",
    neo_left=>"placidus_under_pole-neo-left",
    right_mode_2=>"placidus_under_pole-right-mode-2",
    mode_1_ignore=>"placidus_under_pole-mode-1-ignore",
    mode_4_position=>"placidus_under_pole-mode-4-position",
    extras=>"placidus_under_pole-extras",
    sydney=>"placidus_under_pole-sydney",
    sidereal=>"placidus_under_pole-sidereal",
    future=>"placidus_under_pole-future",
    bce=>"placidus_under_pole-bce",
    long_years=>"placidus_under_pole-long-years",
    ignore_both=>"placidus_under_pole-ignore-both",
    direct_only=>"placidus_under_pole-direct-only",
    converse_only=>"placidus_under_pole-converse-only",
    without_conjunction=>"placidus_under_pole-without-conjunction",
    other_frame=>"placidus_under_pole-other-frame",
    seconds_coordinates=>"placidus_under_pole-seconds-coordinates",
    classic_neo=>"placidus_under_pole-classic-neo",
    high_north=>"placidus_under_pole-high-north",
    high_south=>"placidus_under_pole-high-south",
}

#[test]
fn sky_and_event_points_follow_installed_source() {
    for name in ["placidus_under_pole-mode-0", "placidus_under_pole-mode-1", "placidus_under_pole-mode-4", "placidus_under_pole-neo-left", "placidus_under_pole-mode-4-position", "placidus_under_pole-extras", "placidus_under_pole-other-frame", "placidus_under_pole-seconds-coordinates", "placidus_under_pole-high-north", "placidus_under_pole-high-south"] {
        super::mundane_alcabitius_v313_tests::assert_sky_and_event_case(name, &case(name), true, true);
    }
}
