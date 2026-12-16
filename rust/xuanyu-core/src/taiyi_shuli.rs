//! 太乙数理 —— 原版 `web/src/platform/taiyi/taiyiShuli.js` 逐字移植实现。
//!
//! 金标：`taiyi-original-source-oracle.json` 中 `computeTaiyiShuli`（4 组）。
//! 本文件**自包含**：不出现 `crate::` 引用，也不引用其它 `taiyi_*` 模块。
//!
//! 原版文案：太乙「数理十类」标签(卷二 §22)。纯派生:据主算/客算/定算等数字 + 太乙宫阴阳,
//! 贴重阳/重阴/上和/次和/下和/无门/三才(无天无地无人)/长短/不和 等标签。
//! 文案为公有领域术数通则,逐字取自方法骨架。
#![allow(dead_code)]

use serde_json::{Map, Value};

/// 八正宫阴阳(§22:艮震巽离为阳,坤兑乾坎为阴;中宫不计)。键=太乙宫名(pan.taiyiPalace)。
///
/// 原版 `export const PALACE_YINYANG = { 艮:'阳', 震:'阳', 巽:'阳', 离:'阳',
/// 坤:'阴', 兑:'阴', 乾:'阴', 坎:'阴' }`（顺序即此表）。
pub const PALACE_YINYANG: [(&str, &str); 8] = [
    ("艮", "阳"),
    ("震", "阳"),
    ("巽", "阳"),
    ("离", "阳"),
    ("坤", "阴"),
    ("兑", "阴"),
    ("乾", "阴"),
    ("坎", "阴"),
];

/// 原版 `PALACE_ALIAS`：太乙落点名 → 卦名。引擎的 pan.taiyiPalace 四正宫用地支名
/// (午/卯/酉/子)、四维用卦名(乾/艮/坤/巽),而上表以卦名为键 —— 不归一则四正宫恒查不到,
/// 「不和」标签与厄会宫阴阳对半数落点静默失效(同款坑见 taiyiGeju:「离宫落点=午非离」)。
fn palace_alias(raw: &str) -> &'static str {
    match raw {
        "午" => "离",
        "卯" => "震",
        "酉" => "兑",
        "子" => "坎",
        _ => "",
    }
}

/// 原版 `PALACE_YINYANG[key] || ''`。
fn palace_yinyang_of(key: &str) -> &'static str {
    match key {
        "艮" | "震" | "巽" | "离" => "阳",
        "坤" | "兑" | "乾" | "坎" => "阴",
        _ => "",
    }
}

/// 太乙落点名 → 卦名。原版 `palaceYinYang(palace)` → `'阳'` / `'阴'` / `''`。
///
/// 兼容「艮」「艮宫」：只看首字符（原版 `String(palace).charAt(0)`）。
pub fn palace_yin_yang(palace: &Value) -> String {
    // if(!palace){ return ''; }
    if is_falsy(palace) {
        return String::new();
    }
    let raw: String = js_string(palace).chars().take(1).collect();
    if raw.is_empty() {
        return String::new();
    }
    let alias = palace_alias(&raw);
    let key: &str = if alias.is_empty() { raw.as_str() } else { alias };
    palace_yinyang_of(key).to_string()
}

/// 数字 n 的数理标签列表;`taiyi_yin_yang` 为太乙宫阴阳(用于「不和」判定),缺省则跳过不和。
///
/// 原版 `shuliLabel(n, taiyiYinYang)`；`n` 为 `None` 对应原版
/// `undefined / null / NaN`（均返回 `['—']`）。
pub fn shuli_label(n: Option<f64>, taiyi_yin_yang: &str) -> Vec<String> {
    let n = match n {
        Some(v) if !v.is_nan() => v,
        _ => return vec!["—".to_string()],
    };
    let mut tags: Vec<String> = Vec::new();
    // 顺序即原版 push 顺序（金标按数组逐位比较，不可重排）。
    if n == 33.0 || n == 39.0 {
        tags.push("重阳数(主火·亢旱)".to_string());
    }
    if n == 22.0 || n == 26.0 {
        tags.push("重阴数(主水·阴疫)".to_string());
    }
    if in_set(n, &[12.0, 16.0, 21.0, 27.0, 34.0, 38.0]) {
        tags.push("下和数".to_string());
    }
    if in_set(n, &[1.0, 4.0, 8.0]) {
        tags.push("上和数".to_string());
    }
    if in_set(n, &[2.0, 6.0, 3.0, 9.0]) {
        tags.push("次和数".to_string());
    }
    if in_set(n, &[5.0, 15.0, 25.0, 35.0]) {
        tags.push("无门·主大灾".to_string());
    }
    if n >= 1.0 && n <= 9.0 {
        tags.push("无天(无十)·短".to_string());
    }
    if n >= 11.0 {
        tags.push("长数".to_string());
    }
    if n % 10.0 == 0.0 {
        tags.push("无人(无一)".to_string());
    }
    // —— 数理十类补 3 子类(§22 散文表)。歧义处理=共存双标:1/4/8 既属上和数、又落下列子类
    //    (源表「上和」与「无地/阴中重阳/阳中重阴」自相重叠,忠于原文并列,精度以排盘复核) ——
    // 无地:个位∈{1,2,3,4}(未及五、无三才之地;例「一至四、十一至十四」)
    let unit = n % 10.0;
    if in_set(unit, &[1.0, 2.0, 3.0, 4.0]) {
        tags.push("无地(未及五)".to_string());
    }
    // 阴中重阳:n∈{1,7}(阴数位藏重阳、微阳内动)
    if in_set(n, &[1.0, 7.0]) {
        tags.push("阴中重阳".to_string());
    }
    // 阳中重阴:n∈{4,8}(阳数位藏重阴、微阴内伏)
    if in_set(n, &[4.0, 8.0]) {
        tags.push("阳中重阴".to_string());
    }
    if taiyi_yin_yang == "阳" && n % 2.0 == 1.0 {
        tags.push("不和(阳宫得奇)".to_string());
    }
    if taiyi_yin_yang == "阴" && n % 2.0 == 0.0 {
        tags.push("不和(阴宫得偶)".to_string());
    }
    if tags.is_empty() {
        tags.push("平".to_string());
    }
    tags
}

