//! `chart_obj` 已实现键对 `astrology` 金标 19 例的逐字段验收（antiscias / orientOccident）。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::PerChart;
use serde_json::Value;

fn golden_cases() -> Vec<Value> {
    current_source_goldens::load("astrology")["cases"].as_array().expect("cases").clone()
}

fn args_of(case: &Value) -> Value {
    let p = &case["request"]["params"];
    serde_json::json!({
        "date": p["date"], "time": p["time"], "zone": p["zone"],
        "lat": p["latitude"], "lon": p["longitude"], "hsys": p["hsys"], "zodiacal": p["zodiacal"],
    })
}

// 3.13.2 changed the sunrise solver precision; other chart fields continue to
// use the original full-chart fixture. These times come from upstream PerChart.
fn sunrise_v3132(id: &str) -> Value {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/sunrise-v3132.json")).unwrap();
    fixture["cases"].get(id).unwrap_or_else(|| panic!("missing v3.13.2 sunrise case {id}")).clone()
}

fn assert_clock_close(actual: &str, expected: &str, id: &str, field: &str) {
    fn seconds(s: &str) -> i32 {
        let parts: Vec<i32> = s.split(':').map(|v| v.parse().expect("clock component")).collect();
        assert_eq!(parts.len(), 3, "invalid clock: {s}");
        parts[0] * 3600 + parts[1] * 60 + parts[2]
    }
    let delta = (seconds(actual) - seconds(expected)).abs();
    assert!(delta.min((86400 - delta).abs()) <= 2,
        "{id}: {field} native={actual} v3.13.2={expected}");
}

fn same(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            let (fx, fy) = (x.as_f64().unwrap_or(f64::NAN), y.as_f64().unwrap_or(f64::NAN));
            fx == fy || (fx == 0.0 && fy == 0.0)
        }
        (Value::Array(x), Value::Array(y)) => x.len() == y.len() && x.iter().zip(y.iter()).all(|(i, j)| same(i, j)),
        (Value::Object(x), Value::Object(y)) => {
            x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).map(|w| same(v, w)).unwrap_or(false))
        }
        _ => a == b,
    }
}

// The current independently recorded base charts resolve the historical ULP
// mismatch. Keep the original exact comparison active for all 25 inputs.
#[test]
fn antiscias_match_golden() {
    let mut n = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let mine = kinperchart::chart_obj::antiscias_of(&pc);
        let golden = &case["response"]["result"]["chart"]["antiscias"];
        assert!(same(&mine, golden), "{id}: antiscias\n  实际={}\n  金标={}", mine, golden);
        n += 1;
    }
    assert_eq!(n,25);
    println!("astrology: antiscias {n}/25 逐字段一致");
}

#[test]
fn orient_occident_match_golden() {
    let mut n = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let mine = kinperchart::chart_obj::orient_occident_of(&pc);
        let golden = &case["response"]["result"]["chart"]["orientOccident"];
        assert!(same(&mine, golden), "{id}: orientOccident\n  实际={}\n  金标={}", mine, golden);
        n += 1;
    }
    println!("astrology: orientOccident {n}/19 逐字段一致");
}

/// 67 恒星：逐条比 `id/name/lon/lat/ra/decl/sign/signlon/mag/azimuth` 与 67 条计数。
#[test]
fn fixed_stars_67_match_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let (_, fixed, _) = kinperchart::fixed_stars::build(&pc).expect("build");
        let golden = &case["response"]["result"]["chart"]["fixedStars"];
        assert_eq!(fixed.as_array().map(|a| a.len()), Some(67), "{id}: fixedStars 必须 67 条");
        assert!(same(&fixed, golden), "{id}: fixedStars 不一致\n  实际={}\n  金标={}", fixed, golden);
        checked += 1;
    }
    println!("astrology: fixedStars {checked}/19 逐字段一致");
}

/// `stars`：逐体星组。
#[test]
fn stars_match_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let (rows, _, _) = kinperchart::fixed_stars::build(&pc).expect("build");
        let golden = &case["response"]["result"]["chart"]["stars"];
        assert!(same(&rows, golden), "{id}: stars 不一致\n  实际={}\n  金标={}", rows, golden);
        checked += 1;
    }
    println!("astrology: stars {checked}/19 逐字段一致");
}

