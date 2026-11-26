#[path = "support/ephemeris_path_case.rs"]
mod path_case;
#[link(name = "swisseph", kind = "static")]
extern "C" {}

#[test]
fn packaged_ephemeris_opens_beyond_swiss_narrow_path_limit() {
    let suffix = (0..4).map(|i| format!("{i}-{}", "long-path".repeat(8))).collect::<Vec<_>>().join("/");
    path_case::run_path_case(&suffix, false);
}
