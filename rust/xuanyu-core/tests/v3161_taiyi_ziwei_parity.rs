//! Horosa v3.16.1 `xuanyu-core` 太乙与紫微同步单测：
//! 覆盖 `taiyi_tables`、`taiyi_duanfa`、`taiyi_engine`、`taiyi_geju`、`taiyi_school`、
//! 以及 `ziwei_engine` 的 `LateZi::QuanshuHai`（移植 `ziweiQuanshuHai.test.js`）。

use serde_json::{json, Value};
use std::collections::HashSet;

use xuanyu_core::taiyi_duanfa::{compute_victory, suan_from};
use xuanyu_core::taiyi_engine::{
    away_general_of, build_palace_marks, calc_taiyi_pan, count_suan_from_mu, derive_shiji,
};
use xuanyu_core::taiyi_geju::{compute_geju, generals_fa, situation_text, taiyi_situations};
use xuanyu_core::taiyi_school::{
    apply_taiyi_school, normalize_taiyi_school, patch_school_sections,
};
use xuanyu_core::taiyi_tables::{YANG_CAL, YIN_CAL};
use xuanyu_core::ziwei_engine::compute_ziwei;

// ── 1. taiyi_tables & taiyi_duanfa ──────────────────────────────────────────

#[test]
fn taiyi_tables_eight_cell_fixes_and_suan_from_edges() {
    assert_eq!(YANG_CAL[5][2], 32);
    assert_eq!(YANG_CAL[26][2], 24);
    assert_eq!(YANG_CAL[56][2], 1);
    assert_eq!(YANG_CAL[57][2], 37);
    assert_eq!(YIN_CAL[5][2], 30);
    assert_eq!(YIN_CAL[12][2], 13);
    assert_eq!(YIN_CAL[26][2], 16);
    assert_eq!(YIN_CAL[59][2], 23);

    // suan_from 边界：目落太乙本宫取该宫数；间神在太乙前一位记 1（关间辰记 0）
    assert_eq!(suan_from(Some(&json!("寅")), Some(&json!("坤")), true), Some(16));
    assert_eq!(suan_from(Some(&json!("丑")), Some(&json!("艮")), true), Some(1));
    assert_eq!(suan_from(Some(&json!("丑")), Some(&json!("艮")), false), Some(0));
    assert_eq!(suan_from(Some(&json!("乾")), Some(&json!("子")), true), Some(1));
    assert_eq!(suan_from(Some(&json!("坤")), Some(&json!("坤")), true), Some(7));
    assert_eq!(suan_from(Some(&json!("申")), Some(&json!("午")), true), Some(32));
    assert_eq!(suan_from(Some(&json!("")), Some(&json!("午")), true), None);
    assert_eq!(suan_from(Some(&json!("寅")), Some(&json!("中")), true), None);
}

// ── 2. taiyi_engine ─────────────────────────────────────────────────────────