/// 28 宿锚星。
#[test]
fn fixed_star_su28_match_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let (_, _, su28) = kinperchart::fixed_stars::build(&pc).expect("build");
        let golden = &case["response"]["result"]["chart"]["fixedStarSu28"];
        assert_eq!(su28.as_array().map(|a| a.len()), Some(28), "{id}: fixedStarSu28 必须 28 条");
        assert!(same(&su28, golden), "{id}: fixedStarSu28 不一致\n  实际={}\n  金标={}", su28, golden);
        checked += 1;
    }
    println!("astrology: fixedStarSu28 {checked}/19 逐字段一致");
}

#[test]
fn beidou_beiji_match_golden() {
    let mut n = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let (beidou, beiji) = kinperchart::fixed_stars::beidou_beiji(&pc).expect("build");
        let g = &case["response"]["result"]["chart"];
        assert!(same(&beidou, &g["beidou"]), "{id}: beidou\n  实际={}\n  金标={}", beidou, g["beidou"]);
        assert!(same(&beiji, &g["beiji"]), "{id}: beiji\n  实际={}\n  金标={}", beiji, g["beiji"]);
        n += 1;
    }
    println!("astrology: beidou+beiji {n}/19 逐字段一致");
}

#[test]
fn southchart_fixed_stars_keep_original_horizontal_coordinates() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../horosa-western/test-data/direction-derived-polar-stars-v313.json"
    )).unwrap();
    let case = fixture["cases"].as_array().unwrap().iter()
        .find(|case| case["id"] == "harmonic-southchart").unwrap();
    let pc = PerChart::new(&case["request"]).unwrap();
    let (beidou, beiji) = kinperchart::fixed_stars::beidou_beiji(&pc).unwrap();
    let (_, fixed, _) = kinperchart::fixed_stars::build(&pc).unwrap();
    for (actual, field) in [(&beidou, "beidou"), (&beiji, "beiji"), (&fixed, "fixedStars")] {
        let actual = actual.as_array().unwrap();
        let expected = case["fields"][field].as_array().unwrap();
        assert_eq!(actual.len(), expected.len(), "{field} count");
        for (index, (a, e)) in actual.iter().zip(expected).enumerate() {
            for key in ["id", "type", "name", "sign", "mag"] {
                assert_eq!(a[key], e[key], "{field}[{index}].{key}");
            }
            for key in ["lon", "lat", "ra", "decl", "signlon", "azimuth", "altitudeTrue", "altitudeAppa"] {
                let av = a[key].as_f64().unwrap(); let ev = e[key].as_f64().unwrap();
                assert!((av-ev).abs()<0.0003, "{field}[{index}].{key}: {av} vs {ev}");
            }
        }
    }
}

#[test]
fn southchart_su28_stars_keep_original_horizontal_coordinates() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../horosa-western/test-data/direction-derived-su28-fields-v313.json"
    )).unwrap();
    let case = fixture["cases"].as_array().unwrap().iter()
        .find(|case| case["id"] == "0-southern").unwrap();
    let pc = PerChart::new(&case["request"]).unwrap();
    let (_, _, actual) = kinperchart::fixed_stars::build(&pc).unwrap();
    let actual = actual.as_array().unwrap();
    let expected = case["fields"]["fixedStarSu28"].as_array().unwrap();
    assert_eq!(actual.len(), expected.len());
    for (index, (a, e)) in actual.iter().zip(expected).enumerate() {
        for key in ["id", "type", "name", "sign", "mag", "wuxing", "animal"] {
            assert_eq!(a[key], e[key], "fixedStarSu28[{index}].{key}");
        }
        for key in ["lon", "lat", "ra", "decl", "signlon", "azimuth", "altitudeTrue", "altitudeAppa"] {
            let av = a[key].as_f64().unwrap(); let ev = e[key].as_f64().unwrap();
            assert!((av-ev).abs()<0.0003, "fixedStarSu28[{index}].{key}: {av} vs {ev}");
        }
    }
}

