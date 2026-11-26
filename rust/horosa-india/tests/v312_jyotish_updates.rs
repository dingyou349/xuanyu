use horosa_india::{india_annual, india_kp_muhurta, india_tajaka_pure, india_transit, india_varga};
use serde_json::{json, Value};

fn live() -> Value {
    serde_json::from_str(include_str!("../test-data/india-v312-kp-varga.json")).unwrap()
}

#[test]
fn v312_kp_uses_d1_cusp_significators_and_node_proxies() {
    let source = live();
    let actual = india_kp_muhurta::compute_india_kp_muhurta_method(
        "kp", &source["display"], &source["params"], Some(&source["display"]),
    ).unwrap();
    for (id, expected) in source["expected"]["kp"]["significators"].as_object().unwrap() {
        for (key, value) in expected.as_object().unwrap() {
            assert_eq!(actual["significators"][id][key], *value, "significators/{id}/{key}");
        }
    }
    for key in ["basis", "houseBasis", "nodeProxy", "rulingPlanets"] {
        assert_eq!(actual[key], source["expected"]["kp"][key], "{key}");
    }
    let mut divided = source["display"].clone();
    divided["chart"]["objects"][0]["lon"] = json!(0.0);
    let again = india_kp_muhurta::compute_india_kp_muhurta_method(
        "kp", &divided, &source["params"], Some(&source["display"]),
    ).unwrap();
    assert_eq!(actual, again);
}

#[test]
fn v312_muhurta_matches_live_vedic_day_and_night_sequence() {
    let source = live();
    let actual = india_kp_muhurta::compute_india_kp_muhurta_method(
        "muhurta", &source["display"], &source["params"], Some(&source["display"]),
    ).unwrap();
    assert_eq!(actual, source["expected"]["muhurta"]);
}

#[test]
fn v312_varga_comparison_includes_d5_and_d11() {
    let source = live();
    assert_eq!(india_varga::varga_variants(&source["display"]["chart"]["objects"], &Value::Null), source["expected"]["vargaVariants"]);
    assert_eq!(india_varga::normalize_varga_variants(&json!({"5":"parashara","11":"cyclic"})).len(), 2);
}

#[test]
fn v312_d8_fixed_sign_and_exact_varga_boundary() {
    assert_eq!(india_varga::varga_position(30.0, 8, None), 240.0);
    assert_eq!(india_varga::varga_position(40.0, 3, None), 150.0);
    assert_eq!(india_varga::varga_position(40.0 - 1e-12, 3, None), 150.0);
    assert_eq!(india_varga::varga_position(8.0, 5, Some("parashara")), 310.0);
    assert_eq!(india_varga::varga_position(30.0, 11, Some("cyclic")), 330.0);
}

#[test]
fn v312_annual_basis_keeps_actual_retrograde_flags() {
    let source = live();
    let basis = india_annual::compute_india_annual_basis(&source["params"], &source["display"], &Value::Null, "2026-10-29 12:00:00").unwrap();
    assert_eq!(basis["inputs"]["retro"]["Jupiter"], true);
    let result = india_tajaka_pure::compute_india_tajaka_pure("build_tajaka", &basis["inputs"]).unwrap();
    assert_eq!(result["yogas"]["pairwise"], source["expected"]["tajaka"]["yogas"]["pairwise"]);
}

#[test]
fn v312_sarvatobhadra_abhijit_uses_niu_label() {
    let data = india_transit::compute_india_transit_pure("compute_sbc", &json!({})).unwrap();
    assert_eq!(data["layout"]["rows"][21]["labelCn"], "牛");
}

#[test]
fn varga_house_declination_uses_the_original_swiss_transform_exactly() {
    let geometry = india_varga::varga_geometry(1.0, 90.0, 9, None, 0);
    assert_eq!(geometry["houseDecl"][1].as_f64(), Some(11.472305451119263));
    assert_eq!(geometry["houseDecl"][5].as_f64(), Some(11.472305451119263));
    assert_eq!(geometry["houseDecl"][8].as_f64(), Some(-20.15096886082532));
}
