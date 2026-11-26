//! 函数级 oracle 对照：原版 kintaiyi 各方法在 60 个 golden 输入下的输出
//! （tests/fn_oracle.json.gz，由 scripts/generate-kintaiyi-fn-oracle.py 生成）。
//! 已移植方法逐一比对；未移植项记 skipped。日历输入直接取 oracle 里
//! config.gangzhi/lunar_date_d/jieqi.jq 的输出——本测试只验证太乙公式层，
//! 日历正确性由 bff_goldens 全链验收。

use flate2::read::GzDecoder;
use kintaiyi::TaiyiCtx;
use serde_json::{json, Value};
use std::io::Read;

fn load_gz(path: &str) -> Value {
    let bytes = std::fs::read(path).expect(path);
    let mut s = String::new();
    GzDecoder::new(&bytes[..]).read_to_string(&mut s).unwrap();
    serde_json::from_str(&s).unwrap()
}

/// "np.int64(3)" / "np.float64(...)" 等 repr → 数字。
fn norm(v: &Value) -> Value {
    if let Some(t) = v.as_str() {
        if let Some(inner) = t.strip_prefix("np.int64(").and_then(|x| x.strip_suffix(')')) {
            if let Ok(n) = inner.parse::<i64>() {
                return json!(n);
            }
        }
        if let Some(inner) = t.strip_prefix("np.float64(").and_then(|x| x.strip_suffix(')')) {
            if let Ok(n) = inner.parse::<f64>() {
                return json!(n);
            }
        }
        return v.clone();
    }
    match v {
        Value::Array(a) => Value::Array(a.iter().map(norm).collect()),
        Value::Object(o) => Value::Object(o.iter().map(|(k, x)| (k.clone(), norm(x))).collect()),
        _ => v.clone(),
    }
}

fn ok(v: &Value) -> Option<Value> {
    v.get("ok").map(norm)
}

fn ctx_for(case_inputs: &Value, case_oracle: &Value) -> TaiyiCtx {
    let gz: Vec<String> = case_oracle["config"]["gangzhi"]["ok"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap().to_string())
        .collect();
    let lunar = &case_oracle["config"]["lunar_date_d"]["ok"];
    let p = &case_inputs["request"]["params"];
    let date: Vec<i64> = p["date"]
        .as_str()
        .unwrap()
        .split('-')
        .map(|x| x.parse().unwrap())
        .collect();
    let time: Vec<i64> = p["time"]
        .as_str()
        .unwrap()
        .split(':')
        .map(|x| x.parse().unwrap())
        .collect();
    TaiyiCtx {
        year: date[0],
        month: date[1],
        day: date[2],
        hour: time[0],
        minute: *time.get(1).unwrap_or(&0),
        gz: [
            gz[0].clone(),
            gz[1].clone(),
            gz[2].clone(),
            gz[3].clone(),
            gz[4].clone(),
        ],
        lunar_year: lunar["年"].as_i64().unwrap(),
        lunar_month: lunar["月"].as_i64().unwrap(),
        lunar_day: lunar["日"].as_i64().unwrap(),
        jieqi: case_oracle["jieqi"]["jq"]["ok"].as_str().unwrap().to_string(),
        today: local_today(),
        jq_distance: case_oracle["jieqi"]
            .get("distancejq")
            .and_then(|v| v["ok"].as_i64())
            .unwrap_or(0),
    }
}

type Fn = fn(&TaiyiCtx, i64, i64) -> Value;

