use serde_json::Value;

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-aspect-latitude-v313.json")).unwrap();
    let original = data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-aspect-latitude", original).clone()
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
    core_0=>"core-0", core_1=>"core-1", core_2=>"core-2", core_3=>"core-3", core_4=>"core-4",
    meridian_house=>"meridian-house", porphyry_house=>"porphyry-house", equal_house=>"equal-house",
    hour_house=>"hour-house", along_cosine=>"along-cosine", along_house=>"along-house",
    edmund_linear=>"edmund-linear", edmund_house=>"edmund-house", core_ignore=>"core-ignore",
    core_position=>"core-position", core_extras=>"core-extras", southern_house=>"southern-house",
    sidereal_cosine=>"sidereal-cosine", future_linear=>"future-linear", bce_house=>"bce-house",
    mundane_inert=>"mundane-inert",
}

#[test]
fn sky_and_event_points_follow_installed_source() {
    for name in ["core-2", "core-4", "core-position", "core-extras", "along-cosine", "edmund-linear"] {
        super::mundane_alcabitius_v313_tests::assert_sky_and_event_case(name, &case(name), false, false);
    }
}
