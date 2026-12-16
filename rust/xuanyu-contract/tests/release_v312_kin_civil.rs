use serde_json::Value;

#[test]
fn official_v312_qimen_taiyi_historical_civil_charts() {
    let fixture: Value =
        serde_json::from_str(include_str!("data/release-v312-kin-civil.json")).unwrap();
    fn differences(path: &str, a: &Value, b: &Value, out: &mut Vec<String>) {
        match (a, b) {
            (Value::Object(x), Value::Object(y)) => {
                for key in x.keys().chain(y.keys()) {
                    if x.get(key) != y.get(key) {
                        differences(&format!("{path}/{key}"), &a[key], &b[key], out)
                    }
                }
            }
            (Value::Array(x), Value::Array(y)) => {
                for i in 0..x.len().max(y.len()) {
                    differences(
                        &format!("{path}/{i}"),
                        a.get(i).unwrap_or(&Value::Null),
                        b.get(i).unwrap_or(&Value::Null),
                        out,
                    )
                }
            }
            _ => {
                if a != b && out.len() < 16 {
                    out.push(format!("{path}: actual={a} expected={b}"))
                }
            }
        }
    }
    let mut failures = vec![];
    for case in fixture["cases"].as_array().unwrap() {
        let result = if case["entry"] == "native-qimen" {
            let mut params = case["request"]["params"].clone();
            params["lat"] = params["latitude"].clone();
            params["lon"] = params["longitude"].clone();
            if params["options"].get("after23NewDay").is_none() {
                params["after23NewDay"] = Value::from(1)
            }
            xuanyu_qimen::qimen_core_contract::calculate(&params)
                .map(|mut r| {
                    r["engine"] = Value::from("kinqimen");
                    r
                })
                .map_err(xuanyu_contract::calculate_engine_error)
        } else {
            let input = xuanyu_contract::validate(&case["request"])
                .unwrap_or_else(|e| panic!("{} validate: {e:?}", case["id"]));
            xuanyu_contract::calculate_legacy_at(&input, (2026, 10, 29))
        };
        match result {
            Ok(actual) => {
                let mut diff = vec![];
                differences("", &actual, &case["expected"], &mut diff);
                if !diff.is_empty() {
                    failures.push(format!("{}:\n{}", case["id"], diff.join("\n")))
                }
            }
            Err(e) => failures.push(format!("{}: {e:?}", case["id"])),
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n\n"));
}
