use crate::*;
use serde_json::json;

#[path = "../../../rust/xuanyu-service/src/reference_jdn_final_cases.rs"]
mod jdn_final_cases;

// Recorded from the current reference on the unchanged historical inputs;
// the independent source and projection details are documented with the fixture.
fn native_base_current_source() -> &'static Value {
    static ORACLE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    ORACLE.get_or_init(|| {
        use std::io::Read;
        let mut raw = Vec::new();
        flate2::read::GzDecoder::new(&include_bytes!("../test-data/native-base-current-source-oracle.json.gz")[..])
            .read_to_end(&mut raw).expect("decompress current source oracle");
        serde_json::from_slice(&raw).expect("parse current source oracle")
    })
}

fn assert_source_json(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Object(actual), Value::Object(expected)) => {
            let actual_filtered: serde_json::Map<String, Value> = actual
                .iter()
                .filter(|(k, _)| expected.contains_key(*k))
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect();
            assert_eq!(actual_filtered.len(), expected.len(), "{path}: field count");
            for (key, value) in expected {
                assert_source_json(actual_filtered.get(key).unwrap_or_else(|| panic!("{path}/{key}: missing")), value, &format!("{path}/{key}"));
            }
        }
        (Value::Array(actual), Value::Array(expected)) => {
            assert_eq!(actual.len(), expected.len(), "{path}: array length");
            let mut got_sorted;
            let mut want_sorted;
            let (got_slice, want_slice) = if actual.first().and_then(|v| v.get("zhu")).is_some() {
                got_sorted = actual.clone();
                want_sorted = expected.clone();
                got_sorted.sort_by_key(|v| (v.get("cell").and_then(Value::as_str).unwrap_or("").to_string(), v.get("zhu").and_then(Value::as_str).unwrap_or("").to_string()));
                want_sorted.sort_by_key(|v| (v.get("cell").and_then(Value::as_str).unwrap_or("").to_string(), v.get("zhu").and_then(Value::as_str).unwrap_or("").to_string()));
                (got_sorted.as_slice(), want_sorted.as_slice())
            } else {
                (actual.as_slice(), expected.as_slice())
            };
            for (i, (a, b)) in got_slice.iter().zip(want_slice).enumerate() {
                assert_source_json(a, b, &format!("{path}/{i}"));
            }
        }
        (Value::Number(actual), Value::Number(expected)) => {
            let (a, b) = (actual.as_f64().unwrap(), expected.as_f64().unwrap());
            assert!((a-b).abs() <= 1e-10, "{path}: {a} != {b}");
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

// Constructor metadata remains independently checked after the analysis layer
// fills gods and gua. Those additions have their own complete-source regression.
fn constructor_metadata(value: &Value) -> Value {
    match value {
        Value::Object(map) => Value::Object(map.iter()
            .filter(|(key, _)| !["goodGods", "badGods", "neutralGods", "taisuiGods", "gua"].contains(&key.as_str()))
            .map(|(key, value)| (key.clone(), constructor_metadata(value))).collect()),
        Value::Array(array) => Value::Array(array.iter().map(constructor_metadata).collect()),
        _ => value.clone(),
    }
}

fn expand_oracle_objects(value: &Value, objects: &Value) -> Value {
    match value {
        Value::Object(map) if map.len() == 1 && map.get("$object").and_then(Value::as_str).is_some() =>
            expand_oracle_objects(&objects[map["$object"].as_str().unwrap()], objects),
        Value::Object(map) => Value::Object(map.iter().map(|(key, value)|
            (key.clone(), expand_oracle_objects(value, objects))).collect()),
        Value::Array(array) => Value::Array(array.iter().map(|v| expand_oracle_objects(v, objects)).collect()),
        _ => value.clone(),
    }
}

fn unpack_ui_oracle(nodes: &[Value], index: usize) -> Value {
    let node = &nodes[index];
    if let Some(atom) = node.get("atom") { return atom.clone(); }
    if let Some(items) = node.get("array").and_then(Value::as_array) {
        return Value::Array(items.iter().map(|item| unpack_ui_oracle(nodes, item.as_u64().unwrap() as usize)).collect());
    }
    Value::Object(node["object"].as_array().unwrap().iter().map(|row|
        (row[0].as_str().unwrap().to_owned(), unpack_ui_oracle(nodes, row[1].as_u64().unwrap() as usize))).collect())
}

// Same independently recorded UI execution as the complete frozen-year suite.
// Keep the old bytes and every input identity pinned; only source results move.
fn bazi_ui_current_source() -> &'static Value {
    static ORACLE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    ORACLE.get_or_init(|| {
        use sha2::{Digest, Sha256};
        let old = include_bytes!("../test-data/bazi-ui-oracle.json");
        let current = include_bytes!("../test-data/bazi-ui-current-source-oracle.json");
        let sha = |bytes: &[u8]| Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect::<String>();
        assert_eq!(sha(old), "8f29141b6021ed5ae39d60253262c0a7a526e83b5f86345298877a72279768fe");
        assert_eq!(sha(current), "385894723e6da4ec8408fc1f176f808b15808f66647b18646cac82d132513240");
        let old: Value = serde_json::from_slice(old).unwrap();
        let current: Value = serde_json::from_slice(current).unwrap();
        for (group, count) in [("cases",393), ("metadataCases",396), ("helperCases",48)] {
            let before = old[group].as_array().unwrap();
            let after = current[group].as_array().unwrap();
            assert_eq!(before.len(), count); assert_eq!(after.len(), count);
            for (before, after) in before.iter().zip(after) {
                for key in ["id","params","opts","currentYear","method"] {
                    assert_eq!(before.get(key), after.get(key), "current source input changed: {group} {key}");
                }
            }
        }
        current
    })
}

// The original source eagerly loads these two values only for the current
// local year. Complete frozen-clock checks live in tests/bazi_ui.rs; route
// checks retain every other original field without depending on today's year.
fn without_ui_current_year_enrichment(value: &Value) -> Value {
    match value {
        Value::Object(map) => {
            let mut out = serde_json::Map::new();
            for (k, v) in map {
                if [
                    "flowMonths", "starCharger",
                    "timeOffset", "timeOffsetJDN", "nongliMonth", "timezi", "ad",
                    "adjustJieqi", "season", "directTimeJdn", "directAge",
                ].contains(&k.as_str()) {
                    continue;
                }
                if k == "ming12" && v.is_object() && v.get("zhi").is_some() && v.get("gods").is_some() {
                    out.insert("ming12".to_string(), json!({"zhi": v["zhi"]}));
                    continue;
                }
                out.insert(k.clone(), without_ui_current_year_enrichment(v));
            }
            Value::Object(out)
        }
        Value::Array(items) => Value::Array(items.iter().map(without_ui_current_year_enrichment).collect()),
        _ => value.clone(),
    }
}

#[test]
fn bazi_real_windows_flow_gods_twenty_four_source_goldens() {
    // These arrays come from Windows v3.13.2's unmodified
    // baziShenShaLocal.js::calcFlowShenSha, NOT from Rust.
    let oracle: Value=serde_json::from_str(include_str!("../test-data/bazi-ui-oracle.json")).unwrap();
    let nodes=oracle["nodes"].as_array().unwrap();
    let cases=[
       ("baseline",[
        ("甲子",json!(["词馆","禄神","大耗","桃花","天马","灾煞"])),
        ("庚午",json!(["福星贵人","将星","太岁","月德贵人","德秀贵人"])),
        ("壬寅",json!(["太极贵人","沐浴","流霞","亡神","金舆"])),
        ("乙酉",json!(["红鸾","德秀贵人","灾煞","月德合"])),
        ("丁亥",json!(["太极贵人","文昌贵人","福星贵人","劫煞","小耗","月破"])),
        ("癸未",json!(["天乙贵人","华盖","地医","月厌"])),
       ]),
       ("south",[
        ("甲子",json!(["福星贵人","羊刃","红艳","大耗","血支","灾煞"])),
        ("庚午",json!(["将星","太岁","天德贵人","月德贵人","德秀贵人"])),
        ("壬寅",json!(["福星贵人","文昌贵人","暗禄"])),
        ("乙酉",json!(["天乙贵人","太极贵人","沐浴","红鸾","天医","德秀贵人","月德合","天德合"])),
        ("丁亥",json!(["天乙贵人","词馆","禄神","流霞","劫煞","小耗","月厌"])),
        ("癸未",json!(["国印贵人","月破","金舆"])),
       ]),
       ("historical-2033-12-22",[
        ("甲子",json!(["病符","桃花","月厌","德秀贵人"])),
        ("庚午",json!(["词馆","禄神","桃花","小耗","月破"])),
        ("壬寅",json!(["国印贵人","劫煞","红鸾","孤辰","亡神","天马","地医","月德贵人","德秀贵人","金舆"])),
        ("乙酉",json!(["天乙贵人","太极贵人","文昌贵人","学堂","将星","灾煞"])),
        ("丁亥",json!(["福星贵人","天乙贵人","驿马","吊客","血支","月德合"])),
        ("癸未",json!(["暗禄","羊刃","红艳","八专","大耗","华盖","德秀贵人"])),
       ]),
       ("derived-1-年-common-fenye",[
        ("甲子",json!(["福星贵人","大耗","天马","灾煞"])),
        ("庚午",json!(["羊刃","将星","太岁","月德贵人","德秀贵人"])),
        ("壬寅",json!(["福星贵人","学堂","红艳"])),
        ("乙酉",json!(["天乙贵人","太极贵人","红鸾","德秀贵人","月德合"])),
        ("丁亥",json!(["天乙贵人","劫煞","小耗","月破"])),
        ("癸未",json!(["流霞","地医","月厌","金舆"])),
       ]),
    ];
    let mut checked=0;
    for (label,goldens) in cases {
        let case=oracle["cases"].as_array().unwrap().iter()
            .find(|v|v["id"]==label).unwrap();
        let original=unpack_ui_oracle(nodes,case["expectedRef"].as_u64().unwrap() as usize);
        let four=&original["bazi"]["fourColumns"];
        for (gz,expected) in goldens{
            let mut iter=gz.chars();
            let gan=iter.next().unwrap().to_string();
            let zhi=iter.next().unwrap().to_string();
            let got=chart_rpc("bazi/flow-gods".into(),Some(json!({"params":{
                "fourColumns":four,"gan":gan,"zhi":zhi
            }}))).expect("native Rust flow god RPC");
            assert_eq!(got["engine"],"rust-bazi-original-ui");
            assert_eq!(got["Result"],expected,"{label} flow gods {gz}");
            checked+=1;
        }
    }
    assert_eq!(checked,24);
}
#[test]
fn bazi_on_demand_real_flow_month_day_hour_rpc_matches_original_35_cases() {
    let oracle = bazi_ui_current_source();
    let nodes = oracle["nodes"].as_array().unwrap();
    let mut checked=0usize;
    for case in oracle["helperCases"].as_array().unwrap() {
        let method=case["method"].as_str().unwrap();
        if !["flowDays","flowHours","flowMonths"].contains(&method){continue}
        let params=&case["params"];
        // UI request contract is deliberately strict: source helper returns
        // [] for months 0/13, but native calls reject invalid user input.
        if method=="flowDays" && !(1..=12).contains(&params["month"].as_i64().unwrap_or(0)) {continue;}
        let mut request=params.clone();
        let action=match method {
            "flowDays"=>"bazi/flow-days",
            "flowHours"=>"bazi/flow-hours",
            _=>"bazi/flow-months"
        };
        if method=="flowMonths"&&params["birthMonth"].as_u64().is_some() {
            request["birthParts"]=json!({
                "year":params["year"],"month":params["birthMonth"],
                "day":params["birthDay"],"hour":0,"minute":0,"second":0
            });
        }
        let result=chart_rpc(action.to_string(), Some(json!({"params":request}))).unwrap_or_else(|e|
            panic!("{} failed: {e}",case["id"]));
        let expected=unpack_ui_oracle(nodes,case["expectedRef"].as_u64().unwrap() as usize);
        assert_source_json(&result["Result"],&expected,&format!("native/{action}/{}",case["id"]));
        assert_eq!(result["engine"],"rust-bazi-original-ui");
        checked+=1;
    }
    assert_eq!(checked,35,"six valid day, five hour, twenty-four month source cases");
    for (action,params) in [
        ("bazi/flow-months",json!({"year":0,"dayGan":"甲"})),
        ("bazi/flow-days",json!({"year":2026,"month":0,"dayGan":"甲"})),
        ("bazi/flow-hours",json!({"year":2026,"month":6,"day":2,"dayGan":"x"}))
    ]{
        assert!(chart_rpc(action.into(),Some(json!({"params":params}))).is_err(),
            "invalid native flow request must fail closed");
    }
}

#[test]
fn bazi_commands_use_complete_original_ui_result_and_nested_option_priority() {
    let oracle = bazi_ui_current_source();
    let nodes = oracle["nodes"].as_array().unwrap();
    // The current complete recording already contains the source god arrays.
    // Preserve the existing wall-clock enrichment projection and all routes.
    let expected_for = |case: &Value, _label: &str|
        without_ui_current_year_enrichment(&unpack_ui_oracle(nodes, case["expectedRef"].as_u64().unwrap() as usize));
    for label in ["baseline", "defaults", "south", "gps-south", "historical-1582-10-15",
                  "historical-2033-12-22", "coercion-26", "season-hour-2026-6"] {
        let case = oracle["cases"].as_array().unwrap().iter().find(|case| case["id"] == label).unwrap();
        let expected = expected_for(case, label);
        let result = calculate_chart("bazi".into(), label.into(), case["params"].clone()).unwrap();
        assert_source_json(&without_ui_current_year_enrichment(&result["result"]), &expected, label);
        let rpc = chart_rpc("calc".into(), Some(json!({"kind":"bazi","params":case["params"]}))).unwrap();
        assert_source_json(&without_ui_current_year_enrichment(&rpc["Result"]), &expected, &format!("{label}/rpc"));
    }
    let case = oracle["cases"].as_array().unwrap().iter().find(|case| case["id"] == "baseline").unwrap();
    let mut nested = case["params"].clone();
    let mut options = serde_json::Map::new();
    for field in ["timeAlg", "gender", "phaseType", "minggongMethod", "godKeyPos", "cangVersion", "fenyeVersion"] {
        if let Some(value) = nested.as_object_mut().unwrap().remove(field) { options.insert(field.into(), value); }
    }
    // Conflicting nested defaults must not displace explicit root settings.
    nested["phaseType"] = json!(2);
    nested["minggongMethod"] = json!("tongxing");
    options.insert("phaseType".into(), json!(0));
    options.insert("minggongMethod".into(), json!("shufa"));
    nested["options"] = Value::Object(options);
    let expected = expected_for(case, "baseline");
    let result = calculate_chart("bazi".into(), "nested UI options".into(), nested.clone()).unwrap();
    assert_source_json(&without_ui_current_year_enrichment(&result["result"]), &expected, "nested");
    let rpc = chart_rpc("chart".into(), Some(json!({"kind":"bazi","params":nested}))).unwrap();
    assert_source_json(&without_ui_current_year_enrichment(&rpc["Result"]), &expected, "nested/rpc");
}

#[test]
fn java_bazi_layers_consume_source_natal_gods_gua_and_auxiliary_blocks() {
    let births: Value = serde_json::from_str(include_str!("../test-data/bazi-calendar-oracle.json")).unwrap();
    let oracle: Value = serde_json::from_str(include_str!("../../../rust/xuanyu-bazi/test-data/bazi-analysis-oracle.json")).unwrap();
    let mut count = 0;
    for birth in births["cases"].as_array().unwrap() {
        for key in ["年", "日", "年日"] {
            let label = format!("aux-birth-{}-phase-0-shufa-{key}", birth["id"].as_str().unwrap());
            let row = oracle["cases"].as_array().unwrap().iter().find(|row| row["id"] == label).unwrap();
            let mut params = birth["params"].clone();
            params["phaseType"] = json!(0);
            params["minggongMethod"] = json!("shufa");
            params["godKeyPos"] = json!(key);
            let result = json!({"result":metaphysics_engine::compute_java_bazi(&params).unwrap()});
            let want = expand_oracle_objects(&row["expected"], &oracle["objects"]);
            let mut actual_columns = result["result"]["fourColumns"].clone();
            for pillar in ["year", "month", "day", "time", "tai", "ming", "shen"] {
                actual_columns[pillar].as_object_mut().unwrap().remove("naYin");
            }
            assert_source_json(&actual_columns, &want["fourColumns"], &label);
            for field in ["gong12God", "season", "tiaohou"] {
                assert_eq!(result["result"][field], want[field], "{label} {field}");
                assert_eq!(result["result"]["bazi"][field], want[field], "{label} nested {field}");
            }
            count += 1;
        }
    }
    assert_eq!(count, 249);
}