#[test]
fn taiyi_engine_shiji_book_examples_and_palace_marks() {
    for (wc, jg, exp) in [
        ("丑", "丑", "艮"),
        ("坤", "卯", "午"),
        ("丑", "未", "坤"),
        ("巳", "未", "子"),
        ("辰", "卯", "寅"),
        ("申", "申", "艮"),
        ("未", "巳", "卯"),
        ("午", "子", "坤"),
    ] {
        assert_eq!(derive_shiji(wc, jg), exp);
    }
    assert_eq!(count_suan_from_mu("艮", "乾"), 31);
    assert_eq!(away_general_of(10), 5);
    assert_eq!(away_general_of(16), 6);

    // 《太乙局》四计实例
    let y_pan = calc_taiyi_pan(
        "1624-06-01",
        "12:00:00",
        &json!({
            "year": "甲子", "monthGanZi": "己巳", "dayGanZi": "己亥", "time": "庚午",
            "monthInt": 4, "dayInt": 15, "jieqi": "小满"
        }),
        0,
        0,
        &json!("男"),
    )
    .unwrap();
    assert_eq!(y_pan["accNum"], 10_155_541);
    assert_eq!(y_pan["kook"]["num"], 13);
    assert_eq!(y_pan["skyeyes"], "巽");
    assert_eq!(y_pan["jigod"], "寅");
    assert_eq!(y_pan["sf"], "辰");
    assert_eq!(y_pan["homeCal"], 18);
    assert_eq!(y_pan["awayCal"], 19);

    let m_pan = calc_taiyi_pan(
        "1624-03-04",
        "12:00:00",
        &json!({
            "year": "甲子", "monthGanZi": "丙寅", "dayGanZi": "庚午", "time": "壬午",
            "monthInt": 1, "dayInt": 15, "jieqi": "雨水"
        }),
        1,
        0,
        &json!("男"),
    )
    .unwrap();
    assert_eq!(m_pan["accNum"], 121_866_483);
    assert_eq!(m_pan["kook"]["num"], 3);
    assert_eq!(m_pan["skyeyes"], "戌");
    assert_eq!(m_pan["jigod"], "子");
    assert_eq!(m_pan["sf"], "亥");
    assert_eq!(m_pan["homeCal"], 1);
    assert_eq!(m_pan["awayCal"], 40);

    let d_pan = calc_taiyi_pan(
        "1623-12-29",
        "12:00:00",
        &json!({
            "year": "癸亥", "monthGanZi": "甲子", "dayGanZi": "甲子", "time": "庚午",
            "monthInt": 11, "dayInt": 8, "jieqi": "冬至"
        }),
        2,
        3,
        &json!("男"),
    )
    .unwrap();
    assert_eq!(d_pan["accNum"], 438_301);
    assert_eq!(d_pan["kook"]["num"], 37);
    assert_eq!(d_pan["skyeyes"], "申");
    assert_eq!(d_pan["jigod"], "寅");
    assert_eq!(d_pan["sf"], "坤");
    assert_eq!(d_pan["homeCal"], 1);
    assert_eq!(d_pan["awayCal"], 7);

    let h_pan = calc_taiyi_pan(
        "1623-12-29",
        "00:00:00",
        &json!({
            "year": "癸亥", "monthGanZi": "甲子", "dayGanZi": "甲子", "time": "甲子",
            "monthInt": 11, "dayInt": 8, "jieqi": "冬至"
        }),
        3,
        0,
        &json!("男"),
    )
    .unwrap();
    assert_eq!(h_pan["kook"]["num"], 1);
    assert_eq!(h_pan["skyeyes"], "申");
    assert_eq!(h_pan["jigod"], "寅");
    assert_eq!(h_pan["sf"], "坤");
    assert_eq!(h_pan["homeCal"], 7);
    assert_eq!(h_pan["awayCal"], 13);

    // build_palace_marks 含 定大 / 定参
    let marks = build_palace_marks(&y_pan);
    let p16 = marks["palace16"].as_array().unwrap();
    let has_mark = |label: &str| {
        p16.iter().any(|entry| {
            entry["items"]
                .as_array()
                .is_some_and(|arr| arr.iter().any(|x| x.as_str() == Some(label)))
        })
    };
    assert!(has_mark("定大"), "palace16 must contain 定大");
    assert!(has_mark("定参"), "palace16 must contain 定参");

    // 闰月不另计（按节气月）
    let m1 = calc_taiyi_pan(
        "2023-03-10",
        "12:00:00",
        &json!({ "year": "癸卯", "monthGanZi": "乙卯", "dayGanZi": "庚戌", "time": "壬午", "monthInt": 2, "dayInt": 19, "jieqi": "惊蛰" }),
        1,
        0,
        &json!("男"),
    )
    .unwrap();
    let m2 = calc_taiyi_pan(
        "2023-03-25",
        "12:00:00",
        &json!({ "year": "癸卯", "monthGanZi": "乙卯", "dayGanZi": "乙丑", "time": "壬午", "monthInt": 2, "leap": true, "dayInt": 4, "jieqi": "春分" }),
        1,
        0,
        &json!("男"),
    )
    .unwrap();
    let m3 = calc_taiyi_pan(
        "2023-04-10",
        "12:00:00",
        &json!({ "year": "癸卯", "monthGanZi": "丙辰", "dayGanZi": "辛巳", "time": "甲午", "monthInt": 2, "leap": true, "dayInt": 20, "jieqi": "清明" }),
        1,
        0,
        &json!("男"),
    )
    .unwrap();
    assert_eq!(m1["accNum"], m2["accNum"]);
    assert_eq!(m3["accNum"].as_i64().unwrap(), m1["accNum"].as_i64().unwrap() + 1);

    // 历元时计积数对拍（含 1900 年前儒略历）
    for (date, time, exp) in [
        ("2026-01-01", "12:30:00", 8_496_681_259i64),
        ("1900-12-20", "12:30:00", 8_496_133_243),
        ("1850-06-01", "00:00:00", 8_495_911_669),
        ("1500-03-01", "12:30:00", 8_494_376_671),
        ("0050-03-10", "12:30:00", 8_488_021_423),
    ] {
        let p = calc_taiyi_pan(
            date,
            time,
            &json!({ "year": "甲子", "month": "丙寅", "day": "甲子", "time": "甲子", "jieqi": "冬至" }),
            3,
            0,
            &json!("男"),
        )
        .unwrap();
        assert_eq!(p["accNum"], exp, "{date} {time}");
    }
}

