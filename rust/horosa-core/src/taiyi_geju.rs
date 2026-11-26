//! 太乙格局 —— 原版 `web/src/platform/taiyi/taiyiGeju.js` 逐字移植。
//!
//! 金标：`taiyi-original-source-oracle.json` 中 `computeGeju`（4 组）。
//! 本文件由移植实现替换体，**签名即金标契约，不得改动**。
use serde_json::{json, Value};

// —— 16 神环落点序（= 文档 POS2INDEX；与 TaiYiCore GONG16_ORDER 一致）。偶数索引=八正宫，奇数索引=八间神。 ——
const RING16: [&str; 16] = [
    "子", "丑", "艮", "寅", "卯", "辰", "巽", "巳", "午", "未", "坤", "申", "酉", "戌", "乾", "亥",
];
// —— 太乙九宫方位对冲（乾1↔坤7、离2↔坎8、艮3↔兑6、震4↔巽9） ——
const OPPO_GONG: [(i64, i64); 8] = [(1, 7), (7, 1), (2, 8), (8, 2), (3, 6), (6, 3), (4, 9), (9, 4)];
// —— 正宫落点字符→太乙宫数（与 taiyiDuanfa NUM2ZHENGPOS 反向；离宫落点="午"非"离"） ——
const POS2NUM: [(&str, i64); 8] = [
    ("乾", 1), ("午", 2), ("艮", 3), ("卯", 4), ("酉", 6), ("坤", 7), ("子", 8), ("巽", 9),
];
// —— 和数集（上和/次和/下和；用于「关」判据「算长而和」） ——
const HE_NUMS: [i64; 13] = [1, 4, 8, 2, 3, 6, 9, 12, 16, 21, 27, 34, 38];

// —— JS 语义辅助（真值 / Number(x) / String(x)） ——
fn field<'a>(v: &'a Value, key: &str) -> Option<&'a Value> {
    match v {
        Value::Object(map) => map.get(key),
        _ => None,
    }
}

fn truthy(v: Option<&Value>) -> bool {
    match v {
        None | Some(Value::Null) => false,
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64().map(|f| f != 0.0 && !f.is_nan()).unwrap_or(false),
        Some(Value::String(s)) => !s.is_empty(),
        _ => true,
    }
}

fn truthy_num(n: f64) -> bool {
    !n.is_nan() && n != 0.0
}

fn js_num(v: Option<&Value>) -> f64 {
    match v {
        None => f64::NAN,
        Some(Value::Number(n)) => n.as_f64().unwrap_or(f64::NAN),
        Some(Value::String(s)) => {
            let t = s.trim();
            if t.is_empty() {
                0.0
            } else {
                t.parse::<f64>().unwrap_or(f64::NAN)
            }
        }
        Some(Value::Bool(b)) => {
            if *b {
                1.0
            } else {
                0.0
            }
        }
        Some(Value::Null) => 0.0,
        _ => f64::NAN,
    }
}

/// 模板字符串里 `${n}` 的数字渲染（JS Number#toString 的整数/小数常态）。
fn num_str(n: f64) -> String {
    if n.is_nan() {
        return "NaN".to_string();
    }
    if n.is_infinite() {
        return if n > 0.0 { "Infinity" } else { "-Infinity" }.to_string();
    }
    if n.fract() == 0.0 && n.abs() < 1e21 {
        return format!("{}", n as i64);
    }
    format!("{}", n)
}

// —— 内部纯函数 ——
fn ring_idx(pos: Option<&Value>) -> i32 {
    match pos {
        Some(Value::String(s)) if !s.is_empty() => RING16
            .iter()
            .position(|p| *p == s.as_str())
            .map(|i| i as i32)
            .unwrap_or(-1),
        _ => -1,
    }
}

fn is_jian_shen(idx: i32) -> bool {
    idx >= 0 && idx % 2 == 1
}

