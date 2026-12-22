//! 太乙神数核心排盘 —— 原版 `web/src/platform/taiyi/TaiYiCore.js` 逐字移植。
//!
//! 移植口径：原版即金标（`taiyi-original-source-oracle.json` 由原版 JS 独立执行生成，
//! 346 组 / 25 个函数）。本模块覆盖阶段 1 前三函数：
//!
//! | 函数 | 金标组数 |
//! |---|---|
//! | [`find_cal`] | 144 |
//! | [`calc_taiyi_pan`] | 88 |
//! | [`build_palace_marks`] / [`get_taiyi_style_label`] 等派生 | 26 |
//!
//! 数值口径全部保持 JS 语义（`%` 截断取余 + `mod()` 归一、`parseInt` 截断、
//! `||` 空值回落），不引入任何近似：`accNum` 为 i64 精确整数。
use serde_json::{json, Value};

use crate::taiyi_tables::{
    DI_ZHI, EARTH_YI, FOUR_GOD, GONG16_ORDER, JIEQI_ORDER, OFFICER_BASE, SF_LIST, SKYEYES_YANG,
    SKYEYES_YIN, SKY_YI, TAIYI_ACCUM_OPTIONS, TAIYI_METHOD_SOURCE_OPTIONS, TAIYI_STYLE_OPTIONS,
    YANG_CAL, YIN_CAL, ZHI_FU,
};

// ---------------------------------------------------------------------------
// JS 语义原语
// ---------------------------------------------------------------------------

/// JS `parseInt(v, 10)`：数字截断取整、字符串取前导整数、其它回落 `def`。
fn parse_num(value: Option<&Value>, def: i64) -> i64 {
    let Some(value) = value else { return def };
    match value {
        Value::Number(n) => n.as_i64().unwrap_or_else(|| {
            n.as_f64().map(|f| f.trunc() as i64).unwrap_or(def)
        }),
        Value::String(text) => {
            let trimmed = text.trim_start();
            let mut chars = trimmed.chars().peekable();
            let mut digits = String::new();
            if let Some(sign) = chars.peek().copied() {
                if sign == '-' || sign == '+' {
                    digits.push(sign);
                    chars.next();
                }
            }
            let mut any = false;
            for ch in chars {
                if ch.is_ascii_digit() {
                    digits.push(ch);
                    any = true;
                } else {
                    break;
                }
            }
            if !any {
                return def;
            }
            digits.parse::<i64>().unwrap_or(def)
        }
        _ => def,
    }
}

/// JS `%` + 负值归一（原版 `mod`）。
fn mod_js(v: i64, m: i64) -> i64 {
    let n = v % m;
    if n < 0 { n + m } else { n }
}

/// 原版 `rotateFrom(arr, startVal)`：从 `startVal` 起循环右移；未命中则原样返回。
fn rotate_from(arr: &[&str], start_val: &str) -> Vec<String> {
    match arr.iter().position(|item| *item == start_val) {
        Some(idx) => arr[idx..]
            .iter()
            .chain(arr[..idx].iter())
            .map(|item| item.to_string())
            .collect(),
        None => arr.iter().map(|item| item.to_string()).collect(),
    }
}

/// JS 字符串取值：非字符串一律空串。
fn text(value: &Value) -> &str {
    value.as_str().unwrap_or("")
}

/// JS `nongli[key]` 空值回落语义（`''` / `0` / 缺失都算空）。
fn non_empty_text(value: &Value, key: &str) -> String {
    value.get(key).map(text).unwrap_or("").to_string()
}

/// 原版 `toCnNum`。
fn to_cn_num(num: i64) -> String {
    let digits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
    if num < 10 {
        return digits.get(num.max(0) as usize).copied().unwrap_or("零").to_string();
    }
    if num < 20 {
        let one = digits.get((num % 10) as usize).copied().unwrap_or("零");
        return if one == "零" {
            "十".to_string()
        } else {
            format!("十{one}")
        };
    }
    let ten = digits.get((num / 10) as usize).copied().unwrap_or("零");
    let one = num % 10;
    if one == 0 {
        format!("{ten}十")
    } else {
        format!("{ten}十{}", digits.get(one as usize).copied().unwrap_or("零"))
    }
}

fn safe_first_char(gz: &str) -> String {
    gz.trim().chars().next().map(|c| c.to_string()).unwrap_or_default()
}

fn safe_second_char(gz: &str) -> String {
    let trimmed = gz.trim();
    let mut chars = trimmed.chars();
    let first = chars.next();
    match first {
        None => String::new(),
        Some(c) => chars.next().map(|s| s.to_string()).unwrap_or_else(|| c.to_string()),
    }
}

/// 历史纪年整数加减（无公元 0 年，对齐 `dateStrSafe.addDisplayYears`）。
fn add_display_years(year: i64, delta: i64) -> i64 {
    let astro = if year < 0 { year + 1 } else { year };
    let next = astro + delta;
    if next <= 0 { next - 1 } else { next }
}

/// 民用历日序（1582-10-15 起格里历，此前儒略历；历史纪年无 0 年，对齐 `civilCalendar.civilWallMs`）。
fn civil_jdn(y: i64, m: i64, d: i64) -> i64 {
    let ay = if y < 0 { y + 1 } else { y };
    let a = (14 - m) / 12;
    let y2 = ay + 4800 - a;
    let m2 = m + 12 * a - 3;
    let base = d + (153 * m2 + 2).div_euclid(5) + 365 * y2 + y2.div_euclid(4);
    if (ay, m, d) >= (1582, 10, 15) {
        base - y2.div_euclid(100) + y2.div_euclid(400) - 32045
    } else {
        base - 32083
    }
}

