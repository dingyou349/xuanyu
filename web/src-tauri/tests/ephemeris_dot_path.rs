#[path = "support/ephemeris_path_case.rs"]
mod path_case;
#[link(name = "swisseph", kind = "static")]
extern "C" {}

#[test]
fn packaged_ephemeris_normalizes_resource_path_components_before_wide_io() {
    path_case::run_path_case("temporary/../中文相对路径", false);
}