/// (oracle 方法名, Rust 求值器) —— 已移植项登记于此。
fn registry() -> Vec<(&'static str, Fn)> {
    vec![
        ("accnum", |c, j, t| json!(c.accnum(j, t))),
        ("kook", |c, j, t| c.kook(j, t)),
        ("ty", |c, j, t| json!(c.ty(j, t))),
        ("ty_gong", |c, j, t| json!(c.ty_gong(j, t))),
        ("sf", |c, j, t| json!(c.sf(j, t))),
        ("skyeyes", |c, j, t| json!(c.skyeyes(j, t))),
        ("skyeyes_des", |c, j, t| json!(c.skyeyes_des(j, t))),
        ("se", |c, j, t| json!(c.se(j, t))),
        ("jigod", |c, j, _t| json!(c.jigod(j, 0))), // 原版签名 (ji_style) 但内部用 kook(ji,0)
        ("taishui", |c, j, _t| json!(c.taishui(j))),
        ("hegod", |c, j, _t| json!(c.hegod(j))),
        ("home_cal", |c, j, t| json!(c.home_cal(j, t))),
        ("away_cal", |c, j, t| json!(c.away_cal(j, t))),
        ("set_cal", |c, j, t| json!(c.set_cal(j, t))),
        ("home_general", |c, j, t| json!(c.home_general(j, t))),
        ("away_general", |c, j, t| json!(c.away_general(j, t))),
        ("set_general", |c, j, t| json!(c.set_general(j, t))),
        ("home_vgen", |c, j, t| json!(c.home_vgen(j, t))),
        ("away_vgen", |c, j, t| json!(c.away_vgen(j, t))),
        ("set_vgen", |c, j, t| json!(c.set_vgen(j, t))),
        ("kingbase", |c, j, t| json!(c.kingbase(j, t))),
        ("officerbase", |c, j, t| json!(c.officerbase(j, t))),
        ("pplbase", |c, j, t| json!(c.pplbase(j, t))),
        ("fgd", |c, j, t| json!(c.fgd(j, t))),
        ("skyyi", |c, j, t| json!(c.skyyi(j, t))),
        ("earthyi", |c, j, t| json!(c.earthyi(j, t))),
        ("zhifu", |c, j, t| json!(c.zhifu(j, t))),
        ("flyfu", |c, j, t| json!(c.flyfu(j, t))),
        ("getepoch", |c, j, t| c.getepoch(j, t)),
        ("getyuan", |c, j, t| json!(c.getyuan(j, t))),
        ("jiyuan", |c, j, t| json!(c.jiyuan(j, t))),
        ("sf_num", |c, j, t| json!(c.sf_num(j, t))),
        ("twenty_eightstar", |c, j, t| json!(c.twenty_eightstar(j, t))),
        ("shensha", |c, j, t| c.shensha(j, t)),
        ("tianzi_go", |c, j, t| json!(c.tianzi_go(j, t))),
        ("gudan", |c, j, t| json!(c.gudan(j, t))),
        ("wufu_gb", |c, j, t| json!(c.wufu_gb(j, t))),
        ("tui_danger", |c, j, t| json!(c.tui_danger(j, t))),
        ("ty_gong_dist", |c, j, t| json!(c.ty_gong_dist(j, t))),
        ("threedoors", |c, j, t| json!(c.threedoors(j, t))),
        ("fivegenerals", |c, j, t| json!(c.fivegenerals(j, t))),
        ("wc_n_sj", |c, j, t| json!(c.wc_n_sj(j, t))),
        ("geteightdoors", |c, j, t| c.geteightdoors(j, t)),
        ("pan", |c, j, t| c.pan(j, t)),
        ("geteightdoors_text", |c, j, t| json!(c.geteightdoors_text(j, t))),
        ("get_five_yuan_kook", |c, j, t| json!(c.five_yuan_kook(j, t))),
        ("flybird_wl", |c, j, t| json!(c.flybird_wl(j, t))),
        ("ming_kingbase", |c, j, t| json!(c.ming_kingbase(j, t))),
        ("ming_officerbase", |c, j, t| json!(c.ming_officerbase(j, t))),
        ("ming_pplbase", |c, j, t| json!(c.ming_pplbase(j, t))),
        ("ming_wufu", |c, j, t| json!(c.ming_wufu(j, t))),
        ("ming_tiany", |c, j, t| json!(c.ming_tiany(j, t))),
        ("ming_earthy", |c, j, t| json!(c.ming_earthy(j, t))),
        ("ming_zhifu", |c, j, t| json!(c.ming_zhifu(j, t))),
    ]
}