#[derive(Clone, Copy, Debug)]
struct DateParts {
    year: i64,
    month: i64,
    day: i64,
    hour: i64,
    minute: i64,
    #[allow(dead_code)]
    second: i64,
}

impl DateParts {
    fn parse(date_str: &str, time_str: &str) -> Option<Self> {
        let trimmed = date_str.trim();
        let (negative, rest) = match trimmed.strip_prefix('-') {
            Some(tail) => (true, tail),
            None => (false, trimmed),
        };
        let d: Vec<&str> = rest.split('-').collect();
        let t: Vec<&str> = time_str.split(':').collect();
        if d.len() < 3 || t.len() < 2 {
            return None;
        }
        let num = |s: &str, def: i64| -> i64 { parse_num(Some(&Value::String(s.to_string())), def) };
        let y_abs = num(d[0], 0);
        Some(Self {
            year: if negative { -y_abs } else { y_abs },
            month: num(d[1], 1),
            day: num(d[2], 1),
            hour: num(t[0], 0),
            minute: num(t[1], 0),
            second: t.get(2).map(|s| num(s, 0)).unwrap_or(0),
        })
    }
}

/// 原版 `dayDiffUTC`：民用历墙钟轴上两刻相减（对齐 `civilWallMs`）。
fn day_diff_utc(parts: &DateParts, base_year: i64, base_month: i64, base_day: i64) -> i64 {
    let diff_days = civil_jdn(parts.year, parts.month, parts.day)
        - civil_jdn(base_year, base_month, base_day);
    let diff_ms = diff_days * 86_400_000 + (parts.hour * 3600 + parts.minute * 60) * 1000;
    diff_ms.div_euclid(86_400_000)
}

/// 原版 `extractCurrentJieqi`。
fn extract_current_jieqi(nongli: &Value) -> String {
    let delta = non_empty_text(nongli, "jiedelta");
    if let Some(idx) = delta.find("后第") {
        if idx > 0 {
            return delta[..idx].to_string();
        }
    }
    non_empty_text(nongli, "jieqi")
}

/// 原版 `guessLunarYear`。
fn guess_lunar_year(parts: &DateParts, nongli: &Value) -> i64 {
    let mut year = parts.year;
    let month_int = nongli.get("monthInt").and_then(Value::as_i64);
    if let Some(month_int) = month_int {
        if parts.month <= 2 && month_int >= 11 {
            year = add_display_years(year, -1);
        }
    }
    year
}

/// 原版 `buildGanZhi`。
fn build_ganzhi(nongli: &Value) -> (String, String, String, String, String) {
    let year_jieqi = non_empty_text(nongli, "yearJieqi");
    let year = if !year_jieqi.is_empty() {
        year_jieqi
    } else {
        non_empty_text(nongli, "year")
    };
    (
        year,
        non_empty_text(nongli, "monthGanZi"),
        non_empty_text(nongli, "dayGanZi"),
        non_empty_text(nongli, "time"),
        non_empty_text(nongli, "minute"),
    )
}

/// 原版 `divideFactor`。
fn divide_factor(num: i64, division: i64) -> i64 {
    if num <= 0 || division == 0 {
        return 0;
    }
    let mut n = num;
    while n % division == 0 {
        n /= division;
    }
    n
}

/// 积数对齐历上之柱（年 / 日计；月计直接由月柱推）的修正量，与后端 `_pillar_shift` 同口径。
fn pillar_shift(style: i64, parts: &DateParts, nongli: &Value, year_bound: &str) -> i64 {
    if style != 0 && style != 2 {
        return 0;
    }
    if style == 0 && year_bound == "lunar" {
        return 0;
    }
    let gz = build_ganzhi(nongli);
    let zhi_ch = safe_second_char(if style == 0 { &gz.0 } else { &gz.2 });
    let Some(zhi) = DI_ZHI.iter().position(|&z| z == zhi_ch).map(|p| p as i64) else {
        return 0;
    };
    let lunar_year = guess_lunar_year(parts, nongli);
    let base = if style == 0 {
        10_153_917 + lunar_year + if lunar_year < 0 { 1 } else { 0 }
    } else {
        708_010_920 + day_diff_utc(parts, 1900, 6, 19)
    };
    for d in [0i64, -1, 1, -2, 2] {
        if mod_js(base + d - 1 - zhi, 12) == 0 {
            return d;
        }
    }
    0
}

/// 年神虚星（五福 / 大游 / 小游）所用的「年」（缺省随年柱立春换年；year_bound="lunar" 时取农历年，与后端 `_taiyi_year` 同口径）。
fn taiyi_year_of(parts: &DateParts, nongli: &Value, year_bound: &str) -> i64 {
    add_display_years(
        guess_lunar_year(parts, nongli),
        pillar_shift(0, parts, nongli, year_bound),
    )
}

