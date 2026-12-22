//! Horosa v3.16.1 太乙同步单测：
//! 移植上游 `test_taiyi_dingsuan_from_mu.py`、`test_taiyi_jishu_align.py`、
//! `test_taiyi_shiji_situations.py`、`test_taiyi_absolute_moment.py`、
//! `test_kin_ad1_and_taiyi_day_epoch.py`、`test_kintaiyi_accum_day_ordinal.py`。

use kintaiyi::{
    apply_moment_pillars, count_suan_from_mu, find_cal, game_theory, generals_fa, normalize,
    parse_zone_hours, shiji_from_jigod, situation_text, taiyi_situations, TaiyiCtx,
    ACCUM_BEFORE_EPOCH_REASON,
};
use serde_json::{json, Value};

fn make_ctx(
    year: i64,
    month: i64,
    day: i64,
    hour: i64,
    minute: i64,
    gz: [&str; 5],
    lunar: (i64, i64, i64),
    jieqi: &str,
) -> TaiyiCtx {
    TaiyiCtx {
        year,
        month,
        day,
        hour,
        minute,
        gz: [
            gz[0].into(),
            gz[1].into(),
            gz[2].into(),
            gz[3].into(),
            gz[4].into(),
        ],
        lunar_year: lunar.0,
        lunar_month: lunar.1,
        lunar_day: lunar.2,
        jieqi: jieqi.into(),
        jq_distance: 0,
        today: (2026, 1, 1),
        year_bound: "pillar".into(),
        day_const: "sync".into(),
    }
}

fn ni_from(start: &str) -> Vec<&'static str> {
    let dz = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
    let idx = dz.iter().position(|&d| d == start).unwrap();
    (0..12).map(|k| dz[(idx + 12 - k) % 12]).collect()
}

// ── 1. test_taiyi_dingsuan_from_mu ──────────────────────────────────────────

#[test]
fn dingsuan_taotaoge_and_counting_details() {
    assert_eq!(count_suan_from_mu("寅", "坤"), 16);
    assert_eq!(find_cal("陽", 17), [7, 27, 16]);
    let general = if 16 % 10 == 0 { 5 } else { 16 % 10 };
    assert_eq!(general, 6);
    assert_eq!((general * 3) % 10, 8);

    assert_eq!(count_suan_from_mu("丑", "艮"), 1);
    assert_eq!(count_suan_from_mu("乾", "子"), 1);
    assert_eq!(count_suan_from_mu("坤", "坤"), 7);
    assert_eq!(count_suan_from_mu("申", "午"), 1 + 6 + 1 + 8 + 3 + 4 + 9);
    assert_eq!(count_suan_from_mu("", "午"), 0);
    assert_eq!(count_suan_from_mu("寅", "中"), 0);
}

#[test]
fn find_cal_eight_corrected_entries() {
    let want = [
        ("陽", 6, 32),
        ("陽", 27, 24),
        ("陽", 57, 1),
        ("陽", 58, 37),
        ("陰", 6, 30),
        ("陰", 13, 13),
        ("陰", 27, 16),
        ("陰", 60, 23),
    ];
    for (yy, n, exp) in want {
        assert_eq!(find_cal(yy, n)[2], exp, "find_cal({yy}, {n})[2]");
    }
}

#[test]
fn set_cal_and_away_cal_follow_displayed_mu() {
    let ctx = make_ctx(
        2026,
        6,
        1,
        12,
        30,
        ["丙午", "癸巳", "丁卯", "丙午", "戊申"],
        (2026, 4, 16),
        "小滿",
    );
    for style in 0..=4 {
        for tn in 0..=1 {
            let palace = ctx.ty_gong(style, tn);
            assert_eq!(
                ctx.home_cal(style, tn),
                count_suan_from_mu(&ctx.skyeyes(style, tn), &palace)
            );
            assert_eq!(
                ctx.away_cal(style, tn),
                count_suan_from_mu(&ctx.sf(style, tn), &palace)
            );
            let mu = ctx.se(style, tn);
            assert_eq!(ctx.set_cal(style, tn), count_suan_from_mu(&mu, &palace));
            assert_eq!(
                ctx.away_general(style, tn),
                if ctx.away_cal(style, tn) % 10 == 0 {
                    5
                } else {
                    ctx.away_cal(style, tn) % 10
                }
            );
        }
    }
}

