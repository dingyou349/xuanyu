use serde_json::Value;
use std::sync::OnceLock;

static CASES: OnceLock<Value> = OnceLock::new();
fn case(name: &str) -> &'static Value {
    let original = CASES.get_or_init(|| serde_json::from_str(include_str!("../test-data/primary-direct-zodiacal-v313.json")).unwrap())
        ["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-direct-zodiacal", original)
}
fn rows(name: &str) {
    let c=case(name);
    let actual=super::compute(&c["params"]).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name,actual["pdlist"].as_array().unwrap(),c["rows"].as_array().unwrap());
}
macro_rules! cases { ($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test() { rows($name); }
)+}; }
cases! {
    zodiacal_default=>"zodiacal-default", zodiacal_left=>"zodiacal-left", zodiacal_right=>"zodiacal-right",
    zodiacal_neo=>"zodiacal-neo", zodiacal_neo_left=>"zodiacal-neo-left-direct", zodiacal_neo_right=>"zodiacal-neo-right-converse",
    zodiacal_ignore_sig=>"zodiacal-ignore-sig", zodiacal_ignore_prom=>"zodiacal-ignore-prom",
    zodiacal_parallax=>"zodiacal-parallax", zodiacal_true=>"zodiacal-true-position", zodiacal_points=>"zodiacal-point-options",
    zodiacal_lat=>"zodiacal-aspect-lat", zodiacal_parallel=>"zodiacal-parallel", zodiacal_extras=>"zodiacal-extras",
    zodiacal_lat_1=>"zodiacal-aspect-lat-1", zodiacal_lat_3=>"zodiacal-aspect-lat-3", zodiacal_lat_4=>"zodiacal-aspect-lat-4",
    zodiacal_sydney=>"zodiacal-sydney", zodiacal_sidereal=>"zodiacal-sidereal", zodiacal_future=>"zodiacal-future",
    zodiacal_sydney_sidereal=>"zodiacal-sydney-sidereal", zodiacal_sydney_future=>"zodiacal-sydney-future",
    zodiacal_sydney_topo=>"zodiacal-sydney-topocentric", zodiacal_true_node=>"zodiacal-true-node",
    zodiacal_topo_moon=>"zodiacal-topocentric-moon", zodiacal_fortune_reversal=>"zodiacal-fortune-reversal", zodiacal_fortune_sign=>"zodiacal-fortune-sign",
    zodiacal_bce=>"zodiacal-bce", zodiacal_long=>"zodiacal-long-years", zodiacal_no_conjunction=>"zodiacal-without-conjunction",
    zodiacal_seconds=>"zodiacal-seconds-coordinates", zodiacal_north=>"zodiacal-high-north", zodiacal_south=>"zodiacal-high-south",
    ra_default=>"ra_direct-default", ra_left=>"ra_direct-left", ra_right=>"ra_direct-right", ra_neo=>"ra_direct-neo",
    ra_neo_left=>"ra_direct-neo-left-direct", ra_neo_right=>"ra_direct-neo-right-converse",
    ra_ignore_sig=>"ra_direct-ignore-sig", ra_ignore_prom=>"ra_direct-ignore-prom", ra_parallax=>"ra_direct-parallax",
    ra_true=>"ra_direct-true-position", ra_points=>"ra_direct-point-options", ra_lat=>"ra_direct-aspect-lat",
    ra_parallel=>"ra_direct-parallel", ra_extras=>"ra_direct-extras", ra_sydney=>"ra_direct-sydney",
    ra_lat_1=>"ra_direct-aspect-lat-1", ra_lat_3=>"ra_direct-aspect-lat-3", ra_lat_4=>"ra_direct-aspect-lat-4",
    ra_sidereal=>"ra_direct-sidereal", ra_future=>"ra_direct-future", ra_bce=>"ra_direct-bce", ra_long=>"ra_direct-long-years",
    ra_sydney_sidereal=>"ra_direct-sydney-sidereal", ra_sydney_future=>"ra_direct-sydney-future",
    ra_sydney_topo=>"ra_direct-sydney-topocentric", ra_true_node=>"ra_direct-true-node",
    ra_topo_moon=>"ra_direct-topocentric-moon", ra_fortune_reversal=>"ra_direct-fortune-reversal", ra_fortune_sign=>"ra_direct-fortune-sign",
    ra_no_conjunction=>"ra_direct-without-conjunction", ra_seconds=>"ra_direct-seconds-coordinates",
    ra_north=>"ra_direct-high-north", ra_south=>"ra_direct-high-south",
}
macro_rules! skies { ($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test() { super::new_circles_mundane_v313_tests::assert_sky_data($name,case($name)); }
)+}; }
skies! {
    sky_zodiacal_default=>"zodiacal-default", sky_zodiacal_left=>"zodiacal-left",
    sky_zodiacal_neo_left=>"zodiacal-neo-left-direct", sky_zodiacal_points=>"zodiacal-point-options",
    sky_zodiacal_extras=>"zodiacal-extras", sky_zodiacal_sidereal=>"zodiacal-sidereal", sky_zodiacal_seconds=>"zodiacal-seconds-coordinates",
    sky_zodiacal_lat_1=>"zodiacal-aspect-lat-1", sky_zodiacal_lat_2=>"zodiacal-aspect-lat", sky_zodiacal_lat_3=>"zodiacal-aspect-lat-3", sky_zodiacal_lat_4=>"zodiacal-aspect-lat-4",
    sky_zodiacal_sydney=>"zodiacal-sydney", sky_zodiacal_sydney_sidereal=>"zodiacal-sydney-sidereal", sky_zodiacal_sydney_topo=>"zodiacal-sydney-topocentric",
    sky_zodiacal_true_node=>"zodiacal-true-node", sky_zodiacal_topo_moon=>"zodiacal-topocentric-moon", sky_zodiacal_fortune_reversal=>"zodiacal-fortune-reversal", sky_zodiacal_fortune_sign=>"zodiacal-fortune-sign",
    sky_ra_default=>"ra_direct-default", sky_ra_left=>"ra_direct-left", sky_ra_neo_left=>"ra_direct-neo-left-direct",
    sky_ra_points=>"ra_direct-point-options", sky_ra_extras=>"ra_direct-extras", sky_ra_sidereal=>"ra_direct-sidereal",
    sky_ra_seconds=>"ra_direct-seconds-coordinates",
    sky_ra_lat_1=>"ra_direct-aspect-lat-1", sky_ra_lat_2=>"ra_direct-aspect-lat", sky_ra_lat_3=>"ra_direct-aspect-lat-3", sky_ra_lat_4=>"ra_direct-aspect-lat-4",
    sky_ra_sydney=>"ra_direct-sydney", sky_ra_sydney_sidereal=>"ra_direct-sydney-sidereal", sky_ra_sydney_topo=>"ra_direct-sydney-topocentric",
    sky_ra_true_node=>"ra_direct-true-node", sky_ra_topo_moon=>"ra_direct-topocentric-moon", sky_ra_fortune_reversal=>"ra_direct-fortune-reversal", sky_ra_fortune_sign=>"ra_direct-fortune-sign",
}