/// 原版 `getAccNum`：五计（年/月/日/时/分）积数。
fn get_acc_num(
    style: i64,
    tn: i64,
    parts: &DateParts,
    nongli: &Value,
    year_bound: &str,
    day_const: &str,
) -> i64 {
    let lunar_year = guess_lunar_year(parts, nongli);
    let month_int = nongli.get("monthInt").and_then(Value::as_i64).unwrap_or(0);
    let day_int = nongli.get("dayInt").and_then(Value::as_i64).unwrap_or(0);
    let lunar_month = if month_int != 0 {
        parse_num(nongli.get("monthInt"), parts.month)
    } else {
        parts.month
    };
    let lunar_day = if day_int != 0 {
        parse_num(nongli.get("dayInt"), parts.day)
    } else {
        parts.day
    };
    let tnc: i64 = match tn {
        1 => 1_936_557,
        2 => 10_154_193,
        3 => 10_153_917,
        _ => 10_153_917,
    };
    match style {
        0 => {
            tnc + lunar_year
                + if lunar_year < 0 { 1 } else { 0 }
                + pillar_shift(0, parts, nongli, year_bound)
        }
        1 => {
            let accyear = tnc
                + lunar_year
                + if lunar_year < 0 { 1 } else { 0 }
                + pillar_shift(0, parts, nongli, year_bound);
            let m = if year_bound == "lunar" {
                lunar_month
            } else {
                let gz = build_ganzhi(nongli);
                let m_ch = safe_second_char(&gz.1);
                DI_ZHI
                    .iter()
                    .position(|&z| z == m_ch)
                    .map(|mz| mod_js(mz as i64 - 2, 12) + 1)
                    .unwrap_or(lunar_month)
            };
            (accyear - 1) * 12 + 2 + m
        }
        2 => {
            let diff = day_diff_utc(parts, 1900, 6, 19);
            let literal = day_const == "literal";
            let config_num = if literal {
                match tn {
                    0 => 708_011_105,
                    1 => 708_010_920,
                    2 => 697_857_188,
                    3 => 539_280,
                    _ => 708_011_105,
                }
            } else if tn == 3 {
                539_280
            } else {
                708_010_920
            };
            let literal_free = literal && tn != 3;
            config_num
                + diff
                + if literal_free {
                    0
                } else {
                    pillar_shift(2, parts, nongli, year_bound)
                }
        }
        3 => {
            let diff = day_diff_utc(parts, 1900, 12, 21);
            let sub = match tn {
                0 => 0,
                1 => 10_153_917,
                2 => 10_153_917,
                _ => 0,
            };
            let accday = 708_011_105 - sub + diff;
            (accday - 1) * 12 + (parts.hour + 1).div_euclid(2) + if tn != 1 { 1 } else { -11 }
        }
        4 => {
            let diff = day_diff_utc(parts, 1900, 12, 21);
            let sub = match tn {
                0 => 0,
                1 => 10_153_917,
                2 => 10_153_917,
                _ => 0,
            };
            let accday = 708_011_105 - sub + diff;
            (accday - 1) * 23 + parts.hour * 10_500 + (parts.minute + 1)
        }
        _ => lunar_day,
    }
}

/// 原版 `normalizeJieqiName`。
fn normalize_jieqi_name(jieqi: &str) -> &str {
    match jieqi {
        "驚蟄" => "惊蛰",
        "穀雨" => "谷雨",
        "處暑" => "处暑",
        other => other,
    }
}

/// 原版 `getYinYang`：时计按「日干阴阳 × 时支上下半年 + 冬/夏至」定遁。
fn get_yin_yang(style: i64, jieqi: &str, day_gan: &str, time_zhi: &str) -> &'static str {
    if style == 0 || style == 1 || style == 2 || style == 5 {
        return "阳";
    }
    let jq = normalize_jieqi_name(jieqi);
    let winter_part: Vec<String> = rotate_from(&JIEQI_ORDER, "冬至").into_iter().take(12).collect();
    let summer_part: Vec<String> = rotate_from(&JIEQI_ORDER, "夏至").into_iter().take(12).collect();
    let mut season = "冬至";
    if summer_part.iter().any(|item| item == jq) {
        season = "夏至";
    } else if winter_part.iter().any(|item| item == jq) {
        season = "冬至";
    }
    if style == 3 {
        return if season == "夏至" { "阴" } else { "阳" };
    }
    let day_is_yang = "甲丙戊庚壬".contains(day_gan);
    let in_a = "申酉戌亥子丑".contains(time_zhi);
    if season == "冬至" {
        if day_is_yang {
            return if in_a { "阳" } else { "阴" };
        }
        return if in_a { "阴" } else { "阳" };
    }
    if day_is_yang {
        return if in_a { "阴" } else { "阳" };
    }
    if in_a { "阳" } else { "阴" }
}

/// 原版 `getKook`：`{num, yinYang, text, year}`。
fn get_kook(acc_num: i64, yin_yang: &str) -> Value {
    let raw = mod_js(acc_num, 72);
    let num = if raw == 0 { 72 } else { raw };
    let dun = if yin_yang == "阳" { "阳遁" } else { "阴遁" };
    let year = ["理天", "理地", "理人"][((num - 1) % 3) as usize];
    json!({
        "num": num,
        "yinYang": yin_yang,
        "text": format!("{dun}{}局", to_cn_num(num)),
        "year": year,
    })
}

