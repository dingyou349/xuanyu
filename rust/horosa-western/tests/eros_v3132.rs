use horosa_western::western_lots::compute_western_lots;
use serde_json::Value;

fn run_case(id: &str) -> Value {
    // These real PerChart inputs were captured by generate-rust-western-lots-oracle.py.
    static FIXTURE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    let fixture = FIXTURE.get_or_init(|| {
        serde_json::from_str(include_str!("../test-data/western-lots-oracle.json")).unwrap()
    });
    let case = fixture["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|case| case["id"] == id)
        .unwrap();
    compute_western_lots(
        &case["chart"],
        &case["params"],
        case["isDiurnal"].as_bool().unwrap(),
    )
    .unwrap()
}

fn lon(lots: &Value, id: &str) -> f64 {
    lots.as_array()
        .unwrap()
        .iter()
        .find(|lot| lot["id"] == id)
        .unwrap()["lon"]
        .as_f64()
        .unwrap()
}

#[test]
fn paulus_eros_matches_venus_in_day_and_night_charts() {
    // Captured by executing upstream v3.13.2 PerChart with the real chart inputs.
    for (id, expected) in [
        ("default-12", 180.73935342964148),
        ("default-00", 85.19913880146763),
    ] {
        let lots = run_case(id);
        assert!((lon(&lots, "Pars Eros") - expected).abs() < 1e-8, "{id}");
        assert!(
            (lon(&lots, "Pars Eros") - lon(&lots, "Pars Venus")).abs() < 1e-8,
            "{id}"
        );
    }
}

#[test]
fn paulus_sign_projection_keeps_eros_and_venus_together() {
    for (id, expected) in [
        ("matrix-12-011001", 204.7742655350572),
        ("matrix-00-011001", 75.89376111596707),
    ] {
        let lots = run_case(id);
        assert!((lon(&lots, "Pars Eros") - expected).abs() < 1e-8, "{id}");
        assert!(
            (lon(&lots, "Pars Eros") - lon(&lots, "Pars Venus")).abs() < 1e-8,
            "{id}"
        );
    }
}

#[test]
fn explicit_valens_eros_variant_is_unchanged() {
    for (id, expected) in [
        ("matrix-12-011100", 145.67990548485025),
        ("matrix-00-011100", 327.89457832475193),
    ] {
        assert!(
            (lon(&run_case(id), "Pars Eros") - expected).abs() < 1e-8,
            "{id}"
        );
    }
}