#[test]
fn western_lots_commands_match_original_all_house_and_variant_branches() {
    let oracle: Value = serde_json::from_str(include_str!("../../../rust/xuanyu-western/test-data/western-lots-oracle.json")).unwrap();
    let changed = native_base_current_source()["lotsChanged"].as_array().unwrap();
    assert_eq!(changed.len(), 3);
    let mut checked_changed = 0;
    for case in oracle["cases"].as_array().unwrap() {
        let current = changed.iter().find(|row| row["id"] == case["id"]);
        if let Some(row) = current {
            assert_eq!(row["params"], case["params"], "{} source input", case["id"]);
            checked_changed += 1;
        }
        let expected = current.unwrap_or(case);
        let result = astro_engine::compute_western_chart(&case["params"]).unwrap_or_else(|err| panic!("{}: {err}", case["id"]));
        assert_eq!(result["isDiurnal"], expected["isDiurnal"], "{} source sect", case["id"]);
        // The standalone lot corpus separately checks every Generic field.
        // Commands must preserve complete field/array shape and numeric values.
        assert_lot_command_json(&result["lots"], &expected["expected"], &case["id"].to_string());
    }
    assert_eq!(checked_changed, changed.len(), "all changed source inputs were checked once");
}

fn assert_lot_command_json(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Object(a), Value::Object(b)) => {
            assert_eq!(a.len(), b.len(), "{path} field count");
            for (key, want) in b { assert_lot_command_json(a.get(key).unwrap_or_else(|| panic!("{path}/{key} missing")), want, &format!("{path}/{key}")); }
        }
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "{path} count");
            for (i,(got,want)) in a.iter().zip(b).enumerate() { assert_lot_command_json(got,want,&format!("{path}/{i}")); }
        }
        (Value::Number(a), Value::Number(b)) => {
            let (a,b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
            assert!((a-b).abs() < 1e-8, "{path}: {a} != {b}");
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

#[test]
fn western_objects_match_original_selection_positions_and_cusp_rules() {
    let oracle: Value = serde_json::from_str(include_str!("../test-data/western-objects-oracle.json")).unwrap();
    let cases = oracle["cases"].as_array().unwrap();
    let current = native_base_current_source()["objects"].as_array().unwrap();
    assert_eq!(cases.len(), 87);
    assert_eq!(cases.len(), current.len());
    for (case, source) in cases.iter().zip(current) {
        assert_eq!(case["id"], source["id"], "source case order");
        assert_eq!(case["params"], source["params"], "{} source input", case["id"]);
        assert_eq!(source["sourceSucceeded"], true, "{} source status", case["id"]);
        let result = astro_engine::compute_western_chart(&case["params"]).unwrap();
        let label = case["id"].as_str().unwrap();
        assert!((result["chart"]["date"]["jd"].as_f64().unwrap() - case["jd"].as_f64().unwrap()).abs() < 1e-10, "{label} JD differs");
        let mut original_ids: Vec<_> = case["objects"].as_array().unwrap().iter().map(|v| v["id"].as_str().unwrap()).collect();
        let mut current_ids: Vec<_> = source["value"]["objects"].as_array().unwrap().iter().map(|v| v["id"].as_str().unwrap()).collect();
        original_ids.sort_unstable();
        current_ids.sort_unstable();
        assert_eq!(original_ids, current_ids, "{label} historical object coverage");
        assert_western_objects_current(&result, &source["value"], label);
        assert_eq!(result["chart"]["houses"].as_array().unwrap().iter().map(|o| &o["id"]).collect::<Vec<_>>(),
                   case["houses"].as_array().unwrap().iter().map(|o| &o["id"]).collect::<Vec<_>>(), "{label} source cusp order");
    }
    let rejected = oracle["rejectedCases"].as_array().unwrap();
    let current_rejected = native_base_current_source()["objectsRejected"].as_array().unwrap();
    assert_eq!(rejected.len(), current_rejected.len());
    for (case, source) in rejected.iter().zip(current_rejected) {
        assert_eq!(case["id"], source["id"]);
        assert_eq!(case["params"], source["params"]);
        let label = case["id"].as_str().unwrap();
        let result = astro_engine::compute_western_chart(&case["params"]);
        if source["sourceSucceeded"] == true {
            assert_eq!(label, "physical-domain-3004");
            assert_western_objects_current(&result.unwrap(), &source["value"], label);
        } else {
            assert_eq!(label, "selected-10");
            assert!(result.is_err(), "{label} source exception must not become a native successful chart");
        }
    }
}

fn assert_western_objects_current(result: &Value, source: &Value, label: &str) {
    let actual = result["chart"]["objects"].as_array().unwrap();
    let expected = source["objects"].as_array().unwrap();
    assert!((result["chart"]["date"]["jd"].as_f64().unwrap() - source["jd"].as_f64().unwrap()).abs() < 1e-10, "{label} current source JD");
    assert_eq!(actual.iter().map(|o| &o["id"]).collect::<Vec<_>>(),
               expected.iter().map(|o| &o["id"]).collect::<Vec<_>>(), "{label} visible objects and order");
    for (got, want) in actual.iter().zip(expected) {
        for (key, value) in want.as_object().unwrap() {
            if let Some(number) = value.as_f64() {
                let got_number = got[key].as_f64().unwrap_or_else(|| panic!("{label}/{} missing {key}", want["id"]));
                assert!((got_number - number).abs() < 1e-8, "{label}/{}/{key}: {got_number} != {number}", want["id"]);
            } else {
                assert_eq!(&got[key], value, "{label}/{}/{key}", want["id"]);
            }
        }
    }
    assert_eq!(result["isDiurnal"], source["isDiurnal"], "{label} current source sect");
    assert_eq!(result["chart"]["houses"].as_array().unwrap().iter().map(|o| &o["id"]).collect::<Vec<_>>(),
               source["houses"].as_array().unwrap().iter().map(|o| &o["id"]).collect::<Vec<_>>(), "{label} current source cusp order");
}

#[test]
fn java_bazi_layers_consume_source_phase_and_palace_metadata() {
    let births: Value = serde_json::from_str(include_str!("../test-data/bazi-calendar-oracle.json")).unwrap();
    let columns: Value = serde_json::from_str(include_str!("../../../rust/xuanyu-bazi/test-data/bazi-columns-oracle.json")).unwrap();
    for birth in births["cases"].as_array().unwrap() {
        for phase in 0..3 {
            for school in ["shufa", "xingming"] {
                let label = format!("birth-{}-phase-{phase}-{school}", birth["id"].as_str().unwrap());
                let want = &columns["cases"].as_array().unwrap().iter().find(|c| c["id"] == label).unwrap()["expected"];
                let mut params = birth["params"].clone();
                params["phaseType"] = json!(phase);
                params["minggongMethod"] = json!(school);
                let result = json!({"result":metaphysics_engine::compute_java_bazi(&params).unwrap()});
                let actual = &result["result"]["fourColumns"];
                for pillar in ["year", "month", "day", "time", "tai", "ming", "shen"] {
                    for field in ["stem", "branch", "stemInBranch", "ganzi", "naying", "nayingElement", "ganziPhase", "nayingPhase", "zhu", "xunEmpty", "zhiStarGod"] {
                        assert_source_json(&constructor_metadata(&actual[pillar][field]), &constructor_metadata(&want[pillar][field]), &format!("{label}/{pillar}/{field}"));
                    }
                    assert_eq!(actual[pillar]["naYin"], want[pillar]["naying"], "legacy display alias");
                }
                for field in ["ming12", "minggongMethod", "ganHe", "ganCong", "ziCong", "ziHe6", "ziHe3", "ziHui", "ziXing", "ziCuan", "ziPo"] {
                    assert_source_json(&actual[field], &want[field], &format!("{label}/{field}"));
                }
            }
        }
    }
}

#[test]
fn java_bazi_luck_columns_consume_source_phase_and_ten_god_metadata() {
    let oracle: Value = serde_json::from_str(include_str!("../../../rust/xuanyu-bazi/test-data/bazi-analysis-oracle.json")).unwrap();
    for phase in 0..3 {
        let result = json!({"result":metaphysics_engine::compute_java_bazi(
            &json!({"date":"2026/05/18","time":"00:00:00","zone":"+08:00","lon":"119e19","lat":"26n04","phaseType":phase})).unwrap()});
        let master = result["result"]["fourColumns"]["day"]["stem"]["cell"].as_str().unwrap();
        for period in result["result"]["direction"].as_array().unwrap() {
            for actual in std::iter::once(&period["mainDirect"]).chain(period["subDirect"].as_array().unwrap().iter()) {
                let row = oracle["cases"].as_array().unwrap().iter().find(|row| row["op"] == "ganzi"
                    && row["ganzi"] == actual["ganzi"] && row["master"] == master && row["params"]["phaseType"] == phase).unwrap();
                let want = &row["expected"]["column"];
                for field in ["stem", "branch", "stemInBranch", "ganzi", "naying", "nayingElement", "ganziPhase", "nayingPhase", "zhu", "xunEmpty", "zhiStarGod"] {
                    let expected = want[field].get("$object").and_then(Value::as_str)
                        .map(|id| &oracle["objects"][id]).unwrap_or(&want[field]);
                    assert_source_json(&constructor_metadata(&actual[field]), &constructor_metadata(expected), &format!("phase {phase}/{}/{field}", actual["ganzi"]));
                }
            }
        }
    }
}

// These requests were recorded through the legacy Spring BFF and its pinned
// core. They are an independent endpoint oracle, not values produced by the
// current Rust calendar or analysis implementations.
fn pc_endpoint_source() -> &'static Value {
    static ORACLE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    ORACLE.get_or_init(|| {
        use std::io::Read;
        let mut raw = Vec::new();
        flate2::read::GzDecoder::new(&include_bytes!(
            "../../../rust/server-rs/tests/endpoints/pc-operations.json.gz"
        )[..])
        .read_to_end(&mut raw)
        .expect("decompress PC endpoint source fixture");
        serde_json::from_slice(&raw).expect("parse PC endpoint source fixture")
    })
}

// Match endpoint_goldens.rs: compare all nonvolatile keys and array elements,
// allowing at most eight ULPs or 1e-12 relative floating-point error.
fn assert_pc_endpoint_source(actual: &Value, expected: &Value, path: &str) {
    fn volatile(key: &str) -> bool {
        matches!(key, "receivedAt" | "coreVersion" | "timingMs" | "calculatedAt")
    }
    match (actual, expected) {
        (Value::Object(actual), Value::Object(expected)) => {
            let actual_len = actual.keys().filter(|key| !volatile(key)).count();
            let expected_len = expected.keys().filter(|key| !volatile(key)).count();
            assert_eq!(actual_len, expected_len, "{path}: object keys");
            for (key, expected_value) in expected.iter().filter(|(key, _)| !volatile(key)) {
                let actual_value = actual.get(key).unwrap_or_else(|| panic!("{path}/{key}: missing"));
                assert_pc_endpoint_source(actual_value, expected_value, &format!("{path}/{key}"));
            }
        }
        (Value::Array(actual), Value::Array(expected)) => {
            assert_eq!(actual.len(), expected.len(), "{path}: array length");
            for (i, (actual_value, expected_value)) in actual.iter().zip(expected).enumerate() {
                assert_pc_endpoint_source(actual_value, expected_value, &format!("{path}/{i}"));
            }
        }
        (Value::Number(actual), Value::Number(expected)) => {
            let actual = actual.as_f64().or_else(|| actual.to_string().parse().ok()).unwrap();
            let expected = expected.as_f64().or_else(|| expected.to_string().parse().ok()).unwrap();
            assert!(actual == expected || actual.to_bits().abs_diff(expected.to_bits()) <= 8
                || (actual - expected).abs() <= 1e-12 * expected.abs().max(1.0) /* same policy */,
                "{path}: {actual} != {expected}");
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

#[path = "pc_analysis_current_source.rs"]
mod pc_analysis_current_source;

#[test]
fn pc_reference_analysis_matches_all_nine_java_http_responses() {
    let source = pc_endpoint_source();
    let cases: Vec<_> = source["cases"].as_array().unwrap().iter()
        .filter(|case| case["request"]["body"]["operation"] == "astro.analysis")
        .collect();
    assert_eq!(cases.len(), 9, "preserve all independently recorded PC analysis inputs");
    if std::env::var_os("XUANYU_PC_ANALYSIS_DIAGNOSTIC").as_deref() == Some(std::ffi::OsStr::new("1")) {
        use std::io::Write;
        use std::panic::{catch_unwind, AssertUnwindSafe};

        fn panic_text(payload: Box<dyn std::any::Any + Send>) -> String {
            payload.downcast_ref::<String>().cloned()
                .or_else(|| payload.downcast_ref::<&str>().map(|s| (*s).to_owned()))
                .unwrap_or_else(|| "non-string panic".to_owned())
        }

        // This opt-in output is limited to the nine frozen synthetic inputs.
        // Never overwrite a prior observation or change the strict comparator.
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../.scratch/backend-technique-completion/pc-analysis-fast-policy-native-observations.json");
        let mut file = std::fs::OpenOptions::new().write(true).create_new(true)
            .open(&path).expect("create new PC analysis diagnostic file");
        let mut observations = Vec::with_capacity(cases.len());
        let mut failed = 0;
        for case in cases {
            let id = case["id"].as_str().unwrap();
            let outcome = catch_unwind(AssertUnwindSafe(|| pc_operation(case["request"]["body"].clone())));
            let (actual, comparison, error) = match outcome {
                Ok(Ok(response)) => {
                    let checked = catch_unwind(AssertUnwindSafe(|| {
                        assert_eq!(case["status"], 200, "{id} recorded HTTP status");
                        let expected = pc_analysis_current_source::expected(case);
                        assert_pc_endpoint_source(&response, &expected, id);
                    }));
                    match checked {
                        Ok(()) => (Some(response), "passed", None),
                        Err(payload) => (Some(response), "failed", Some(panic_text(payload))),
                    }
                }
                Ok(Err(error)) => (None, "calculation_error", Some(error)),
                Err(payload) => (None, "calculation_panic", Some(panic_text(payload))),
            };
            if comparison != "passed" { failed += 1; }
            observations.push(json!({
                "id": id,
                "request": case["request"]["body"],
                "recordedStatus": case["status"],
                "actual": actual,
                "comparison": comparison,
                "error": error,
            }));
        }
        let output = serde_json::to_vec(&json!({
            "scope": "native PC analysis against final Java responses",
            "caseCount": observations.len(),
            "failed": failed,
            "cases": observations,
        })).expect("encode PC analysis diagnostic");
        assert!(output.len() <= 16 * 1024 * 1024, "PC analysis diagnostic exceeded 16 MiB");
        file.write_all(&output).expect("write PC analysis diagnostic");
        file.flush().expect("flush PC analysis diagnostic");
        assert_eq!(failed, 0, "strict PC analysis comparisons failed; see {}", path.display());
        return;
    }
    for case in cases {
        let id = case["id"].as_str().unwrap();
        assert_eq!(case["status"], 200, "{id} recorded HTTP status");
        let response = pc_operation(case["request"]["body"].clone())
            .unwrap_or_else(|error| panic!("{id}: native PC analysis failed: {error}"));
        let expected = pc_analysis_current_source::expected(case);
        assert_pc_endpoint_source(&response, &expected, id);
    }
}

#[test]
fn pc_reference_jdn_date_matches_recorded_java_bff_responses() {
    let source = pc_endpoint_source();
    for id in ["controlled-J2000-UTC", "controlled-Julian-last-day"] {
        let case = source["cases"].as_array().unwrap().iter()
            .find(|case| case["id"] == id).expect("PC JDN source case");
        assert_eq!(case["status"], 200, "{id} recorded HTTP status");
        let response = pc_operation(case["request"]["body"].clone())
            .unwrap_or_else(|error| panic!("{id}: native PC date failed: {error}"));
        assert_pc_endpoint_source(&response, &case["response"], id);
    }
}

#[test]
fn pc_reference_jdn_java_alias_matches_recorded_java_bff_results() {
    let source = pc_endpoint_source();
    for id in ["controlled-J2000-UTC", "controlled-Julian-last-day"] {
        let case = source["cases"].as_array().unwrap().iter()
            .find(|case| case["id"] == id).expect("Java JDN source case");
        let response = universal_backend_rpc("jdn/date".to_string(),
            Some(case["request"]["body"]["params"].clone()))
            .unwrap_or_else(|error| panic!("{id}: native Java JDN date failed: {error}"));
        assert_pc_endpoint_source(&response, &case["response"]["response"], id);
    }
}

#[test]
fn jdn_java_final_reference_matches_tauri_rpc() {
    let mut failures = Vec::new();
    for case in jdn_final_cases::cases() {
        // The actual query-bearing request (D6) is covered at the HTTP layer;
        // the Tauri RPC accepts the endpoint and object separately.
        if case.endpoint.contains('?') {
            continue;
        }
        let endpoint = case.endpoint.trim_start_matches('/').to_owned();
        let result = universal_backend_rpc(endpoint, Some(case.body));
        if case.status < 400 {
            match result {
                Ok(response) => {
                    if let Some(diff) = jdn_final_cases::first_difference(&case.response, &response, &format!("{} tauri", case.id)) {
                        failures.push(diff);
                    }
                }
                Err(error) => failures.push(format!("{} tauri expected success: {error}", case.id)),
            }
        } else {
            // Tauri commands expose failures as Err(String), so preserve the
            // recorded Java Result text while HTTP checks the full 500 body.
            let expected = case.response["Result"].as_str().expect("recorded Java error text");
            match result {
                Err(error) if error == expected => {},
                other => failures.push(format!("{} tauri expected error {expected:?}: {other:?}", case.id)),
            }
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[test]
fn jdn_pc_strict_schema_and_python_date_alias_remain_separate() {
    let source = pc_endpoint_source();
    let mut failures = Vec::new();
    for id in ["controlled-J2000-UTC", "controlled-Julian-last-day"] {
        let case = source["cases"].as_array().unwrap().iter()
            .find(|case| case["id"] == id).expect("legacy PC JDN source case");
        assert_eq!(case["status"], 200, "{id} source status");
        let original = &case["request"]["body"]["params"];
        let jdn_text = original["jdn"].to_string();
        let zone = original["zone"].as_str().unwrap();
        // The PC schema requires lowercase keys and numeric JDN, independent
        // of the direct Java endpoint's recorded coercion behavior.
        for (form, jdn_key, zone_key, jdn) in [
            ("lower-text", "jdn", "zone", json!(jdn_text)),
            ("upper-text", "JDN", "ZONE", json!(jdn_text)),
            ("upper-number", "JDN", "ZONE", original["jdn"].clone()),
        ] {
            let mut params = json!({});
            params[jdn_key] = jdn;
            params[zone_key] = json!(zone);
            if let Ok(response) = pc_operation(json!({"version":1,"operation":"calendar.jdn-date","params":params})) {
                failures.push(format!("{id} {form} PC schema unexpectedly accepted: {response}"));
            }
        }
        let python_params = json!({"jdn":jdn_text, "zone":zone});
        if let Ok(response) = universal_backend_rpc("jdn/python/date".to_string(), Some(python_params)) {
            failures.push(format!("{id} python string unexpectedly accepted: {response}"));
        }
    }
    // The PC schema also forbids extra keys and accepts only signed HH:MM
    // offsets whose minutes are 00..59.
    for (form, params) in jdn_final_cases::invalid_pc_params() {
        if let Ok(response) = pc_operation(json!({"version":1,"operation":"calendar.jdn-date","params":params})) {
            failures.push(format!("PC {form} schema unexpectedly accepted: {response}"));
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[test]
fn pc_reference_jdn_python_alias_matches_recorded_python_results() {
    let source: Value = serde_json::from_str(include_str!(
        "../../../rust/xuanyu-bazi/test-data/calendar-oracle.json"
    )).expect("parse Python calendar source fixture");
    for id in ["num-reverse-0", "num-reverse-2", "num-reverse-3", "num-reverse-5"] {
        let case = source["dateCases"].as_array().unwrap().iter()
            .find(|case| case["id"] == id).expect("Python JDN source case");
        let response = universal_backend_rpc("jdn/python/date".to_string(), Some(case["params"].clone()))
            .unwrap_or_else(|error| panic!("{id}: native Python JDN date failed: {error}"));
        assert_eq!(response["ResultCode"], 0, "{id}");
        assert_eq!(response["Result"], case["expected"], "{id}");
    }
}

#[test]
fn pc_reference_jdn_num_matches_recorded_python_results() {
    let source: Value = serde_json::from_str(include_str!(
        "../../../rust/xuanyu-bazi/test-data/calendar-oracle.json"
    )).expect("parse Python calendar source fixture");
    for id in ["num-0", "num-1", "num-2", "num-3", "num-5"] {
        let case = source["numCases"].as_array().unwrap().iter()
            .find(|case| case["id"] == id).expect("Python JDN number source case");
        let params = case["params"].clone();
        let pc = pc_operation(json!({"version":1, "operation":"calendar.jdn-num", "params":params}))
            .unwrap_or_else(|error| panic!("{id}: native PC JDN number failed: {error}"));
        let expected = case["expected"]["jdn"].as_f64().unwrap();
        let result = &pc["response"];
        assert_eq!(result["ResultCode"], 0, "{id}");
        let actual = result["Result"]["jdn"].as_f64().unwrap();
        assert!((actual - expected).abs() <= 1e-9, "{id}: {actual} != {expected}");
    }
}

#[test]
fn calendar_commands_execute_real_conversions() {
    for params in [json!({"jdn":2451545.0,"zone":"+00:00"}),
                   json!({"jdn":2461193.75,"zone":"+05:30"}),
                   json!({"jdn":2299159.5,"zone":"-03:30"})] {
        let result = pc_operation(json!({"operation":"calendar.jdn-date","params":params})).unwrap();
        let rpc = universal_backend_rpc("/jdn/python/date".to_string(), Some(params.clone())).unwrap();
        // Preserve the three former inputs as real conversion round trips.
        // Exact Java/Python results use the independent source tests above;
        // Python's UTC conversion can truncate one second on reconstruction.
        for envelope in [&result["response"], &rpc] {
            assert_eq!(envelope["ResultCode"], 0);
            let text = envelope["Result"]["date"].as_str().unwrap();
            let (date, time) = text.split_once(' ').expect("JDN date/time result");
            let back = calendar_engine::compute_jdn_num(&json!({
                "date":date, "time":time, "zone":params["zone"]
            })).unwrap();
            let drift_seconds = (back["jdn"].as_f64().unwrap()
                - params["jdn"].as_f64().unwrap()).abs() * 86400.0;
            assert!(drift_seconds <= 1.01, "{params}: {text} differs by {drift_seconds}s");
        }
    }
    let params = json!({"date":"2026/05/18","time":"00:00:00","zone":0});
    let result = pc_operation(json!({"operation":"calendar.jdn-num","params":params})).unwrap();
    let expected = json!({"jdn": 2461178.5}); // Gregorian midnight at UTC.
    assert_eq!(result["response"]["Result"], expected);
    // The direct Java /jdn/num alias has separate source-recorded behavior,
    // including rejecting slash dates; see jdn_java_final_reference_matches_tauri_rpc.
    assert!(pc_operation(json!({"operation":"calendar.jdn-date","params":{}})).is_err());
}

#[test]
fn java_bazi_layers_consume_calendar_parameters_and_real_luck_cycles() {
    let oracle: Value = serde_json::from_str(include_str!("../test-data/bazi-calendar-oracle.json")).unwrap();
    let cases = oracle["cases"].as_array().unwrap();
    let current = native_base_current_source()["bazi"].as_array().unwrap();
    use std::io::Read;
    let mut basis_raw = Vec::new();
    flate2::read::GzDecoder::new(&include_bytes!("../test-data/bazi-basis-jdn-source.json.gz")[..])
        .read_to_end(&mut basis_raw).unwrap();
    let basis_source: Value = serde_json::from_slice(&basis_raw).unwrap();
    let basis_cases = basis_source["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 83);
    assert_eq!(cases.len(), current.len());
    assert_eq!(cases.len(), basis_cases.len());
    for ((case, source), basis) in cases.iter().zip(current).zip(basis_cases) {
        assert_eq!(case["id"], source["id"], "source case order");
        assert_eq!(case["params"], source["request"], "{} source input", case["id"]);
        assert_eq!(case["id"], basis["id"], "basis source case order");
        assert_eq!(case["params"], basis["params"], "{} basis source input", case["id"]);
        assert_eq!(basis["basis"]["decoded"]["ResultCode"], 0);
        let result = json!({"result":metaphysics_engine::compute_java_bazi(&case["params"]).unwrap()});
        let actual = &result["result"];
        let expected = &case["expected"];
        let source_succeeded = source["resultCode"] == 0;
        for (source_name, result_name) in [("year","year"),("month","month"),("day","day"),("hour","time")] {
            let column = &actual["fourColumns"][result_name];
            let ganzi = format!("{}{}", column["stem"]["cell"].as_str().unwrap(), column["branch"]["cell"].as_str().unwrap());
            assert_eq!(ganzi, expected["pillars"][source_name].as_str().unwrap(), "{} {source_name}", case["id"]);
            if source_succeeded {
                assert_eq!(column["stem"]["cell"], source["bazi"]["fourColumns"][result_name]["stem"]["cell"], "{} source {source_name} stem", case["id"]);
                assert_eq!(column["branch"]["cell"], source["bazi"]["fourColumns"][result_name]["branch"]["cell"], "{} source {source_name} branch", case["id"]);
            }
        }
        let directions = actual["direction"].as_array().unwrap();
        assert_eq!(directions.len(), 9, "{} nine actual luck periods", case["id"]);
        for (got, want) in directions.iter().zip(expected["direction"].as_array().unwrap()) {
            assert_eq!(got["age"], want["age"]);
            assert_eq!(got["startYear"], want["startYear"]);
            assert_eq!(got["mainDirect"]["ganzi"], want["ganzi"]);
        }
        // The old generator rounded display seconds; BaZi's actual JdnHelper
        // chain truncates before the reform. Keep its independent HTTP record.
        assert_eq!(actual["basisTime"], basis["basis"]["decoded"]["Result"]["date"], "{} basisTime", case["id"]);
        assert_eq!(actual["timeOffset"], expected["timeOffset"], "{} timeOffset", case["id"]);
        if source_succeeded {
            assert_eq!(source["httpStatus"], 200, "{} source status", case["id"]);
            assert_eq!(actual["timeOffset"], source["bazi"]["timeOffset"], "{} source timeOffset", case["id"]);
            for field in ["clockTime", "solarTime"] {
                assert_eq!(actual[field], source["bazi"]["nongli"][field], "{} source {field}", case["id"]);
            }
            let source_directions = source["bazi"]["direction"].as_array().unwrap();
            assert_eq!(directions.len(), source_directions.len(), "{} source luck periods", case["id"]);
            for (got, want) in directions.iter().zip(source_directions) {
                assert_eq!(got["age"], want["age"]);
                assert_eq!(got["startYear"], want["startYear"]);
                assert_eq!(got["mainDirect"]["ganzi"], want["mainDirect"]["ganzi"]);
            }
            let diff = actual["directAge"].as_f64().unwrap() - source["bazi"]["directAge"].as_f64().unwrap();
            assert!(diff.abs() < 1e-7, "{} source directAge", case["id"]);
        } else {
            assert_eq!(source["httpStatus"], 500, "{} source error status", case["id"]);
            assert!(["late-zi-1-0", "gps-coordinate-fallback", "adjust-jieqi-north"].contains(&case["id"].as_str().unwrap()), "unexpected source rejection {}", case["id"]);
            for field in ["clockTime", "solarTime"] {
                assert_eq!(actual[field], expected[field], "{} internal helper {field}", case["id"]);
            }
        }
        let diff = actual["directAge"].as_f64().unwrap() - expected["directAge"].as_f64().unwrap();
        assert!(diff.abs() < 1e-7, "{} directAge", case["id"]);
    }
    let day = metaphysics_engine::compute_java_bazi(&json!({"date":"2026/05/18","time":"12:00:00","zone":"+08:00","lon":"119e19","lat":"26n04"})).unwrap();
    assert_eq!(day["fourColumns"]["day"]["naYin"], "长流水");
}

#[test]
fn java_bazi_clock_echo_preserves_reference_birth_text_for_bce() {
    let cases = native_base_current_source()["bazi"].as_array().unwrap();
    for id in ["bce-caesar", "bce-signed-year", "era-no-year-zero"] {
        let case = cases.iter().find(|case| case["id"] == id).unwrap();
        assert_eq!(case["httpStatus"], 200, "{id} reference HTTP status");
        assert_eq!(case["resultCode"], 0, "{id} reference result code");
        let actual = metaphysics_engine::compute_java_bazi(&case["request"]).unwrap();
        assert_eq!(actual["clockTime"], case["bazi"]["nongli"]["clockTime"], "{id} clock echo");
    }
}

#[test]
fn java_bazi_layers_compute_source_interpretation_and_fenye_parameters() {
    let oracle: Value = serde_json::from_str(include_str!("../test-data/bazi-command-interpretation-oracle.json")).unwrap();
    for case in oracle["cases"].as_array().unwrap() {
        let result = json!({"result":metaphysics_engine::compute_java_bazi(&case["params"]).unwrap()});
        for field in ["wuxingStat", "gejuYongShen", "fenYe"] {
            assert_source_json(&result["result"][field], &case["expected"][field], &format!("{}/{field}", case["id"]));
            assert_source_json(&result["result"]["bazi"][field], &case["expected"][field], &format!("{}/bazi/{field}", case["id"]));
        }
    }
}

#[test]
fn ephemeris_parity_real_positions_and_house_parameters() {
    let oracle: serde_json::Value = serde_json::from_str(include_str!("../test-data/ephemeris-oracle.json")).unwrap();
    let cases = oracle["cases"].as_array().unwrap();
    let current = native_base_current_source()["ephemeris"].as_array().unwrap();
    assert_eq!(cases.len(), 103);
    assert_eq!(cases.len(), current.len());
    for (case, source) in cases.iter().zip(current) {
        assert_eq!(case["id"], source["id"], "source case order");
        assert_eq!(case["params"], source["params"], "{} source input", case["id"]);
        let result = astro_engine::compute_western_chart(&case["params"]).unwrap();
        let label = case["id"].as_str().unwrap();
        let chart = &result["chart"];
        assert!((chart["date"]["jd"].as_f64().unwrap() - case["jd"].as_f64().unwrap()).abs() < 1e-8,
            "{label} Julian day");
        assert!((chart["date"]["jd"].as_f64().unwrap() - source["value"]["jd"].as_f64().unwrap()).abs() < 1e-8,
            "{label} current source Julian day");
        assert_eq!(chart["date"]["date"]["jdn"], case["jdn"], "{label} local calendar day");
        assert_eq!(chart["date"]["date"]["jdn"], source["value"]["jdn"], "{label} current source local calendar day");
        for want in case["planets"].as_array().unwrap() {
            let actual = chart["objects"].as_array().unwrap().iter().find(|p| p["id"] == want["id"])
                .unwrap_or_else(|| panic!("{label}: missing {}", want["id"]));
            let recorded = source["value"]["planets"].as_array().unwrap().iter().find(|p| p["id"] == want["id"])
                .unwrap_or_else(|| panic!("{label}: source missing {}", want["id"]));
            for field in ["lon", "lat", "lonspeed", "latspeed"] {
                let actual_value = actual[field].as_f64()
                    .unwrap_or_else(|| panic!("{label}/{} missing {field}", want["id"]));
                let want_value = want[field].as_f64().unwrap();
                assert!((actual_value - want_value).abs() < 1e-8,
                    "{label}/{} {field}: {actual_value} != {want_value}", want["id"]);
            }
            for field in ["ra", "decl", "raspeed", "declspeed", "azimuth", "altitudeTrue", "altitudeAppa"] {
                let actual_value = actual[field].as_f64().unwrap_or_else(|| panic!("{label}/{} missing {field}", want["id"]));
                let want_value = recorded[field].as_f64().unwrap();
                assert!((actual_value - want_value).abs() < 1e-8,
                    "{label}/{} current source {field}: {actual_value} != {want_value}", want["id"]);
            }
        }
        // The reference normalizes custom systems at chart level independently of the houses.
        assert_eq!(chart["hsys"], source["value"]["hsys"], "{label} chart house system");
        for (index, want) in case["cusps"].as_array().unwrap().iter().enumerate() {
            let house_id = format!("House{}", index + 1);
            let house = chart["houses"].as_array().unwrap().iter().find(|h| h["id"] == house_id).unwrap();
            let source_house = source["value"]["houses"].as_array().unwrap().iter().find(|h| h["id"] == house_id).unwrap();
            assert_eq!(house["hsys"], source_house["hsys"], "{label}/{house_id} house system");
            let actual = house["lon"].as_f64().unwrap();
            let want = want.as_f64().unwrap();
            assert!((actual - want).abs() < 1e-8, "{label}/house {}: {actual} != {want}", index + 1);
            for field in ["ra", "decl"] {
                let actual = house[field].as_f64().unwrap();
                let want = source_house[field].as_f64().unwrap();
                assert!((actual - want).abs() < 1e-8, "{label}/house {} {field}: {actual} != {want}", index + 1);
            }
        }
        for want in case["axes"].as_array().unwrap() {
            let actual = chart["objects"].as_array().unwrap().iter().find(|obj| obj["id"] == want["id"]).unwrap();
            let recorded = source["value"]["axes"].as_array().unwrap().iter().find(|obj| obj["id"] == want["id"]).unwrap();
            for field in ["lon", "lat", "ra", "decl", "azimuth", "altitudeTrue", "altitudeAppa"] {
                let actual = actual[field].as_f64().unwrap();
                let expected = (if field == "lon" { &want[field] } else { &recorded[field] }).as_f64().unwrap();
                assert!((actual - expected).abs() < 1e-8, "{label}/{} {field}: {actual} != {expected}", want["id"]);
            }
        }
        assert_eq!(result["isDiurnal"], case["isDiurnal"], "{label} sect");
        assert_eq!(result["isDiurnal"], source["value"]["isDiurnal"], "{label} current source sect");
        let fortuna = chart["objects"].as_array().unwrap().iter()
            .find(|object| object["id"] == "Pars Fortuna").unwrap()["lon"].as_f64().unwrap();
        let expected = case["fortuna"].as_f64().unwrap();
        assert!((fortuna - expected).abs() < 1e-8, "{label}/Fortuna: {fortuna} != {expected}");
        if !case["fallback"].is_null() {
            assert_eq!(chart["houses"][0]["hsysFallback"], case["fallback"], "{label} polar fallback");
        }
    }
}

#[test]
fn reviewer_boundary_strengths_accept_source_python_integer_spellings() {
    let expected = india_strengths::compute_shadbala("Mars", &json!({"houseFromLagna": 10})).unwrap();
    assert_eq!(expected["sthana"]["kendradi"], 60.0);
    assert_eq!(expected["dig"], 60.0);
    for spelling in ["1_0", "١٠", "１０", "+1_0"] {
        let actual = india_strengths::compute_shadbala("Mars", &json!({"houseFromLagna": spelling})).unwrap();
        assert_eq!(actual, expected, "source int({spelling:?})");
        let expected = india_strengths::compute_shadbala("Mars", &json!({"tribhagaIndex": 10})).unwrap();
        let actual = india_strengths::compute_shadbala("Mars", &json!({"tribhagaIndex": spelling})).unwrap();
        assert_eq!(actual, expected, "source tribhagaIndex int({spelling:?})");
    }
    for (value, kendradi, dig) in [
        (json!(i64::MIN), 60.0, 0.0),
        (json!(i64::MAX), 60.0, 30.0),
        (json!(1e20), 60.0, 0.0),
        (json!(-1e20), 30.0, 40.0),
        (json!("-9223372036854775808"), 60.0, 0.0),
        (json!("100000000000000000000"), 60.0, 0.0),
        (json!("-100000000000000000000"), 30.0, 40.0),
    ] {
        let actual = india_strengths::compute_shadbala("Mars", &json!({"houseFromLagna": value})).unwrap();
        assert_eq!(actual["sthana"]["kendradi"], kendradi, "house={value}");
        assert_eq!(actual["dig"], dig, "house={value}");
        let actual = india_strengths::compute_shadbala("Saturn", &json!({"tribhagaIndex": value})).unwrap();
        assert_eq!(actual["kala"]["tribhaga"], if kendradi == 30.0 || value == json!(i64::MIN) || value.as_str().map(|s|s.starts_with('-')).unwrap_or(false) { 0.0 } else { 60.0 }, "tribhaga={value}");
    }
}

#[test]
fn reviewer_boundary_no_matching_house_preserves_source_chart_failure() {
    // Fresh original PerChart reproduction raises when getHouseByLon(MC.lon)
    // returns None with this non-contiguous house system and cusp advance.
    let params = json!({
        "date":"1835/11/06", "time":"14:06:11", "zone":"+08:00",
        "lat":-22.971051539066252, "lon":64.5387280015733, "hsys":20,
        "objlists":["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Syzygy","Pars Fortuna"],
        "topocentricMoon":1, "southchart":false, "sectBuffer":"geo", "lotReversal":1,
        "lotsDocReverse":1, "hermeticLotsReversal":1, "lotFortuneVariant":"standard",
        "erosConstruction":"valens", "lotFatherCombustAlt":1, "underBeamsOrb":180,
        "lotProjection":"sign", "houseCuspAdvance":0, "zodiacal":1
    });
    assert!(astro_engine::compute_western_chart(&params).is_err(),
        "the original has no house for this angle and rejects the chart");
}

#[test]
fn concurrent_native_charts_preserve_each_request_sidereal_and_topocentric_state() {
    let oracle: Value = serde_json::from_str(include_str!("../test-data/ephemeris-oracle.json")).unwrap();
    let current = native_base_current_source()["ephemeris"].as_array().unwrap();
    let original = oracle["cases"].as_array().unwrap();
    assert_eq!(original.len(), current.len());
    let selected: Vec<(Value, Value)> = original.iter().zip(current).filter(|(case, _)|
        ["tropical-house-3", "sidereal-raman", "sidereal-true_citra", "topocentric-moon", "user-ayanamsa"]
        .contains(&case["id"].as_str().unwrap())).map(|(case, source)| {
            assert_eq!(case["id"], source["id"]);
            assert_eq!(case["params"], source["params"]);
            (case.clone(), source.clone())
        }).collect();
    assert_eq!(selected.len(), 5);
    let barrier = std::sync::Arc::new(std::sync::Barrier::new(8));
    let workers: Vec<_> = (0..8).map(|worker| {
        let cases = selected.clone();
        let barrier = barrier.clone();
        std::thread::spawn(move || {
            barrier.wait();
            for turn in 0..10 {
                let (case, source) = &cases[(worker + turn) % cases.len()];
                let result = astro_engine::compute_western_chart(&case["params"]).unwrap();
                for want in case["planets"].as_array().unwrap() {
                    let actual = result["chart"]["objects"].as_array().unwrap().iter().find(|obj| obj["id"] == want["id"]).unwrap();
                    let recorded = source["value"]["planets"].as_array().unwrap().iter().find(|obj| obj["id"] == want["id"]).unwrap();
                    for field in ["lon", "lat", "lonspeed", "ra", "decl"] {
                        let expected = if field == "ra" || field == "decl" { &recorded[field] } else { &want[field] };
                        let diff = actual[field].as_f64().unwrap() - expected.as_f64().unwrap();
                        assert!(diff.abs() < 1e-8, "worker {worker}, turn {turn}, {}/{}/{field}", case["id"], want["id"]);
                    }
                }
                for (index, want) in case["cusps"].as_array().unwrap().iter().enumerate() {
                    let house_id = format!("House{}", index + 1);
                    let actual = result["chart"]["houses"].as_array().unwrap().iter().find(|h| h["id"] == house_id).unwrap();
                    let diff = actual["lon"].as_f64().unwrap() - want.as_f64().unwrap();
                    assert!(diff.abs() < 1e-8, "request house context changed");
                }
            }
        })
    }).collect();
    for worker in workers { worker.join().unwrap(); }
}

#[test]
fn root_next_stage_python_integer_text_preserves_source_digit_limit() {
    for key in ["houseFromLagna", "tribhagaIndex"] {
        for text in ["1".repeat(4300), "٠".repeat(4300)] {
            let mut params = json!({});
            params[key] = json!(text);
            assert!(india_strengths::compute_shadbala("Mars", &params).is_ok(), "source accepts 4300 decimal digits");
        }
        for text in ["1".repeat(4301), "٠".repeat(4301), "0".repeat(5000)] {
            let mut params = json!({});
            params[key] = json!(text);
            assert!(india_strengths::compute_shadbala("Mars", &params).is_err(), "source rejects oversized int text for {key}");
        }
    }
}

#[test]
fn root_next_stage_india_yoga_ayurdaya_composed_source() {
    let oracle: Value = serde_json::from_str(include_str!("../../../rust/xuanyu-india/test-data/india-coordinator-oracle.json")).unwrap();
    let current = native_base_current_source()["india"].as_array().unwrap();
    for (case, source) in oracle["cases"].as_array().unwrap().iter().zip(current).take(3) {
        assert_eq!(case["id"], source["id"]);
        assert_eq!(case["params"], source["params"]);
        assert_eq!(case["nowLocal"], source["nowLocal"]);
        let actual=india_engine::compute_india_chart_at(&case["params"],case["nowLocal"].as_str().unwrap()).unwrap();
        for name in ["yogas","ayurdaya","ayurdayaFinal"] {
            assert_lot_command_json(&actual["jyotish"][name],&source["jyotish"][name],name);
        }
    }
}

#[test]
fn reviewer_source_dignity_validates_node_degree_and_float_error_repr() {
    for node in ["North Node", "South Node"] {
        for degree in [Value::Null, json!("bad")] {
            // classify_dignity converts signlon before checking the planet or sign.
            assert!(india_basics::source_dignity(node, &json!(""), &degree).is_err());
        }
        assert_eq!(india_basics::source_dignity(node, &json!(""), &json!(0)).unwrap(), "neutral");
    }
    for (text, repr) in [("\0", "'\\x00'"), ("\u{1f}", "'\\x1f'"), ("\u{200b}", "'\\u200b'")] {
        assert_eq!(india_primitives::python_float_error(&json!(text)), format!("could not convert string to float: {repr}"));
    }
}
#[test]
fn root_next_stage_india_coordinator_matches_source_display_and_d1_subsets() {
    let oracle: Value = serde_json::from_str(include_str!("../../../rust/xuanyu-india/test-data/india-coordinator-oracle.json")).unwrap();
    let cases = oracle["cases"].as_array().unwrap();
    let current = native_base_current_source()["india"].as_array().unwrap();
    assert_eq!(cases.len(), 31);
    assert_eq!(cases.len(), current.len());
    for (case, source) in cases.iter().zip(current) {
        let label = case["id"].as_str().unwrap();
        assert_eq!(case["id"], source["id"], "source case order");
        assert_eq!(case["params"], source["params"], "{label} source input");
        assert_eq!(case["nowLocal"], source["nowLocal"], "{label} frozen source clock");
        let actual = india_engine::compute_india_chart_at(&case["params"], case["nowLocal"].as_str().unwrap())
            .unwrap_or_else(|err| panic!("{label}: {err}"));
        for (field, want) in source["response"].as_object().unwrap() {
            assert_lot_command_json(&actual[field], want, &format!("{label}/{field}"));
        }
        assert_india_jyotish_subset(&actual["jyotish"], &source["jyotish"], label);
        assert!(actual["jyotish"].get("shadbala").is_none(), "{label}: current source service omits synthetic shadbala");
        assert_eq!(case["serviceAbsentKeys"], source["serviceAbsentKeys"], "{label} preserved service exclusions");
        for key in source["serviceAbsentKeys"].as_array().unwrap() {
            assert!(actual["jyotish"].get(key.as_str().unwrap()).is_none(),"{label}: failed service must omit {key}");
        }
        if !source["sourcePartialErrors"].as_array().unwrap().is_empty() {
            assert_eq!(actual["jyotish"]["partialErrors"], source["sourcePartialErrors"], "{label} source partial errors");
        }
        if let Some(children)=actual["jyotish"]["jyotishByVarga"].as_object() {
            for (number,child) in children {
                for key in ["gochara","sarvatobhadra"] {
                    assert!(child.get(key).is_none(),"{label}/D{number}: source child excludes {key}");
                }
            }
        }
    }
}

fn assert_india_jyotish_subset(actual: &Value, expected: &Value, label: &str) {
    for (field, want) in expected.as_object().unwrap() {
        if field == "jyotishByVarga" {
            for (number, expected) in want.as_object().unwrap() {
                assert_india_jyotish_subset(&actual[field][number], expected, &format!("{label}/D{number}"));
            }
        } else if field == "dasha" {
            for (family, expected) in want.as_object().unwrap() {
                assert_lot_command_json(&actual[field][family], expected, &format!("{label}/dasha/{family}"));
            }
        } else {
            assert_lot_command_json(&actual[field], want, &format!("{label}/{field}"));
        }
    }
}

#[test]
fn india_commands_route_to_actual_native_kernel_and_jyotish() {
    let oracle: Value = serde_json::from_str(include_str!("../../../rust/xuanyu-india/test-data/india-coordinator-oracle.json")).unwrap();
    let current = native_base_current_source()["india"].as_array().unwrap();
    for (case, source) in oracle["cases"].as_array().unwrap().iter().zip(current).take(3) {
        assert_eq!(case["id"], source["id"]);
        assert_eq!(case["params"], source["params"]);
        let params = &case["params"];
        let calculated = calculate_chart("india".into(), "source parity".into(), params.clone()).unwrap();
        let rpc = chart_rpc("calc".into(), Some(json!({"kind":"india","params":params}))).unwrap();
        let routed = universal_backend_rpc("/india/chart".into(), Some(params.clone())).unwrap();
        for actual in [&calculated["result"], &rpc["Result"], &routed["Result"]] {
            assert_lot_command_json(&actual["chart"], &source["response"]["chart"], "India command chart");
            assert_lot_command_json(&actual["jyotish"]["nakshatras"], &source["jyotish"]["nakshatras"], "India command nakshatras");
            assert!(actual["jyotish"]["dasha"]["yogini"]["available"].as_bool().unwrap());
            if let Some(pending) = actual["jyotish"]["partialErrors"].as_array() {
                for name in pending {
                    assert!(actual["jyotish"][name.as_str().unwrap()].is_null(),
                        "pending modules must not emit fixed fixture analyses");
                }
            }
        }
    }
}

#[test]
fn reviewer_strength_method_preserves_source_exception_boundaries() {
    let params = json!({"date":"1996/4/17","time":"08:12:42","zone":"+08:00","lat":37.25,"lon":111.32});
    let d1 = india_kernel::compute_india_kernel(&params).unwrap();
    for speed in [Value::Null, json!("bad")] {
        let mut display = d1.clone();
        display["chart"]["objects"].as_array_mut().unwrap().iter_mut()
            .find(|o| o["id"] == "Sun").unwrap()["lonspeed"] = speed;
        assert_eq!(india_strengths::compute_india_strength_method("bhavaBala", &display, &params, &d1).unwrap(),
            json!({"available":false}));
    }
    let mut display = d1.clone();
    display["chart"]["objects"].as_array_mut().unwrap().iter_mut()
        .find(|o| o["id"] == "Sun").unwrap()["sign"] = json!("bad");
    assert!(india_strengths::compute_india_strength_method("strengths", &display, &params, &d1).is_err(),
        "source directly indexes its sign table and raises for an unknown sign");
}

#[test]
fn chart_parameter_validation_does_not_replace_bad_inputs_with_defaults() {
    for invalid in [json!({"date":"2023/02/29"}), json!({"time":"24:00:00"}),
                    json!({"lat":"bad-coordinate"}), json!({"latitude":91}),
                    json!({"zone":"+08:75"})] {
        assert!(astro_engine::compute_western_chart(&invalid).is_err(), "accepted {invalid}");
    }
}

#[test]
fn chart_parameters_accept_numeric_utc_and_nested_options() {
    let root = json!({"date":"2000/01/01","time":"00:00:00","zone":0,
        "lat":0,"lon":0,"hsys":3,"zodiacal":1,"siderealAyanamsa":"raman"});
    let nested = json!({"date":"2000/01/01","time":"00:00:00","zone":0,
        "latitude":0,"longitude":0,"options":{"hsys":"P","zodiacal":1,"siderealAyanamsa":"raman"}});
    let a = astro_engine::compute_western_chart(&root).unwrap();
    let b = astro_engine::compute_western_chart(&nested).unwrap();
    assert_eq!(a["chart"]["date"]["jd"], json!(2451544.5));
    assert_eq!(a["chart"]["objects"], b["chart"]["objects"]);
    assert_eq!(a["chart"]["houses"], b["chart"]["houses"]);
}

#[test]
fn pc_chart_preserves_java_decimal_output_and_precise_input() {
    let mut params = json!({"date":"1990-05-18","time":"16:30:25","zone":"+08:00",
        "lat":"39n54","lon":"116e24","gender":false,"hsys":0,"zodiacal":0,"ad":1});
    let precise: Value = serde_json::from_str("12345678901234567890.123456789").unwrap();
    params["decimalEcho"] = precise.clone();
    let body = pc_operation(json!({"version":1,"operation":"astro.chart","params":params})).unwrap();
    assert_eq!(body["input"]["decimalEcho"], precise);
    let objects = body["response"]["Result"]["chart"]["objects"].as_array().unwrap();
    let mc = objects.iter().find(|object| object["id"] == "MC").unwrap();
    assert_eq!(mc["azimuth"].to_string(), "5.6843418860808015e-14");
    assert_eq!(mc["azimuth"].as_f64().unwrap().to_bits(), 2_f64.powi(-44).to_bits());
    assert_eq!(mc["house"], "House10");
    assert_eq!(body["response"]["Result"]["params"]["hsys"].as_i64(), Some(0));
}

#[test]
fn pc_astrology_chart_uses_full_contract_with_selected_sidereal_settings() {
    for params in [
        json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":1,"siderealAyanamsa":"raman"}),
        json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":1,"siderealAyanamsa":"user",
            "userAyanT0":2451545,"userAyanDeg":23.75}),
    ] {
        let expected = xuanyu_contract::kinds::c_python_core::astrology::astrology_flat(&params).unwrap();
        let result = pc_operation(json!({"version":1,"operation":"astro.chart","params":params})).unwrap();
        assert_eq!(result["response"]["Result"], expected);
    }
}

#[test]
fn pc_guolao_life_v3132_passes_selected_settings_to_full_chart() {
    let oracle: Value = serde_json::from_str(include_str!("../../../rust/xuanyu-contract/test-data/guolao-full-life-v3132.json")).unwrap();
    for id in ["shanghai-direct-apparent", "zheng-custom-boundary"] {
        let case = oracle["cases"].as_array().unwrap().iter().find(|c| c["id"] == id).unwrap();
        let result = pc_operation(json!({"version":1,"operation":"astro.chart","params":case["params"]})).unwrap();
        let objects = result["response"]["Result"]["chart"]["objects"].as_array().unwrap();
        let life = objects.iter().find(|o| o["id"] == "LifeMasterDeg74").unwrap();
        assert_eq!(life["sign"], case["expected"]["sign"], "{id}");
        assert_eq!(life["su28"], case["expected"]["su28"], "{id}");
        assert!((life["lon"].as_f64().unwrap() - case["expected"]["lon"].as_f64().unwrap()).abs() < 0.0003, "{id}");
    }
}

#[test]
fn command_sample_date_still_consumes_changed_house_and_zodiac_parameters() {
    let params = json!({"date":"2000/01/01","time":"12:34:56","zone":"+08:00",
        "lat":"26n04","lon":"119e19","hsys":0,"zodiacal":1,"siderealAyanamsa":"raman"});
    let direct = astro_engine::compute_western_chart(&params).unwrap();
    let result = calculate_chart("astrology".to_string(), "changed settings".to_string(), params.clone()).unwrap();
    assert_eq!(result["result"]["chart"]["zodiacal"], json!("Sidereal"));
    assert_eq!(result["result"]["chart"]["houses"], direct["chart"]["houses"]);
    let rpc = chart_rpc("calc".to_string(), Some(json!({"kind":"astrology","params":params}))).unwrap();
    assert_eq!(rpc["Result"]["chart"]["objects"], direct["chart"]["objects"]);
}

#[test]
fn unsupported_native_operations_cannot_become_fixture_or_empty_success() {
    assert!(pc_operation(json!({"operation":"unknown.method","params":{"_caseId":"actual-factory-default"}})).is_err());
    assert!(universal_backend_rpc("missing/endpoint".to_string(), None).is_err());
}

#[test]
fn legacy_natal_aliases_return_the_complete_original_python_chart() {
    let input = json!({
        "date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
        "latitude": 39.9, "longitude": 116.4, "gender": true,
        "options": {"predictive": false, "hsys": 1},
        "hsys": 0
    });
    let source_params = json!({
        "date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
        "lat": 39.9, "lon": 116.4, "gender": true, "hsys": 0, "predictive": false
    });
    let source = universal_backend_rpc("reference/python/chart".into(), Some(source_params)).unwrap();
    let expected = &source["Result"];
    assert!(expected["chart"]["objects"].as_array().is_some_and(|objects| !objects.is_empty()));
    assert_eq!(expected["params"]["birth"], "1990-01-01 12:00:00");
    for kind in ["natal", "pc-astro-natal"] {
        let calculated = calculate_chart(kind.into(), "Old archive".into(), input.clone()).unwrap();
        assert_eq!(calculated["kind"], kind);
        assert_eq!(calculated["params"]["gender"], "male");
        assert_eq!(calculated["result"]["params"]["birth"], expected["params"]["birth"]);
        assert_eq!(&calculated["result"], expected);
        for action in ["calc", "chart"] {
            let rpc = chart_rpc(action.into(), Some(json!({"kind":kind,"params":input}))).unwrap();
            assert_eq!(rpc["ResultCode"], 0);
            assert_eq!(&rpc["Result"], expected);
        }
    }

    let mut implicit_hsys = input;
    implicit_hsys.as_object_mut().unwrap().remove("hsys");
    implicit_hsys["options"].as_object_mut().unwrap().remove("hsys");
    assert_eq!(&calculate_chart("natal".into(), "Old archive".into(), implicit_hsys.clone()).unwrap()["result"], expected);
    implicit_hsys["date"] = json!("bad-date");
    assert_eq!(calculate_chart("natal".into(), "Old archive".into(), implicit_hsys.clone()).unwrap_err(), "param error");
    assert_eq!(chart_rpc("chart".into(), Some(json!({"kind":"pc-astro-natal","params":implicit_hsys}))).unwrap_err(), "param error");
}

/// universal_backend_rpc("chart3d") 必须是真实星历端点（此前会落到 chart_rpc 的兜底
/// 「未实现该 action」分支 → 天文馆行星层恒未取数）。信封与 calculate_chart(kind=chart3d) 同源。
#[test]
fn chart3d_endpoint_returns_real_swiss_ephemeris_envelope() {
    let out = universal_backend_rpc(
        "chart3d".to_string(),
        Some(json!({
            "date": "2026-10-17",
            "time": "12:00:00",
            "zone": "+08:00",
            "options": { "center": "geo", "includeMoon": true, "orbitSamples": 24 }
        })),
    )
    .expect("chart3d 端点应可算");
    assert_eq!(out["ResultCode"], json!(0));
    let result = &out["Result"];
    assert!(result["jd"].as_f64().unwrap() > 2_400_000.0);
    assert_eq!(result["source"], json!("swiss-ephemeris"));
    let bodies = result["bodies"].as_array().expect("bodies 必为数组");
    let ids: Vec<&str> = bodies.iter().map(|b| b["id"].as_str().unwrap()).collect();
    assert!(ids.contains(&"Sun") && ids.contains(&"Moon"), "地心应含日月: {ids:?}");
    for b in bodies {
        for k in ["lon", "lat", "dist"] {
            assert!(b[k].as_f64().unwrap().is_finite(), "真实星历数值必须有限: {b}");
        }
    }
}

/// chart3d 端点的南北交点口径（T1）：默认出 Swiss **真交点**（SE_TRUE_NODE），
/// 两体黄经互差 180°；`includeNodes:false` 时端点层同样不出两体。
/// 金标值见 chart3d_state.rs 单测（含原版录制平交点与月球密切轨道独立推导两道交叉验证）。
#[test]
fn chart3d_endpoint_exposes_true_nodes_and_honors_include_nodes() {
    let params = |include_nodes: bool| {
        Some(json!({
            "date": "2026-10-17",
            "time": "12:00:00",
            "zone": "+08:00",
            // 前端天文馆/2D 天图保持原请求形态（不传 includeNodes），此处显式两种取值。
            "options": { "center": "geo", "includeMoon": true, "orbitSamples": 24, "includeNodes": include_nodes }
        }))
    };
    let with_nodes = universal_backend_rpc("chart3d".to_string(), params(true)).expect("端点应可算");
    assert_eq!(with_nodes["ResultCode"], json!(0));
    let result = &with_nodes["Result"];
    assert_eq!(result["nodes"]["included"], json!(true));
    assert_eq!(result["nodes"]["nodeType"], json!("true"));
    assert_eq!(result["nodes"]["source"], json!("swiss-ephemeris SE_TRUE_NODE"));
    let bodies = result["bodies"].as_array().unwrap();
    let north = bodies.iter().find(|b| b["id"] == json!("North Node")).expect("缺北交点");
    let south = bodies.iter().find(|b| b["id"] == json!("South Node")).expect("缺南交点");
    for node in [north, south] {
        assert_eq!(node["nodeType"], json!("true"), "{node}");
        // 交点距离 = Swiss 原样返回的该处月球轨道半径（≈0.00263 AU），不是 0 也不是任意半径
        let dist = node["dist"].as_f64().unwrap();
        assert!(
            (0.0025..0.0028).contains(&dist),
            "交点距离须为 Swiss 返回的月轨半径，实得 {dist}"
        );
        assert_eq!(node["distDefined"], json!(true), "{node}");
        assert!(node["distNote"].as_str().unwrap().contains("月球轨道"), "{node}");
    }
    let gap = (south["lon"].as_f64().unwrap() - north["lon"].as_f64().unwrap()).rem_euclid(360.0);
    assert!((gap - 180.0).abs() < 1e-9, "南北交点须互差 180°，实得 {gap}");

    let without = universal_backend_rpc("chart3d".to_string(), params(false)).expect("端点应可算");
    let ids: Vec<&str> = without["Result"]["bodies"]
        .as_array()
        .unwrap()
        .iter()
        .map(|b| b["id"].as_str().unwrap())
        .collect();
    assert!(!ids.contains(&"North Node") && !ids.contains(&"South Node"), "{ids:?}");
    assert_eq!(without["Result"]["nodes"]["included"], json!(false));
}

    #[test]
    fn test_fixture_engine_exact_match() {
        let fixture = fixtures_engine::find_fixture_by_id("actual-factory-default")
            .expect("actual-factory-default fixture should exist");

        let op = fixture.get("operation").and_then(|v| v.as_str()).unwrap();
        assert_eq!(op, "astro.chart");

        let resp = fixture.get("response").expect("response should exist");
        let result_code = resp.get("ResultCode").and_then(|v| v.as_i64()).unwrap();
        assert_eq!(result_code, 0);

        let res = resp.get("Result").expect("Result object should exist");
        let chart = res.get("chart").expect("chart object should exist");
        let houses = chart.get("houses").and_then(|v| v.as_array()).expect("houses array");
        assert_eq!(houses.len(), 12);

        // 验证第一宫 ASC 宫位
        let h1 = &houses[0];
        assert_eq!(h1.get("id").unwrap().as_str().unwrap(), "House1");
        assert_eq!(h1.get("sign").unwrap().as_str().unwrap(), "Aries");
        let lon1 = h1.get("lon").unwrap().as_f64().unwrap();
        assert!((lon1 - 24.768759).abs() < 0.001);

        // 验证行星天体列表
        let objects = chart.get("objects").and_then(|v| v.as_array()).expect("objects array");
        assert!(objects.len() >= 10);

        let sun = objects.iter().find(|o| o.get("id").and_then(|v| v.as_str()) == Some("Sun")).unwrap();
        assert_eq!(sun.get("sign").unwrap().as_str().unwrap(), "Capricorn");

        let moon = objects.iter().find(|o| o.get("id").and_then(|v| v.as_str()) == Some("Moon")).unwrap();
        assert_eq!(moon.get("sign").unwrap().as_str().unwrap(), "Scorpio");
    }

    #[test]
    fn test_dynamic_astro_engine() {
        let params = json!({
            "date": "2000-01-01",
            "time": "12:34:56",
            "zone": "+08:00",
            "lat": "26n04",
            "lon": "119e19",
            "hsys": 1
        });

        let res = astro_engine::compute_western_chart(&params).expect("compute_western_chart should succeed");
        let chart = res.get("chart").unwrap();
        let date_info = chart.get("date").unwrap();
        let jd = date_info.get("jd").unwrap().as_f64().unwrap();
        assert!((jd - 2451544.690925).abs() < 0.001);

        let houses = chart.get("houses").and_then(|v| v.as_array()).unwrap();
        assert_eq!(houses.len(), 12);

        let objects = chart.get("objects").and_then(|v| v.as_array()).unwrap();
        assert!(objects.len() >= 12);

        let aspects = res.get("aspects").unwrap();
        assert!(aspects.get("normalAsp").is_some());
    }

    #[test]
    fn test_bazi_engine_parity() {
        let params = json!({
            "date": "2026-05-18",
            "time": "12:00:00",
            "zone": "+08:00",
            "lat": "26n04",
            "lon": "119e19"
        });

        let res = metaphysics_engine::compute_bazi(&params).expect("compute_bazi should succeed");
        let bazi = res.get("bazi").unwrap();
        let cols = bazi.get("fourColumns").unwrap();

        // 2026-05-18 锚点日柱必须为 壬辰
        let day_col = cols.get("day").unwrap();
        let day_stem = day_col.get("stem").unwrap().get("cell").unwrap().as_str().unwrap();
        let day_branch = day_col.get("branch").unwrap().get("cell").unwrap().as_str().unwrap();
        assert_eq!(day_stem, "壬");
        assert_eq!(day_branch, "辰");

        assert_eq!(day_col["naying"], "长流水");
        assert_eq!(res["bazi"]["direction"].as_array().unwrap().len(), 9);
    }

    #[test]
    fn test_calculate_chart_command() {
        let params = json!({
            "date": "2000/01/01",
            "time": "12:34:56",
            "zone": "+08:00",
            "lat": "26n04",
            "lon": "119e19",
            "hsys": 1
        });

        let envelope = calculate_chart("astrology".to_string(), "我的本命盘".to_string(), params).unwrap();
        assert_eq!(envelope.get("kind").unwrap().as_str().unwrap(), "astrology");
        assert_eq!(envelope.get("name").unwrap().as_str().unwrap(), "我的本命盘");
        assert_eq!(envelope.get("coreVersion").unwrap().as_str().unwrap(), "xuanyu-rust-core-0.3");
        assert!(envelope.get("result").is_some());
        assert!(envelope.get("calculatedAt").is_some());
    }

    #[test]
    fn test_pc_operation_command() {
        let req = json!({
            "version": 1,
            "operation": "astro.chart",
            "params": {
                "date": "2000/01/01",
                "time": "12:34:56",
                "zone": "+08:00",
                "lat": "26n04",
                "lon": "119e19",
                "hsys": 1
            }
        });

        let res = pc_operation(req).unwrap();
        assert_eq!(res.get("version").unwrap().as_i64().unwrap(), 1);
        assert_eq!(res.get("operation").unwrap().as_str().unwrap(), "astro.chart");
        let resp = res.get("response").unwrap();
        assert_eq!(resp.get("ResultCode").unwrap().as_i64().unwrap(), 0);
    }

    #[test]
    fn test_traditional_qimen_taiyi_jinkou_parity() {
        // Qimen now has a true Rust public time-family (3) production route.
        // Other unported schools remain explicitly rejected.
        let qimen=calculate_chart("qimen".into(),"时家原生起盘".into(),json!({
          "date":"2026-10-10","time":"12:00:00","zone":"+08:00",
          "lon":116.4,"lat":39.9,
          "options":{"paiPanType":3,"school":"转盘","timeAlg":1}
        })).unwrap();
        assert_eq!(qimen["result"]["pan"]["cells"].as_array().unwrap().len(),9);
        // 太乙自 stage-1（5d87bc1）起已由原生路由产出真实盘；
        // jinkou/wangji 现由契约层逐字段还原，均须返回真实 result。
        let taiyi = calculate_chart("taiyi".into(), "太乙起盘".into(), json!({
            "date": "2026-10-10", "time": "12:00:00",
            "zone": "+08:00", "school": "转盘", "style": 3
        })).unwrap();
        assert!(taiyi["result"]["pan"].is_object(), "taiyi: {taiyi}");
        for kind in ["jinkou", "wangji"] {
            let params = json!({
                "date": "2026-10-10", "time": "12:00:00", "zone": "+08:00",
                "latitude": 39.9, "longitude": 116.4, "gender": "male"
            });
            let pan = calculate_chart(kind.into(), "契约实算".into(), params)
                .unwrap_or_else(|error| panic!("{kind}: {error}"));
            assert!(pan["result"].is_object(), "{kind}: {pan}");
        }
    }

    #[test]
    fn native_traditional_techniques_never_return_fixture_success() {
        for kind in ["guazhan", "liuyao", "tarot", "fengshui",
            "liuren", "qizheng"] {
            let err=calculate_chart(kind.into(), "real input".into(),
               json!({"date":"1987/09/04","time":"23:48:51","zone":"+05:30"})).unwrap_err();
            assert!(err.contains("not yet implemented") || (kind=="qimen" && (err.contains("经度") || err.contains("日期"))),"{kind}: {err}");
            assert!(!err.contains("success"),"{kind}");
        }
        // Source-verified Jinhan is one distinct valid public Qimen mode.
        let book=calculate_chart("qimen".into(),"金函日家真实起盘".into(),json!({
          "date":"2026-05-18","time":"10:30:00","zone":"+08:00",
          "lon":116.4,"lat":39.9,"gender":"male",
          "options":{"paiPanType":6,"jinhanMenPai":"book","timeAlg":1}
        })).unwrap();
        assert_eq!(book["result"]["nativeOriginalSource"],json!(true));
        assert_eq!(book["result"]["pan"]["cells"].as_array().unwrap().len(),9);
        let available=chart_rpc("allowedcharts".into(),None).unwrap();
        // qimen 已由 Rust 原生主链真实计算（上方金函起盘即证据），能力表必须如实置 true；
        // canping 同样在 calculate_chart 白名单内。taiyi/liuren/guazhan/tarot/fengshui 由
        // 客户端 JS 引擎（CLIENT_STANDALONE/NATIVE_PANEL_KINDS）计算，不走本原生建盘入口。
        for kind in ["natal","bazi","ziwei","india","canping","qimen","fenzhi","lingqijing"] {
            assert_eq!(available["Result"][kind],json!(true),"{kind}");
        }
        for kind in ["taiyi","liuren","guazhan","tarot","fengshui"] {
            assert_eq!(available["Result"][kind],json!(false),"{kind}");
        }
    }

    #[test]
    fn native_chart3d_returns_real_ephemeris_bodies_and_orbits() {
        // chart3d 不再是死入口：必须由瑞士星历真实产出 bodies/orbits。
        let out = calculate_chart("chart3d".into(), "三维星图".into(), json!({
            "date": "2026-10-17", "time": "12:00:00", "zone": "+08:00",
            "latitude": 30.0, "longitude": 120.0,
            "options": { "center": "geo", "includeMoon": true, "orbitSamples": 48 }
        })).unwrap();
        let r = &out["result"];
        assert_eq!(r["center"], json!("geo"));
        let bodies = r["bodies"].as_array().unwrap();
        assert!(bodies.len() >= 10, "{}", bodies.len());
        let sun = bodies.iter().find(|b| b["id"] == json!("Sun")).unwrap();
        assert!((0.95..=1.05).contains(&sun["dist"].as_f64().unwrap()));
        let orbit = r["orbits"]["Jupiter"]["samples"].as_array().unwrap();
        assert_eq!(orbit.len(), 48);
        // 能力表与真实能力一致
        let allowed = chart_rpc("allowedcharts".into(), None).unwrap();
        assert_eq!(allowed["Result"]["chart3d"], json!(true));
    }

    #[test]
    fn native_lingqi_chart_and_rpc_match_original_canonical_readings() {
        let first=calculate_chart("lingqijing".into(),"手摆大通".into(),
            json!({"counts":[1,1,1]})).unwrap();
        assert_eq!(first["result"]["name"], "大通");
        assert_eq!(first["result"]["index"], 1);
        assert_eq!(first["result"]["gua"]["counts"],json!([1,1,1]));
        let empty=calculate_chart("lingqijing".into(),"纯阴".into(),
            json!({"counts":[0,0,0]})).unwrap();
        assert_eq!(empty["result"]["index"],125);
        let seed=calculate_chart("lingqijing".into(),"种子".into(),
            json!({"seed":"seed-甲子-1"})).unwrap();
        assert_eq!(seed["result"]["source"],
            "Original StarQue Lingqi Jing public-domain 125-reading corpus");
        let rpc=chart_rpc("calc".into(),Some(json!({"kind":"lingqijing",
            "params":{"counts":[1,1,1]}}))).unwrap();
        assert_eq!(rpc["Result"]["index"],1);
        let waiting=calculate_chart("lingqijing".into(),"待起卦".into(),json!({})).unwrap();
        assert_eq!(waiting["result"]["available"],false);
        assert_eq!(waiting["result"]["waitingForCast"],true);
        let error=calculate_chart("lingqijing".into(),"bad".into(),
          json!({"seedMode":"random"})).unwrap_err();
        assert!(error.contains("generated seed"));
    }

    #[test]
    fn capability_discovery_reports_only_real_source_parity_techniques() {
        let info=get_backend_info().unwrap();
        let enabled=info["capabilities"].as_array().unwrap();
        let pending=info["pendingRustTechniques"].as_array().unwrap();
        assert!(enabled.contains(&json!("lingqijing")));
        assert!(!pending.contains(&json!("lingqijing")));
        // 已真实移植且可达的技法不得再标注为「Rust 待实现」。
        for done in ["qimen", "shaozi", "heluo", "zhengchuan"] {
            assert!(!pending.contains(&json!(done)), "{done} 已移植，不应在 pending");
        }
        // Tarot has a verified shuffle subengine only: still not the full
        // decks/spreads/interpretation workflow.
        assert!(!enabled.contains(&json!("tarot")));
        assert!(pending.contains(&json!("tarot")));
        let allowed=chart_rpc("allowedcharts".into(),None).unwrap();
        assert_eq!(allowed["Result"]["lingqijing"],true);
        assert_eq!(allowed["Result"]["tarot"],false);
    }

    #[test]
    fn source_tarot_core_rpc_exposes_real_draws_but_never_pretends_complete_meanings() {
        let info = get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap().contains(&json!("tarot_reading_core")));
        assert!(info["pendingRustTechniques"].as_array().unwrap().contains(&json!("tarot")));
        let result = universal_backend_rpc("tarot/reading-core".into(),Some(json!({
            "deckId":"rws", "spreadType":"celtic","seed":"starque-source",
            "settings":{"reversals":true,"crossingUpright":true}
        }))).unwrap();
        assert_eq!(result["ResultCode"],0);
        assert_eq!(result["fullReadingAvailable"],false);
        assert_eq!(result["Result"]["interpretationReady"],false);
        assert_eq!(result["Result"]["draws"].as_array().unwrap().len(),10);
        assert_eq!(result["Result"]["fullCards"].as_array().unwrap().len(),10);
        let layout=universal_backend_rpc("tarot/spread-draw".into(),Some(json!({
            "seed":"starque-source","spreadType":"single"
        }))).unwrap();
        assert_eq!(layout["Result"]["draws"].as_array().unwrap().len(),1);
        assert!(universal_backend_rpc("tarot/reading-core".into(),
            Some(json!({"deckId":"rws"}))).is_err());
        assert!(calculate_chart("tarot".into(),"still incomplete".into(),
            json!({"seed":"starque-source"})).is_err());
    }

    #[test]
    fn source_tarot_meaning_and_verdict_native_rpc_use_actual_rust_card_chain(){
        let abilities=get_backend_info().unwrap();
        for key in ["tarot_meaning_core","tarot_verdict_core"]{
            assert!(abilities["capabilities"].as_array().unwrap().contains(&json!(key)));
        }
        assert!(abilities["pendingRustTechniques"].as_array().unwrap().contains(&json!("tarot")));
        let meaning=universal_backend_rpc("tarot/card-meaning".into(),
            Some(json!({"cardId":0,"system":"manual","reversed":false}))).unwrap();
        assert_eq!(meaning["ResultCode"],0);
        assert_eq!(meaning["fullReadingAvailable"],false);
        assert_eq!(meaning["Result"]["card"]["sid"],"the_fool");
        assert!(meaning["Result"]["meaning"].as_str().unwrap().contains("新开始"));
        let reversed=universal_backend_rpc("tarot/card-meaning".into(),
            Some(json!({"cardId":11,"system":"degrees",
                "reversed":true,"reversalMode":"retreat"}))).unwrap();
        assert!(reversed["Result"]["meaning"].as_str().unwrap().contains("因果之律"));
        let request=json!({"deckId":"rws","spreadType":"celtic",
            "seed":"starque-original-chain",
            "settings":{"meaningSystem":"waite","reversalMode":"blocked",
                "reversals":true}});
        let reading=universal_backend_rpc("tarot/reading-core".into(),
            Some(request)).unwrap();
        let base=&reading["Result"];
        assert_eq!(base["cardMeanings"].as_array().unwrap().len(),10);
        assert_eq!(base["verdicts"]["yesNo"].as_array().unwrap().len(),8);
        assert_eq!(base["verdicts"]["quint"].as_array().unwrap().len(),4);
        assert_eq!(base["interpretationReady"],false);
        assert_eq!(reading["fullReadingAvailable"],false);
        let independent=universal_backend_rpc("tarot/verdict".into(),
            Some(json!({"draws":base["draws"]}))).unwrap();
        assert_eq!(independent["Result"],base["verdicts"]);
        assert!(universal_backend_rpc("tarot/card-meaning".into(),
            Some(json!({"cardId":79}))).is_err());
        assert!(universal_backend_rpc("tarot/verdict".into(),Some(json!({}))).is_err());
        assert!(calculate_chart("tarot".into(),"still not complete".into(),
            json!({"seed":"starque-original-chain"})).is_err());
    }

    #[test]
    fn native_tarot_opening_key_five_operations_real_rpc_and_source_deck_guards(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
           .contains(&json!("tarot_opening_of_key")));
        assert!(!info["capabilities"].as_array().unwrap().contains(&json!("tarot")));
        assert!(info["pendingRustTechniques"].as_array().unwrap().contains(&json!("tarot")));

        let common=json!({"deckId":"golden_dawn",
          "seed":"source-ook-2026","sigId":35,"table":"sephira","includeBlank":true});
        let from_rpc=universal_backend_rpc("tarot/opening-of-key".into(),
            Some(common)).unwrap();
        assert_eq!(from_rpc["ResultCode"],0);
        assert_eq!(from_rpc["fullReadingAvailable"],false);
        let result=&from_rpc["Result"];
        assert_eq!(result["sigId"],35);
        assert_eq!(result["operations"].as_array().unwrap().len(),4);
        assert_eq!(result["op5"]["op"],5);
        assert!(result["operations"][0]["chain"].as_array().unwrap().len()>=1);
        assert!(result["operations"][0]["pairs"].as_array().unwrap().len()>=9);

        let from_reading=universal_backend_rpc("tarot/reading-core".into(),
          Some(json!({"deckId":"golden_dawn",
            "spreadType":"opening_of_key","seed":"source-ook-2026",
            "settings":{"sig":{"mode":"manual","manualId":"wands_king"},
                 "ookTable":"sephira","includeBlank":true}}))).unwrap();
        assert_eq!(from_reading["Result"]["ook"],*result);
        assert_eq!(from_reading["fullReadingAvailable"],false);
        assert_eq!(from_reading["Result"]["interpretationReady"],false);

        let no_sig=universal_backend_rpc("tarot/opening-of-key".into(),
          Some(json!({"deckId":"thoth","seed":"missing-sig"}))).unwrap();
        assert!(no_sig["Result"]["error"].as_str().unwrap().contains("指示牌"));
        let unknown=universal_backend_rpc("tarot/opening-of-key".into(),
          Some(json!({"deckId":"thoth","seed":"missing-sig","sigId":555}))).unwrap();
        assert_eq!(unknown["Result"]["error"],"指示牌不在此牌组。");
        assert!(universal_backend_rpc("tarot/opening-of-key".into(),
          Some(json!({"deckId":"rws","seed":"x","sigId":35}))).is_err());
        assert!(universal_backend_rpc("tarot/opening-of-key".into(),
          Some(json!({"deckId":"golden_dawn","sigId":35}))).is_err());
        assert!(calculate_chart("tarot".into(),"still pending other decks".into(),
           json!({"seed":"source-ook-2026"})).is_err());
    }

    #[test]
    fn native_tarot_timing_all_five_methods_use_original_rust_draws_and_rest_order(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
            .contains(&json!("tarot_timing_five_methods")));
        assert!(info["pendingRustTechniques"].as_array().unwrap()
            .contains(&json!("tarot")));
        let settings_base=json!({"includeBlank":true,
           "timingMethod":"major_number","timingUnit":"月"});
        let base=universal_backend_rpc("tarot/timing".into(),
            Some(json!({"deckId":"rws","spreadType":"celtic",
               "seed":"source-timing-123","settings":settings_base}))).unwrap();
        assert_eq!(base["ResultCode"],0);
        assert_eq!(base["Result"]["method"],"major_number");
        assert_eq!(base["Result"]["lines"].as_array().unwrap().len(),1);
        assert_eq!(base["fullReadingAvailable"],false);
        let original=universal_backend_rpc("tarot/reading-core".into(),
            Some(json!({"deckId":"rws","spreadType":"celtic",
               "seed":"source-timing-123","settings":settings_base}))).unwrap();
        assert_eq!(base["Result"]["lines"],original["Result"]["timingLines"]);
        let mut outputs=Vec::new();
        for method in ["suit_unit","major_number","major_zodiac","decan_full","ace_hunt"]{
            let reading=universal_backend_rpc("tarot/reading-core".into(),
                Some(json!({"deckId":"thoth","spreadType":"three",
                  "seed":"source-timing-composition",
                  "settings":{"timingMethod":method,"timingUnit":"天"}}))).unwrap();
            let lines=&reading["Result"]["timingLines"];
            assert!(lines.is_array());
            assert!(!lines.as_array().unwrap().is_empty());
            assert_eq!(reading["Result"]["timingMethod"],method);
            outputs.push(lines.clone());
        }
        assert_ne!(outputs[0],outputs[1]);
        assert_ne!(outputs[3],outputs[4]);
        assert!(universal_backend_rpc("tarot/timing".into(),
            Some(json!({"deckId":"rws"}))).is_err());
        assert!(universal_backend_rpc("tarot/timing".into(),
            Some(json!({"deckId":"lenormand","seed":"x"}))).is_err());
        assert!(calculate_chart("tarot".into(),"not all Tarot techniques".into(),
            json!({"seed":"source-timing"})).is_err());
    }

    #[test]
    fn native_starque_marseille_pairs_source_rpc_and_all_78_core_chain(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
          .contains(&json!("tarot_marseille_pair_reading")));
        assert!(info["pendingRustTechniques"].as_array().unwrap()
          .contains(&json!("tarot")));
        let direct=universal_backend_rpc("tarot/marseille-pairs".into(),
          Some(json!({"cardIds":[0,21,8,11]}))).unwrap();
        assert_eq!(direct["ResultCode"],0);
        assert_eq!(direct["fullReadingAvailable"],false);
        assert_eq!(direct["Result"]["pairs"]["majors"].as_array().unwrap().len(),4);
        assert!(direct["Result"]["pairs"]["majors"][0]["text"]
          .as_str().unwrap().contains("同阵相会"));
        let reading=universal_backend_rpc("tarot/reading-core".into(),
          Some(json!({"deckId":"tdm","spreadType":"celtic",
            "seed":"marseille-source-pair-2026","settings":{"includeBlank":true}}))).unwrap();
        let ids=reading["Result"]["draws"].as_array().unwrap().iter()
          .map(|row|row["cardId"].clone()).collect::<Vec<_>>();
        let same=universal_backend_rpc("tarot/marseille-pairs".into(),
          Some(json!({"cardIds":ids}))).unwrap();
        assert_eq!(same["Result"]["pairs"],reading["Result"]["pairs"]);
        assert_eq!(reading["Result"]["interpretationReady"],false);
        assert_eq!(reading["fullReadingAvailable"],false);
        assert!(universal_backend_rpc("tarot/marseille-pairs".into(),
          Some(json!({"cardIds":[79]}))).is_err());
        assert!(universal_backend_rpc("tarot/marseille-pairs".into(),
          Some(json!({}))).is_err());
        assert!(calculate_chart("tarot".into(),"not all decks done".into(),
          json!({"seed":"pair-source"})).is_err());
    }

    #[test]
    fn real_lenormand_and_kipper_native_oracle_36_rpc_and_capabilities(){
        let backend=get_backend_info().unwrap();
        assert!(backend["capabilities"].as_array().unwrap()
            .contains(&json!("tarot_lenormand_kipper_oracle36")));
        assert!(backend["pendingRustTechniques"].as_array().unwrap()
            .contains(&json!("tarot")));
        for deck in ["lenormand","kipper"]{
            let result=universal_backend_rpc("tarot/oracle36-reading".into(),
                Some(json!({"deckId":deck,"seed":"source-GT-native",
                  "spreadType":"grand_tableau"}))).unwrap();
            assert_eq!(result["ResultCode"],0);
            assert_eq!(result["fullReadingAvailable"],false);
            assert_eq!(result["Result"]["draws"].as_array().unwrap().len(),36);
            let gt=&result["Result"]["lenormand"]["gt"];
            assert_eq!(gt["houses"].as_array().unwrap().len(),36);
            assert_eq!(gt["mirroring"].as_array().unwrap().len(),18);
            assert_eq!(gt["man"]["card"]["arcana"],deck);
            assert_eq!(gt["woman"]["card"]["arcana"],deck);
            assert!(gt["manLines"].is_object());
            assert!(gt["womanLines"].is_object());
            assert!(gt["manKnight"].is_array());
            assert!(gt["womanKnight"].is_array());
            if deck=="lenormand"{
                assert_eq!(gt["houses"][0]["house"],"骑士");
            }else{
                assert_eq!(gt["houses"][0]["house"],"位置1");
            }
            let box9=universal_backend_rpc("tarot/oracle36-reading".into(),
                Some(json!({"deckId":deck,"seed":"source-GT-native",
                  "spreadType":"lenormand_box9"}))).unwrap();
            assert_eq!(box9["Result"]["lenormand"]["kind"],"box9");
            assert_eq!(box9["Result"]["lenormand"]["box9"]["around"].as_array().unwrap().len(),8);
        }
        assert!(universal_backend_rpc("tarot/oracle36-reading".into(),
            Some(json!({"deckId":"rws","seed":"x"}))).is_err());
        assert!(universal_backend_rpc("tarot/oracle36-reading".into(),
            Some(json!({"deckId":"kipper","spreadType":"grand_tableau"}))).is_err());
        assert!(calculate_chart("tarot".into(),"not full yet".into(),
            json!({"seed":"oracle36"})).is_err());
    }

    #[test]
    fn native_cartomancy_sibilla_52_source_rpc_with_shuffled_crossing_and_guards(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
            .contains(&json!("tarot_cartomancy_sibilla_oracle52")));
        assert!(info["pendingRustTechniques"].as_array().unwrap()
            .contains(&json!("tarot")));
        for deck in ["cartomancy","sibilla"]{
            let q=json!({"seed":"source-52-rpc","deckId":deck,
                "spreadType":"three_sit","settings":{"showBottomCard":true,
                    "showCutCard":true,"reversals":true,"reversalGen":"fingers3"}});
            let a=universal_backend_rpc("tarot/oracle52-reading".into(),
                Some(q.clone())).unwrap();
            let b=universal_backend_rpc("tarot/oracle52-reading".into(),
                Some(q)).unwrap();
            assert_eq!(a,b);
            assert_eq!(a["ResultCode"],0);
            assert_eq!(a["fullReadingAvailable"],false);
            assert_eq!(a["Result"]["draws"].as_array().unwrap().len(),3);
            assert_eq!(a["Result"]["draws"][0]["card"]["arcana"],deck);
            assert!(a["Result"]["bottomCard"].is_object());
            assert!(a["Result"]["cutCard"].is_object());
            assert_eq!(a["Result"]["restIds"].as_array().unwrap().len(),49);
            assert_eq!(a["Result"]["pairs"],Value::Null);
        }
        let c=universal_backend_rpc("tarot/oracle52-reading".into(),
            Some(json!({"seed":"source-crossing","deckId":"cartomancy",
                "spreadType":"celtic","settings":{"reversals":true}}))).unwrap();
        assert_eq!(c["Result"]["draws"][1]["crossed"],true);
        assert_eq!(c["Result"]["draws"][1]["isReversed"],false);
        assert!(universal_backend_rpc("tarot/oracle52-reading".into(),
            Some(json!({"seed":"x","deckId":"rws"}))).is_err());
        assert!(universal_backend_rpc("tarot/oracle52-reading".into(),
            Some(json!({"deckId":"sibilla"}))).is_err());
        assert!(calculate_chart("tarot".into(),"still pending full decks".into(),
            json!({"seed":"oracle52"})).is_err());
    }

    #[test]
    fn continental_wirth_bota_egyptian_original_native_rpc(){
        let backend=get_backend_info().unwrap();
        assert!(backend["capabilities"].as_array().unwrap()
            .contains(&json!("tarot_continental_wirth_bota_egyptian")));
        assert!(backend["pendingRustTechniques"].as_array().unwrap()
            .contains(&json!("tarot")));
        for (name,size) in [("wirth",22),("bota",78),("egyptian",22)]{
            let r=universal_backend_rpc("tarot/continental-reading".into(),Some(json!({
              "deckId":name,"seed":"continent-2026","spreadType":"celtic",
              "settings":{"showBottomCard":true,"showCutCard":true,
                 "majorsOverlay":true,"reversals":true}}))).unwrap();
            assert_eq!(r["ResultCode"],0);
            assert_eq!(r["fullReadingAvailable"],false);
            assert_eq!(r["Result"]["draws"].as_array().unwrap().len(),10);
            assert_eq!(r["Result"]["restIds"].as_array().unwrap().len(),size-10);
            assert!(r["Result"]["bottomCard"].is_object());
            assert!(r["Result"]["cutCard"].is_object());
            assert_eq!(r["Result"]["draws"][1]["crossed"],true);
            assert_eq!(r["Result"]["draws"][1]["isReversed"],false);
            assert!(r["Result"]["pairs"].is_object());
        }
        let b=universal_backend_rpc("tarot/continental-reading".into(),Some(json!({
          "deckId":"bota","seed":"bota-blank-source","spreadType":"single",
          "settings":{"includeBlank":true,"sig":{"mode":"manual",
            "manualId":"wands_queen"}}}))).unwrap();
        assert_eq!(b["Result"]["significator"]["sid"],"wands_queen");
        assert_eq!(b["Result"]["restIds"].as_array().unwrap().len(),77);
        let w=universal_backend_rpc("tarot/continental-reading".into(),
          Some(json!({"deckId":"wirth","seed":"same","spreadType":"three"}))).unwrap();
        let e=universal_backend_rpc("tarot/continental-reading".into(),
          Some(json!({"deckId":"egyptian","seed":"same","spreadType":"three"}))).unwrap();
        assert_eq!(w["Result"]["draws"],e["Result"]["draws"]);
        assert!(universal_backend_rpc("tarot/continental-reading".into(),
          Some(json!({"deckId":"rws","seed":"x"}))).is_err());
        assert!(universal_backend_rpc("tarot/continental-reading".into(),
          Some(json!({"deckId":"wirth","seed":"x",
           "spreadType":"first_reversal"}))).is_err());
        assert!(calculate_chart("tarot".into(),"not all techniques".into(),
          json!({"seed":"continent"})).is_err());
    }

    #[test]
    fn original_etteilla_dual_significator_native_rpc_and_full_tarot_pending(){
        let b=get_backend_info().unwrap();
        assert!(b["capabilities"].as_array().unwrap()
           .contains(&json!("tarot_etteilla_78_dual_significator")));
        assert!(b["pendingRustTechniques"].as_array().unwrap()
           .contains(&json!("tarot")));
        for (gender,id) in [("male",0),("female",7)]{
            let r=universal_backend_rpc("tarot/etteilla-reading".into(),
                Some(json!({"deckId":"etteilla","seed":"dual-sig-source",
                 "spreadType":"celtic","settings":{"sig":{"mode":"etteilla",
                   "gender":gender},"showBottomCard":true,
                   "showCutCard":true,"reversals":true}}))).unwrap();
            assert_eq!(r["ResultCode"],0);
            assert_eq!(r["fullReadingAvailable"],false);
            assert_eq!(r["Result"]["significator"]["cardId"],id);
            assert_eq!(r["Result"]["draws"].as_array().unwrap().len(),10);
            assert_eq!(r["Result"]["restIds"].as_array().unwrap().len(),67);
            assert_eq!(r["Result"]["draws"][1]["crossed"],true);
            assert!(r["Result"]["bottomCard"].is_object());
            assert!(r["Result"]["cutCard"].is_object());
            assert!(r["Result"]["pairs"].is_object());
            assert_eq!(r["Result"]["draws"][1]["isReversed"],false);
        }
        assert!(universal_backend_rpc("tarot/etteilla-reading".into(),
             Some(json!({"deckId":"rws","seed":"x"}))).is_err());
        assert!(universal_backend_rpc("tarot/etteilla-reading".into(),
             Some(json!({"seed":"x","spreadType":"grand_tableau"}))).is_err());
        assert!(calculate_chart("tarot".into(),"not full Tarot".into(),
             json!({"seed":"Etteilla"})).is_err());
    }

    #[test]
    fn native_grand_etteilla_full_report_rpc_and_source_caps(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
          .contains(&json!("tarot_etteilla_complete_native_report")));
        assert!(info["pendingRustTechniques"].as_array().unwrap()
          .contains(&json!("tarot")));
        for (spread, count) in [("single",1usize),("celtic",10),("relation",5)]{
            let p=json!({"deckId":"etteilla","seed":"native-etteilla-report",
             "spreadType":spread,"settings":{"showBottomCard":true,
             "showCutCard":true,"sig":{"mode":"etteilla","gender":"female"}},
             "reportOptions":{"clarifier":true}});
            let a=universal_backend_rpc("tarot/etteilla-full-report".into(),
                Some(p.clone())).unwrap();
            let b=universal_backend_rpc("tarot/etteilla-full-report".into(),
                Some(p)).unwrap();
            assert_eq!(a,b);
            assert_eq!(a["ResultCode"],0);
            assert_eq!(a["fullReadingAvailable"],false);
            let out=&a["Result"];
            assert_eq!(out["completeEtteillaReportAvailable"],true);
            assert_eq!(out["completeReportAvailable"],false);
            assert_eq!(out["reading"]["deckId"],"etteilla");
            assert_eq!(out["reading"]["draws"].as_array().unwrap().len(),count);
            assert_eq!(out["reading"]["significator"]["cardId"],7);
            assert!(out["reportPreview"].as_str().unwrap().contains("Yes/No="));
        }
        for bad in [
          json!({"deckId":"rws","seed":"x"}),
          json!({"deckId":"etteilla","seed":"x","spreadType":"grand_tableau"}),
          json!({"deckId":"etteilla","spreadType":"three"})
        ]{
          assert!(universal_backend_rpc("tarot/etteilla-full-report".into(),
            Some(bad)).is_err());
        }
    }

    #[test]
    fn native_historical_visconti_minchiate_source_rpc_78_97_guards(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
           .contains(&json!("tarot_visconti_minchiate_historical")));
        assert!(info["pendingRustTechniques"].as_array().unwrap()
           .contains(&json!("tarot")));
        for (id,count) in [("visconti",78usize),("minchiate",97usize)]{
            let request=json!({"deckId":id,"seed":"historical-native-97",
              "spreadType":"celtic","settings":{"reversals":true,
                "dignities":true,"majorsOverlay":true,"showBottomCard":true,
                "showCutCard":true}});
            let result=universal_backend_rpc("tarot/historical-reading".into(),
               Some(request.clone())).unwrap();
            let same=universal_backend_rpc("tarot/historical-reading".into(),
               Some(request)).unwrap();
            assert_eq!(result,same);
            assert_eq!(result["ResultCode"],0);
            assert_eq!(result["fullReadingAvailable"],false);
            assert_eq!(result["Result"]["draws"].as_array().unwrap().len(),10);
            assert_eq!(result["Result"]["restIds"].as_array().unwrap().len(),count-10);
            assert_eq!(result["Result"]["draws"][1]["crossed"],true);
            assert_eq!(result["Result"]["draws"][1]["isReversed"],false);
            assert!(result["Result"]["draws"][0]["dignity"].is_object());
            assert!(result["Result"]["bottomCard"].is_object());
            assert!(result["Result"]["cutCard"].is_object());
            assert!(result["Result"]["pairs"].is_object());
            assert_eq!(result["Result"]["significator"],Value::Null);
        }
        assert!(universal_backend_rpc("tarot/historical-reading".into(),
          Some(json!({"deckId":"minchiate","seed":"x",
            "spreadType":"first_reversal"}))).is_err());
        assert!(universal_backend_rpc("tarot/historical-reading".into(),
          Some(json!({"deckId":"rws","seed":"x"}))).is_err());
        assert!(universal_backend_rpc("tarot/historical-reading".into(),
          Some(json!({"deckId":"visconti"}))).is_err());
        assert!(calculate_chart("tarot".into(),"full incomplete".into(),
          json!({"seed":"source-history"})).is_err());
    }

    #[test]
    fn native_starque_complete_reading_envelope_and_report_overview_rpc(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
            .contains(&json!("tarot_complete_core_reading_envelope_and_report_overview")));
        assert!(info["pendingRustTechniques"].as_array().unwrap()
            .contains(&json!("tarot")));
        for deck in ["rws","tdm","thoth","golden_dawn"]{
            let params=json!({"deckId":deck,"spreadType":"celtic",
                "seed":"report-source-2026","settings":{
                  "question":"事业趋势？","reversals":true,"dignities":true,
                  "showBottomCard":true,"showCutCard":true,
                  "sig":{"mode":"auto","sign":"Aries","gender":"female","age":26}}});
            let result=universal_backend_rpc("tarot/complete-core-reading".into(),
                Some(params.clone())).unwrap();
            let repeated=universal_backend_rpc("tarot/complete-core-reading".into(),
                Some(params)).unwrap();
            assert_eq!(result,repeated);
            assert_eq!(result["ResultCode"],0);
            assert_eq!(result["fullReadingAvailable"],false);
            let envelope=&result["Result"];
            assert_eq!(envelope["completeReadingEnvelope"],true);
            assert_eq!(envelope["completeReportAvailable"],false);
            let reading=&envelope["reading"];
            assert_eq!(reading["deckId"],deck);
            assert_eq!(reading["draws"].as_array().unwrap().len(),10);
            assert_eq!(reading["draws"][1]["crossed"],true);
            assert_eq!(reading["draws"][1]["isReversed"],false);
            assert!(reading["draws"][0]["card"].is_object());
            assert!(reading["draws"][0]["dignity"].is_object());
            assert!(reading["summary"].is_object());
            assert!(reading["pairs"].is_object());
            assert!(reading["bottomCard"].is_object());
            assert!(reading["cutCard"].is_object());
            assert!(reading["significator"].is_object());
            let overview=envelope["reportOverview"].as_str().unwrap();
            assert!(overview.starts_with("[牌阵综览]\n"));
            assert!(overview.contains("所问:事业趋势？"));
            assert!(overview.contains("指示牌:"));
            assert!(overview.contains("切牌(心态):"));
            assert!(overview.contains("牌底牌(基调):"));
        }
        let no_draw=universal_backend_rpc("tarot/complete-core-reading".into(),
            Some(json!({"deckId":"rws","seed":"empty",
              "spreadType":"first_reversal","settings":{"reversals":false}}))).unwrap();
        assert_eq!(no_draw["Result"]["reportOverview"],
            "【塔罗】尚未抽牌,请先在塔罗页抽牌后再导出。");
        assert!(universal_backend_rpc("tarot/complete-core-reading".into(),
            Some(json!({"deckId":"rws"}))).is_err());
        assert!(calculate_chart("tarot".into(),"not fully ready".into(),
            json!({"seed":"full-report-not-ready"})).is_err());
    }

    #[test]
    fn native_report_detail_and_synthesis_source_rpc_four_decks(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
            .contains(&json!("tarot_original_report_detail_and_synthesis")));
        for deck in ["rws","tdm","thoth","golden_dawn"]{
            let q=json!({"deckId":deck,"spreadType":"celtic",
                "seed":"original-report-body-2026",
                "settings":{"question":"报告正文验收","reversals":true,
                "dignities":true,"meaningSystem":"degrees",
                "showBottomCard":true,"showCutCard":true,
                "majorsOverlay":true,"variant":"B","astroModern":true}});
            let a=universal_backend_rpc("tarot/complete-core-reading".into(),
                Some(q.clone())).unwrap();
            let b=universal_backend_rpc("tarot/complete-core-reading".into(),
                Some(q)).unwrap();
            assert_eq!(a,b);
            assert_eq!(a["ResultCode"],0);
            assert_eq!(a["fullReadingAvailable"],false);
            let result=&a["Result"];
            assert_eq!(result["completeReportAvailable"],false);
            let detail=result["reportDetail"].as_str().unwrap();
            assert!(detail.starts_with("[逐牌详解]\n"));
            assert!(detail.contains("\n[综合断语]\n"));
            assert!(detail.contains("| 位置1("));
            assert!(detail.contains(" | "));
            assert!(detail.contains("花色:权杖"));
            let preview=result["reportPreview"].as_str().unwrap();
            assert_eq!(preview,format!("{}\n{}\n{}",
                result["reportOverview"].as_str().unwrap(),detail,
                result["reportVerdictPairs"].as_str().unwrap()));
            assert_eq!(result["reading"]["draws"].as_array().unwrap().len(),10);
        }
        let empty=universal_backend_rpc("tarot/complete-core-reading".into(),
          Some(json!({"deckId":"rws","seed":"notready",
            "spreadType":"first_reversal",
            "settings":{"reversals":false}}))).unwrap();
        assert_eq!(empty["Result"]["reportDetail"],"");
        assert_eq!(empty["Result"]["reportPreview"],
            empty["Result"]["reportOverview"]);
        assert!(universal_backend_rpc("tarot/complete-core-reading".into(),
            Some(json!({"deckId":"rws"}))).is_err());
        assert!(calculate_chart("tarot".into(),"full-report-not-ready".into(),
            json!({"seed":"s"})).is_err());
    }

    #[test]
    fn native_tarot_verdict_pair_report_rpc_all_four_core_decks(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
            .contains(&json!("tarot_original_report_verdict_and_pairs")));
        assert!(info["pendingRustTechniques"].as_array().unwrap()
            .contains(&json!("tarot")));
        for deck in ["rws","tdm","thoth","golden_dawn"]{
            let payload=json!({"deckId":deck,"spreadType":"celtic",
              "seed":"actual-native-verdict-pair","settings":{
                "verdictMode":"anchor","reversals":true,
                "quintMode":"fool22","timingMethod":"decan_full",
                "showBottomCard":true},"reportOptions":{"clarifier":true}});
            let result=universal_backend_rpc("tarot/complete-core-reading".into(),
               Some(payload.clone())).unwrap();
            let repeated=universal_backend_rpc("tarot/complete-core-reading".into(),
               Some(payload)).unwrap();
            assert_eq!(result,repeated);
            assert_eq!(result["ResultCode"],0);
            assert_eq!(result["fullReadingAvailable"],false);
            let inner=&result["Result"];
            assert_eq!(inner["completeReadingEnvelope"],true);
            assert_eq!(inner["completeReportAvailable"],false);
            let reading=&inner["reading"];
            assert_eq!(reading["settings"]["verdictMode"],"anchor");
            assert_eq!(reading["draws"].as_array().unwrap().len(),10);
            let text=inner["reportVerdictPairs"].as_str().unwrap();
            assert!(text.starts_with("[定局]\nYes/No="));
            assert!(text.contains("答案锚位,score "));
            assert!(text.contains("澄清牌:"));
            assert!(text.contains("相邻串:"));
            assert!(text.contains("计数链:"));
            assert!(text.contains("计时(旬星全谱):"));
            assert!(text.contains("[对读]"));
            let rendered=inner["reportPreview"].as_str().unwrap();
            assert_eq!(rendered,format!("{}\n{}\n{}",
              inner["reportOverview"].as_str().unwrap(),
              inner["reportDetail"].as_str().unwrap(),text));
        }
        let no_draw=universal_backend_rpc("tarot/complete-core-reading".into(),
            Some(json!({"deckId":"rws","spreadType":"first_reversal",
              "seed":"none","settings":{"reversals":false}}))).unwrap();
        assert_eq!(no_draw["Result"]["reportVerdictPairs"],"");
        assert_eq!(no_draw["Result"]["completeReportAvailable"],false);
        assert!(universal_backend_rpc("tarot/complete-core-reading".into(),
            Some(json!({"deckId":"rws"}))).is_err());
        assert!(calculate_chart("tarot".into(),"still incomplete".into(),
            json!({"seed":"s"})).is_err());
    }

    #[test]
    fn native_source_core_report_tail_integration() {
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap().contains(&json!("tarot_original_core_report_birth_opening_single_full_text")));
        for deck in ["golden_dawn","thoth"] {
            let arg=json!({"deckId":deck,"spreadType":"opening_of_key","seed":"report-rpc",
                "settings":{"sig":{"mode":"manual","manualId":"cups_queen"},"ookTable":"sephira",
                    "birth":{"year":2000,"month":2,"day":29,"refYear":2026}}});
            let v=universal_backend_rpc("tarot/complete-core-reading".into(),Some(arg)).unwrap();
            assert_eq!(v["Result"]["completeCoreReportAvailable"],true);
            assert_eq!(v["Result"]["completeReportAvailable"],false);
            let s=v["Result"]["reportTail"].as_str().unwrap();
            assert!(s.contains("[生命牌]"));
            assert!(s.contains("[开钥]"));
            assert!(s.contains("操作4 "));
            assert!(s.contains("收束:"));
            assert!(v["Result"]["reportPreview"].as_str().unwrap().ends_with(s));
        }
    }

    #[test]
    fn native_lenormand_kipper_full_report_rpc_with_actual_combo_analysis() {
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
           .contains(&json!("tarot_lenormand_kipper_complete_native_report")));
        assert!(info["pendingRustTechniques"].as_array().unwrap().contains(&json!("tarot")));
        for deck in ["lenormand","kipper"]{
            for (spread,kind,count,marker) in [
                ("lenormand_3","pair",3,"◆ 成句(名词×修饰)"),
                ("lenormand_box9","box9",9,"◆ 9 宫盒"),
                ("grand_tableau","gt",36,"◆ 指示牌定位")
            ]{
                let req=json!({"deckId":deck,"spreadType":spread,
                  "seed":"oracle36-report-real-rpc",
                  "settings":{"question":"家庭工作发展","showBottomCard":true,
                    "showCutCard":true,
                    "birth":{"year":1995,"month":9,"day":23,"refYear":2026}}});
                let a=universal_backend_rpc("tarot/oracle36-full-report".into(),Some(req.clone())).unwrap();
                let b=universal_backend_rpc("tarot/oracle36-full-report".into(),Some(req)).unwrap();
                assert_eq!(a,b);
                assert_eq!(a["ResultCode"],0);
                assert_eq!(a["fullReadingAvailable"],false);
                let out=&a["Result"];
                assert_eq!(out["completeOracle36ReportAvailable"],true);
                assert_eq!(out["completeReportAvailable"],false);
                assert_eq!(out["reading"]["deckId"],deck);
                assert_eq!(out["reading"]["lenormand"]["kind"],kind);
                assert_eq!(out["reading"]["draws"].as_array().unwrap().len(),count);
                assert_eq!(out["reading"]["significator"],Value::Null);
                assert_eq!(out["reading"]["pairs"],Value::Null);
                assert!(out["reading"]["bottomCard"].is_object());
                assert!(out["reading"]["cutCard"].is_object());
                let full=out["reportPreview"].as_str().unwrap();
                assert!(full.starts_with("[牌阵综览]"));
                assert!(full.contains("[综合断语]"));
                assert!(full.contains("[生命牌]"));
                assert!(full.contains("[组合读法]"));
                assert!(full.contains(marker));
                assert!(!full.contains("[定局]"));
                assert!(!full.contains("Yes/No="));
            }
        }
        assert!(universal_backend_rpc("tarot/oracle36-full-report".into(),
          Some(json!({"seed":"x","deckId":"rws"}))).is_err());
        assert!(universal_backend_rpc("tarot/oracle36-full-report".into(),
          Some(json!({"deckId":"kipper"}))).is_err());
        assert!(calculate_chart("tarot".into(),"full app pending".into(),
          json!({"seed":"oracle36"})).is_err());
    }

    #[test]
    fn native_sibilla_cartomancy_52_full_report_rpc_chinese_parity(){
        let info=get_backend_info().unwrap();
        assert!(info["capabilities"].as_array().unwrap()
            .contains(&json!("tarot_cartomancy_sibilla_complete_native_report")));
        assert!(info["pendingRustTechniques"].as_array().unwrap().contains(&json!("tarot")));
        for (deck,spread,count) in [
            ("cartomancy","celtic",10usize),
            ("cartomancy","lenormand_box9",9usize),
            ("sibilla","three",3usize),
            ("sibilla","lenormand_box9",9usize)
        ]{
            let params=json!({"deckId":deck,"spreadType":spread,"seed":"西比拉-原生报告",
                "settings":{"question":"下一阶段怎样发展？","birth":{
                    "year":1995,"month":9,"day":23,"refYear":2026},
                    "showCutCard":true,"showBottomCard":true,
                    "reversals":true,"reversalGen":"fingers3",
                    "dignities":true,"verdictMode":"numeric"},
                "reportOptions":{"clarifier":true}});
            let a=universal_backend_rpc("tarot/oracle52-full-report".into(),Some(params.clone())).unwrap();
            let b=universal_backend_rpc("tarot/oracle52-full-report".into(),Some(params)).unwrap();
            assert_eq!(a,b);
            assert_eq!(a["ResultCode"],0);
            assert_eq!(a["fullReadingAvailable"],false);
            let out=&a["Result"];
            assert_eq!(out["completeOracle52ReportAvailable"],true);
            assert_eq!(out["completeReportAvailable"],false);
            assert_eq!(out["reading"]["deckId"],deck);
            assert_eq!(out["reading"]["draws"].as_array().unwrap().len(),count);
            assert_eq!(out["reading"]["pairs"],Value::Null);
            assert_eq!(out["reading"]["lenormand"],Value::Null);
            assert!(out["reading"]["bottomCard"].is_object());
            assert!(out["reading"]["cutCard"].is_object());
            let report=out["reportPreview"].as_str().unwrap();
            assert!(report.starts_with("[牌阵综览]\n"));
            assert!(report.contains("[逐牌详解]"));
            assert!(report.contains("[综合断语]"));
            assert!(report.contains("[定局]"));
            assert!(report.contains("澄清牌:"));
            assert!(report.contains("计时("));
            assert!(report.contains("[生命牌]"));
            assert!(!report.contains("[组合读法]"));
            assert!(!report.contains("[对读]"));
        }
        assert!(universal_backend_rpc("tarot/oracle52-full-report".into(),
            Some(json!({"seed":"x","deckId":"sibilla","spreadType":"celtic"}))).is_err());
        assert!(universal_backend_rpc("tarot/oracle52-full-report".into(),
            Some(json!({"deckId":"sibilla"}))).is_err());
        assert!(calculate_chart("tarot".into(),"仍需移动端接线".into(),
             json!({"seed":"x"})).is_err());
    }

    #[test]
    fn native_solar_terms_are_computed_not_static_or_year_renamed() {
        let one=calculate_chart("fenzhi".into(),"2026 terms".into(),
            json!({"year":2026,"zone":"+08:00"})).unwrap();
        let two=calculate_chart("fenzhi".into(),"2027 terms".into(),
            json!({"year":2027,"zone":"+08:00"})).unwrap();
        let (a,b)=(&one["result"]["fenzhi"],&two["result"]["fenzhi"]);
        assert_eq!(a["terms"].as_array().unwrap().len(),24);
        assert_ne!(a["terms"][2]["jd"],b["terms"][2]["jd"]);
        assert_eq!(a["terms"][5]["jieqi"],json!("春分"));
        assert_eq!(a["terms"][5]["solarLongitude"],json!(0.));
    }

    #[test]
    fn native_prashna_dasha_timing_endpoint_from_frozen_time() {
       let out=universal_backend_rpc("india/prashna/timing".into(),Some(json!({
         "moonLon":0.0,"questionTime":"2026-10-11 12:34:56",
         "yearDays":365.25,"depth":3,
         "rulingPlanets":["Ketu"],"matterHouses":[2,7,11],
         "housesByPlanet":{"Ketu":[2,7],"Venus":[11]},
         "topK":3
       }))).unwrap();
       let result=&out["Result"];
       assert_eq!(result["path"]["seedLord"],json!("Ketu"));
       assert_eq!(result["path"]["levels"].as_array().unwrap().len(),3);
       let windows=result["timingWindows"].as_array().unwrap();
       assert_eq!(windows.len(),3);
       assert_eq!(windows[0]["lord"],json!("Ketu"));
       assert!(windows[0]["score"].as_f64().unwrap()>4.0);
       let missing=universal_backend_rpc("india/prashna/timing".into(),Some(json!({}))).unwrap();
       assert_eq!(missing["Result"]["path"]["available"],false);
    }

    #[test]
    fn original_prashna_pure_rules_exposed_as_native_endpoints() {
        let segment=universal_backend_rpc("india/prashna/segment".into(),
            Some(json!({"number":127}))).unwrap();
        let rules=crate::india_prashna_rules::horary_segment(&json!(127));
        assert_eq!(segment["Result"]["segment"],rules);
        assert_eq!(segment["Result"]["targetLon"],
            crate::india_prashna_rules::horary_target_lon(&json!(127)));
        let judge=universal_backend_rpc("india/prashna/judge".into(),
            Some(json!({"matter":"marriage","primaryCslHouses":[2,7,11]}))).unwrap();
        assert_eq!(judge["Result"]["verdict"],json!("favorable"));
        let invalid=universal_backend_rpc("india/prashna/segment".into(),
            Some(json!({"number":250}))).unwrap();
        assert_eq!(invalid["Result"]["available"],json!(false));
    }


    #[test]
    fn test_ziwei_engine_parity() {
        let params = json!({
            "date": "1950-03-12",
            "time": "10:30:00",
            "gender": "male"
        });

        let res = calculate_chart("ziwei".to_string(), "紫微斗数测试".to_string(), params).unwrap();
        let chart = res.get("result").and_then(|r| r.get("chart")).expect("chart object");

        // 验证骨架信息 1:1 对齐星阙端
        assert_eq!(chart.get("yearGan").and_then(|v| v.as_str()), Some("庚"));
        assert_eq!(chart.get("yearZi").and_then(|v| v.as_str()), Some("寅"));
        assert_eq!(chart.get("yearPolar").and_then(|v| v.as_str()), Some("Positive"));
        assert_eq!(chart.get("timeZi").and_then(|v| v.as_str()), Some("巳"));
        assert_eq!(chart.get("lifeHouseIndex").and_then(|v| v.as_i64()), Some(9));
        assert_eq!(chart.get("bodyHouseIndex").and_then(|v| v.as_i64()), Some(7));
        assert_eq!(chart.get("wuxingJu").and_then(|v| v.as_i64()), Some(2));
        assert_eq!(chart.get("wuxingJuText").and_then(|v| v.as_str()), Some("水二局"));
        assert_eq!(chart.get("ziweiIndex").and_then(|v| v.as_i64()), Some(1));
        assert_eq!(chart.get("lifeMaster").and_then(|v| v.as_str()), Some("禄存"));
        assert_eq!(chart.get("bodyMaster").and_then(|v| v.as_str()), Some("天梁"));
        assert_eq!(chart.get("zidou").and_then(|v| v.as_str()), Some("巳"));
        assert_eq!(chart.get("doujun").and_then(|v| v.as_str()), Some("未"));

        // 验证农历换算
        let nongli = chart.get("nongli").expect("nongli object");
        assert_eq!(nongli.get("year").and_then(|v| v.as_str()), Some("庚寅"));
        assert_eq!(nongli.get("month").and_then(|v| v.as_str()), Some("正月"));
        assert_eq!(nongli.get("day").and_then(|v| v.as_str()), Some("廿四"));

        // 验证 12 宫与星曜落位
        let houses = chart.get("houses").and_then(|v| v.as_array()).expect("houses array");
        assert_eq!(houses.len(), 12);

        // houses[0] (子位)
        let h0 = &houses[0];
        assert_eq!(h0.get("name").and_then(|v| v.as_str()), Some("田宅宫"));
        assert_eq!(h0.get("ganzi").and_then(|v| v.as_str()), Some("戊子"));
        assert_eq!(h0.get("phase").and_then(|v| v.as_str()), Some("帝旺"));
        let h0_main = h0.get("starsMain").and_then(|v| v.as_array()).expect("h0 main stars");
        assert!(h0_main.iter().any(|s| s.get("name").and_then(|v| v.as_str()) == Some("天机")));

        // houses[1] (丑位)
        let h1 = &houses[1];
        assert_eq!(h1.get("name").and_then(|v| v.as_str()), Some("官禄宫"));
        assert_eq!(h1.get("ganzi").and_then(|v| v.as_str()), Some("己丑"));
        let h1_main = h1.get("starsMain").and_then(|v| v.as_array()).expect("h1 main stars");
        assert!(h1_main.iter().any(|s| s.get("name").and_then(|v| v.as_str()) == Some("紫微")));

        // houses[9] (酉位为命宫)
        let h9 = &houses[9];
        assert_eq!(h9.get("name").and_then(|v| v.as_str()), Some("命宫"));
        assert_eq!(h9.get("ganzi").and_then(|v| v.as_str()), Some("乙酉"));
        assert_eq!(h9.get("isLife").and_then(|v| v.as_bool()), Some(true));

        // houses[7] (未位为身宫)
        let h7 = &houses[7];
        assert_eq!(h7.get("isBody").and_then(|v| v.as_bool()), Some(true));
    }