/// 原版 `getTaiyiNum`。
fn get_taiyi_num(yin_yang: &str, kook_num: i64) -> i64 {
    let mut base: Vec<i64> = Vec::with_capacity(30);
    for i in 0..10 {
        for _ in 0..3 {
            base.push(i);
        }
    }
    let one: Vec<i64> = if yin_yang == "阳" {
        base[3..15].iter().chain(base[18..].iter()).copied().collect()
    } else {
        let rev: Vec<i64> = base.iter().rev().copied().collect();
        rev[0..12]
            .iter()
            .chain(rev[15..rev.len() - 3].iter())
            .copied()
            .collect()
    };
    let table: Vec<i64> = one.iter().chain(one.iter()).chain(one.iter()).copied().collect();
    let idx = kook_num - 1;
    if idx < 0 {
        return 0;
    }
    table.get(idx as usize).copied().unwrap_or(0)
}

/// 原版 `getTaiSui`。
fn get_tai_sui(style: i64, gz: &(String, String, String, String, String)) -> String {
    let value = match style {
        0 => gz.0.clone(),
        1 => gz.1.clone(),
        2 => gz.2.clone(),
        3 => gz.3.clone(),
        4 => {
            if gz.4.is_empty() {
                gz.3.clone()
            } else {
                gz.4.clone()
            }
        }
        _ => gz.0.clone(),
    };
    let value = if value.is_empty() { gz.0.clone() } else { value };
    safe_second_char(&value)
}

/// 原版 `getHeGod`。
fn get_he_god(taishui: &str) -> String {
    let reversed: Vec<&str> = DI_ZHI.iter().rev().copied().collect();
    let rotated = rotate_from(&reversed, "丑");
    DI_ZHI
        .iter()
        .position(|item| *item == taishui)
        .and_then(|idx| rotated.get(idx).cloned())
        .unwrap_or_default()
}

/// 原版 `getJiGod`。
fn get_ji_god(yin_yang: &str, taishui: &str) -> String {
    if yin_yang == "阳" {
        let reversed: Vec<&str> = DI_ZHI.iter().rev().copied().collect();
        let rotated = rotate_from(&reversed, "寅");
        return DI_ZHI
            .iter()
            .position(|item| *item == taishui)
            .and_then(|idx| rotated.get(idx).cloned())
            .unwrap_or_default();
    }
    let rotated = rotate_from(&DI_ZHI, "酉");
    let reversed: Vec<&str> = DI_ZHI.iter().rev().copied().collect();
    reversed
        .iter()
        .position(|item| *item == taishui)
        .and_then(|idx| rotated.get(idx).cloned())
        .unwrap_or_default()
}

/// 原版 `getSe`（定目）。
fn get_se(skyeyes: &str, hegod: &str, taishui: &str) -> String {
    if skyeyes.is_empty() || hegod.is_empty() || taishui.is_empty() {
        return String::new();
    }
    let start = rotate_from(&GONG16_ORDER, hegod);
    let Some(idx) = start.iter().position(|item| item == taishui) else {
        return String::new();
    };
    rotate_from(&GONG16_ORDER, skyeyes)
        .get(idx)
        .cloned()
        .unwrap_or_default()
}

/// 原版 `deriveShiji`：始击（客目）= 计神加和德（艮），顺行十六神视天目所临。
pub fn derive_shiji(skyeyes: &str, jigod: &str) -> String {
    let Some(w) = GONG16_ORDER.iter().position(|&x| x == skyeyes) else {
        return String::new();
    };
    let Some(j) = GONG16_ORDER.iter().position(|&x| x == jigod) else {
        return String::new();
    };
    let g = GONG16_ORDER.iter().position(|&x| x == "艮").unwrap();
    GONG16_ORDER[(w + g + 16 - j) % 16].to_string()
}

/// 原版 `awayGeneralOf`：客大将 = 客算尾数，零作五。
pub fn away_general_of(away_cal: i64) -> i64 {
    let v = mod_js(away_cal, 10);
    if v == 0 { 5 } else { v }
}

/// 原版 `countSuanFromMu`：自目顺十六神数到太乙宫前一宫止（间辰加一）。
pub fn count_suan_from_mu(mu: &str, taiyi_palace: &str) -> i64 {
    let m = Value::String(mu.to_string());
    let t = Value::String(taiyi_palace.to_string());
    crate::taiyi_duanfa::suan_from(Some(&m), Some(&t), true).unwrap_or(0)
}

/// 原版 `findCal`：立成表反解（阳遁 `YANG_CAL` / 阴遁 `YIN_CAL`，1 基局数）。
pub fn find_cal(yin_yang: &str, kook_num: i64) -> Value {
    let table: &[[u32; 3]; 72] = if yin_yang == "阳" { &YANG_CAL } else { &YIN_CAL };
    let idx = kook_num - 1;
    if idx < 0 || idx >= 72 {
        return json!([0, 0, 0]);
    }
    let row = table[idx as usize];
    json!([row[0], row[1], row[2]])
}

fn find_cal_row(yin_yang: &str, kook_num: i64) -> [i64; 3] {
    let table: &[[u32; 3]; 72] = if yin_yang == "阳" { &YANG_CAL } else { &YIN_CAL };
    let idx = kook_num - 1;
    if idx < 0 || idx >= 72 {
        return [0, 0, 0];
    }
    let row = table[idx as usize];
    [row[0] as i64, row[1] as i64, row[2] as i64]
}

/// 原版 `num2gong`。
fn num2gong(num: i64) -> String {
    match num {
        1 => "乾",
        2 => "午",
        3 => "艮",
        4 => "卯",
        5 => "中",
        6 => "酉",
        7 => "坤",
        8 => "子",
        9 => "巽",
        _ => "",
    }
    .to_string()
}

