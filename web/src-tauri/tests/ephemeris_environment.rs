#[path = "support/ephemeris_path_case.rs"]
mod path_case;
#[link(name = "swisseph", kind = "static")]
extern "C" {}

#[test]
fn packaged_ephemeris_ignores_external_path_override() {
    // The Windows CRT snapshots inherited variables independently from Rust's
    // SetEnvironmentVariableW. Spawn this same test with an inherited override
    // so the real C getenv sees the hostile value from process startup.
    if std::env::var_os("HOROSA_EPHE_ENV_CHILD").is_none() {
        let result = std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "packaged_ephemeris_ignores_external_path_override", "--nocapture"])
            .env("HOROSA_EPHE_ENV_CHILD", "1")
            .env("SE_EPHE_PATH", std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("target/no-external-ephemeris"))
            .output().unwrap();
        assert!(result.status.success(), "{}\n{}", String::from_utf8_lossy(&result.stdout), String::from_utf8_lossy(&result.stderr));
        return;
    }
    path_case::run_path_case("environment-path", true);
}