#[test]
fn dayer_star_matches_golden() {
    let mut n = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let chart = &case["response"]["result"]["chart"];
        let jdn = chart["date"]["date"]["jdn"].as_i64().expect("jdn");
        let mine = kinperchart::dayer::dayer_star_for(jdn);
        let golden = chart["dayerStar"].as_str().unwrap_or("");
        assert_eq!(mine, golden, "{id}: dayerStar 不一致（jdn={jdn}）");
        n += 1;
    }
    println!("astrology: dayerStar {n}/19 逐字段一致");
}

#[test]
fn signs_ra_doubing_matches_golden() {
    let mut n = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let mine = kinperchart::chart_obj::signs_ra_doubing(&pc).expect("doubing");
        let golden = &case["response"]["result"]["chart"]["signsRaDoubingSu28"];
        assert!(same(&mine, golden), "{id}: signsRaDoubingSu28 不一致 我={mine} 金标={golden}");
        n += 1;
    }
    println!("astrology: signsRaDoubingSu28 {n}/19 逐字段一致");
}

#[test]
fn su28_adjust_matches_golden() {
    let mut n = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let (_, _, su28) = kinperchart::fixed_stars::build(&pc).expect("build");
        let golden = &case["response"]["result"]["chart"]["su28Adjust"];
        assert!(same(&su28, golden), "{id}: su28Adjust 不一致（应与 fixedStarSu28 同值）");
        n += 1;
    }
    println!("astrology: su28Adjust {n}/19 逐字段一致");
}

/// `su28Virtual`：28 条逐字段（`id/type/lon/lat/ra/decl/sign/signlon/name/wuxing/animal`
/// + 5 个恒 0 字段）。
#[test]
fn su28_virtual_matches_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let mine = kinperchart::su28_virtual::su28_virtual(&pc).expect("su28Virtual");
        let golden = &case["response"]["result"]["chart"]["su28Virtual"];
        assert_eq!(mine.as_array().map(|a| a.len()), Some(28), "{id}: su28Virtual 必须 28 条");
        assert!(same(&mine, golden), "{id}: su28Virtual 不一致\n  实际={}\n  金标={}", mine, golden);
        checked += 1;
    }
    println!("astrology: su28Virtual {checked}/19 逐字段一致");
}

/// `timerStar`：行星时主星（rise_trans 口径，金标 19 例）。
#[test]
fn timer_star_matches_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let mine = kinperchart::rise_set::timer_star(&pc).expect("timerStar");
        let golden = case["response"]["result"]["chart"]["timerStar"]
            .as_str()
            .unwrap_or("");
        assert_eq!(mine, golden, "{id}: timerStar 不一致 我={mine} 金标={golden}");
        checked += 1;
    }
    println!("astrology: timerStar {checked}/19 逐字段一致");
}

/// The recorded chart-controller request explicitly includes `doubingSu28`.
/// Test that distinct source branch without changing the unmarked regression.
#[test]
fn timer_star_with_su28_marker_matches_current_source() {
    let cases = golden_cases();
    assert_eq!(cases.len(), 25);
    for case in cases.iter().filter(|case| case["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let mut args = args_of(case);
        args["doubingSu28"] = serde_json::json!(0);
        let pc = PerChart::new(&args).expect("marked PerChart");
        let actual = kinperchart::rise_set::timer_star(&pc).expect("marked timerStar");
        let expected = current_source_goldens::marked_timer_star(case);
        assert_eq!(actual, expected.as_str().expect("source timerStar"), "{id}");
    }
}

#[test]
fn bc_era_flag_timer_star_matches_installed_reference() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../horosa-western/test-data/direction-derived-time-v313.json"
    )).unwrap();
    let cases: Vec<_> = fixture["cases"].as_array().unwrap().iter()
        .filter(|case| case["id"].as_str().is_some_and(|id| id.starts_with("harmonic-bc-")))
        .collect();
    assert_eq!(cases.len(), 6);
    for case in cases {
        let pc = PerChart::new(&case["request"]).unwrap();
        let actual = kinperchart::rise_set::timer_star(&pc).unwrap();
        assert_eq!(actual, case["fields"]["timerStar"].as_str().unwrap(), "{}", case["id"]);
    }
}

