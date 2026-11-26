//! 太乙农历四柱适配层 + 原生入口。
//!
//! 复刻 `web/src/platform/taiyi/compute.ts`：
//!
//! | 原版 | 本模块 |
//! |---|---|
//! | `buildTaiyiNongli(date, time)` | [`build_taiyi_nongli`] |
//! | `computeTaiyiPan(params)` | [`compute_taiyi`]（别名 [`compute_taiyi_pan`]） |
//!
//! 历法口径**完全复用** [`crate::bazi_lunar::compute_ui_calendar`]（本仓对
//! lunar-javascript 1.7.7 的高保真移植）：不另写历法、不做任何近似。
//!
//! # `compute_ui_calendar` ↔ 原版 lunar-javascript 字段对应
//!
//! | 原版 lunar-javascript 调用 | bazi_lunar 取值 |
//! |---|---|
//! | `lunar.getYearInGanZhi()`（农历年干支） | `nongli.yearGZByLunar` |
//! | `lunar.getYearInGanZhiByLiChun()`（立春换年，按日） | 同日期 `23:59:59` 的 `pillars.year`（`getYearInGanZhiExact()`） |
//! | `lunar.getMonthInGanZhi()`（以节为界，按日） | 同日期 `23:59:59` 的 `pillars.month`（`getMonthInGanZhiExact()`） |
//! | `lunar.getDayInGanZhi()` | `pillars.day` |
//! | `lunar.getTimeInGanZhi()` | `pillars.hour` |
//! | `Math.abs(lunar.getMonth())` / `lunar.getDay()` | `nongli.monthNum` / `nongli.dayNum`（闰月为负数，`monthNum` 已取绝对值） |
//! | `lunar.getPrevJieQi(false)` 名称 / `Math.max(1, dayDiff+1)` | `nongli.jieqi` / `nongli.jiedelta` |
//!
//! 立春/节境的等价性依据：原版 `getYearInGanZhiByLiChun()` 与 `getMonthInGanZhi()`
//! 用**日期串**比较节气交界（`solarYmd` vs `liChunYmd` / `end.toYmd()`），
//! `getYearInGanZhiExact()` 与 `getMonthInGanZhiExact()` 用**时刻串**比较；同一日的
//! `23:59:59` 已经越过当日任何节气交界，故「日末的 Exact」与「当日按日比较」必然一致
//! （lunar-javascript 1900–2050 逐日 3 个时刻实测 165456 组，0 差异）。
//!
//! 金标：`web/tests/fixtures/taiyi-original-source-oracle.json` 各用例 `args[0].nongli`
//! 即原版 `buildTaiyiNongli` 的输出，可逐字段断言（见
//! `rust/horosa-engine/tests/taiyi_nongli_parity.rs`）。
//! **签名即金标契约，不得改动**。
use serde_json::{json, Map, Value};

use crate::bazi_lunar;
use crate::taiyi_engine;
use crate::taiyi_school;

/// 原版 `buildTaiyiNongli` 的时区口径：输入即钟表时间（不做真太阳时/时区校正）。
const CLOCK_ZONE: &str = "+08:00";
/// 一日的最后一刻：`*Exact` 与按日比较在此时刻必然握手（见模块注释）。
const END_OF_DAY: &str = "23:59:59";

// ---------------------------------------------------------------------------
// JS 语义原语（`||` 真值、`String(x)`、`Number(x)`）
// ---------------------------------------------------------------------------

/// ECMAScript WhiteSpace + LineTerminator（与 `str::trim` 不等价）。
fn js_trim(value: &str) -> &str {
    value.trim_matches(|ch: char| {
        matches!(
            ch as u32,
            0x9..=0xd | 0x20 | 0xa0 | 0x1680 | 0x2000..=0x200a | 0x2028 | 0x2029 | 0x202f
                | 0x205f | 0x3000 | 0xfeff
        )
    })
}

/// JS `String(value)`。
fn js_string(value: &Value) -> String {
    match value {
        Value::Null => "null".into(),
        Value::Bool(v) => v.to_string(),
        Value::Number(v) => v.to_string(),
        Value::String(v) => v.clone(),
        Value::Array(items) => items
            .iter()
            .map(|item| {
                if item.is_null() {
                    String::new()
                } else {
                    js_string(item)
                }
            })
            .collect::<Vec<_>>()
            .join(","),
        Value::Object(_) => "[object Object]".into(),
    }
}

