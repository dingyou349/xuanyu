//! `surround()`（Phase-3）对金标逐字段验收：
//! - `astrology`（全部 200 例，2026-10-23 扩库后为 25 例）：`result.surround`（planets/attacks/houses/besiegement）整段逐字段相等；
//! - `synastry`（全部 200 例，扩库后为 18 例）：`inner/outer.surround`（换盘后现算）逐字段相等。
//!
//! 判定口径与 `rust/server-rs/tests/bff_goldens.rs` 一致：对象键集合相同、数组长度与元素相同、
//! 数值 f64 相等（仅 `-0.0==0.0`）、字符串精确；**不加容差**（`attacks.*.signlon` 的 1e-13
//! 必须靠 Python 逐算子顺序消掉，这是本移植的关键验收点）。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::PerChart;
use serde_json::Value;

fn goldens(kind: &str) -> Value {
    current_source_goldens::load(kind)
}

/// 金标库扩容会改 200 例数（2026-10-23 由 779 → 1,168：astrology 19→25、synastry 12→18）。
/// 断言取「实际 status==200 的行数」而不是写死数字，避免下次扩库再红一次。
fn expected_cases(golden: &Value) -> usize {
    golden["cases"]
        .as_array()
        .map(|cases| {
            cases
                .iter()
                .filter(|case| case["status"].as_i64() == Some(200))
                .count()
        })
        .unwrap_or(0)
}

/// Java `ModuleArguments.direction`（`Math.round(|v|*60)` → `39n54`/`116e24`）。
fn direction(value: f64, lat: bool) -> String {
    let minutes = (value.abs() * 60.0).round() as i64;
    let suffix = if lat {
        if value < 0.0 {
            "s"
        } else {
            "n"
        }
    } else if value < 0.0 {
        "w"
    } else {
        "e"
    };
    format!("{}{}{:02}", minutes / 60, suffix, minutes % 60)
}

/// 金标 request.params → 旧核心 args（`ModuleArguments.map` 的 Java 入参形态）。
fn args_of(params: &Value) -> Value {
    let lat = params["latitude"].as_f64().unwrap_or(0.0);
    let lon = params["longitude"].as_f64().unwrap_or(0.0);
    serde_json::json!({
        "date": params["date"].clone(),
        "time": params["time"].clone(),
        "zone": params["zone"].clone(),
        "lat": direction(lat, true),
        "lon": direction(lon, false),
        "gender": params["gender"].as_str() == Some("male"),
        "hsys": params["hsys"].as_i64().unwrap_or(0),
        "zodiacal": params["zodiacal"].as_i64().unwrap_or(0),
        "ad": 1,
    })
}

fn same_number(a: &Value, b: &Value) -> bool {
    match (a.as_f64(), b.as_f64()) {
        (Some(x), Some(y)) => x == y || (x == 0.0 && y == 0.0),
        _ => false,
    }
}

fn compare(expected: &Value, actual: &Value, path: &str, out: &mut Vec<String>) {
    if out.len() >= 40 {
        return;
    }
    match (expected, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for (key, value) in e {
                match a.get(key) {
                    Some(found) => compare(value, found, &format!("{path}/{key}"), out),
                    None => out.push(format!("{path}/{key}: 缺失")),
                }
            }
            for key in a.keys().filter(|k| !e.contains_key(*k)) {
                out.push(format!("{path}/{key}: 多余"));
            }
        }
        (Value::Array(e), Value::Array(a)) => {
            if e.len() != a.len() {
                out.push(format!("{path}: 长度 {} != 金标 {}", a.len(), e.len()));
            }
            for (index, (left, right)) in e.iter().zip(a.iter()).enumerate() {
                compare(left, right, &format!("{path}/{index}"), out);
            }
        }
        (Value::Number(_), Value::Number(_)) => {
            if !same_number(expected, actual) {
                out.push(format!("{path}: {actual} != 金标 {expected}"));
            }
        }
        _ if expected == actual => {}
        _ => out.push(format!("{path}: {actual} != 金标 {expected}")),
    }
}