/// 标签吉凶倾向(用于 UI 着色):`"bad"`（凶）/ `"good"`（吉）/ `"neutral"`（中）。
///
/// ⚠️ 子类判定须早于通用模式:「阴中重阳/阳中重阴」含「重阳/重阴」子串,若落后会误判凶;
/// 子类是微妙转化(非重阳数/重阴数之灾),归中性;「无地」属三才缺(结构性),与无天/无人同归中性。
/// 原版为三条正则 `/阴中重阳|阳中重阴|无地/`、`/大灾|重阳|重阴|不和/`、`/上和|次和|下和/`，
/// 此处等价改为子串包含。
pub fn shuli_tone(tag: &str) -> &'static str {
    if tag.contains("阴中重阳") || tag.contains("阳中重阴") || tag.contains("无地") {
        return "neutral";
    }
    if tag.contains("大灾")
        || tag.contains("重阳")
        || tag.contains("重阴")
        || tag.contains("不和")
    {
        return "bad";
    }
    if tag.contains("上和") || tag.contains("次和") || tag.contains("下和") {
        return "good";
    }
    "neutral"
}

/// 原版 `computeTaiyiShuli(pan)` → `{ yinYang, home: [...], away: [...], set: [...] }`。
///
/// `pan` 为假值（`null` 等）时返回 `null`。
pub fn compute_taiyi_shuli(pan: &Value) -> Value {
    if is_falsy(pan) {
        return Value::Null;
    }
    let pan_null = Value::Null;
    let yy = palace_yin_yang(pan.get("taiyiPalace").unwrap_or(&pan_null));

    let mut out = Map::new();
    out.insert("yinYang".to_string(), Value::String(yy.clone()));
    out.insert(
        "home".to_string(),
        labels_to_value(shuli_label(to_num(pan.get("homeCal")), &yy)),
    );
    out.insert(
        "away".to_string(),
        labels_to_value(shuli_label(to_num(pan.get("awayCal")), &yy)),
    );
    out.insert(
        "set".to_string(),
        labels_to_value(shuli_label(to_num(pan.get("setCal")), &yy)),
    );
    Value::Object(out)
}

// ——— JS 语义小工具（各模块自包含，故各写一份） ———

/// 原版 `toNum(v)` = `typeof v === 'number' ? v : parseInt(v, 10)`；`NaN` → `None`。
fn to_num(v: Option<&Value>) -> Option<f64> {
    match v {
        Some(Value::Number(n)) => n.as_f64(),
        Some(other) => parse_int10(&js_string(other)),
        None => None,
    }
}

/// JS `parseInt(s, 10)`：跳过前导空白、可选正负号、取连续十进制数字前缀；无数字 → `None`(NaN)。
fn parse_int10(s: &str) -> Option<f64> {
    let t = s.trim_start();
    let (sign, rest) = if let Some(r) = t.strip_prefix('-') {
        (-1.0, r)
    } else if let Some(r) = t.strip_prefix('+') {
        (1.0, r)
    } else {
        (1.0, t)
    };
    let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.is_empty() {
        return None;
    }
    digits.parse::<f64>().ok().map(|d| sign * d)
}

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

/// JS `String(v)`（仅用于取首字符 / 数字解析；原生数组、对象的字面形式不重要）。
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

/// `[1,4,8].includes(n)` 等价：数值全等（JS `===`，`NaN` 不命中）。
fn in_set(n: f64, set: &[f64]) -> bool {
    set.iter().any(|&x| x == n)
}

fn labels_to_value(labels: Vec<String>) -> Value {
    Value::Array(labels.into_iter().map(Value::String).collect())
}