#[test]
fn reviewer_kp_arbitrary_integer_signs_preserve_exact_modulo() {
    use crate::india_kp_muhurta::compute_india_kp_muhurta_pure as call;
    for (value,lord) in [("9_999_999_999_999_999_999","Mercury"),
        ("-9_999_999_999_999_999_999","Jupiter")] {
        assert_eq!(call("sign_lord", &[json!(value)], &json!({})).unwrap(), json!(lord));
    }
}

#[test]
fn source_dasha_year_setting_accepts_original_unicode_and_separators() {
    for raw in ["٣٦٠", "３６０", "3_60"] {
        let result=crate::india_dasha::compute_nakshatra_dashas(Some("1990-05-18 13:21:00"),
            Some(123.456), &json!({"dashaYearLength":raw,"dashaSystem":"yogini"}),
            "2026-10-11 12:34:56.123456").unwrap();
        assert_eq!(result["yogini"]["yearLengthDays"],json!(360.0));
    }
}

#[test]
fn workbench_contract_command_uses_the_shared_calculation_options() {
    let base = json!({"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
        "latitude":30.0,"longitude":120.0,"gender":"male"});
    for (kind,options) in [
        ("shaozi",json!({"ke":"三刻","useKey":true})),
        ("fendjing",json!({"stemOverride":true,"yearStem":"甲","hourStem":"乙"})),
        ("beiji",json!({"beijiSex":"female","beijiKeMode":"manual","beijiKe":1,"beijiLookupCode":"1111"})),
        ("nanji",json!({"nanjiMode":"manual","nanjiLunarYear":2000,"nanjiSolarMonth":4})),
        ("chunzi",json!({"chunziSex":"female","chunziKeMode":"manual","chunziKe":8})),
        ("taiyi",json!({"style":3,"tn":0,"includeDisplayMetadata":true,"gameTheory":true})),
        ("jinkou",json!({"difen":"auto","yuejiang":"auto","timeBasis":"trueSolar","after23NewDay":false})),
        ("qizhengkin",json!({"qizhengkinSex":"female","after23NewDay":false,
            "lateZiHourUseNextDay":true,"qizhengKinCurrentYear":2004,
            "qizhengKinElectionalStartDate":"2021-01-01","qizhengKinElectionalDays":7})),
        ("chart3d",json!({"center":"mars","includeMoon":true,"orbitSamples":24})),
    ] {
        let mut params=base.clone(); params["options"]=options;
        let response=calculate_contract_chart(kind.into(),"对照".into(),params.clone()).unwrap();
        let expected=xuanyu_contract::calculate_legacy(&xuanyu_contract::validate(&json!({
            "kind":kind,"name":"对照","params":params
        })).unwrap()).unwrap();
        assert_eq!(response["result"],expected,"{kind}");
    }
    assert!(calculate_contract_chart("astrology".into(),"invalid".into(),base).is_err());
}

#[test]
fn tieban_ai_mount_uses_the_shared_contract_command() {
    for method in ["kunji", "suanpan"] {
        let params = json!({"date":"1988-05-20","time":"23:30:00","zone":"+08:00",
            "latitude":31.2,"longitude":121.5,"gender":"female", "options":{
                "tiebanSex":"female", "method":method, "startAge":9, "dayunSteps":3,
                "after23NewDay":false, "lateZiHourUseNextDay":true
            }});
        let request = json!({"kind":"tieban", "name":"AI 对照", "params":params});
        let expected = xuanyu_contract::calculate_legacy(&xuanyu_contract::validate(&request).unwrap()).unwrap();
        let actual = calculate_contract_chart("tieban".into(), "AI 对照".into(), params).unwrap();
        assert_eq!(actual["result"], expected, "{method}");
    }
}