// ── 3. taiyi_geju & compute_victory ─────────────────────────────────────────

#[test]
fn taiyi_geju_situations_generals_fa_and_victory() {
    let pan = json!({
        "taiyiPalace": "子",
        "taiyiNum": 8,
        "skyeyes": "午",
        "sf": "艮",
        "homeCal": 12,
        "awayCal": 8,
        "homeGeneral": 4,
        "homeGeneralPalace": "卯",
        "homeVGen": 2,
        "homeVGenPalace": "午",
        "awayGeneral": 6,
        "awayGeneralPalace": "酉",
        "awayVGen": 7,
        "awayVGenPalace": "坤",
    });
    let geju = compute_geju(&pan);
    let names: Vec<&str> = geju
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|g| g["name"].as_str())
        .collect();
    assert!(names.contains(&"始击外宫击"), "got {names:?}");
    assert!(names.contains(&"文昌对"), "got {names:?}");

    let fa = generals_fa(&pan, Some(&geju));
    assert_eq!(fa["zhu"], true);
    assert_eq!(fa["ke"], false);
    assert!(fa["text"].as_str().unwrap().contains("客将不发"));
    assert_eq!(situation_text(&geju), names.join("、"));

    let victory = compute_victory(&pan, &geju);
    assert_eq!(victory["fa"], fa);

    // 可选 200 例原版对拍夹具检查（传入 TAIYI_SITUATION_FIXTURE 时运行）
    if let Ok(path) = std::env::var("TAIYI_SITUATION_FIXTURE") {
        let raw = std::fs::read_to_string(&path).expect("read fixture");
        let data: Value = serde_json::from_str(&raw).expect("parse fixture");
        let cases = data["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 200);
        for (idx, c) in cases.iter().enumerate() {
            let got: Vec<Value> = taiyi_situations(c["taiyi"].as_str().unwrap(), &c["pos"])
                .into_iter()
                .map(|it| {
                    json!({
                        "kind": it["kind"],
                        "from": it["from"],
                        "to": it["to"],
                        "side": it["side"],
                    })
                })
                .collect();
            assert_eq!(Value::Array(got), c["items"], "fixture case #{idx}");
        }
    }
}

// ── 4. taiyi_school ─────────────────────────────────────────────────────────