/// JS 真值（`''` / `0` / `null` / 缺失 / `false` 均为假）。
fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(v) => *v,
        Value::Number(v) => v.as_f64().is_some_and(|v| v != 0.0),
        Value::String(v) => !v.is_empty(),
        _ => true,
    }
}

/// JS `Number(string)`（空白串为 0、支持 0x/0b/0o 前缀、无法解析为 NaN）。
fn parse_js_number(raw: &str) -> f64 {
    let raw = js_trim(raw);
    if raw.is_empty() {
        return 0.0;
    }
    for (prefix, radix) in [
        ("0x", 16),
        ("0X", 16),
        ("0b", 2),
        ("0B", 2),
        ("0o", 8),
        ("0O", 8),
    ] {
        if let Some(digits) = raw.strip_prefix(prefix) {
            if digits.is_empty() {
                return f64::NAN;
            }
            let mut n = 0.0;
            for ch in digits.chars() {
                let Some(digit) = ch.to_digit(radix).filter(|_| ch.is_ascii()) else {
                    return f64::NAN;
                };
                n = n * radix as f64 + digit as f64;
            }
            return n;
        }
    }
    raw.parse().unwrap_or(f64::NAN)
}

/// JS `Number(value)`。
fn js_number(value: Option<&Value>) -> f64 {
    let Some(value) = value else {
        return f64::NAN;
    };
    match value {
        Value::Null => 0.0,
        Value::Bool(v) => f64::from(u8::from(*v)),
        Value::Number(v) => v.as_f64().unwrap_or(f64::NAN),
        Value::String(raw) => parse_js_number(raw),
        Value::Array(_) => parse_js_number(&js_string(value)),
        Value::Object(_) => f64::NAN,
    }
}

/// 原版 `param(key)` 助手：`options[key] !== undefined` 优先，否则取顶层键。
fn param<'a>(params: &'a Value, key: &str) -> Option<&'a Value> {
    match params.get("options").and_then(|opts| opts.get(key)) {
        Some(value) => Some(value),
        None => params.get(key),
    }
}

// ---------------------------------------------------------------------------
// 公历日期/时间分量（原版把字符串丢给 `Number()` 后直接构造 `Solar`）
// ---------------------------------------------------------------------------

fn number_part(parts: &[&str], index: usize) -> f64 {
    parts
        .get(index)
        .map(|text| parse_js_number(text))
        .unwrap_or(f64::NAN)
}

/// `Number` 的字符串化（整数不带小数点，与原版 `Solar` 文本口径一致）。
fn number_text(value: f64) -> String {
    if value.fract() == 0.0 && value.abs() < 9.0e15 {
        format!("{}", value as i64)
    } else {
        format!("{value}")
    }
}

/// 原版 `String(date || "").replace(/-/g, "/").split(/[\/-]/).map(Number)`。
fn split_ymd(date: &str) -> Result<(i32, i32, i32), String> {
    let parts: Vec<&str> = date.split(['-', '/']).collect();
    let year = number_part(&parts, 0);
    let month = number_part(&parts, 1);
    let day = number_part(&parts, 2);
    // 原版 `if (!y || !m || !d || !Number.isFinite(y)) return null;`
    if year == 0.0
        || !year.is_finite()
        || month == 0.0
        || !month.is_finite()
        || day == 0.0
        || !day.is_finite()
    {
        return Err("太乙排盘需要真实公历日期".into());
    }
    // 原版把分量直接丢给 Solar.fromYmdHms；非整数值在 JS 侧已是未定义历法输入，
    // 这里 fail-closed，绝不生成近似盘。
    if year.fract() != 0.0
        || month.fract() != 0.0
        || day.fract() != 0.0
        || year.abs() > 9999.0
        || month.abs() > 99.0
        || day.abs() > 99.0
    {
        return Err("太乙排盘需要真实公历日期".into());
    }
    Ok((year as i32, month as i32, day as i32))
}

/// 原版 `String(time || "00:00:00").split(":").map(Number)`，再取 `hh || 0`。
fn split_hms(time: &str) -> (String, String, String) {
    let text = if time.is_empty() { "00:00:00" } else { time };
    let parts: Vec<&str> = text.split(':').collect();
    let part = |index: usize| {
        let value = number_part(&parts, index);
        if value.is_finite() {
            number_text(value)
        } else {
            "0".to_string()
        }
    };
    (part(0), part(1), part(2))
}

