use serde_json::{json, Value};

fn contains(names: &Value, name: &str) -> bool {
    names.as_array().unwrap().iter().any(|value| value.as_str() == Some(name))
}

#[test]
fn birth_chart_option_and_flow_rpc_use_the_same_medical_school() {
    for (school, day_has_tianyi, flow_branch) in [("xieji", false, "戌"), ("ziping", true, "丑")] {
        let result = xuanyu_bazi::bazi_ui::compute_bazi_ui_at_year(&json!({
            "date":"2026-02-08", "time":"10:00:00", "zone":"+08:00",
            "timeAlg":1, "tianyiSchool":school
        }), 2026).unwrap();
        let four = &result["bazi"]["fourColumns"];
        assert_eq!(four["month"]["branch"]["cell"], "寅");
        assert_eq!(four["day"]["branch"]["cell"], "丑");
        assert_eq!(four["tianyiSchool"], school);
        assert_eq!(contains(&four["day"]["shenSha"], "天医"), day_has_tianyi);
        for zhi in ["戌", "丑"] {
            let answer = xuanyu_shusuan::chart_rpc("bazi/flow-gods", Some(json!({
                "params":{"fourColumns":four,"gan":"壬","zhi":zhi}
            }))).unwrap();
            assert_eq!(contains(&answer["Result"], "天医"), zhi == flow_branch);
        }
    }
}
