#[path = "support/ephemeris_path_case.rs"]
mod path_case;
#[link(name = "swisseph", kind = "static")]
extern "C" {}

#[test]
fn packaged_ephemeris_opens_from_chinese_installation_path() {
    path_case::run_path_case("中文安装路径", false);
}