// ── 2. test_taiyi_jishu_align ───────────────────────────────────────────────

#[test]
fn book_examples_and_accnum() {
    let cases = [
        (
            "天启四年甲子 岁计",
            make_ctx(
                1624, 6, 1, 12, 0,
                ["甲子", "己巳", "己亥", "庚午", "甲申"],
                (1624, 4, 15),
                "小滿",
            ),
            0,
            vec![0, 1, 3],
            (13, "巽", "寅", "辰", 18, 19),
        ),
        (
            "天启四年正月丙寅 月计",
            make_ctx(
                1624, 3, 4, 12, 0,
                ["甲子", "丙寅", "庚午", "壬午", "甲申"],
                (1624, 1, 15),
                "雨水",
            ),
            1,
            vec![0, 1, 2, 3],
            (3, "戌", "子", "亥", 1, 40),
        ),
        (
            "天启三年十一月初八甲子日 日计",
            make_ctx(
                1623, 12, 29, 12, 0,
                ["癸亥", "甲子", "甲子", "庚午", "甲申"],
                (1623, 11, 8),
                "冬至",
            ),
            2,
            vec![0, 1, 2, 3],
            (37, "申", "寅", "坤", 1, 7),
        ),
        (
            "同日甲子时 时计",
            make_ctx(
                1623, 12, 29, 0, 0,
                ["癸亥", "甲子", "甲子", "甲子", "甲子"],
                (1623, 11, 8),
                "冬至",
            ),
            3,
            vec![0, 3],
            (1, "申", "寅", "坤", 7, 13),
        ),
    ];

    for (name, ctx, st, tns, exp) in cases {
        for tn in tns {
            let k = ctx.kook(st, tn);
            let got = (
                k["數"].as_i64().unwrap(),
                ctx.skyeyes(st, tn),
                ctx.jigod(st, 0),
                ctx.sf(st, tn),
                ctx.home_cal(st, tn),
                ctx.away_cal(st, tn),
            );
            assert_eq!(
                got,
                (exp.0, exp.1.into(), exp.2.into(), exp.3.into(), exp.4, exp.5),
                "{name} tn={tn}"
            );
        }
    }

    let y_ctx = make_ctx(
        1624, 6, 1, 12, 0,
        ["甲子", "己巳", "己亥", "庚午", "甲申"],
        (1624, 4, 15),
        "小滿",
    );
    let m_ctx = make_ctx(
        1624, 3, 4, 12, 0,
        ["甲子", "丙寅", "庚午", "壬午", "甲申"],
        (1624, 1, 15),
        "雨水",
    );
    let d_ctx = make_ctx(
        1623, 12, 29, 12, 0,
        ["癸亥", "甲子", "甲子", "庚午", "甲申"],
        (1623, 11, 8),
        "冬至",
    );
    assert_eq!(y_ctx.accnum(0, 0), 10_155_541);
    assert_eq!(m_ctx.accnum(1, 0), 121_866_483);
    assert_eq!(d_ctx.accnum(2, 3), 438_301);
}