/// 原版 `getHomeGeneral`。
fn get_home_general(yin_yang: &str, kook_num: i64) -> i64 {
    let c = find_cal_row(yin_yang, kook_num)[0];
    if c < 10 {
        return c;
    }
    if c % 10 == 0 {
        return 1;
    }
    if c < 20 {
        return c - 10;
    }
    if c < 30 {
        return c - 20;
    }
    if c < 40 {
        return c - 30;
    }
    1
}

/// 原版 `getSetGeneral`。
fn get_set_general(set_cal: i64) -> i64 {
    let v = mod_js(set_cal, 10);
    if v == 0 { 5 } else { v }
}

/// 原版 `getVGen`。
fn get_v_gen(general: i64) -> i64 {
    let v = mod_js(general * 3, 10);
    if v == 0 { 5 } else { v }
}

/// 原版 `getCycleValue`。
fn get_cycle_value(arr: &[&str], count: i64) -> String {
    if arr.is_empty() {
        return String::new();
    }
    let idx = mod_js(count - 1, arr.len() as i64);
    arr.get(idx as usize).copied().unwrap_or("").to_string()
}

/// 原版 `getKingBase`。
fn get_king_base(acc_num: i64) -> String {
    let mut idx = mod_js(acc_num + 250, 360) / 30;
    if idx == 0 {
        idx = 1;
    }
    rotate_from(&DI_ZHI, "午")
        .get((idx - 1) as usize)
        .cloned()
        .unwrap_or_default()
}

/// 原版 `getFlyFu`。
fn get_fly_fu(acc_num: i64) -> String {
    let idx = (mod_js(acc_num, 360) % 36) / 3 - 1;
    if idx < 0 {
        return "中".to_string();
    }
    rotate_from(&DI_ZHI, "辰")
        .get(idx as usize)
        .cloned()
        .unwrap_or_else(|| "中".to_string())
}

/// 原版 `getWufu`（按年，起乾艮巽坤中，45 年/宫；返回宫数）。
pub fn get_wufu(year: i64) -> i64 {
    let a = 12_607 + year + if year < 0 { 1 } else { 0 };
    let idx = ((mod_js(a, 225)) / 45) as usize;
    [1, 3, 9, 7, 5][idx.min(4)]
}

/// 原版 `getKingFu`。
fn get_king_fu(acc_num: i64) -> String {
    let mut v = mod_js(acc_num, 20);
    if v == 0 {
        v = mod_js(divide_factor(acc_num, 20), 20);
    }
    if v > 16 {
        v -= 16;
    }
    if v <= 0 {
        return String::new();
    }
    rotate_from(&GONG16_ORDER, "戌")
        .get((v - 1) as usize)
        .cloned()
        .unwrap_or_default()
}

/// 原版 `getTaiJun`。
fn get_tai_jun(acc_num: i64) -> String {
    let v = mod_js(acc_num, 4);
    if v == 0 {
        let folded = mod_js(divide_factor(acc_num, 4), 4);
        if folded <= 0 {
            return String::new();
        }
        return GONG16_ORDER
            .get((folded - 1) as usize)
            .copied()
            .unwrap_or("")
            .to_string();
    }
    match v {
        1 => "子",
        2 => "午",
        3 => "卯",
        _ => "酉",
    }
    .to_string()
}

/// 原版 `getFlyBird`。
fn get_fly_bird(acc_num: i64) -> String {
    let v = mod_js(acc_num, 8);
    if v == 0 {
        return "坤".to_string();
    }
    let gong = match v {
        1 => 1,
        2 => 8,
        3 => 3,
        4 => 4,
        5 => 9,
        6 => 2,
        7 => 7,
        _ => 6,
    };
    num2gong(gong)
}

/// 原版 `getThreeWind`。
fn get_three_wind(acc_num: i64) -> i64 {
    let v = mod_js(acc_num, 9);
    if v == 0 {
        let folded = mod_js(divide_factor(acc_num, 9), 9);
        return if folded == 0 { 9 } else { folded };
    }
    [7, 2, 6, 1, 3, 9, 4, 8].get((v - 1) as usize).copied().unwrap_or(1)
}

/// 原版 `getFiveWind`。
fn get_five_wind(acc_num: i64) -> i64 {
    let v = mod_js(acc_num, 29);
    if v == 0 {
        let folded = mod_js(divide_factor(acc_num, 29), 9);
        return if folded == 0 { 9 } else { folded };
    }
    let idx = if v % 9 == 0 { v / 9 } else { mod_js(v, 9) };
    if idx <= 0 {
        return 1;
    }
    [1, 3, 5, 7, 9, 2, 4, 6, 8]
        .get((idx - 1) as usize)
        .copied()
        .unwrap_or(1)
}

/// 原版 `getEightWind`。
fn get_eight_wind(acc_num: i64) -> i64 {
    let v = mod_js(acc_num, 9);
    if v == 0 {
        let folded = mod_js(divide_factor(acc_num, 9), 9);
        return if folded == 0 { 9 } else { folded };
    }
    let idx = if v % 9 == 0 { v / 9 } else { mod_js(v, 9) };
    if idx <= 0 {
        return 1;
    }
    [2, 3, 4, 6, 7, 8, 9, 1]
        .get((idx - 1) as usize)
        .copied()
        .unwrap_or(1)
}

