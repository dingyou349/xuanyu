//! 太乙纳音 —— 原版 `web/src/platform/taiyi/taiyiNayin.js` 逐字移植实现。
//!
//! 金标：`taiyi-original-source-oracle.json` 中 `computeTaiyiNayin`（4 组）。
//! 本文件**自包含**：不出现 `crate::` 引用，也不引用其它 `taiyi_*` 模块。
//!
//! 原版文案：太乙·六十甲子纳音(表C)。纯派生:据 pan.ganzhi 按盘式取主柱 → 六十甲子序 → 纳音五行。
//! 纳音表为公有领域术数通则(《三命通会》等古籍通载)。
#![allow(dead_code)]

use serde_json::{Map, Value};

/// 十天干（顺序即六十甲子中的天干序）。
const GAN: &str = "甲乙丙丁戊己庚辛壬癸";
/// 十二地支（顺序即六十甲子中的地支序）。
const ZHI: &str = "子丑寅卯辰巳午未申酉戌亥";

/// 六十甲子纳音(每 2 支一组共 30 组,序 = 甲子起 60 位)。逐字照抄原版 `NAYIN60`。
pub const NAYIN60: [&str; 60] = [
    "海中金", "海中金", "炉中火", "炉中火", "大林木", "大林木", "路旁土", "路旁土", "剑锋金", "剑锋金",
    "山头火", "山头火", "涧下水", "涧下水", "城头土", "城头土", "白蜡金", "白蜡金", "杨柳木", "杨柳木",
    "泉中水", "泉中水", "屋上土", "屋上土", "霹雳火", "霹雳火", "松柏木", "松柏木", "长流水", "长流水",
    "沙中金", "沙中金", "山下火", "山下火", "平地木", "平地木", "壁上土", "壁上土", "金箔金", "金箔金",
    "覆灯火", "覆灯火", "天河水", "天河水", "大驿土", "大驿土", "钗钏金", "钗钏金", "桑柘木", "桑柘木",
    "大溪水", "大溪水", "沙中土", "沙中土", "天上火", "天上火", "石榴木", "石榴木", "大海水", "大海水",
];

/// 干支字符串 → 六十甲子序号(0–59);非法返 -1。gan 与 zhi 步进同频,合法干支必有唯一序。
///
/// 原版 `jiaziIndexOf(ganzhi)`：先 `String(ganzhi || '')`，长度 < 2 或首二字非干支 → -1；
/// 干支阴阳不配(如甲丑) → -1。
pub fn jiazi_index_of(ganzhi: &str) -> i32 {
    let mut chars = ganzhi.chars();
    let gan_ch = match chars.next() {
        Some(c) => c,
        None => return -1,
    };
    let zhi_ch = match chars.next() {
        Some(c) => c,
        None => return -1,
    };
    let g = match GAN.chars().position(|c| c == gan_ch) {
        Some(i) => i as i32,
        None => return -1,
    };
    let z = match ZHI.chars().position(|c| c == zhi_ch) {
        Some(i) => i as i32,
        None => return -1,
    };
    for i in 0..60i32 {
        if i % 10 == g && i % 12 == z {
            return i;
        }
    }
    -1 // 干支阴阳不配(如甲丑)
}

/// 干支 → 纳音五行名(如「甲子」→「海中金」);非法返 `""`。
pub fn nayin_of(ganzhi: &str) -> &'static str {
    let i = jiazi_index_of(ganzhi);
    if i >= 0 {
        NAYIN60[i as usize]
    } else {
        ""
    }
}

/// 纳音末字 → 五行(金木水火土),供着色/断法。非法返 `""`。
pub fn nayin_element(nayin: &str) -> &'static str {
    match nayin.chars().last() {
        Some('金') => "金",
        Some('木') => "木",
        Some('水') => "水",
        Some('火') => "火",
        Some('土') => "土",
        _ => "",
    }
}

