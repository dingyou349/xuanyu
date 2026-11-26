//! Full synthetic AI mount snapshots captured from the v3.13.2 reference.
use horosa_contract::{calculate_legacy_at, validate};
use serde_json::{json, Value};
#[path = "support/ai_kinastro_beiji_current_source.rs"]
mod beiji_current_source;
#[path = "support/kinastro_timezone_current_source.rs"]
mod kinastro_timezone_current_source;

#[test]
fn kinastro_mounted_snapshots_follow_gender_and_day_boundary() {
    let fixture: Value = serde_json::from_str(include_str!("../../../web/tests/fixtures/ai-kinastro-mount-v313-oracle.json")).unwrap();
    for (index, case) in fixture["cases"].as_array().unwrap().iter().enumerate() {
        let mut case = case.clone();
        beiji_current_source::apply(index, &mut case);
        kinastro_timezone_current_source::apply_ai(&mut case);
        let kind = case["kind"].as_str().unwrap();
        let source = &case["params"];
        let mut options = case["options"].as_object().unwrap().clone();
        for key in ["after23NewDay", "lateZiHourUseNextDay"] {
            if let Some(value) = options.get_mut(key) { *value = json!(value.as_i64().unwrap() == 1); }
        }
        if let Some(value) = options.get_mut("nanjiAfterLichun") { *value = json!(value.as_str().unwrap() == "1"); }
        // The reference calculator stores nanjiDay but never uses it in its
        // output; both values are captured independently in this fixture.
        options.remove("nanjiDay");
        let sex_key = match kind { "fendjing" => "fendjingSex", "nanji" => "nanjiSex", "beiji" => "beijiSex", "chunzi" => "chunziSex", _ => unreachable!() };
        options.insert(sex_key.into(), source["gender"].clone());
        let request = json!({"kind":kind,"name":"AI 对照","params":{
            "date":source["date"],"time":source["time"],"zone":source["zone"],
            "latitude":source["latitude"],"longitude":source["longitude"],"gender":source["gender"],"options":options
        }});
        let validated = validate(&request).unwrap_or_else(|error| panic!("{kind} options rejected: {error:?}"));
        let actual = calculate_legacy_at(&validated, (2026,11,10)).unwrap();
        assert_eq!(actual["timezone"].as_f64(), case["pan"]["timezone"].as_f64(), "{kind} timezone");
        for key in ["technique", "dateStr", "timeStr", "gender", "dayBoundary"] {
            if case["pan"].get(key).is_some() {
                assert_eq!(actual[key], case["pan"][key], "{kind} metadata {key}");
            }
        }
        let reference_sections = case["pan"]["sections"].as_array().unwrap();
        let local_sections = actual["sections"].as_array().unwrap();
        assert_eq!(local_sections.len(), reference_sections.len(), "{kind} section count");
        for (local, reference) in local_sections.iter().zip(reference_sections) {
            assert_eq!(local, reference, "{kind} section {}", reference["title"]);
        }
        let expected = case["snapshot"].as_str().unwrap();
        let got = actual["snapshot"].as_str().unwrap();
        if expected != got {
            let a: Vec<_> = expected.lines().collect();
            let b: Vec<_> = got.lines().collect();
            let diff: Vec<_> = (0..a.len().max(b.len())).filter_map(|i| {
                let (left, right) = (a.get(i), b.get(i));
                (left != right).then(|| format!("line {}: reference={left:?}, native={right:?}", i + 1))
            }).take(4).collect();
            panic!("{kind}: {}\n{}", case["options"], diff.join("\n"));
        }
    }
}
