use serde_json::Value;

fn case(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-field-plane-v313.json")).unwrap();
    let original = data["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-field-plane", original).clone()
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
    ptolemy_default=>"ptolemy-default",
    placidus_default=>"placidus-default",
    regiomontanus_default=>"regiomontanus-default",
    campanus_default=>"campanus-default",
    topocentric_default=>"topocentric-default",
    placidus_under_pole_default=>"placidus_under_pole-default",
    zodiacal_default=>"zodiacal-default",
    ra_direct_default=>"ra_direct-default",
    in_zodiaco_lon_default=>"in_zodiaco_lon-default",
    in_zodiaco_abs_default=>"in_zodiaco_abs-default",
    morinus_default=>"morinus-default",
    horizontal_default=>"horizontal-default",
    koch_default=>"koch-default",
    ptolemy_classic=>"ptolemy-classic",
    placidus_classic=>"placidus-classic",
    regiomontanus_classic=>"regiomontanus-classic",
    edmund_classic=>"edmund-classic",
    ignore_prom=>"ignore-prom",
    classic_ignore_prom=>"classic-ignore-prom",
    ignore_sig=>"ignore-sig",
    true_position=>"true-position",
    neo_left=>"neo-left",
    right=>"right",
    extras=>"extras",
    sydney=>"sydney",
    sidereal=>"sidereal",
    future=>"future",
    bce=>"bce",
    long_years=>"long-years",
    without_conjunction=>"without-conjunction",
    direct_only=>"direct-only",
    converse_only=>"converse-only",
    high_north=>"high-north",
    high_south=>"high-south",
}

fn assert_sky_case(name: &str) {
    super::new_circles_mundane_v313_tests::assert_sky_data(name, &case(name));
}

macro_rules! sky_cases { ($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test() { assert_sky_case($name); }
)+}; }
sky_cases! {
    sky_ptolemy=>"ptolemy-default", sky_placidus=>"placidus-default",
    sky_regiomontanus=>"regiomontanus-default", sky_classic=>"ptolemy-classic",
    sky_edmund=>"edmund-classic", sky_ignore_prom=>"ignore-prom",
    sky_true_position=>"true-position", sky_neo=>"neo-left", sky_extras=>"extras",
    sky_sydney=>"sydney", sky_high_north=>"high-north",
}