/// 盘式 → 取纳音的主柱(0年計→年 / 1月計→月 / 2日計→日 / 3時計→时 / 4分計→分(缺回时) / 5命法→本命年柱)。
///
/// 原版先 `Number(style)`：`NaN` 落到默认 `'time'`。
fn pillar_key_by_style(style: f64) -> &'static str {
    if style == 0.0 || style == 5.0 {
        return "year";
    }
    if style == 1.0 {
        return "month";
    }
    if style == 2.0 {
        return "day";
    }
    if style == 4.0 {
        return "minute";
    }
    "time" // 3 時計(默认)
}

/// `KEY_CN[pillarKey] || '年'`。
fn key_cn(pillar_key: &str) -> &'static str {
    match pillar_key {
        "year" => "年",
        "month" => "月",
        "day" => "日",
        "time" => "时",
        "minute" => "分",
        _ => "年",
    }
}

/// 原版 `computeTaiyiNayin(pan)` → `{ pillar, ganzhi, nayin, element }`。缺主柱回退年柱，
/// 纳音非法（含无年柱）时返回 `null`。
pub fn compute_taiyi_nayin(pan: &Value) -> Value {
    // if(!pan || !pan.ganzhi){ return null; }
    if is_falsy(pan) {
        return Value::Null;
    }
    let gz = match pan.get("ganzhi") {
        Some(v) if !is_falsy(v) => v,
        _ => return Value::Null,
    };

    // const style = pan.options && pan.options.style !== undefined ? pan.options.style
    //     : (pan.style !== undefined ? pan.style : 3);
    let style_value: Option<&Value> = match pan.get("options") {
        Some(options) if !is_falsy(options) => match options.get("style") {
            Some(style) => Some(style),
            None => pan.get("style"),
        },
        _ => pan.get("style"),
    };
    let style = match style_value {
        Some(v) => js_number(v),
        None => f64::NAN,
    };

    let (pillar_key, ganzhi) = {
        let key = pillar_key_by_style(style);
        match gz.get(key).filter(|v| !is_falsy(v)) {
            // 主柱缺(如分柱空)→ 回退年柱
            Some(v) => (key, v),
            None => ("year", match gz.get("year").filter(|v| !is_falsy(v)) {
                Some(v) => v,
                None => return Value::Null,
            }),
        }
    };

    let nayin = nayin_of(&js_string(ganzhi));
    if nayin.is_empty() {
        return Value::Null;
    }

    let mut out = Map::new();
    out.insert(
        "pillar".to_string(),
        Value::String(key_cn(pillar_key).to_string()),
    );
    out.insert("ganzhi".to_string(), ganzhi.clone());
    out.insert("nayin".to_string(), Value::String(nayin.to_string()));
    out.insert(
        "element".to_string(),
        Value::String(nayin_element(nayin).to_string()),
    );
    Value::Object(out)
}

// ——— JS 语义小工具（各模块自包含，故各写一份） ———

/// JS 真值判定：`''` / `0` / `false` / `null` / 缺失 皆为假。
fn is_falsy(v: &Value) -> bool {
    match v {
        Value::Null => true,
        Value::Bool(b) => !*b,
        Value::Number(n) => n.as_f64() == Some(0.0),
        Value::String(s) => s.is_empty(),
        _ => false,
    }
}

/// JS `Number(v)`：数字原样；`null`→0、`true`→1、`false`→0；字符串按数字解析（空串 0）；
/// 其余 → `NaN`。
fn js_number(v: &Value) -> f64 {
    match v {
        Value::Number(n) => n.as_f64().unwrap_or(f64::NAN),
        Value::Null => 0.0,
        Value::Bool(b) => {
            if *b {
                1.0
            } else {
                0.0
            }
        }
        Value::String(s) => {
            let t = s.trim();
            if t.is_empty() {
                0.0
            } else {
                t.parse::<f64>().unwrap_or(f64::NAN)
            }
        }
        _ => f64::NAN,
    }
}

/// JS `String(v)`（仅用于干支文本；原生数组、对象的字面形式不重要）。
fn js_string(v: &Value) -> String {
    match v {
        Value::Null => "null".to_string(),
        Value::Bool(b) => {
            if *b {
                "true".to_string()
            } else {
                "false".to_string()
            }
        }
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        _ => v.to_string(),
    }
}