#[test]
fn ported_methods_match_oracle() {
    let oracle = load_gz("tests/fn_oracle.json.gz");
    let goldens = load_gz("../server-rs/tests/goldens/taiyi.json.gz");
    // This fixture contains function outputs for its own 60 source cases.
    // Contract goldens also contain later endpoint-only/error cases; bind by id
    // and require every recorded function case, rather than unwrapping missing data.
    let cases:Vec<_> = goldens["cases"].as_array().unwrap().iter()
        .filter(|case|oracle.get(case["id"].as_str().unwrap()).is_some()).collect();
    assert_eq!(cases.len(),oracle.as_object().unwrap().len(),"function oracle case has no source request");
    let reg = registry();
    let mut fails = 0usize;
    let mut checks = 0usize;
    for case in cases {
        let cid = case["id"].as_str().unwrap();
        let o = &oracle[cid];
        let ctx = ctx_for(case, o);
        // year_chin 为无参方法
        if let Some(exp) = o["methods"].get("year_chin").and_then(ok) {
            let got = json!(ctx.year_chin());
            if got != exp {
                fails += 1;
                eprintln!("{cid} year_chin: got {got} want {exp}");
            }
            checks += 1;
        }
        for (name, f) in &reg {
            let per = match o["methods"].get(name) {
                Some(m) => m,
                None => continue,
            };
            for (key, want) in per.as_object().unwrap() {
                let want = match ok(want) {
                    Some(w) => w,
                    None => continue, // 原版抛错的输入跳过
                };
                let mut it = key.split(',');
                let ji: i64 = it.next().unwrap().parse().unwrap();
                let tn: i64 = it.next().unwrap().parse().unwrap();
                let got = f(&ctx, ji, tn);
                checks += 1;
                if got != want {
                    fails += 1;
                    if fails < 40 {
                        eprintln!("{cid} {name}({key}): got {got} want {want}");
                    }
                }
            }
        }
        // sex 方法：taiyi_life / yangjiu_xingxian / bailiu_xingxian
        let sex = if case["request"]["params"].get("gender").and_then(Value::as_str) == Some("female") { "女" } else { "男" };
        let sex_checks: Vec<(&str, Value)> = vec![
            ("taiyi_life", ctx.taiyi_life(sex)),
            ("yangjiu_xingxian", ctx.yangjiu_xingxian(sex)),
            ("bailiu_xingxian", ctx.bailiu_xingxian(sex)),
        ];
        for (name, got) in sex_checks {
            if let Some(want) = o["methods"].get(name).and_then(ok) {
                checks += 1;
                if got != want {
                    fails += 1;
                    if fails < 40 {
                        eprintln!("{cid} {name}: got {got} want {want}");
                    }
                }
            }
        }
        // config.* 自由函数对照（输入取自 oracle 已记录的日历输出）
        let lunar_y = ctx.lunar_year;
        let dgz = ctx.gz[2].clone();
        let jq = ctx.jieqi.clone();
        let year_branch = ctx.gz[0].get(3..6).unwrap_or("").to_string();
        let cfg_checks: Vec<(&str, Value)> = vec![
            ("kingyear", json!(kintaiyi::kingyear(lunar_y))),
            ("yangjiu", json!(kintaiyi::yangjiu(lunar_y))),
            ("baliu", json!(kintaiyi::baliu(lunar_y))),
            ("wufu_year", json!(kintaiyi::wufu_year(lunar_y))),
            ("bigyo_year", json!(kintaiyi::bigyo_year(lunar_y))),
            ("smyo_year", json!(kintaiyi::smyo_year(lunar_y))),
            ("gpan", kintaiyi::gpan(&jq, &dgz)),
            ("lijin", json!(kintaiyi::lijin(&year_branch))),
            ("lion", json!(kintaiyi::lion(&year_branch))),
        ];
        for (name, got) in cfg_checks {
            if let Some(want) = o["config"].get(name).and_then(ok) {
                checks += 1;
                if got != want {
                    fails += 1;
                    if fails < 40 {
                        eprintln!("{cid} config.{name}: got {got} want {want}");
                    }
                }
            }
        }
    }
    eprintln!("fn_oracle: {checks} checks, {fails} fails");
    assert_eq!(fails, 0);
}

/// 本地（+08:00 主机）今日公历 —— 与 oracle 生成器的 datetime.today() 同口径。
fn local_today() -> (i64, i64, i64) {
    let days = ((std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs()
        + 8 * 3600)
        / 86400) as i64;
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}