#[test]
fn astrology_surround_matches_golden_all_cases() {
    let golden = goldens("astrology");
    let expected_count = expected_cases(&golden);
    let mut failures = Vec::new();
    let mut passed = 0;
    for case in golden["cases"].as_array().expect("cases") {
        if case["status"].as_i64() != Some(200) {
            continue;
        }
        let id = case["id"].as_str().unwrap_or("?");
        let args = args_of(&case["request"]["params"]);
        let chart = match PerChart::new(&args) {
            Ok(chart) => chart,
            Err(error) => {
                failures.push(format!("{id}: PerChart::new 失败 {error}"));
                continue;
            }
        };
        let expected = &case["response"]["result"]["surround"];
        match chart.surround() {
            Ok(actual) => {
                let mut diffs = Vec::new();
                compare(expected, &actual, "", &mut diffs);
                if diffs.is_empty() {
                    passed += 1;
                } else {
                    failures.push(format!("{id}: {} 处差异", diffs.len()));
                    failures.extend(diffs.into_iter().map(|line| format!("    {line}")));
                }
            }
            Err(error) => failures.push(format!("{id}: surround() 失败 {error}")),
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
    assert_eq!(passed, expected_count, "astrology surround 用例数");
    println!("astrology surround: {passed}/{expected_count} 例逐字段一致");
}

/// synastry 的 inner/outer 是「换盘」形态：inner 取 outer 对象 lon、outer 取原始 inner 对象 lon，
/// 再 relocate 四轴；`surround` 必须按换盘后的 objects 现算
/// （与 `perchart.py getReceptions()` 同款「现算」语义）。
fn synastry_pair(params: &Value) -> (PerChart, PerChart, Value, Value) {
    let base = args_of(params);
    let second = &params["options"];
    let outer = serde_json::json!({
        "date": second["secondDate"].clone(),
        "time": second["secondTime"].clone(),
        "zone": second["secondZone"].clone(),
        "lat": direction(second["secondLatitude"].as_f64().unwrap_or(0.0), true),
        "lon": direction(second["secondLongitude"].as_f64().unwrap_or(0.0), false),
        "gender": second["secondGender"].as_str() == Some("male"),
        "hsys": base["hsys"].clone(),
        "zodiacal": base["zodiacal"].clone(),
        "ad": 1,
    });
    let side = |mut data: Value| {
        data["tradition"] = serde_json::json!(false);
        data["predictive"] = serde_json::json!(false);
        // Python PerChart 类默认 strongRecption=True；/modern/relative 的 Java 分支不透传 false。
        data["strongRecption"] = serde_json::json!(true);
        data
    };
    let inner_data = side(base.clone());
    let outer_data = side(outer);
    let mut inner = PerChart::new(&inner_data).expect("inner PerChart");
    let inner_original = PerChart::new(&inner_data).expect("innerChart1 PerChart");
    let mut outer_chart = PerChart::new(&outer_data).expect("outer PerChart");
    let lons = |chart: &PerChart| -> Vec<(String, f64)> {
        chart
            .objects()
            .iter()
            .filter_map(|object| {
                Some((
                    object["id"].as_str()?.to_string(),
                    object["lon"].as_f64()?,
                ))
            })
            .collect()
    };
    let outer_lons = lons(&outer_chart);
    for (id, _) in lons(&inner) {
        if let Some((_, lon)) = outer_lons.iter().find(|(key, _)| *key == id) {
            inner.relocate_object(&id, *lon);
        }
    }
    let original_lons = lons(&inner_original);
    for (id, _) in lons(&outer_chart) {
        if let Some((_, lon)) = original_lons.iter().find(|(key, _)| *key == id) {
            outer_chart.relocate_object(&id, *lon);
        }
    }
    inner.reinit().expect("inner reinit");
    outer_chart.reinit().expect("outer reinit");
    let org_inner = sorted_angles(inner.org_angles());
    let org_outer = sorted_angles(outer_chart.org_angles());
    let outer_angles = outer_chart.org_angles();
    let inner1_angles = inner_original.org_angles();
    for id in ["Asc", "Desc", "MC", "IC"] {
        if let Some(lon) = angle_of(&outer_angles, id) {
            inner.relocate_angle(id, lon);
        }
        if let Some(lon) = angle_of(&inner1_angles, id) {
            outer_chart.relocate_angle(id, lon);
        }
    }
    (inner, outer_chart, org_inner, org_outer)
}

fn sorted_angles(mut angles: Value) -> Value {
    if let Some(list) = angles.as_array_mut() {
        list.sort_by(|a, b| {
            a["lon"]
                .as_f64()
                .unwrap_or(f64::INFINITY)
                .total_cmp(&b["lon"].as_f64().unwrap_or(f64::INFINITY))
        });
    }
    angles
}

fn angle_of(angles: &Value, id: &str) -> Option<f64> {
    angles
        .as_array()?
        .iter()
        .find(|angle| angle["id"].as_str() == Some(id))
        .and_then(|angle| angle["lon"].as_f64())
}

#[test]
fn synastry_inner_outer_surround_matches_golden_all_cases() {
    let golden = goldens("synastry");
    let expected_count = expected_cases(&golden);
    let mut failures = Vec::new();
    let mut checked = 0;
    for case in golden["cases"].as_array().expect("cases") {
        if case["status"].as_i64() != Some(200) {
            continue;
        }
        let id = case["id"].as_str().unwrap_or("?");
        let params = &case["request"]["params"];
        let expected_inner = &case["response"]["result"]["inner"]["surround"];
        let expected_outer = &case["response"]["result"]["outer"]["surround"];
        let (inner, outer, _, _) = synastry_pair(params);
        let mut inner_surround = inner.surround().expect("inner surround");
        let mut outer_surround = outer.surround().expect("outer surround");
        // Python `helper.getChartObj` 的 surround 只有 planets/attacks/houses 三项；
        // `besiegement` 是 `/chart`（webchartsrv.py:330）专有段，关系盘不在其内。
        for value in [&mut inner_surround, &mut outer_surround] {
            if let Some(map) = value.as_object_mut() {
                map.remove("besiegement");
            }
        }
        for (label, expected, actual) in [
            ("inner", expected_inner, &inner_surround),
            ("outer", expected_outer, &outer_surround),
        ] {
            let mut diffs = Vec::new();
            compare(expected, actual, "", &mut diffs);
            if !diffs.is_empty() {
                failures.push(format!("{id}/{label}: {} 处差异", diffs.len()));
                failures.extend(diffs.into_iter().map(|line| format!("    {line}")));
            }
        }
        checked += 1;
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
    assert_eq!(checked, expected_count, "synastry 用例数");
    println!("synastry inner/outer surround: {checked}/{expected_count} 例逐字段一致");
}

/// `orgAngles`：Python `[obj.copy() for obj in chart.angles]`（reinit 后、轴 relocation 前）
/// 的 16 键角度序列化；本用例同时覆盖 `getAntiscia` 的逐算子顺序（1e-13）与 `isViaCombust`。
#[test]
fn synastry_org_angles_matches_golden_all_cases() {
    let golden = goldens("synastry");
    let expected_count = expected_cases(&golden);
    let mut failures = Vec::new();
    let mut checked = 0;
    for case in golden["cases"].as_array().expect("cases") {
        if case["status"].as_i64() != Some(200) {
            continue;
        }
        let id = case["id"].as_str().unwrap_or("?");
        let params = &case["request"]["params"];
        let (_, _, org_inner, org_outer) = synastry_pair(params);
        for (label, expected, actual) in [
            (
                "inner",
                &case["response"]["result"]["inner"]["orgAngles"],
                &org_inner,
            ),
            (
                "outer",
                &case["response"]["result"]["outer"]["orgAngles"],
                &org_outer,
            ),
        ] {
            let mut diffs = Vec::new();
            compare(expected, actual, "", &mut diffs);
            if !diffs.is_empty() {
                failures.push(format!("{id}/{label}/orgAngles: {} 处差异", diffs.len()));
                failures.extend(diffs.into_iter().map(|line| format!("    {line}")));
            }
        }
        checked += 1;
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
    assert_eq!(checked, expected_count, "synastry 用例数");
    println!("synastry inner/outer orgAngles: {checked}/{expected_count} 例逐字段一致");
}

/// `reinit()` 落宫回归（owner 修复 `house_by_lon` 下标→id 串宫 bug 的验收）：
/// synastry inner/outer 换盘 + reinit 后，`chart.houses[*].{lon,size,planets}` 必须与金标
/// 逐宫相等（b01 outer 的 Moon/Venus 306°/328° 必须落 House5，而不是 House11）。
#[test]
fn synastry_reinit_house_membership_matches_golden_all_cases() {
    let golden = goldens("synastry");
    let expected_count = expected_cases(&golden);
    let mut failures = Vec::new();
    let mut checked = 0;
    for case in golden["cases"].as_array().expect("cases") {
        if case["status"].as_i64() != Some(200) {
            continue;
        }
        let id = case["id"].as_str().unwrap_or("?");
        let params = &case["request"]["params"];
        let (inner, outer, _, _) = synastry_pair(params);
        for (label, chart, expected) in [
            (
                "inner",
                &inner,
                &case["response"]["result"]["inner"]["chart"]["houses"],
            ),
            (
                "outer",
                &outer,
                &case["response"]["result"]["outer"]["chart"]["houses"],
            ),
        ] {
            let ours = chart.chart()["chart"]["houses"]
                .as_array()
                .cloned()
                .unwrap_or_default();
            for expected_house in expected.as_array().cloned().unwrap_or_default() {
                let hid = expected_house["id"].as_str().unwrap_or("");
                let Some(house) = ours.iter().find(|house| house["id"].as_str() == Some(hid)) else {
                    failures.push(format!("{id}/{label}/{hid}: 缺宫"));
                    continue;
                };
                let expected_planets = expected_house["planets"].clone();
                if house["planets"] != expected_planets {
                    failures.push(format!(
                        "{id}/{label}/{hid}.planets: {} != 金标 {}",
                        house["planets"], expected_planets
                    ));
                }
                for key in ["lon", "size"] {
                    let (a, b) = (house[key].as_f64(), expected_house[key].as_f64());
                    let same = match (a, b) {
                        (Some(x), Some(y)) => x == y || (x == 0.0 && y == 0.0),
                        _ => false,
                    };
                    if !same {
                        failures.push(format!(
                            "{id}/{label}/{hid}.{key}: {} != 金标 {}",
                            house[key], expected_house[key]
                        ));
                    }
                }
            }
        }
        checked += 1;
    }
    assert!(failures.is_empty(), "{}", failures.join("
"));
    assert_eq!(checked, expected_count, "synastry 用例数");
    println!("synastry reinit houses: {checked}/{expected_count} 例逐宫一致");
}