// ---------------------------------------------------------------------------
// bazi_lunar 取值
// ---------------------------------------------------------------------------

/// 用钟表时间跑一次原版 UI 历法（`compute_ui_calendar`）。
fn calendar(date: &str, time: &str) -> Result<Value, String> {
    bazi_lunar::compute_ui_calendar(&json!({"date": date, "time": time, "zone": CLOCK_ZONE}))
}

fn lookup<'a>(value: &'a Value, path: &[&str]) -> Result<&'a Value, String> {
    let mut current = value;
    for key in path {
        current = current
            .get(*key)
            .ok_or_else(|| format!("bazi_lunar 历法输出缺少字段 {}", path.join(".")))?;
    }
    Ok(current)
}

fn text_at(value: &Value, path: &[&str]) -> Result<String, String> {
    lookup(value, path)?
        .as_str()
        .map(str::to_owned)
        .ok_or_else(|| format!("bazi_lunar 历法输出字段 {} 不是字符串", path.join(".")))
}

fn value_at(value: &Value, path: &[&str]) -> Result<Value, String> {
    Ok(lookup(value, path)?.clone())
}

fn text_value_at(value: &Value, path: &[&str]) -> Result<Value, String> {
    Ok(Value::String(text_at(value, path)?))
}

/// 原版 `buildTaiyiNongli(date, time)`：公历 → 农历四柱（钟表时间）。
///
/// 输出与原版逐字段同构且同序：
/// `year, yearJieqi, monthGanZi, dayGanZi, time, minute, monthInt, dayInt, jieqi, jiedelta`。
pub fn build_taiyi_nongli(date: &str, time: &str) -> Result<Value, String> {
    let (year, month, day) = split_ymd(date)?;
    let (hour, minute, second) = split_hms(time);
    let date_text = format!("{year}-{month}-{day}");
    let time_text = format!("{hour}:{minute}:{second}");
    // 正点时柱/日柱/农历/节气全部取自调用时刻；立春年与节气月取自「当日日末」
    // （见模块注释：日末 Exact == 当日按日比较）。
    let actual = calendar(&date_text, &time_text)?;
    let late = if time_text == END_OF_DAY {
        actual.clone()
    } else {
        calendar(&date_text, END_OF_DAY)?
    };

    let mut nongli = Map::new();
    nongli.insert(
        "year".to_string(),
        text_value_at(&actual, &["nongli", "yearGZByLunar"])?,
    );
    nongli.insert(
        "yearJieqi".to_string(),
        text_value_at(&late, &["pillars", "year"])?,
    );
    nongli.insert(
        "monthGanZi".to_string(),
        text_value_at(&late, &["pillars", "month"])?,
    );
    nongli.insert(
        "dayGanZi".to_string(),
        text_value_at(&actual, &["pillars", "day"])?,
    );
    nongli.insert("time".to_string(), text_value_at(&actual, &["pillars", "hour"])?);
    nongli.insert("minute".to_string(), Value::String(String::new()));
    nongli.insert(
        "monthInt".to_string(),
        value_at(&actual, &["nongli", "monthNum"])?,
    );
    nongli.insert(
        "dayInt".to_string(),
        value_at(&actual, &["nongli", "dayNum"])?,
    );
    nongli.insert("jieqi".to_string(), text_value_at(&actual, &["nongli", "jieqi"])?);
    nongli.insert(
        "jiedelta".to_string(),
        text_value_at(&actual, &["nongli", "jiedelta"])?,
    );
    Ok(Value::Object(nongli))
}

// ---------------------------------------------------------------------------
// 端到端排盘入口
// ---------------------------------------------------------------------------

/// 原版 `^\d{1,5}-\d{1,2}-\d{1,2}$`（JS `\d` 仅 ASCII 数字）。
fn valid_date(text: &str) -> bool {
    let parts: Vec<&str> = text.split('-').collect();
    parts.len() == 3
        && (1..=5).contains(&parts[0].len())
        && (1..=2).contains(&parts[1].len())
        && (1..=2).contains(&parts[2].len())
        && parts
            .iter()
            .all(|part| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit()))
}

