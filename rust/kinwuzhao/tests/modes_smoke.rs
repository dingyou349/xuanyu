//! 非金标分支的**冒烟**测试（不代表正确性，只保证不 panic、形状自洽）。
//!
//! 金标 32 例全为默认 `mode=ganzhi`（request 里没有 `mode` 键），故
//! `tang`/`dunhuang`/`qian`/`zhushu`（走 `random.Random`）、`five_zhao_paipan`、
//! `number>9 → %9`、`manualSplits` 等路径**无金标可证**。这里只做结构断言，
//! 结论必须如实写成「未回放」，不得计入 32/32。
use serde_json::{json, Map, Value};

fn base() -> Value {
    json!({
        "date": "1990-01-01",
        "time": "12:00:00",
        "zone": "+08:00",
        "gender": "male",
        "latitude": 39.9,
        "longitude": 116.4,
        "hsys": 0,
        "zodiacal": 0
    })
}

fn run(params: &Value, opts: Value) -> Value {
    let map: Map<String, Value> = opts.as_object().cloned().unwrap_or_default();
    kinwuzhao::srv::pan(params, Some(&map)).expect("pan 不应失败")
}

#[test]
fn all_eight_modes_smoke() {
    for mode in [
        "ganzhi", "day", "hour", "minute", "tang", "dunhuang", "qian", "zhushu",
    ] {
        let out = run(&base(), json!({ "number": 5, "mode": mode }));
        assert_eq!(out["mode"], mode, "mode 回显");
        let positions = out["positions"].as_array().expect("positions");
        assert_eq!(positions.len(), 6, "{mode}: 六位");
        for p in positions {
            assert!(p["key"].is_string());
            assert!(p["palace"].is_string());
            assert!(p["rows"].as_array().map(|a| a.len()) == Some(7));
        }
        // 每个位都必须有数字（1..=5）与五行
        for p in positions {
            let n = p["number"].as_i64().expect("number");
            assert!((1..=5).contains(&n), "{mode}: 數字 {n} 越界");
            assert!(!p["element"].as_str().unwrap_or("").is_empty());
        }
        // 顶层装配件齐全
        assert!(out["classic"].is_object(), "{mode}: classic");
        assert!(out["sections"].as_array().map(|a| a.len()) == Some(15));
        assert!(!out["snapshot"].as_str().unwrap_or("").is_empty());
        assert_eq!(out["source"], "kinwuzhao");
        assert_eq!(out["engine"], "kinwuzhao");
    }
}

#[test]
fn number_and_manual_edge_cases() {
    // number>9 → %9（webwuzhaosrv.py:355-357）
    let out = run(&base(), json!({ "number": 15 }));
    assert_eq!(out["number"], 6);
    // number 0..9 原样
    for n in 0..=9 {
        let out = run(&base(), json!({ "number": n }));
        assert_eq!(out["number"], n);
    }
    // manual 六数：只取前 6 项、缺则补 1、夹到 1..=35
    let out = run(&base(), json!({ "manual": true, "manualSplits": [1, 2, 3] }));
    assert_eq!(out["manual"], true);
    let splits = out["manualSplits"].as_array().expect("manualSplits");
    assert_eq!(splits.len(), 6);
    assert_eq!(splits[0], 1);
    assert_eq!(splits[5], 1, "缺失补 1");
}

#[test]
fn random_modes_are_deterministic_with_seed() {
    let opts = json!({ "mode": "dunhuang", "castSeed": 12345, "number": 0 });
    let a = run(&base(), opts.clone());
    let b = run(&base(), opts);
    assert_eq!(a, b, "同 seed 同盘");
    let detail = a["shifaDetail"].as_object().expect("shifaDetail");
    assert_eq!(detail["kind"], "dunhuang");
    let rows = detail["rows"].as_array().expect("rows");
    assert_eq!(rows.len(), 6);
    for r in rows {
        assert!(r["trace"].as_array().map(|t| t.len()) == Some(4));
    }
    // qian：掷钱明细
    let q = run(&base(), json!({ "mode": "qian", "castSeed": 7, "qianAuto": true }));
    let qd = q["shifaDetail"].as_object().expect("qian detail");
    assert_eq!(qd["kind"], "qian");
    assert_eq!(qd["rows"].as_array().map(|a| a.len()), Some(6));
    // tang：唐代正法揲筮（随机，无过程明细 → detail None，见 webwuzhaosrv.py:648）
    let t = run(&base(), json!({ "mode": "tang", "castSeed": 7 }));
    assert!(t["shifaDetail"].is_null(), "tang 应为 null detail");
}

#[test]
fn gender_from_params_is_ignored_fidelity() {
    // 保真复刻：旧核心 data 里没有 gender（金标 gender 恒 ""），params.gender 不得渗入。
    let out = run(&base(), json!({ "number": 0 }));
    assert_eq!(out["gender"], "");
    assert_eq!(out["mingZhi"], "");
    assert_eq!(out["xingshenMonth"], "lunar");
}

#[test]
fn product_pan_honors_day_boundary_and_late_zi_options() {
    // Synthetic input observed at the installed reference Python /wuzhao/pan:
    // 1990-01-01 23:30, +08:00. The four combinations change the visible
    // day/hour pillars; 1/0 follows the selected next-day pillar in Wuzhao.
    let mut params = base();
    params["time"] = json!("23:30:00");
    for (after23, late_zi, day, hour) in [
        (false, false, "丙寅", "戊子"),
        (false, true, "丙寅", "庚子"),
        (true, false, "丁卯", "庚子"),
        (true, true, "丁卯", "庚子"),
    ] {
        let options = json!({ "after23NewDay": after23, "lateZiHourUseNextDay": late_zi });
        let product = run(&params, options.clone());
        let direct = kinwuzhao::srv::reference_pan(&params, options.as_object().unwrap()).unwrap();
        assert_eq!(product["ganzhi"]["day"], day, "after23={after23}, lateZi={late_zi}");
        assert_eq!(product["ganzhi"]["hour"], hour, "after23={after23}, lateZi={late_zi}");
        assert_eq!(product["ganzhi"], direct["ganzhi"]);
    }
    let default = run(&params, json!({}));
    assert_eq!(default["ganzhi"]["day"], "丁卯");
    assert_eq!(default["ganzhi"]["hour"], "庚子");
}

#[test]
fn manual_splits_take_the_last_stick_then_fill_the_remaining_positions() {
    // Installed Python /wuzhao/pan for the same six splits in each mode.
    for mode in ["day", "hour", "minute", "tang"] {
        let out = run(&base(), json!({ "mode": mode, "manual": true,
            "manualSplits": [8, 16, 15, 19, 20, 21] }));
        let numbers: Vec<_> = out["positions"].as_array().unwrap().iter()
            .map(|position| position["number"].as_i64().unwrap()).collect();
        assert_eq!(numbers, [3, 1, 1, 1, 5, 5], "{mode}");
        assert_eq!(out["manualSplits"], json!([8, 16, 15, 19, 20, 21]));
    }
}