/// 原版 `getBigYo`（大游，按年，起七宫序，36 年/宫，不入中五）。
pub fn get_big_yo(year: i64) -> i64 {
    let a = 12_607 + year + if year < 0 { 1 } else { 0 };
    let idx = (mod_js(mod_js(a, 4320), 288) / 36) as usize;
    [7, 8, 9, 1, 2, 3, 4, 6][idx.min(7)]
}

/// 原版 `getSmallYo`（小游，按年，演纪上元积年 2637+年，3 年/宫）。
pub fn get_small_yo(year: i64) -> i64 {
    let a = 2637 + year + if year < 0 { 1 } else { 0 };
    let idx = (mod_js(mod_js(a, 240), 24) / 3) as usize;
    [1, 2, 3, 4, 6, 7, 8, 9][idx.min(7)]
}

/// 原版 `normOptionSex`。
fn norm_option_sex(sex: &Value) -> &'static str {
    let female = sex.as_i64() == Some(0) || sex.as_str() == Some("女");
    if female { "女" } else { "男" }
}

/// 原版 `normalizePalace`：四维宫折算为所辖地支。
fn normalize_palace(palace: &str) -> &str {
    match palace {
        "巽" => "辰",
        "坤" => "申",
        "艮" => "丑",
        "乾" => "亥",
        other => other,
    }
}

/// 原版 `calcJiyuan`：纪元（仅年/月/日计）。
fn calc_jiyuan(style: i64, acc_num: i64) -> String {
    if style != 0 && style != 1 && style != 2 {
        return String::new();
    }
    let m360 = mod_js(acc_num, 360);
    let mut ji_num = if acc_num % 360 == 1 { 1 } else { m360 / 60 + 1 };
    let mut yuan_num = mod_js(mod_js(mod_js(acc_num, 360), 72), 24) / 3;
    if yuan_num == 0 {
        yuan_num = 1;
    }
    if ji_num > 6 {
        ji_num -= 6;
    }
    if yuan_num > 6 {
        yuan_num -= 6;
    }
    let cnum: Vec<char> = "一二三四五六".chars().collect();
    let ji = cnum.get((ji_num - 1).max(0) as usize).copied().unwrap_or('一');
    let yuan = cnum.get((yuan_num - 1).max(0) as usize).copied().unwrap_or('一');
    format!("第{ji}纪第{yuan}元")
}

/// 原版 `buildPalaceMarks`：二十八神落九宫/十六宫/十二支标记。
pub fn build_palace_marks(pan: &Value) -> Value {
    let field = |key: &str| -> String { pan.get(key).map(text).unwrap_or("").to_string() };
    let marks: Vec<(&str, String)> = vec![
        ("太乙", field("taiyiPalace")),
        ("文昌", field("skyeyes")),
        ("太岁", field("taishui")),
        ("合神", field("hegod")),
        ("计神", field("jigod")),
        ("始击", field("sf")),
        ("定目", field("se")),
        ("君基", field("kingbase")),
        ("臣基", field("officerbase")),
        ("民基", field("pplbase")),
        ("四神", field("fgd")),
        ("天乙", field("skyyi")),
        ("地乙", field("earthyi")),
        ("直符", field("zhifu")),
        ("飞符", field("flyfu")),
        ("主大", field("homeGeneralPalace")),
        ("主参", field("homeVGenPalace")),
        ("客大", field("awayGeneralPalace")),
        ("客参", field("awayVGenPalace")),
        ("定大", field("setGeneralPalace")),
        ("定参", field("setVGenPalace")),
        ("五福", field("wufuPalace")),
        ("帝符", field("kingfu")),
        ("太尊", field("taijun")),
        ("飞鸟", field("flybird")),
        ("三风", field("threewindPalace")),
        ("五风", field("fivewindPalace")),
        ("八风", field("eightwindPalace")),
        ("大游", field("bigyoPalace")),
        ("小游", field("smyoPalace")),
    ];

    let mut map16: Vec<(String, Vec<String>)> = GONG16_ORDER
        .iter()
        .map(|g| (g.to_string(), Vec::new()))
        .collect();
    map16.push(("中".to_string(), Vec::new()));
    let mut map12: Vec<(String, Vec<String>)> = DI_ZHI
        .iter()
        .map(|b| (b.to_string(), Vec::new()))
        .collect();

    for (label, palace) in &marks {
        if palace.is_empty() {
            continue;
        }
        if let Some(slot) = map16.iter_mut().find(|(g, _)| g == palace) {
            slot.1.push((*label).to_string());
        }
        let branch = normalize_palace(palace);
        if let Some(slot) = map12.iter_mut().find(|(b, _)| b == branch) {
            slot.1.push((*label).to_string());
        }
    }

    let marks_json: Vec<Value> = marks
        .iter()
        .map(|(label, palace)| json!({"label": label, "palace": palace}))
        .collect();
    let palace16: Vec<Value> = map16
        .iter()
        .map(|(palace, items)| json!({"palace": palace, "items": items}))
        .collect();
    let branch12: Vec<Value> = map12
        .iter()
        .map(|(branch, items)| json!({"branch": branch, "items": items}))
        .collect();

    json!({"marks": marks_json, "palace16": palace16, "branch12": branch12})
}

/// 原版 `getTaiyiStyleLabel`。
pub fn get_taiyi_style_label(value: i64) -> String {
    TAIYI_STYLE_OPTIONS
        .iter()
        .find(|(v, _)| *v as i64 == value)
        .map(|(_, label)| (*label).to_string())
        .unwrap_or_else(|| value.to_string())
}