#[test]
fn year_count_yangjiu_baliu_year_chin_switch_at_lichun_and_no_year_zero() {
    // 2026-02-03 (立春前 乙巳年，农历2025年十二月十六) vs 2026-02-10 (立春后 丙午年，农历仍在2025年十二月廿三)
    let before = make_ctx(
        2026, 2, 3, 12, 0,
        ["乙巳", "己丑", "戊申", "戊午", "甲申"],
        (2025, 12, 16),
        "大寒",
    );
    let after = make_ctx(
        2026, 2, 10, 12, 0,
        ["丙午", "庚寅", "乙卯", "壬午", "甲申"],
        (2025, 12, 23),
        "立春",
    );
    let mid_year = make_ctx(
        2026, 6, 1, 12, 0,
        ["丙午", "癸巳", "丙午", "甲午", "甲申"],
        (2026, 4, 16),
        "小滿",
    );

    assert_eq!(before.taiyi_year(), 2025);
    assert_eq!(after.taiyi_year(), 2026);
    assert_eq!(after.accnum(0, 0), before.accnum(0, 0) + 1);
    assert_eq!(after.taishui(0), "午");
    assert_eq!(
        after.jigod(0, 0),
        ni_from("寅")[((after.accnum(0, 0) - 1).rem_euclid(12)) as usize]
    );
    let after_life = after.taiyi_life("男");
    let mid_life = mid_year.taiyi_life("男");
    assert_eq!(after_life["陽九"], "午");
    assert_eq!(after_life["百六"], "未");
    assert_eq!(after_life["陽九"], mid_life["陽九"]);
    assert_eq!(after_life["百六"], mid_life["百六"]);
    assert_eq!(after.year_chin(), mid_year.year_chin());
    assert_ne!(before.year_chin(), after.year_chin());

    // 公元 1 年立春前属公元前 1 年(-1)，立春后属公元 1 年(1)，无公元 0 年
    let ad1_pre = make_ctx(
        1, 1, 10, 12, 0,
        ["庚申", "己丑", "甲子", "庚午", "甲申"],
        (1, 11, 25),
        "小寒",
    );
    let ad1_post = make_ctx(
        1, 3, 10, 12, 0,
        ["辛酉", "辛卯", "甲子", "庚午", "甲申"],
        (1, 1, 26),
        "驚蟄",
    );
    assert_eq!(ad1_pre.taiyi_year(), -1);
    assert_eq!(ad1_post.taiyi_year(), 1);
}

#[test]
fn month_count_ignores_leap_month_and_day_schools_agree_mod_360() {
    let a = make_ctx(
        2023, 3, 10, 12, 0,
        ["癸卯", "乙卯", "庚戌", "壬午", "甲申"],
        (2023, 2, 19),
        "驚蟄",
    );
    let b = make_ctx(
        2023, 3, 25, 12, 0,
        ["癸卯", "乙卯", "乙丑", "壬午", "甲申"],
        (2023, 2, 4), // 闰二月
        "春分",
    );
    let c = make_ctx(
        2023, 4, 10, 12, 0,
        ["癸卯", "丙辰", "辛巳", "甲午", "甲申"],
        (2023, 2, 20), // 闰二月，清明后辰月
        "清明",
    );
    assert_eq!(a.accnum(1, 0), b.accnum(1, 0));
    assert_eq!(c.accnum(1, 0), a.accnum(1, 0) + 1);

    // 日计四家同余 360
    let accs: Vec<i64> = (0..4).map(|tn| a.accnum(2, tn).rem_euclid(360)).collect();
    assert!(accs.iter().all(|&v| v == accs[0]), "mod 360: {accs:?}");
}

// ── 3. test_taiyi_shiji_situations ──────────────────────────────────────────