#[test]
fn taiyi_school_five_axes_and_section_patching() {
    let norm = normalize_taiyi_school(&json!({
        "jishen": "顺",
        "sanji": "金镜",
        "shijiCoord": "间辰",
        "unknown": "foo"
    }));
    let obj = norm.as_object().unwrap();
    assert_eq!(obj.len(), 5, "must keep exactly 5 axes");
    assert!(obj.get("shijiCoord").is_none(), "shijiCoord must be removed");
    assert_eq!(norm["jishen"], "顺");
    assert_eq!(norm["sanji"], "金镜");
    assert_eq!(norm["wenchang"], "default");

    let mut base_pan = calc_taiyi_pan(
        "2026-06-01",
        "14:00:00",
        &json!({
            "year": "丙午", "monthGanZi": "癸巳", "dayGanZi": "丙午", "time": "乙未",
            "monthInt": 4, "dayInt": 16, "jieqi": "小满"
        }),
        3,
        0,
        &json!("男"),
    )
    .unwrap();
    base_pan["sections"] = json!([
        {
            "title": "太乙诸神",
            "rows": [
                { "label": "文昌", "value": base_pan["skyeyes"], "sourceKey": "文昌" },
                { "label": "始击", "value": base_pan["sf"], "sourceKey": "始擊" },
                { "label": "处境", "value": "旧处境", "sourceKey": "處境" },
                { "label": "计神", "value": base_pan["jigod"], "sourceKey": "計神" },
            ]
        },
        {
            "title": "主客断法",
            "rows": [
                { "label": "推五将发不发", "value": "旧五将", "sourceKey": "推五將發不發" },
            ]
        }
    ]);

    let applied = apply_taiyi_school(&base_pan, &json!({ "jishen": "顺" }));
    let new_pan = &applied["pan"];
    assert_ne!(new_pan["jigod"], base_pan["jigod"], "jishen override must move jigod");
    assert_eq!(
        new_pan["sf"],
        derive_shiji(new_pan["skyeyes"].as_str().unwrap(), new_pan["jigod"].as_str().unwrap())
    );

    let mut ov = HashSet::new();
    ov.insert("sf".to_string());
    let patched = patch_school_sections(&base_pan["sections"], new_pan, &ov);
    let chujing_row = &patched[0]["rows"][2];
    assert_eq!(chujing_row["schoolOverride"], true);
    assert_ne!(chujing_row["value"], "旧处境");
    let fa_row = &patched[1]["rows"][0];
    assert_eq!(fa_row["schoolOverride"], true);
    assert_ne!(fa_row["value"], "旧五将");
}

// ── 5. ziwei_engine LateZi::QuanshuHai ──────────────────────────────────────

fn ziwei_placement(res: &Value) -> Value {
    let c = &res["chart"];
    json!({
        "houses": res["houses"],
        "life": c["lifeHouseIndex"],
        "body": c["bodyHouseIndex"],
        "ziwei": c["ziweiIndex"],
        "ju": c["wuxingJu"],
    })
}

