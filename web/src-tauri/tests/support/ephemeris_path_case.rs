use xuanyu_ephe as ephemeris;
use std::path::PathBuf;

pub fn run_path_case(suffix: &str, override_environment: bool) {
    let source = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/ephe");
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("target/ephe-path-probes").join(suffix);
    std::fs::create_dir_all(&path).unwrap();
    for name in ["sepl_18.se1", "semo_18.se1", "fixstars.cat"] {
        std::fs::copy(source.join(name), path.join(name)).unwrap();
    }
    ephemeris::set_data_path(path).unwrap();
    if override_environment {
        std::env::set_var("SE_EPHE_PATH", source.join("missing-external-ephemeris"));
    }
    let oracle: serde_json::Value = serde_json::from_str(include_str!("../../test-data/ephemeris-oracle.json")).unwrap();
    let case = oracle["cases"].as_array().unwrap().iter().find(|case| case["id"] == "tropical-house-3").unwrap();
    let want = case["planets"].as_array().unwrap().iter().find(|body| body["id"] == "Sun").unwrap();
    let session = ephemeris::EphemerisSession::new(None).unwrap();
    let got = session.planet(case["jd"].as_f64().unwrap(), 0, ephemeris::SWIEPH | ephemeris::SPEED).unwrap();
    for (index, field) in [(0, "lon"), (1, "lat"), (3, "lonspeed")] {
        assert!((got[index] - want[field].as_f64().unwrap()).abs() < 1e-8, "packaged ephemeris changed with installation path or environment");
    }
}