/// 原版 `Number(x)` 后转 `i64`（原版 `options.style/tn` 不截断，但引擎签名是 `i64`；
/// 非数字回落缺省值，属于本移植的显式边界，金标用例全为整数）。
fn int_param(params: &Value, key: &str, default: i64) -> i64 {
    match param(params, key) {
        None => default,
        Some(value) => {
            let number = js_number(Some(value));
            if number.is_finite() {
                number.trunc() as i64
            } else {
                default
            }
        }
    }
}

/// 原版 `options.sex = sexParam === undefined ? 1 : Number(sexParam)`。
/// 引擎 `normOptionSex` 只认 `0`（数字）与 `"女"`，故这里统一吐数字；`NaN` → `null`（男）。
fn sex_param(params: &Value) -> Value {
    match param(params, "sex") {
        None => json!(1),
        Some(value) => {
            let number = js_number(Some(value));
            if !number.is_finite() {
                Value::Null
            } else if number.fract() == 0.0 {
                json!(number as i64)
            } else {
                json!(number)
            }
        }
    }
}

/// 原版 `{ ...DEFAULT_TAIYI_SCHOOL, ...schoolParam }`。
fn merged_school(school: &Value) -> Value {
    let base = taiyi_school::default_taiyi_school();
    match (base, school.as_object()) {
        (Value::Object(mut base), Some(overrides)) => {
            for (key, value) in overrides {
                base.insert(key.clone(), value.clone());
            }
            Value::Object(base)
        }
        (base, _) => base,
    }
}

/// 原版 `computeTaiyiPan(params)`：太乙排盘端到端（date/time/style/tn/sex/school）。
///
/// 返回 `{ ok: true, engine: "taiyi-original-source", pan, nongli }`；
/// 日期非法 / 农历四柱不可用 / 引擎失败时返回 `Err`（对应原版 `ok:false` + 中文文案）。
pub fn compute_taiyi(params: &Value) -> Result<Value, String> {
    // 原版：`String(params.date || "").replace(/\//g, "-").split(" ")[0]`
    let date = match param(params, "date") {
        Some(value) if truthy(value) => js_string(value),
        _ => String::new(),
    }
    .replace('/', "-");
    let date = date.split(' ').next().unwrap_or("").to_string();
    let time = match param(params, "time") {
        Some(value) if truthy(value) => js_string(value),
        _ => "00:00:00".to_string(),
    };
    if !valid_date(&date) {
        return Err("太乙排盘需要真实公历日期".to_string());
    }

    // 原版：`const nongli = params.nongli || buildTaiyiNongli(date, time)`
    let nongli = match param(params, "nongli") {
        Some(value) if truthy(value) => value.clone(),
        _ => build_taiyi_nongli(&date, &time)
            .map_err(|_| "太乙排盘需要可用的农历四柱输入".to_string())?,
    };

    let style = int_param(params, "style", 3);
    let tn = int_param(params, "tn", 0);
    let sex = sex_param(params);
    let mut pan = taiyi_engine::calc_taiyi_pan(&date, &time, &nongli, style, tn, &sex)
        .map_err(|error| format!("太乙原版引擎计算失败：{error}"))?;
    if !pan.is_object() {
        return Err("原版太乙引擎未返回有效盘面".to_string());
    }

    // 原版 `applyTaiyiSchool` 返回 `{ pan, overrides, geoSuan }`，取 `pan`；
    // 流派覆盖抛错时保留基础盘。`apply_taiyi_school` 若返回的对象里没有 `pan`
    // （或仍是占位实现返回 `null`），同样保留基础盘——这是与原版 try/catch 同向的兜底。
    if let Some(school) = param(params, "school").filter(|value| truthy(value)) {
        let applied = taiyi_school::apply_taiyi_school(&pan, &merged_school(school));
        let next = match applied.get("pan") {
            Some(value) if !value.is_null() => value.clone(),
            _ => applied,
        };
        if next.is_object() {
            pan = next;
        }
    }

    let mut result = Map::new();
    result.insert("ok".to_string(), Value::Bool(true));
    result.insert(
        "engine".to_string(),
        Value::String("taiyi-original-source".to_string()),
    );
    result.insert("pan".to_string(), pan);
    result.insert("nongli".to_string(), nongli);
    Ok(Value::Object(result))
}

/// 便捷入口：与 [`compute_taiyi`] 完全等价（`metaphysics_engine` 走前者）。
pub fn compute_taiyi_pan(params: &Value) -> Result<Value, String> {
    compute_taiyi(params)
}