/// 原版 `getTaiyiAccumLabel`。
pub fn get_taiyi_accum_label(value: i64) -> String {
    TAIYI_ACCUM_OPTIONS
        .iter()
        .find(|(v, _)| *v as i64 == value)
        .map(|(_, label)| (*label).to_string())
        .unwrap_or_else(|| value.to_string())
}

/// 原版 `getTaiyiMethodSource`。
pub fn get_taiyi_method_source(value: i64) -> String {
    TAIYI_METHOD_SOURCE_OPTIONS
        .iter()
        .find(|(v, _)| *v as i64 == value)
        .map(|(_, source)| (*source).to_string())
        .unwrap_or_default()
}

/// 原版 `calcTaiyiPanFromKintaiyi`：太乙排盘主函数。
///
/// `date`/`time` 为公历钟表时间字符串（`YYYY-MM-DD` / `HH:mm:ss`），
/// `nongli` 为农历四柱输入（缺字段按原版 `||` 语义回落），
/// `sex` 为命法性别原值（`0`/`"女"` 为女，其余为男）。
pub fn calc_taiyi_pan(
    date: &str,
    time: &str,
    nongli: &Value,
    style: i64,
    tn: i64,
    sex: &Value,
) -> Result<Value, String> {
    calc_taiyi_pan_with_options(date, time, nongli, style, tn, sex, "pillar", "sync")
}