#[test]
fn book_shiji_and_kesuan_and_situations_and_generals_fa() {
    let book_shiji = [
        ("丑", "丑", "艮"),
        ("坤", "卯", "午"),
        ("丑", "未", "坤"),
        ("巳", "未", "子"),
        ("辰", "卯", "寅"),
        ("申", "申", "艮"),
        ("未", "巳", "卯"),
        ("午", "子", "坤"),
    ];
    for (wc, jg, exp) in book_shiji {
        assert_eq!(shiji_from_jigod(wc, jg), exp, "wc={wc}, jg={jg}");
    }
    assert_eq!(shiji_from_jigod("", "子"), "");
    assert_eq!(shiji_from_jigod("中", "子"), "");
    assert_eq!(count_suan_from_mu("艮", "乾"), 31);

    let labels = |ty: &str, pos: &[(&str, &str)]| -> Vec<String> {
        taiyi_situations(ty, pos)
            .into_iter()
            .map(|it| it.label)
            .collect()
    };

    assert_eq!(labels("卯", &[("始擊", "寅")]), vec!["始擊內辰擊"]);
    assert_eq!(labels("子", &[("始擊", "艮")]), vec!["始擊外宮擊"]);
    assert_eq!(
        labels("子", &[("文昌", "丑"), ("主大將", "艮")]),
        vec!["文昌外辰迫", "主大將外宮迫"]
    );
    assert_eq!(labels("卯", &[("文昌", "寅")]), vec!["文昌內辰迫"]);
    assert_eq!(labels("乾", &[("文昌", "巽")]), vec!["文昌對"]);
    assert_eq!(labels("子", &[("始擊", "子")]), vec!["始擊掩"]);
    assert_eq!(labels("艮", &[("始擊", "坤")]), vec!["始擊格"]);
    assert_eq!(
        labels("卯", &[("文昌", "卯"), ("主大將", "卯")]),
        vec!["文昌囚", "主大將囚"]
    );
    assert!(labels("卯", &[("文昌", "坤"), ("始擊", "午"), ("客大將", "坤")])
        .iter()
        .any(|s| s == "客大將關文昌"));
    assert!(labels(
        "巽",
        &[("文昌", "未"), ("主大將", "艮"), ("始擊", "卯"), ("客大將", "卯")]
    )
    .iter()
    .any(|s| s == "主大將與太乙提客大將"));
    assert!(labels(
        "酉",
        &[("文昌", "午"), ("始擊", "坤"), ("客大將", "坤"), ("客參將", "乾")]
    )
    .iter()
    .any(|s| s == "始擊、客大將與客參將提太乙"));
    let zp = labels(
        "乾",
        &[
            ("文昌", "酉"),
            ("主大將", "酉"),
            ("主參將", "子"),
            ("始擊", "戌"),
            ("客大將", "乾"),
            ("客參將", "艮"),
        ],
    );
    assert!(zp.iter().any(|s| s == "文昌、主大將與主參將提太乙"));
    assert!(zp.iter().any(|s| s == "客大將掩"));
    assert!(zp.iter().any(|s| s == "始擊內辰擊"));

    assert_eq!(generals_fa(&[], 3, 4), "五將發。");
    let items = taiyi_situations("子", &[("始擊", "艮")]);
    assert_eq!(situation_text(&items), "始擊外宮擊");
    assert_eq!(generals_fa(&items, 3, 4), "主將發；客將不發（始擊外宮擊）。");
    assert_eq!(generals_fa(&[], 5, 4), "主將主參不出中門，杜塞無門；客將發。");

    // 可選 200 例原版對拍夾具驗證（傳入 TAIYI_SITUATION_FIXTURE 時運行）
    if let Ok(path) = std::env::var("TAIYI_SITUATION_FIXTURE") {
        let raw = std::fs::read_to_string(&path).expect("read fixture");
        let data: Value = serde_json::from_str(&raw).expect("parse fixture");
        let cases = data["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 200);
        for (idx, c) in cases.iter().enumerate() {
            let pos_obj = c["pos"].as_object().unwrap();
            let pos_pairs: Vec<(&str, &str)> = pos_obj
                .iter()
                .filter_map(|(k, v)| v.as_str().map(|s| (k.as_str(), s)))
                .collect();
            let got: Vec<Value> = taiyi_situations(c["taiyi"].as_str().unwrap(), &pos_pairs)
                .into_iter()
                .map(|it| {
                    json!({
                        "kind": it.kind,
                        "from": it.from,
                        "to": it.to,
                        "side": it.side,
                    })
                })
                .collect();
            assert_eq!(Value::Array(got), c["items"], "fixture case #{idx}");
        }
    }
}

#[test]
fn pan_has_scalar_wenchang_and_chujing_row_and_game_theory_reads_new_wording() {
    let ctx = make_ctx(
        2026, 6, 1, 12, 0,
        ["丙午", "癸巳", "丙午", "甲午", "甲申"],
        (2026, 4, 16),
        "小滿",
    );
    let pan = ctx.try_pan(3, 0).expect("pan succeeds");
    assert!(pan["文昌"].is_string(), "文昌 must be scalar string: {}", pan["文昌"]);
    assert!(pan.get("處境").and_then(Value::as_str).is_some(), "處境 row must exist");

    // 確認「處境」緊跟「始擊」之後
    let keys: Vec<&String> = pan.as_object().unwrap().keys().collect();
    let idx_sf = keys.iter().position(|k| k.as_str() == "始擊").unwrap();
    let idx_cj = keys.iter().position(|k| k.as_str() == "處境").unwrap();
    assert_eq!(idx_cj, idx_sf + 1, "處境 must immediately follow 始擊");

    let mut data_map = serde_json::Map::new();
    data_map.insert("date".into(), json!("2026-06-01"));
    data_map.insert("time".into(), json!("12:00:00"));
    let norm = normalize::normalize_result(&pan, &data_map, 3, 0, "男");
    let sections = norm["sections"].as_array().unwrap();
    let gods = sections.iter().find(|s| s["title"] == "太乙诸神").unwrap();
    let god_rows = gods["rows"].as_array().unwrap();
    let norm_sf = god_rows.iter().position(|r| r["sourceKey"] == "始擊").unwrap();
    let norm_cj = god_rows.iter().position(|r| r["sourceKey"] == "處境").unwrap();
    assert_eq!(norm_cj, norm_sf + 1);
    assert_eq!(god_rows[norm_cj]["label"], "处境");

    // game_theory 新寫法識別：任一方不發 / 不出中門扣分，兩方俱發加分
    let analyze_with_fa = |fa: &str| -> f64 {
        let raw = json!({
            "推主客相闗法": "和",
            "主算": 10,
            "客算": 10,
            "定算": 25,
            "八門值事": "休",
            "局式": { "文": "陽遁一局", "數": 1, "年": "理天" },
            "太乙落宮": 1,
            "推三門具不具": "",
            "推五將發不發": fa,
            "八宮旺衰": { "1": "休" }
        });
        game_theory::analyze(&raw).unwrap()["博弈均衡值"].as_f64().unwrap()
    };
    let v_all_fa = analyze_with_fa("五將發。");
    let v_ke_bufa = analyze_with_fa("主將發；客將不發（始擊外宮擊）。");
    let v_zhu_bufa = analyze_with_fa("主將不發（文昌囚）；客將發。");
    let v_zhongmen = analyze_with_fa("主將主參不出中門，杜塞無門；客將發。");
    assert_eq!(v_ke_bufa, v_zhu_bufa);
    assert_eq!(v_ke_bufa, v_zhongmen);
    assert!(
        (v_all_fa - v_ke_bufa).abs() > 1e-6,
        "五將發 vs 不發/不出中門 must produce distinct game values: {v_all_fa} vs {v_ke_bufa}"
    );
}

// ── 4. test_taiyi_absolute_moment ───────────────────────────────────────────

#[test]
fn parse_zone_hours_and_moment_pillars_override() {
    assert_eq!(parse_zone_hours(&json!("+05:45")), 5.75);
    assert_eq!(parse_zone_hours(&json!("-03:30")), -3.5);
    assert_eq!(parse_zone_hours(&json!("+8")), 8.0);
    assert_eq!(parse_zone_hours(&json!("-05:00")), -5.0);
    assert_eq!(parse_zone_hours(&json!("bad")), 8.0);
    assert_eq!(parse_zone_hours(&json!(5.5)), 5.5);
    assert_eq!(parse_zone_hours(&json!(-9.5)), -9.5);
    assert_eq!(parse_zone_hours(&json!("-0530")), -5.5);
    assert_eq!(parse_zone_hours(&json!("UTC-5")), -5.0);
    assert_eq!(parse_zone_hours(&json!("Z")), 0.0);
    assert_eq!(parse_zone_hours(&json!("+99")), 8.0);

    let base_gz = [
        "乙巳".to_string(),
        "己丑".to_string(),
        "戊申".to_string(),
        "庚申".to_string(),
        "丙午".to_string(),
    ];
    // 空串 / 非法值逐柱回落到絕對時刻年/月柱
    let partial = ["".to_string(), "xx".to_string(), "".to_string(), "".to_string()];
    let res = apply_moment_pillars(&base_gz, Some(("丙午", "庚寅")), Some(&partial), "戊申", 2026, 16, 30);
    assert_eq!(&res[0..2], &["丙午", "庚寅"]);
    assert_eq!(&res[2..4], &["戊申", "庚申"]);

    // 日柱換成甲子時，分柱同步改算
    let day_override = ["".to_string(), "".to_string(), "甲子".to_string(), "".to_string()];
    let shifted = apply_moment_pillars(&base_gz, None, Some(&day_override), "戊申", 2026, 16, 30);
    assert_eq!(shifted[2], "甲子");
    assert_ne!(shifted[4], base_gz[4]);

    // 注入四柱直接驅動局數與計神
    let base_ctx = make_ctx(
        2026, 2, 3, 16, 30,
        ["乙巳", "己丑", "戊申", "庚申", "丙午"],
        (2025, 12, 16),
        "大寒",
    );
    assert_eq!(base_ctx.kook(0, 0)["數"], 54);
    let ny_ctx = base_ctx
        .clone()
        .with_moment_pillars(
            Some(("丙午", "庚寅")),
            Some(&["丙午".into(), "庚寅".into(), "甲子".into(), "壬申".into()]),
            "戊申",
        )
        .with_jieqi("立春".into(), 0);
    assert_eq!(ny_ctx.kook(0, 0)["數"], 55);
    assert_eq!(ny_ctx.jigod(0, 0), "申");
}

// ── 5. test_kin_ad1_and_taiyi_day_epoch ─────────────────────────────────────

#[test]
fn taiyi_ju_day_count_epoch_guard() {
    // 423-12-18 及更早：太乙局(tn=3)日計(style=2) 返回 AccumBeforeEpoch
    for (y, m, d) in [(423, 12, 18), (-722, 3, 30), (300, 3, 30), (300, 6, 1)] {
        let ctx = make_ctx(y, m, d, 12, 0, ["癸亥", "甲子", "癸亥", "戊午", "甲申"], (y, 11, 1), "大雪");
        let err = ctx.try_accnum(2, 3).expect_err("must reject before epoch");
        assert!(err.message.contains("423 年 12 月 19 日"));
        assert_eq!(ACCUM_BEFORE_EPOCH_REASON, "accum_before_epoch");
        assert!(ctx.try_pan(2, 3).is_err());

        // 其餘三家(tn=0,1,2)與其餘計式(style=0,1,3)照常
        for tn in 0..=2 {
            assert!(ctx.try_accnum(2, tn).is_ok(), "({y},{m},{d}) tn={tn}");
        }
        for style in [0, 1, 3] {
            assert!(ctx.try_accnum(style, 3).is_ok(), "({y},{m},{d}) style={style}");
        }
    }

    // 423-12-19（儒略曆）：第 1 日可起盤
    let epoch = make_ctx(
        423, 12, 19, 12, 0,
        ["癸亥", "甲子", "甲子", "庚午", "甲申"],
        (423, 11, 1),
        "冬至",
    );
    assert_eq!(epoch.try_accnum(2, 3).unwrap(), 1);
    assert!(epoch.try_pan(2, 3).is_ok());
}

// ── 6. test_kintaiyi_accum_day_ordinal ──────────────────────────────────────

#[test]
fn accum_day_ordinal_matches_local_engine_and_adjacent_steps() {
    let local_engine_acc: [((i64, i64, i64, i64, i64), i64); 9] = [
        ((2026, 1, 1, 12, 30), 8_496_681_259),
        ((1950, 6, 1, 12, 30), 8_496_349_963),
        ((1900, 12, 20, 12, 30), 8_496_133_243),
        ((1900, 12, 22, 12, 30), 8_496_133_267),
        ((1850, 6, 1, 0, 0), 8_495_911_669),
        ((1850, 6, 1, 12, 30), 8_495_911_675),
        ((1600, 3, 1, 9, 30), 8_494_814_850),
        ((1500, 3, 1, 12, 30), 8_494_376_671),
        ((50, 3, 10, 12, 30), 8_488_021_423),
    ];
    for ((y, m, d, h, mi), exp) in local_engine_acc {
        let ctx = make_ctx(y, m, d, h, mi, ["甲子", "丙寅", "甲子", "甲子", "甲子"], (y, m, d), "冬至");
        assert_eq!(ctx.accnum(3, 0), exp, "({y},{m},{d},{h},{mi})");
    }

    // 同一天內(0-22點)積日恆定
    let times = [(0, 0), (0, 59), (1, 0), (12, 30)];
    for (y, m, d) in [(2026, 1, 1), (1900, 12, 20), (1900, 6, 18), (1850, 6, 1), (50, 3, 10)] {
        let day_accs: Vec<i64> = times
            .iter()
            .map(|&(h, mi)| {
                let ctx = make_ctx(y, m, d, h, mi, ["甲子", "丙寅", "甲子", "甲子", "甲子"], (y, m, d), "冬至");
                let acc = ctx.accnum(3, 0);
                (acc - (h + 1) / 2 - 1) / 12 + 1
            })
            .collect();
        assert!(day_accs.windows(2).all(|w| w[0] == w[1]), "({y},{m},{d}): {day_accs:?}");
    }

    // 相鄰兩日步長（含 1582-10-04->15 格里改曆、1500-02-28->03-01 儒略閏日隔 2 天）
    let pairs = [
        ((1900, 12, 20), (1900, 12, 21), 1),
        ((1900, 6, 18), (1900, 6, 19), 1),
        ((1850, 5, 31), (1850, 6, 1), 1),
        ((1582, 10, 4), (1582, 10, 15), 1),
        ((1500, 2, 28), (1500, 3, 1), 2),
        ((2026, 1, 1), (2026, 1, 2), 1),
    ];
    for ((y1, m1, d1), (y2, m2, d2), step) in pairs {
        let c1 = make_ctx(y1, m1, d1, 12, 30, ["甲子", "丙寅", "甲子", "甲子", "甲子"], (y1, m1, d1), "冬至");
        let c2 = make_ctx(y2, m2, d2, 12, 30, ["甲子", "丙寅", "甲子", "甲子", "甲子"], (y2, m2, d2), "冬至");
        let ad1 = (c1.accnum(3, 0) - 7) / 12 + 1;
        let ad2 = (c2.accnum(3, 0) - 7) / 12 + 1;
        assert_eq!(ad2 - ad1, step, "({y1},{m1},{d1})->({y2},{m2},{d2})");
    }

    // 日計晚子時隨日柱換日：23:30 若日柱已進位（乙丑）則積日 +1，未進位（甲子）則不變
    let noon = make_ctx(2026, 1, 1, 12, 30, ["乙巳", "戊子", "甲子", "庚午", "甲申"], (2025, 11, 13), "冬至");
    let late_next = make_ctx(2026, 1, 1, 23, 30, ["乙巳", "戊子", "乙丑", "丙子", "甲申"], (2025, 11, 13), "冬至");
    let late_same = make_ctx(2026, 1, 1, 23, 30, ["乙巳", "戊子", "甲子", "甲子", "甲申"], (2025, 11, 13), "冬至");
    assert_eq!(late_next.accnum(2, 0), noon.accnum(2, 0) + 1);
    assert_eq!(late_same.accnum(2, 0), noon.accnum(2, 0));
}
