//! Native Bazi command-boundary goldens: compiled once against the actual crate root.
#[cfg(test)]
mod native_ui_request_parity {
    use serde_json::{json, Value};

    /// PC original lunar-javascript Goldens: four real 23:30 zi-hour methods.
    /// Exercise the PUBLIC calculate_chart("bazi") request including nested
    /// options, not an internal-only calendar helper.
    #[test]
    fn official_bazi_nested_options_four_original_late_zi_methods_exact() {
        let fixture: Value =
            serde_json::from_str(include_str!("../../../rust/xuanyu-shusuan/test-data/bazi-lunar-oracle.json"))
                .expect("unmodified Windows Bazi calendar Goldens");
        let entries = fixture["cases"].as_array().unwrap();
        let mut covered = std::collections::HashSet::new();
        for case in entries.iter() {
            if !case["id"].as_str().unwrap_or("").starts_with("late-zi-0-") {
                continue;
            }
            let source = &case["params"];
            let after = source["after23NewDay"].as_i64().unwrap();
            let late = source["lateZiHourUseNextDay"].as_i64().unwrap();
            if !covered.insert((after, late)) {
                continue;
            }
            let request = json!({"date":source["date"],"time":source["time"],
                "zone":source["zone"],"lon":source["lon"],"lat":source["lat"],
                "options":{"timeAlg":source["timeAlg"],"gender":source["gender"],
                    "after23NewDay":after,"lateZiHourUseNextDay":late}});
            let got = crate::calculate_chart("bazi".into(), "四种晚子时原版还原".into(), request)
                .unwrap_or_else(|e| panic!("night-zi {after}/{late}: {e}"));
            let columns = &got["result"]["bazi"]["fourColumns"];
            for part in ["year", "month", "day", "time"] {
                let got_pillar = columns[part]["ganzi"]
                    .as_str()
                    .unwrap_or_else(|| panic!("missing real {part} GanZhi for {after}/{late}"));
                let key = if part == "time" { "hour" } else { part };
                assert_eq!(
                    got_pillar,
                    case["expected"]["pillars"][key].as_str().unwrap(),
                    "Windows source day/time boundary {after}/{late} part {part}"
                );
            }
        }
        assert_eq!(
            covered.len(),
            4,
            "all four original late-Zi boundary pairs must be tested"
        );
    }
    #[test]
    fn official_numeric_gender_male_female_have_distinct_true_luck_directions() {
        let base = json!({"date":"1990-05-18","time":"23:30:00",
            "zone":"+08:00","lon":"118e27","lat":"31n38",
            "options":{"gender":0,"timeAlg":1,"after23NewDay":0,"lateZiHourUseNextDay":0}});
        let female = crate::calculate_chart("bazi".into(), "坤造原典".into(), base.clone())
            .expect("real original female birth");
        let mut male = base;
        male["options"]["gender"] = json!(1);
        let male = crate::calculate_chart("bazi".into(), "乾造原典".into(), male)
            .expect("real original male birth");
        let f = &female["result"]["bazi"];
        let m = &male["result"]["bazi"];
        assert_eq!(f["gender"], "Female", "numeric zero MUST be female");
        assert_eq!(m["gender"], "Male", "numeric one MUST be male");
        let f_main = f["mainDirection"][1]["ganzi"].as_str().unwrap_or("");
        let m_main = m["mainDirection"][1]["ganzi"].as_str().unwrap_or("");
        assert!(
            !f_main.is_empty() && !m_main.is_empty(),
            "genuine native fortunes must exist"
        );
        assert_ne!(
            f_main, m_main,
            "original yang-year luck directions differ by sex"
        );
    }

    #[test]
    fn string_gender_female_and_male_are_supported_and_params_are_strings() {
        let female_req = serde_json::json!({
            "date": "1990-05-18",
            "time": "23:30:00",
            "zone": "+08:00",
            "latitude": 31.63,
            "longitude": 118.45,
            "gender": "female"
        });
        let res_f = crate::calculate_chart("bazi".into(), "坤造字符串".into(), female_req)
            .expect("calculate bazi female");
        assert_eq!(res_f["result"]["bazi"]["gender"], "Female");
        assert_eq!(res_f["params"]["gender"], "female");

        let male_req = serde_json::json!({
            "date": "1990-05-18",
            "time": "23:30:00",
            "zone": "+08:00",
            "latitude": 31.63,
            "longitude": 118.45,
            "gender": "male"
        });
        let res_m = crate::calculate_chart("bazi".into(), "乾造字符串".into(), male_req)
            .expect("calculate bazi male");
        assert_eq!(res_m["result"]["bazi"]["gender"], "Male");
        assert_eq!(res_m["params"]["gender"], "male");

        let f_main = res_f["result"]["bazi"]["mainDirection"][1]["ganzi"].as_str().unwrap();
        let m_main = res_m["result"]["bazi"]["mainDirection"][1]["ganzi"].as_str().unwrap();
        assert_ne!(f_main, m_main);
    }
}