fn oppo_gong(n: f64) -> Option<f64> {
    if !n.is_finite() || n.fract() != 0.0 || n.abs() > 1e6 {
        return None;
    }
    let k = n as i64;
    OPPO_GONG
        .iter()
        .find(|(from, _)| *from == k)
        .map(|(_, to)| *to as f64)
}

fn pos2num(pos: Option<&Value>) -> Option<f64> {
    match pos {
        Some(Value::String(s)) => POS2NUM
            .iter()
            .find(|(k, _)| *k == s.as_str())
            .map(|(_, n)| *n as f64),
        _ => None,
    }
}

fn he_num_has(n: f64) -> bool {
    if !n.is_finite() || n.fract() != 0.0 || n.abs() > 1e6 {
        return false;
    }
    HE_NUMS.contains(&(n as i64))
}

fn int_eq(a: f64, b: f64) -> bool {
    // `a === b`（NaN 恒不相等）
    a == b
}

/// 原版 `computeGeju(pan)` → 格局数组 `[{name, text, ...}]`。
pub fn compute_geju(pan: &Value) -> Value {
    if pan.is_null() {
        return json!([]);
    }
    let taiyi_pos = field(pan, "taiyiPalace");
    if !truthy(taiyi_pos) {
        return json!([]);
    }
    // 太乙落点(正宫)
    let taiyi_idx = ring_idx(taiyi_pos);
    // 太乙宫数
    let taiyi_num = js_num(field(pan, "taiyiNum"));
    let wc_pos = field(pan, "skyeyes");
    let sj_pos = field(pan, "sf");
    let wc_idx = ring_idx(wc_pos);
    let sj_idx = ring_idx(sj_pos);
    let zhu_dj = js_num(field(pan, "homeGeneral"));
    let ke_dj = js_num(field(pan, "awayGeneral"));
    let mut out: Vec<Value> = Vec::new();

    // 掩:文昌/始击与太乙同落点
    if truthy(wc_pos) && wc_pos == taiyi_pos {
        out.push(json!({
            "name": "掩(文昌掩太乙)",
            "text": "阴盛阳衰,主将不得力、权移他手。",
            "kind": "yan",
            "from": "文昌",
            "to": "太乙",
        }));
    }
    if truthy(sj_pos) && sj_pos == taiyi_pos {
        out.push(json!({
            "name": "掩(始击掩太乙)",
            "text": "客方掩我,谋窃倾夺之象。",
            "kind": "yan",
            "from": "始击",
            "to": "太乙",
        }));
    }
    // 迫:文昌/始击在太乙前后一位(环上相邻)
    for (nm, idx, src) in [("文昌", wc_idx, "文昌"), ("始击", sj_idx, "始击")] {
        if idx < 0 || taiyi_idx < 0 {
            continue;
        }
        if (idx - taiyi_idx + 16) % 16 == 1 {
            out.push(json!({
                "name": format!("迫({}在太乙后一位)", nm),
                "text": "外迫,外来不利。",
                "kind": "po",
                "from": src,
                "to": "太乙",
            }));
        }
        if (taiyi_idx - idx + 16) % 16 == 1 {
            out.push(json!({
                "name": format!("迫({}在太乙前一位)", nm),
                "text": "内迫,事由内起。",
                "kind": "po",
                "from": src,
                "to": "太乙",
            }));
        }
    }
    // 囚:主大将与太乙同宫
    if truthy_num(zhu_dj) && truthy_num(taiyi_num) && int_eq(zhu_dj, taiyi_num) {
        out.push(json!({
            "name": "囚(主大将同太乙)",
            "text": "在绝阳之地君灾,在四/九/一/七宫辅相灾。",
            "kind": "qiu",
            "from": "主大将",
            "to": "太乙",
        }));
    }
    // 格:主大将与太乙对宫
    if truthy_num(zhu_dj) && truthy_num(taiyi_num) && oppo_gong(taiyi_num) == Some(zhu_dj) {
        out.push(json!({
            "name": "格(主大将对太乙)",
            "text": "君臣背离。",
            "kind": "ge",
            "from": "主大将",
            "to": "太乙",
        }));
    }
    // 对:太乙与始击隔宫相对
    if sj_idx >= 0 && taiyi_idx >= 0 && (sj_idx - taiyi_idx + 16) % 16 == 8 {
        out.push(json!({
            "name": "对(太乙始击相对)",
            "text": "太乙与始击隔宫相对,彼此牵制。",
            "kind": "dui",
            "from": "始击",
            "to": "太乙",
        }));
    }
    // —— 补九式(提/挟/关/击)。判据依骨架明文,精断以排盘复核(文档偏松处已注) ——
    // 挟:文昌与始击分居太乙两侧相邻间神位(奇数索引)相夹 → 挟持之象。
    if wc_idx >= 0 && sj_idx >= 0 && taiyi_idx >= 0 {
        let before = (taiyi_idx - 1 + 16) % 16;
        let after = (taiyi_idx + 1) % 16;
        if is_jian_shen(before)
            && is_jian_shen(after)
            && ((wc_idx == before && sj_idx == after) || (wc_idx == after && sj_idx == before))
        {
            out.push(json!({
                "name": "挟(二目夹太乙)",
                "text": "文昌始击分居两侧、夹持太乙,进退受制、多牵掣之象。",
                "kind": "xie",
                "from": "文昌",
                "to": "始击",
            }));
        }
    }
    // 提:二目(文昌/始击)与太乙同象限(16 神四分),且主客大将皆在正宫(非中五) → 提挈之象。
    if wc_idx >= 0 && sj_idx >= 0 && taiyi_idx >= 0 {
        let quad = |i: i32| i / 4;
        if quad(wc_idx) == quad(taiyi_idx)
            && quad(sj_idx) == quad(taiyi_idx)
            && truthy_num(zhu_dj)
            && truthy_num(ke_dj)
            && zhu_dj != 5.0
            && ke_dj != 5.0
        {
            out.push(json!({
                "name": "提(二目提太乙)",
                "text": "二目与太乙同临一方、大将得正,提挈有援、事有主持。",
                "kind": "ti",
                "from": "文昌",
                "to": "太乙",
            }));
        }
    }
    // 关:主客算皆「长」(≥11)且同属和数 → 断「算长而和者胜」，两强相持之关。
    let home_cal = js_num(field(pan, "homeCal"));
    let away_cal = js_num(field(pan, "awayCal"));
    if home_cal >= 11.0 && away_cal >= 11.0 && he_num_has(home_cal) && he_num_has(away_cal) {
        out.push(json!({
            "name": "关(算长而和)",
            "text": format!(
                "主算 {}、客算 {} 皆长而和,两强相持、胜负在时,得先者利。",
                num_str(home_cal),
                num_str(away_cal)
            ),
            "kind": "guan",
            "from": "主算",
            "to": "客算",
        }));
    }
    // 击:始击(在正宫)与主大将或客大将同宫或对宫 → 击犯之象(客方相犯)。
    if let Some(sj_num) = pos2num(sj_pos) {
        let candidates: [(&str, f64); 2] = [("主大将", zhu_dj), ("客大将", ke_dj)];
        for (nm, dj) in candidates {
            if !truthy_num(dj) {
                continue;
            }
            if dj == sj_num || oppo_gong(sj_num) == Some(dj) {
                out.push(json!({
                    "name": format!("击(始击犯{})", nm),
                    "text": format!(
                        "始击与{}{}相犯,主兵动、冲击、争夺之应。",
                        nm,
                        if dj == sj_num { "同宫" } else { "对宫" }
                    ),
                    "kind": "ji",
                    "from": "始击",
                    "to": nm,
                }));
            }
        }
    }
    Value::Array(out)
}
