use xuanyu_cnyibu::cetian_full_chart::{apply_palace_display, compute};
use serde_json::{json, Value};

#[test]
fn native_charts_match_live_reference_fields() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/ai-cetian-reference-v3161.json")).unwrap();
    for (index, case) in fixture["cases"].as_array().unwrap().iter().enumerate() {
        let p = &case["params"];
        let location = ["location", "place", "pos"].iter()
            .find_map(|key| p[*key].as_str().filter(|value| !value.is_empty()))
            .unwrap_or_default();
        let mut native = json!({
            "date": p["date"], "time": p["time"], "zone": p["zone"],
            "latitude": p["latitude"], "longitude": p["longitude"],
            "location_name": location,
            "gender": if p["gender"] == "female" { "女" } else { "男" },
            "method": p["method"],
        });
        for (reference, local) in [("lunarMode", "lunar_mode"), ("starOrder", "star_order"),
            ("shenGongMode", "shen_gong_mode"), ("daxianMode", "daxian_mode"),
            ("brightnessSchool", "brightness_school")] {
            if !p[reference].is_null() { native[local] = p[reference].clone(); }
        }
        let mut actual = compute(&native).unwrap();
        // CeTianSrv.pan applies the requested palace names after computing the chart.
        apply_palace_display(&mut actual["palaces"], p, p["method"] == "book");
        assert_eq!(actual["coreChartAvailable"], true, "case {index}");
        for (key, expected) in case["expected"]["cetian"].as_object().unwrap() {
            if ["julian_day", "timezone", "latitude", "longitude"].contains(&key.as_str()) {
                assert!((actual[key].as_f64().unwrap() - expected.as_f64().unwrap()).abs() < 1e-7, "case {index}, {key}");
            } else {
                assert_eq!(&actual[key], expected, "case {index}, {key}");
            }
        }
    }
}

#[test]
fn native_yiyu_families_match_live_reference_fields() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/ai-cetian-reference-v3161.json")).unwrap();
    for (index, case) in fixture["cases"].as_array().unwrap().iter().enumerate().take(2) {
        let p = &case["params"];
        let chart = &case["expected"]["cetian"];
        let expected = &case["expected"]["yiyu"];
        let year = p["liunianYear"].as_i64().unwrap();
        let mut common = json!({
            "year_stem": chart["lunar_year_stem"], "year_branch": chart["lunar_year_branch"],
            "lunar_month": chart["lunar_month"], "lunar_day": chart["lunar_day"],
            "hour_branch": chart["hour_branch"], "ming_gong_branch": chart["ming_gong_branch"],
            "shen_gong_branch": chart["shen_gong_branch"], "palaces": chart["palaces"],
            "liunian_year": year, "birth_lunar_year": chart["lunar_year"],
            "liunian_branch": (year - 4).rem_euclid(12), "liunian_stem": (year - 4).rem_euclid(10),
            "tianluo_mode": p["tianluoMode"].as_str().unwrap_or("benshu"),
            "qisha_mode": p["liunianQishaMode"].as_str().unwrap_or("shengshi"),
        });
        let shun = (chart["yin_yang"] == "陽" && chart["gender"] == "男") ||
            (chart["yin_yang"] == "陰" && chart["gender"] == "女");
        let start = if chart["daxian_mode"] == "legacy" {
            if shun { &chart["ming_gong_branch"] } else { &chart["shen_gong_branch"] }
        } else if chart["yin_yang"] == "陽" { &chart["ming_gong_branch"] } else { &chart["shen_gong_branch"] };
        common["is_shun"] = json!(shun);
        common["start_branch"] = start.clone();
        common["zayao"] = expected["zayao"].clone();
        for (method, key) in [
            ("compute_liunian", "liunian"), ("compute_shensha", "shensha"),
            ("compute_huizhao", "huizhao"), ("compute_yunxian", "yunxian"),
            ("compute_bianyao", "bianyao"), ("match_duanjue", "duanjue"),
            ("compute_yinyang_gong", "yinyang_gong"), ("compute_nayin", "nayin"),
            ("collect_xingge_verses", "xingge_verses"), ("ruyuan_month_row", "ruyuan_month"),
        ] {
            let actual = xuanyu_cnyibu::cetian_yiyu::compute(method, &common).unwrap();
            assert_eq!(actual, expected[key], "case {index}, {key}");
        }
        let zayao = xuanyu_cnyibu::cetian_yiyu::compute("compute_zayao", &common).unwrap();
        assert_eq!(zayao[0], expected["zayao"], "case {index}, zayao");
        assert_eq!(zayao[1], expected["zayao_notes"], "case {index}, zayao_notes");
    }
}