/// v3.17.0 支持 `year_bound`（`"pillar"` / `"lunar"`）与 `day_const`（`"sync"` / `"literal"`）的太乙排盘主函数。
pub fn calc_taiyi_pan_with_options(
    date: &str,
    time: &str,
    nongli: &Value,
    style: i64,
    tn: i64,
    sex: &Value,
    year_bound: &str,
    day_const: &str,
) -> Result<Value, String> {
    let parts = DateParts::parse(date, time)
        .ok_or_else(|| format!("太乙排盘需要合法日期/时间：{date} {time}"))?;
    let style_for_pan = if style == 5 { 3 } else { style };
    let tn_for_pan = if style == 5 { 0 } else { tn };
    let eff_year_bound = if style != 5 && year_bound == "lunar" {
        "lunar"
    } else {
        "pillar"
    };
    let eff_day_const = if day_const == "literal" {
        "literal"
    } else {
        "sync"
    };
    let sex_label = norm_option_sex(sex);

    let gz = build_ganzhi(nongli);
    let current_jie = extract_current_jieqi(nongli);
    let yin_yang = get_yin_yang(
        style_for_pan,
        &current_jie,
        &safe_first_char(&gz.2),
        &safe_second_char(&gz.3),
    );
    let acc_num = get_acc_num(
        style_for_pan,
        tn_for_pan,
        &parts,
        nongli,
        eff_year_bound,
        eff_day_const,
    );
    let kook = get_kook(acc_num, yin_yang);
    let kook_num = kook["num"].as_i64().unwrap_or(0);

    let taishui = get_tai_sui(style_for_pan, &gz);
    let hegod = get_he_god(&taishui);
    let jigod = get_ji_god(yin_yang, &taishui);
    let skyeyes_table: &[&str; 72] = if yin_yang == "阳" { &SKYEYES_YANG } else { &SKYEYES_YIN };
    let skyeyes = skyeyes_table.get((kook_num - 1).max(0) as usize).copied().unwrap_or("");
    let derived_sf = derive_shiji(skyeyes, &jigod);
    let sf = if !derived_sf.is_empty() {
        derived_sf
    } else {
        SF_LIST
            .get((kook_num - 1).max(0) as usize)
            .copied()
            .unwrap_or("")
            .to_string()
    };
    let taiyi_num = get_taiyi_num(yin_yang, kook_num);
    let taiyi_palace = num2gong(taiyi_num);
    let se = get_se(skyeyes, &hegod, &taishui);

    let cal = find_cal_row(yin_yang, kook_num);
    let home_cal = cal[0];
    let away_cal = if !sf.is_empty() {
        let v = count_suan_from_mu(&sf, &taiyi_palace);
        if v != 0 { v } else { cal[1] }
    } else {
        cal[1]
    };
    let set_cal = if !se.is_empty() {
        let v = count_suan_from_mu(&se, &taiyi_palace);
        if v != 0 { v } else { cal[2] }
    } else {
        cal[2]
    };
    let home_general = get_home_general(yin_yang, kook_num);
    let away_general = away_general_of(away_cal);
    let set_general = get_set_general(set_cal);
    let home_vgen = get_v_gen(home_general);
    let away_vgen = get_v_gen(away_general);
    let set_vgen = get_v_gen(set_general);

    let kingbase = get_king_base(acc_num);
    let officerbase = get_cycle_value(&OFFICER_BASE, kook_num);
    let ppl_rot = rotate_from(&DI_ZHI, "申");
    let ppl_refs: Vec<&str> = ppl_rot.iter().map(|s| s.as_str()).collect();
    let pplbase = get_cycle_value(&ppl_refs, kook_num);
    let fgd = get_cycle_value(&FOUR_GOD, kook_num);
    let skyyi = get_cycle_value(&SKY_YI, kook_num);
    let earthyi = get_cycle_value(&EARTH_YI, kook_num);
    let zhifu = get_cycle_value(&ZHI_FU, kook_num);
    let flyfu = get_fly_fu(acc_num);

    let taiyi_year = taiyi_year_of(&parts, nongli, eff_year_bound);
    let wufu_num = get_wufu(taiyi_year);
    let threewind_num = get_three_wind(acc_num);
    let fivewind_num = get_five_wind(acc_num);
    let eightwind_num = get_eight_wind(acc_num);
    let bigyo_num = get_big_yo(taiyi_year);
    let smyo_num = get_small_yo(taiyi_year);

    let lunar_text = format!(
        "{}年{}{}{}",
        non_empty_text(nongli, "year"),
        if nongli.get("leap").map(|v| v.as_bool().unwrap_or(false)).unwrap_or(false) {
            "闰"
        } else {
            ""
        },
        non_empty_text(nongli, "month"),
        non_empty_text(nongli, "day")
    );
    let method_label = if style == 5 {
        "命法不适用".to_string()
    } else {
        get_taiyi_accum_label(tn_for_pan)
    };
    let method_source = if style == 5 {
        "命法不适用".to_string()
    } else {
        get_taiyi_method_source(tn_for_pan)
    };
    let jiyuan_by_year = if style_for_pan == 0 {
        calc_jiyuan(0, acc_num)
    } else {
        calc_jiyuan(
            0,
            get_acc_num(0, tn_for_pan, &parts, nongli, eff_year_bound, eff_day_const),
        )
    };

    let mut map = serde_json::Map::new();
    let mut put = |key: &str, value: Value| {
        map.insert(key.to_string(), value);
    };
    put("style", json!(style));
    put("styleForPan", json!(style_for_pan));
    put("tn", json!(tn));
    put("tnForPan", json!(tn_for_pan));
    put("sex", json!(sex_label));
    put("zhao", json!(if sex_label == "女" { "坤造" } else { "乾造" }));
    put("dateStr", json!(date));
    put("timeStr", json!(time));
    put("realSunTime", json!(non_empty_text(nongli, "birth")));
    put("lunarText", json!(lunar_text));
    put("jiedelta", json!(non_empty_text(nongli, "jiedelta")));
    put("jieqi", json!(current_jie));
    put(
        "ganzhi",
        json!({
            "year": gz.0,
            "month": gz.1,
            "day": gz.2,
            "time": gz.3,
            "minute": gz.4,
        }),
    );
    put("accNum", json!(acc_num));
    put("jiyuan", json!(calc_jiyuan(style_for_pan, acc_num)));
    put("jiyuanByYear", json!(jiyuan_by_year));
    put("kook", kook);
    put("taishui", json!(taishui));
    put("hegod", json!(hegod));
    put("jigod", json!(jigod));
    put("sf", json!(sf));
    put("skyeyes", json!(skyeyes));
    put("se", json!(se));
    put("taiyiNum", json!(taiyi_num));
    put("taiyiPalace", json!(taiyi_palace));
    put("homeCal", json!(home_cal));
    put("awayCal", json!(away_cal));
    put("setCal", json!(set_cal));
    put("homeGeneral", json!(home_general));
    put("homeVGen", json!(home_vgen));
    put("awayGeneral", json!(away_general));
    put("awayVGen", json!(away_vgen));
    put("setGeneral", json!(set_general));
    put("setVGen", json!(set_vgen));
    put("kingbase", json!(kingbase));
    put("officerbase", json!(officerbase));
    put("pplbase", json!(pplbase));
    put("fgd", json!(fgd));
    put("skyyi", json!(skyyi));
    put("earthyi", json!(earthyi));
    put("zhifu", json!(zhifu));
    put("flyfu", json!(flyfu));
    put("wufuNum", json!(wufu_num));
    put("wufuPalace", json!(num2gong(wufu_num)));
    put("kingfu", json!(get_king_fu(acc_num)));
    put("taijun", json!(get_tai_jun(acc_num)));
    put("flybird", json!(get_fly_bird(acc_num)));
    put("threewindNum", json!(threewind_num));
    put("threewindPalace", json!(num2gong(threewind_num)));
    put("fivewindNum", json!(fivewind_num));
    put("fivewindPalace", json!(num2gong(fivewind_num)));
    put("eightwindNum", json!(eightwind_num));
    put("eightwindPalace", json!(num2gong(eightwind_num)));
    put("bigyoNum", json!(bigyo_num));
    put("bigyoPalace", json!(num2gong(bigyo_num)));
    put("smyoNum", json!(smyo_num));
    put("smyoPalace", json!(num2gong(smyo_num)));
    put("homeGeneralPalace", json!(num2gong(home_general)));
    put("homeVGenPalace", json!(num2gong(home_vgen)));
    put("awayGeneralPalace", json!(num2gong(away_general)));
    put("awayVGenPalace", json!(num2gong(away_vgen)));
    put("setGeneralPalace", json!(num2gong(set_general)));
    put("setVGenPalace", json!(num2gong(set_vgen)));
    put(
        "options",
        json!({
            "styleLabel": get_taiyi_style_label(style),
            "methodLabel": method_label,
            "methodSource": method_source,
            "accumLabel": get_taiyi_accum_label(tn_for_pan),
            "sexLabel": sex_label,
        }),
    );
    let mut pan = Value::Object(map);

    let marks = build_palace_marks(&pan);
    pan["palaceMarks"] = marks["marks"].clone();
    pan["palace16"] = marks["palace16"].clone();
    pan["branch12"] = marks["branch12"].clone();
    Ok(pan)
}