/// `sunRiseTime`/`sunSetTime`：3.13.2 迭代精度与源结果比较。
#[test]
fn sun_rise_set_time_matches_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let expected = sunrise_v3132(id);
        let rise = kinperchart::rise_set::sun_rise_time(&pc).expect("sunRiseTime");
        let set = kinperchart::rise_set::sun_set_time(&pc).expect("sunSetTime");
        assert_clock_close(&rise, expected["sunRiseTime"].as_str().unwrap(), id, "sunRiseTime");
        assert_clock_close(&set, expected["sunSetTime"].as_str().unwrap(), id, "sunSetTime");
        checked += 1;
    }
    println!("astrology: sunRiseTime/sunSetTime {checked}/19 逐字段一致");
}

/// `chart_obj()` 26 键整体验收：键序 = `CHART_OBJ_KEYS`，逐字段与金标 `chart` 相等
/// （金标第 27 键 `nongli` 是 Java DTO 追加，归契约层）。
#[test]
fn chart_obj_26_keys_match_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let mine = pc.chart_obj().expect("chart_obj");
        let golden_all = &case["response"]["result"]["chart"];
        let keys: Vec<&str> = mine.as_object().expect("obj").keys().map(String::as_str).collect();
        assert_eq!(keys.len(), 26, "{id}: chart_obj 必须 26 键，实际 {keys:?}");
        assert_eq!(keys, kinperchart::CHART_OBJ_KEYS.to_vec(), "{id}: 键序不一致");
        let mut golden = golden_all.clone();
        {
            let g = golden.as_object_mut().expect("golden obj");
            g.remove("nongli");
            let sunrise = sunrise_v3132(id);
            for field in ["sunRiseTime", "sunSetTime"] {
                assert_clock_close(mine[field].as_str().unwrap(), sunrise[field].as_str().unwrap(), id, field);
                // Already compared with the versioned source above; keep the
                // strict full-chart comparison for every other field.
                g.insert(field.into(), mine[field].clone());
            }
            // Java DTO 追加：`BaZi.genLifeMasterDeg`（`ChartController.java:107`）把
            // `LifeMasterDeg74` 插进 `chart.objects`；它不属于 Python `getChartObj()` 的 26 键。
            let mut objects = g["objects"].as_array().cloned().unwrap_or_default();
            objects.retain(|o| o["id"].as_str() != Some("LifeMasterDeg74"));
            g["objects"] = Value::Array(objects);
        }
        assert_eq!(
            golden.as_object().map(|m| m.len()),
            Some(26),
            "{id}: 金标去 nongli 后应 26 键"
        );
        let mut diffs = Vec::new();
                collect_diffs(&mine, &golden, "", &mut diffs);
                assert!(
                    diffs.is_empty(),
                    "{id}: chart_obj 与金标不一致:\n    {}",
                    diffs.join("\n    ")
                );
        checked += 1;
    }
    println!("astrology: chart_obj 26 键 {checked}/19 逐字段一致");
}

fn collect_diffs(a: &Value, b: &Value, path: &str, out: &mut Vec<String>) {
    if out.len() >= 10 {
        return;
    }
    match (a, b) {
        (Value::Object(x), Value::Object(y)) => {
            for (k, v) in x {
                let next = format!("{path}/{k}");
                match y.get(k) {
                    Some(w) => collect_diffs(v, w, &next, out),
                    None => out.push(format!("{next}: 金标缺键")),
                }
                if out.len() >= 10 { return; }
            }
            for k in y.keys() {
                if !x.contains_key(k) {
                    out.push(format!("{path}/{k}: 实际缺键"));
                    if out.len() >= 10 { return; }
                }
            }
        }
        (Value::Array(x), Value::Array(y)) => {
            if x.len() != y.len() {
                out.push(format!("{path}: 长度 {} != {}", x.len(), y.len()));
                return;
            }
            for (i, (v, w)) in x.iter().zip(y.iter()).enumerate() {
                collect_diffs(v, w, &format!("{path}/{i}"), out);
                if out.len() >= 10 { return; }
            }
        }
        _ => {
            if !same(a, b) {
                out.push(format!("{path}: {a} != {b}"));
            }
        }
    }
}