#[test]
fn ziwei_quanshu_hai_late_zi_matches_same_day_hai_and_keeps_pillars() {
    let hai = compute_ziwei(&json!({
        "date": "1990-05-18", "time": "23:30:00", "gender": "male",
        "lateZi": "quanshu_hai"
    }))
    .unwrap();
    let oracle_2230 = compute_ziwei(&json!({
        "date": "1990-05-18", "time": "22:30:00", "gender": "male",
        "lateZi": "zi_zheng"
    }))
    .unwrap();
    let dflt_2330 = compute_ziwei(&json!({
        "date": "1990-05-18", "time": "23:30:00", "gender": "male",
        "lateZi": "zi_zheng"
    }))
    .unwrap();

    // 23:30 安星 ≡ 同日 22:30 亥时，时支作亥，挂 quanshuHai=true，不进位日历日
    assert_eq!(hai["chart"]["timeZi"], "亥");
    assert_eq!(hai["chart"]["quanshuHai"], true);
    assert_eq!(hai["lateZiAdvancedDay"], false);
    assert_eq!(ziwei_placement(&hai), ziwei_placement(&oracle_2230));
    assert_ne!(ziwei_placement(&hai), ziwei_placement(&dflt_2330));

    // 四柱时柱仍作子时，与默认档一致
    assert_eq!(hai["chart"]["fourPillars"], dflt_2330["chart"]["fourPillars"]);
    assert!(hai["chart"]["fourPillars"]["time"].as_str().unwrap().ends_with('子'));

    // 非 23 点与默认档完全一致，不挂 quanshuHai
    for t in ["00:30:00", "01:30:00", "10:00:00", "22:30:00"] {
        let a = compute_ziwei(&json!({
            "date": "1990-05-18", "time": t, "gender": "male", "lateZi": "quanshu_hai"
        }))
        .unwrap();
        let b = compute_ziwei(&json!({
            "date": "1990-05-18", "time": t, "gender": "male", "lateZi": "zi_zheng"
        }))
        .unwrap();
        assert_eq!(ziwei_placement(&a), ziwei_placement(&b), "time={t}");
        assert!(a["chart"].get("quanshuHai").is_none(), "time={t} must not set quanshuHai");
    }

    // 真太阳时判 23 点：东经 100° 23:20 -> 真太阳时 22 点多（不触发）；东经 135° 22:20 -> 真太阳时 23 点多（触发作亥）
    let west_hai = compute_ziwei(&json!({
        "date": "1990-05-18", "time": "23:20:00", "gender": "male",
        "lon": 100.0, "zone": "+08:00", "timeAlg": 0, "lateZi": "quanshu_hai"
    }))
    .unwrap();
    let west_dflt = compute_ziwei(&json!({
        "date": "1990-05-18", "time": "23:20:00", "gender": "male",
        "lon": 100.0, "zone": "+08:00", "timeAlg": 0, "lateZi": "zi_zheng"
    }))
    .unwrap();
    assert_eq!(ziwei_placement(&west_hai), ziwei_placement(&west_dflt));
    assert!(west_hai["chart"].get("quanshuHai").is_none());

    let east_hai = compute_ziwei(&json!({
        "date": "1990-05-18", "time": "22:20:00", "gender": "male",
        "lon": 135.0, "zone": "+08:00", "timeAlg": 0, "lateZi": "quanshu_hai"
    }))
    .unwrap();
    assert_eq!(&east_hai["chart"]["nongli"]["birth"].as_str().unwrap()[11..13], "23");
    assert_eq!(east_hai["chart"]["timeZi"], "亥");
    assert_eq!(east_hai["chart"]["quanshuHai"], true);

    // 跨子夜往回退：东经 100° 1990-05-19 00:40 -> 真太阳时 1990-05-18 23 点多 -> 触发作亥 ≡ 前一日 22 点多
    let back = compute_ziwei(&json!({
        "date": "1990-05-19", "time": "00:40:00", "gender": "male",
        "lon": 100.0, "zone": "+08:00", "timeAlg": 0, "lateZi": "quanshu_hai"
    }))
    .unwrap();
    assert_eq!(&back["chart"]["nongli"]["birth"].as_str().unwrap()[..13], "1990-05-18 23");
    assert_eq!(back["chart"]["timeZi"], "亥");
    assert_eq!(back["chart"]["quanshuHai"], true);
    assert_eq!(ziwei_placement(&back), ziwei_placement(&west_dflt));

    // 除夕 23:30 + 正月初一换年：仍在旧年、腊月最后一日、亥时
    let chuxi_hai = compute_ziwei(&json!({
        "date": "1990-01-26", "time": "23:30:00", "gender": "male",
        "yearBoundary": "lunar_1_1", "lateZi": "quanshu_hai"
    }))
    .unwrap();
    let chuxi_oracle = compute_ziwei(&json!({
        "date": "1990-01-26", "time": "22:30:00", "gender": "male",
        "yearBoundary": "lunar_1_1", "lateZi": "zi_zheng"
    }))
    .unwrap();
    assert_eq!(chuxi_hai["chart"]["timeZi"], "亥");
    assert_eq!(chuxi_hai["chart"]["yearGan"], chuxi_oracle["chart"]["yearGan"]);
    assert_eq!(chuxi_hai["chart"]["yearZi"], chuxi_oracle["chart"]["yearZi"]);
    assert_eq!(ziwei_placement(&chuxi_hai), ziwei_placement(&chuxi_oracle));
}
