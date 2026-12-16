use serde_json::Value;

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-field-plane-extra-v313.json")).unwrap();
    let original = data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-field-plane-extra", original).clone()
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
    along_neo_options=>"along-neo-options",
    along_classic_right=>"along-classic-right",
    along_extras=>"along-extras",
    morinus_classic_options=>"morinus-classic-options",
    horizontal_classic_options=>"horizontal-classic-options",
    koch_classic_options=>"koch-classic-options",
    topocentric_options=>"topocentric-options",
    under_pole_options=>"under-pole-options",
    legacy_neo_left=>"legacy-neo-left",
    classic_extra_axes=>"classic-extra-axes",
    campanus_south_classic=>"campanus-south-classic",
}

fn assert_sky_case(name: &str) {
    super::new_circles_mundane_v313_tests::assert_sky_data(name, &case(name));
}

macro_rules! sky_cases { ($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test() { assert_sky_case($name); }
)+}; }
sky_cases! {
    sky_along_neo_options=>"along-neo-options",
    sky_morinus_classic_options=>"morinus-classic-options",
    sky_horizontal_classic_options=>"horizontal-classic-options",
    sky_koch_classic_options=>"koch-classic-options",
    sky_topocentric_options=>"topocentric-options",
    sky_under_pole_options=>"under-pole-options",
    sky_legacy_neo_left=>"legacy-neo-left",
    sky_classic_extra_axes=>"classic-extra-axes",
}
