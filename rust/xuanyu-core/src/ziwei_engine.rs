use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

// 1900-2050 年标准中国农历编码表 (与 CAS / 紫金山天文台标准一致)
pub const LUNAR_INFO: [u32; 151] = [
    0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
    0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
    0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
    0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
    0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
    0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5d0, 0x14573, 0x052d0, 0x0a9a8, 0x0e950, 0x06aa0,
    0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
    0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b5a0, 0x195a6,
    0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
    0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0,
    0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
    0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
    0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
    0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
    0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
    0x14b63,
];

pub use crate::shared_primitives::{BRANCHES, STEMS};

pub const LUNAR_MONTH_NAMES: [&str; 12] = [
    "正月", "二月", "三月", "四月", "五月", "六月",
    "七月", "八月", "九月", "十月", "冬月", "腊月",
];

pub const LUNAR_DAY_NAMES: [&str; 30] = [
    "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];

pub const HOUSES: [&str; 12] = [
    "命宫", "兄弟宫", "夫妻宫", "子女宫", "财帛宫", "疾厄宫",
    "迁移宫", "交友宫", "官禄宫", "田宅宫", "福德宫", "父母宫",
];

pub const CHANGSHENG_12: [&str; 12] = [
    "长生", "沐浴", "冠带", "临官", "帝旺", "衰",
    "病", "死", "墓", "绝", "胎", "养",
];

// 六十甲子纳音
pub const NA_YIN: [&str; 60] = [
    "海中金", "海中金", "炉中火", "炉中火", "大林木", "大林木", "路旁土", "路旁土", "剑锋金", "剑锋金",
    "山头火", "山头火", "涧下水", "涧下水", "城头土", "城头土", "白蜡金", "白蜡金", "杨柳木", "杨柳木",
    "井泉水", "井泉水", "屋上土", "屋上土", "霹雳火", "霹雳火", "松柏木", "松柏木", "长流水", "长流水",
    "砂中金", "砂中金", "山下火", "山下火", "平地木", "平地木", "壁上土", "壁上土", "金箔金", "金箔金",
    "覆灯火", "覆灯火", "天河水", "天河水", "大驿土", "大驿土", "钗钏金", "钗钏金", "桑柘木", "桑柘木",
    "大溪水", "大溪水", "砂中土", "砂中土", "天上火", "天上火", "石榴木", "石榴木", "大海水", "大海水",
];

// 嵌入星阙端官方静态规则数据表
static STARS_MAIN_JSON: &str = include_str!("ziwei_data/ziweistarsmain.json");
static STARS_YEAR_GAN_JSON: &str = include_str!("ziwei_data/ziweiyeargan.json");
static STARS_YEAR_ZI_JSON: &str = include_str!("ziwei_data/ziweiyearzi.json");
static STARS_MONTH_JSON: &str = include_str!("ziwei_data/ziweimonth.json");
static STARS_TIME_ZI_JSON: &str = include_str!("ziwei_data/ziweitimezi.json");
static STARS_HUOLIN_JSON: &str = include_str!("ziwei_data/ziweihuolin.json");
static _STARS_SMALL_JSON: &str = include_str!("ziwei_data/ziweismallstars.json");
static STARS_JIANG_JSON: &str = include_str!("ziwei_data/ziweijiang.json");
static _STARS_ZU_JSON: &str = include_str!("ziwei_data/ziweizu.json");
static STARS_DOU_JSON: &str = include_str!("ziwei_data/ziweidou.json");
static STARS_XIAOXIAN_JSON: &str = include_str!("ziwei_data/ziweixiaoxian.json");
static STARS_LIGHT_JSON: &str = include_str!("ziwei_data/ziweistarlight.json");
static SIHUA_JSON: &str = include_str!("ziwei_data/ziweisihua.json");
static GE_JSON: &str = include_str!("ziwei_data/ziweige.json");

#[inline]
pub fn stem_index(stem: &str) -> usize {
    STEMS.iter().position(|&s| s == stem).unwrap_or(0)
}

#[inline]
pub fn branch_index(branch: &str) -> usize {
    BRANCHES.iter().position(|&b| b == branch).unwrap_or(0)
}

#[inline]
pub fn is_yang_stem(stem: &str) -> bool {
    stem_index(stem) % 2 == 0
}

#[inline]
pub fn is_yang_branch(b_idx: usize) -> bool {
    b_idx % 2 == 0
}

// 农历基本月份天数
fn get_lunar_leap_month(year: i32) -> u32 {
    if year < 1900 || year > 2050 {
        return 0;
    }
    LUNAR_INFO[(year - 1900) as usize] & 0xf
}

fn get_lunar_leap_days(year: i32) -> u32 {
    if get_lunar_leap_month(year) == 0 {
        return 0;
    }
    if (LUNAR_INFO[(year - 1900) as usize] & 0x10000) != 0 {
        30
    } else {
        29
    }
}

fn get_lunar_month_days(year: i32, month: u32) -> u32 {
    if year < 1900 || year > 2050 || month < 1 || month > 12 {
        return 30;
    }
    if (LUNAR_INFO[(year - 1900) as usize] & (0x10000 >> month)) != 0 {
        30
    } else {
        29
    }
}

fn get_lunar_year_days(year: i32) -> u32 {
    if year < 1900 || year > 2050 {
        return 365;
    }
    let mut sum = 0;
    for m in 1..=12 {
        sum += get_lunar_month_days(year, m);
    }
    if get_lunar_leap_month(year) > 0 {
        sum += get_lunar_leap_days(year);
    }
    sum
}

// 儒略日编号 JDN
fn gregorian_to_jdn(year: i32, month: u32, day: u32) -> i64 {
    let a = (14 - month as i32) / 12;
    let y = year + 4800 - a;
    let m = month as i32 + 12 * a - 3;
    day as i64 + (153 * m as i64 + 2) / 5 + 365 * y as i64 + y as i64 / 4 - y as i64 / 100 + y as i64 / 400 - 32045
}

pub struct LunarResult {
    pub lunar_year: i32,
    pub lunar_month: u32,
    pub lunar_day: u32,
    pub is_leap: bool,
    pub month_name: &'static str,
    pub day_name: &'static str,
    pub year_gan: &'static str,
    pub year_zi: &'static str,
    pub month_gan: &'static str,
    pub month_zi: &'static str,
    pub day_gan: &'static str,
    pub day_zi: &'static str,
    pub jdn: i64,
}

// 公历转农历 (1900-2050 高精度)
pub fn solar_to_lunar(solar_year: i32, solar_month: u32, solar_day: u32) -> LunarResult {
    let jdn = gregorian_to_jdn(solar_year, solar_month, solar_day);
    // 1900-01-31 JDN = 2415051
    let mut offset = (jdn - 2415051) as i32;

    let mut lunar_year = 1900;
    let mut days_in_year = 0;

    while lunar_year <= 2050 && offset > 0 {
        days_in_year = get_lunar_year_days(lunar_year) as i32;
        offset -= days_in_year;
        lunar_year += 1;
    }

    if offset < 0 {
        offset += days_in_year;
        lunar_year -= 1;
    }

    let leap = get_lunar_leap_month(lunar_year);
    let mut lunar_month = 1;
    let mut is_leap = false;

    for m in 1..=12 {
        let normal_days = get_lunar_month_days(lunar_year, m) as i32;
        if offset < normal_days {
            lunar_month = m;
            is_leap = false;
            break;
        }
        offset -= normal_days;

        if leap == m {
            let leap_days = get_lunar_leap_days(lunar_year) as i32;
            if offset < leap_days {
                lunar_month = m;
                is_leap = true;
                break;
            }
            offset -= leap_days;
        }
    }

    let lunar_day = (offset + 1) as u32;

    // 年干支 (以正月初一换年，对齐星阙端/Java ZiWeiChart)
    let y_offset = (((lunar_year - 4) % 60 + 60) % 60) as usize;
    let year_gan = STEMS[y_offset % 10];
    let year_zi = BRANCHES[y_offset % 12];

    // 日干支
    let day_offset = (((jdn + 49) % 60 + 60) % 60) as usize;
    let day_gan = STEMS[day_offset % 10];
    let day_zi = BRANCHES[day_offset % 12];

    // 月干支
    let m_gan_base = ((y_offset % 5) * 2 + 2) % 10;
    let m_gan_idx = (m_gan_base + (lunar_month as usize - 1)) % 10;
    let m_zi_idx = (lunar_month as usize + 1) % 12; // 正月寅(2)
    let month_gan = STEMS[m_gan_idx];
    let month_zi = BRANCHES[m_zi_idx];

    let m_idx = (lunar_month.saturating_sub(1) % 12) as usize;
    let month_name = LUNAR_MONTH_NAMES[m_idx];
    let d_idx = (lunar_day.saturating_sub(1) % 30) as usize;
    let day_name = LUNAR_DAY_NAMES[d_idx];

    LunarResult {
        lunar_year,
        lunar_month,
        lunar_day,
        is_leap,
        month_name,
        day_name,
        year_gan,
        year_zi,
        month_gan,
        month_zi,
        day_gan,
        day_zi,
        jdn,
    }
}

// 时支换算
pub fn hour_to_branch(hour: u32) -> &'static str {
    match hour {
        23 | 0 => "子",
        1 | 2 => "丑",
        3 | 4 => "寅",
        5 | 6 => "卯",
        7 | 8 => "辰",
        9 | 10 => "巳",
        11 | 12 => "午",
        13 | 14 => "未",
        15 | 16 => "申",
        17 | 18 => "酉",
        19 | 20 => "戌",
        21 | 22 => "亥",
        _ => "子",
    }
}

// 时干换算 (五鼠遁)
pub fn hour_to_ganzhi(day_stem: &str, time_branch: &str) -> (&'static str, &'static str) {
    let d_idx = stem_index(day_stem);
    let t_idx = branch_index(time_branch);
    let start = (d_idx % 5) * 2;
    let stem = STEMS[(start + t_idx) % 10];
    let branch = BRANCHES[t_idx];
    (stem, branch)
}

// 60甲子纳音五行
pub fn get_nayin_element(ganzi: &str) -> &'static str {
    for (i, &item) in NA_YIN.iter().enumerate() {
        let s = STEMS[i % 10];
        let b = BRANCHES[i % 12];
        if ganzi.starts_with(s) && ganzi.ends_with(b) {
            if item.contains("水") {
                return "水";
            } else if item.contains("木") {
                return "木";
            } else if item.contains("金") {
                return "金";
            } else if item.contains("土") {
                return "土";
            } else if item.contains("火") {
                return "火";
            }
        }
    }
    "水"
}

// 紫微星定位算法 (与星阙端 setupZiWeiPos 100% 对齐)
pub fn ziwei_pos(day: u32, ju: u32) -> usize {
    let q = day / ju;
    let r = day % ju;
    let (bu, shang) = if r == 0 {
        (0, q)
    } else {
        (ju - r, q + 1)
    };
    let base = (2 + (shang as i32 - 1)) % 12; // 寅(2)起
    if bu % 2 == 0 {
        ((base + bu as i32) % 12 + 12) as usize % 12
    } else {
        ((base - bu as i32) % 12 + 12) as usize % 12
    }
}

// 天府星定位算法 (关于寅申轴对称)
pub fn tianfu_pos(ziwei_idx: usize) -> usize {
    (4 - ziwei_idx as i32 + 24) as usize % 12
}

// ── 传本/流派选项（与 web/src/platform/ziwei/ziweiOptions.ts 同义） ──────────

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LateZi {
    ZiChu,
    ZiZheng,
    MidnightSplit,
    Dual,
    QuanshuHai,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LeapMonth {
    MidSplit,
    Next,
    Prev,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum YearBoundary {
    Lunar11,
    Lichun,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TianmaBasis {
    Month,
    Year,
}

/// 紫微传本参数。默认值 = 本仓既有盘面口径（未拨动开关时字节不变）。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ZiWeiOptions {
    pub time_alg: u8,
    pub late_zi: LateZi,
    pub leap_month: LeapMonth,
    pub year_boundary: YearBoundary,
    pub tianma_basis: TianmaBasis,
    pub chart_type: u8,
}

impl Default for ZiWeiOptions {
    fn default() -> Self {
        Self {
            time_alg: 1,
            late_zi: LateZi::ZiZheng,
            leap_month: LeapMonth::MidSplit,
            year_boundary: YearBoundary::Lunar11,
            tianma_basis: TianmaBasis::Year,
            chart_type: 1,
        }
    }
}

impl LateZi {
    pub fn as_str(self) -> &'static str {
        match self {
            LateZi::ZiChu => "zi_chu",
            LateZi::ZiZheng => "zi_zheng",
            LateZi::MidnightSplit => "midnight_split",
            LateZi::Dual => "dual",
            LateZi::QuanshuHai => "quanshu_hai",
        }
    }
}

impl LeapMonth {
    pub fn as_str(self) -> &'static str {
        match self {
            LeapMonth::MidSplit => "mid_split",
            LeapMonth::Next => "next",
            LeapMonth::Prev => "prev",
        }
    }
}

impl YearBoundary {
    pub fn as_str(self) -> &'static str {
        match self {
            YearBoundary::Lunar11 => "lunar_1_1",
            YearBoundary::Lichun => "lichun",
        }
    }
}

impl TianmaBasis {
    pub fn as_str(self) -> &'static str {
        match self {
            TianmaBasis::Month => "month",
            TianmaBasis::Year => "year",
        }
    }
}

impl ZiWeiOptions {
    /// 回显到 `chart.engineOptions`（字段顺序与 TS 一致）。
    pub fn to_json(&self) -> Value {
        json!({
            "timeAlg": self.time_alg,
            "lateZi": self.late_zi.as_str(),
            "leapMonth": self.leap_month.as_str(),
            "yearBoundary": self.year_boundary.as_str(),
            "tianmaBasis": self.tianma_basis.as_str(),
            "chartType": self.chart_type,
        })
    }
}

fn ziwei_option_error(key: &str, value: &Value, expected: &str) -> String {
    let shown = serde_json::to_string(value).unwrap_or_else(|_| value.to_string());
    format!("紫微传本参数非法：{key}={shown}（允许值：{expected}）")
}

/// 与 TS `pickRaw` 同义：缺省/null/空串视为未传。
fn pick_raw<'a>(source: &'a Value, key: &str) -> Option<&'a Value> {
    match source.get(key) {
        None | Some(Value::Null) => None,
        Some(Value::String(s)) if s.is_empty() => None,
        Some(value) => Some(value),
    }
}

/// 兼容两种落点：`params.options.<key>` 优先于 `params.<key>`（同 TS）。
fn option_raw<'a>(params: &'a Value, key: &str) -> Option<&'a Value> {
    params
        .get("options")
        .filter(|value| value.is_object())
        .and_then(|nested| pick_raw(nested, key))
        .or_else(|| pick_raw(params, key))
}

/// TS `Number(value)` 的常见子集：数值、数值字符串、布尔。
fn number_like(value: &Value) -> Option<f64> {
    match value {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse::<f64>().ok(),
        Value::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
        _ => None,
    }
}

fn string_key(value: &Value) -> String {
    match value {
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}

fn parse_time_alg(value: &Value) -> Result<u8, String> {
    match number_like(value) {
        Some(n) if n == 0.0 => Ok(0),
        Some(n) if n == 1.0 => Ok(1),
        _ => Err(ziwei_option_error("timeAlg", value, "0=真太阳时 / 1=直接时间")),
    }
}

fn parse_late_zi(value: &Value) -> Result<LateZi, String> {
    match string_key(value).as_str() {
        "zi_chu" | "zichu" => Ok(LateZi::ZiChu),
        "zi_zheng" | "zizheng" => Ok(LateZi::ZiZheng),
        "midnight_split" => Ok(LateZi::MidnightSplit),
        "dual" => Ok(LateZi::Dual),
        "quanshu_hai" => Ok(LateZi::QuanshuHai),
        // 原版 'global'＝沿用全局日界；本仓无全局日界，落回 0 点换日。
        "global" => Ok(LateZi::ZiZheng),
        _ => Err(ziwei_option_error(
            "lateZi",
            value,
            "zi_chu / zi_zheng / midnight_split / dual / quanshu_hai",
        )),
    }
}

fn parse_leap_month(value: &Value) -> Result<LeapMonth, String> {
    match string_key(value).as_str() {
        "mid_split" => Ok(LeapMonth::MidSplit),
        "next" | "next_month" => Ok(LeapMonth::Next),
        "prev" | "prev_month" => Ok(LeapMonth::Prev),
        _ => Err(ziwei_option_error(
            "leapMonth",
            value,
            "mid_split / next(next_month) / prev(prev_month)",
        )),
    }
}

fn parse_year_boundary(value: &Value) -> Result<YearBoundary, String> {
    match string_key(value).as_str() {
        "lunar_1_1" | "lunar" => Ok(YearBoundary::Lunar11),
        "lichun" => Ok(YearBoundary::Lichun),
        _ => Err(ziwei_option_error("yearBoundary", value, "lunar_1_1 / lichun")),
    }
}

fn parse_tianma_basis(value: &Value) -> Result<TianmaBasis, String> {
    match string_key(value).as_str() {
        "month" | "month_horse" => Ok(TianmaBasis::Month),
        "year" | "year_horse" => Ok(TianmaBasis::Year),
        _ => Err(ziwei_option_error("tianmaBasis", value, "month / year")),
    }
}

fn parse_chart_type(value: &Value) -> Result<u8, String> {
    match number_like(value) {
        Some(n) if n == 0.0 => Ok(0),
        Some(n) if n == 1.0 => Ok(1),
        _ => Err(ziwei_option_error("chartType", value, "0=三合盘 / 1=四化盘")),
    }
}

/// 读取并校验传本选项；非法值 fail-closed（不静默回退默认值）。
pub fn read_ziwei_engine_options(params: &Value) -> Result<ZiWeiOptions, String> {
    let mut options = ZiWeiOptions::default();
    if let Some(value) = option_raw(params, "timeAlg") {
        options.time_alg = parse_time_alg(value)?;
    }
    if let Some(value) = option_raw(params, "lateZi") {
        options.late_zi = parse_late_zi(value)?;
    }
    if let Some(value) = option_raw(params, "leapMonth") {
        options.leap_month = parse_leap_month(value)?;
    }
    if let Some(value) = option_raw(params, "yearBoundary") {
        options.year_boundary = parse_year_boundary(value)?;
    }
    if let Some(value) = option_raw(params, "tianmaBasis") {
        options.tianma_basis = parse_tianma_basis(value)?;
    }
    if let Some(value) = option_raw(params, "chartType") {
        options.chart_type = parse_chart_type(value)?;
    }
    Ok(options)
}

/// 年支三合马（`tianmaBasis='year'` 时只出这一颗「天马」，与年支表「年马」同位）。
const YEAR_TIANMA: [&str; 12] = [
    "寅", "亥", "申", "巳", "寅", "亥", "申", "巳", "寅", "亥", "申", "巳",
];

/// 1900–2050 年立春日（2 月），逐字取自 lunar-javascript 的节气表。
const LICHUN_FEB_DAY: [u8; 151] = [
    4, 4, 5, 5, 5, 4, 5, 5, 5, 4, 5, 5, 5, 4, 4, 5, 5, 4, 4, 5, 5, 4, 4, 5, 5, 4, 4, 5, 5, 4,
    4, 5, 5, 4, 4, 5, 5, 4, 4, 5, 5, 4, 4, 5, 5, 4, 4, 4, 5, 4, 4, 4, 5, 4, 4, 4, 5, 4, 4, 4,
    5, 4, 4, 4, 5, 4, 4, 4, 5, 4, 4, 4, 5, 4, 4, 4, 5, 4, 4, 4, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4,
    4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3, 4, 4,
    4, 3, 4, 4, 4, 3, 4, 4, 4, 3, 4, 4, 4, 3, 4, 4, 4, 3, 4, 4, 4, 3, 4, 4, 4, 3, 4, 4, 4, 3,
    3,
];

fn lichun_feb_day(year: i32) -> Option<u32> {
    if !(1900..=2050).contains(&year) {
        return None;
    }
    Some(LICHUN_FEB_DAY[(year - 1900) as usize] as u32)
}

fn ganzhi_index(gan_idx: usize, zhi_idx: usize) -> usize {
    for n in 0..60 {
        if n % 10 == gan_idx && n % 12 == zhi_idx {
            return n;
        }
    }
    0
}

/// 六十甲子序 → 年界选项下的有效年柱索引。
fn effective_year_indices(
    year: i32,
    month: u32,
    day: u32,
    boundary: YearBoundary,
    lunar: &LunarResult,
) -> Result<(usize, usize), String> {
    match boundary {
        YearBoundary::Lunar11 => Ok((stem_index(lunar.year_gan), branch_index(lunar.year_zi))),
        YearBoundary::Lichun => {
            // lunar-javascript `getYearInGanZhiByLiChun` 按立春「日期」换年（非时分）。
            let lichun_day = lichun_feb_day(year).ok_or_else(|| {
                format!("紫微年界=立春：{year} 年超出 1900–2050 农历表域，无法判定立春")
            })?;
            let ganzhi_year = if (month, day) >= (2, lichun_day) { year } else { year - 1 };
            let offset = (((ganzhi_year - 4) % 60 + 60) % 60) as usize;
            Ok((offset % 10, offset % 12))
        }
    }
}

/// 与 JS `Math.round` 同义（.5 向 +∞）。
fn js_round(value: f64) -> f64 {
    (value + 0.5).floor()
}

// ── 民用时刻 / 真太阳时 ──────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct CivilTime {
    year: i32,
    month: u32,
    day: u32,
    hour: u32,
    minute: u32,
    second: u32,
}

/// Howard Hinnant `days_from_civil`（前推格里高利历，UTC 日序）。
fn days_from_civil(year: i32, month: u32, day: u32) -> i64 {
    let y = if month <= 2 { year as i64 - 1 } else { year as i64 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = ((month as i64) + 9) % 12;
    let doy = (153 * mp + 2) / 5 + day as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

fn civil_from_days(days: i64) -> (i32, u32, u32) {
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    ((if m <= 2 { y + 1 } else { y }) as i32, m as u32, d as u32)
}

fn civil_to_epoch_seconds(civil: &CivilTime) -> i64 {
    days_from_civil(civil.year, civil.month, civil.day) * 86400
        + civil.hour as i64 * 3600
        + civil.minute as i64 * 60
        + civil.second as i64
}

fn epoch_seconds_to_civil(seconds: i64) -> CivilTime {
    let days = seconds.div_euclid(86400);
    let rem = seconds.rem_euclid(86400);
    let (year, month, day) = civil_from_days(days);
    CivilTime {
        year,
        month,
        day,
        hour: (rem / 3600) as u32,
        minute: ((rem % 3600) / 60) as u32,
        second: (rem % 60) as u32,
    }
}

fn add_civil_days(civil: &CivilTime, days: i64) -> CivilTime {
    let (year, month, day) = civil_from_days(days_from_civil(civil.year, civil.month, civil.day) + days);
    CivilTime { year, month, day, ..*civil }
}

fn format_civil(civil: &CivilTime) -> String {
    format!(
        "{}-{:02}-{:02} {:02}:{:02}:{:02}",
        civil.year, civil.month, civil.day, civil.hour, civil.minute, civil.second
    )
}

/// NOAA / Meeus 均时差（分钟），与 `offlineAstroMath.calcEquationOfTime` 逐式一致。
fn equation_of_time_minutes(utc_ms: f64) -> f64 {
    let jd = utc_ms / 86_400_000.0 + 2_440_587.5;
    let t = (jd - 2_451_545.0) / 36_525.0;
    let rad = std::f64::consts::PI / 180.0;
    let l0 = (280.46646 + 36000.76983 * t + 0.0003032 * t * t) % 360.0;
    let m = 357.52911 + 35999.05029 * t - 0.0001537 * t * t;
    let e = 0.016708634 - 0.000042037 * t - 0.0000001267 * t * t;
    let eps0 = 23.43929111 - (46.8150 * t + 0.00059 * t * t - 0.001813 * t * t * t) / 3600.0;
    let y = ((eps0 / 2.0) * rad).tan();
    let y2 = y * y;
    let sin2_l0 = (2.0 * l0 * rad).sin();
    let sin_m = (m * rad).sin();
    let cos2_l0 = (2.0 * l0 * rad).cos();
    let sin4_l0 = (4.0 * l0 * rad).sin();
    let sin2_m = (2.0 * m * rad).sin();
    let eot_rad = y2 * sin2_l0 - 2.0 * e * sin_m + 4.0 * e * y2 * sin_m * cos2_l0
        - 0.5 * y2 * y2 * sin4_l0
        - 1.25 * e * e * sin2_m;
    (eot_rad / rad) * 4.0
}

/// 经度：数值、`118.45`、`118e27`（东经 118°27′）等写法（同 `parseBaziLongitude`）。
fn parse_bazi_longitude(value: Option<&Value>) -> Option<f64> {
    let value = value?;
    match value {
        Value::Number(n) => n.as_f64().filter(|v| v.is_finite() && v.abs() <= 180.0),
        Value::String(s) => {
            let text = s.trim().to_lowercase();
            if text.is_empty() {
                return None;
            }
            let parsed = parse_compass_longitude(&text)
                .or_else(|| text.parse::<f64>().ok())?;
            if parsed.is_finite() && parsed.abs() <= 180.0 {
                Some(parsed)
            } else {
                None
            }
        }
        _ => None,
    }
}

fn parse_compass_longitude(text: &str) -> Option<f64> {
    let bytes = text.as_bytes();
    if bytes.is_empty() || !bytes[0].is_ascii_digit() {
        return None;
    }
    let mut i = 0;
    while i < bytes.len() && (bytes[i].is_ascii_digit() || bytes[i] == b'.') {
        i += 1;
    }
    let degrees: f64 = text[..i].parse().ok()?;
    if i >= bytes.len() {
        return None;
    }
    let sign = match bytes[i] {
        b'e' | b'n' => 1.0,
        b'w' | b's' => -1.0,
        _ => return None,
    };
    let rest = &text[i + 1..];
    let minutes: f64 = if rest.is_empty() {
        0.0
    } else {
        rest.parse().ok()?
    };
    Some(sign * (degrees + minutes / 60.0))
}

/// 时区小时数（同 `parseBaziZoneHours`：数值原样；字符串取数值前缀；缺省 +8）。
fn parse_bazi_zone_hours(value: Option<&Value>) -> f64 {
    match value {
        Some(Value::Number(n)) => n.as_f64().unwrap_or(8.0),
        Some(Value::String(s)) => {
            if s.is_empty() {
                return 8.0;
            }
            if let Some(hours) = parse_zone_prefix(s) {
                return hours;
            }
            s.parse::<f64>()
                .ok()
                .filter(|v| v.is_finite())
                .unwrap_or(8.0)
        }
        _ => 8.0,
    }
}

fn parse_zone_prefix(text: &str) -> Option<f64> {
    let bytes = text.as_bytes();
    if bytes.is_empty() {
        return None;
    }
    let mut i = 0;
    let mut sign = 1.0;
    if bytes[i] == b'+' {
        i += 1;
    } else if bytes[i] == b'-' {
        sign = -1.0;
        i += 1;
    }
    let start = i;
    while i < bytes.len() && i - start < 2 && bytes[i].is_ascii_digit() {
        i += 1;
    }
    if i == start {
        return None;
    }
    let hours: f64 = text[start..i].parse().ok()?;
    let mut j = i;
    if j < bytes.len() && bytes[j] == b':' {
        j += 1;
    }
    let minutes: f64 = if j + 2 <= bytes.len()
        && bytes[j].is_ascii_digit()
        && bytes[j + 1].is_ascii_digit()
    {
        text[j..j + 2].parse().ok()?
    } else {
        0.0
    };
    Some(sign * (hours + minutes / 60.0))
}

/// 真太阳时校正（同 `adjustBaziSolarParts`，timeAlg=0）。
fn adjust_bazi_solar_parts(input: &CivilTime, zone_hours: f64, longitude: f64) -> CivilTime {
    let wall_seconds = civil_to_epoch_seconds(input);
    let utc_ms = wall_seconds as f64 * 1000.0 - zone_hours * 3_600_000.0;
    let longitude_seconds = (longitude - zone_hours * 15.0) * 4.0 * 60.0;
    let eot_seconds = equation_of_time_minutes(utc_ms) * 60.0;
    epoch_seconds_to_civil(wall_seconds + js_round(longitude_seconds + eot_seconds) as i64)
}

// 星曜结构体
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StarItem {
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub starlight: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sihua: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sihua_starlight: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HouseItem {
    pub name: String,
    pub ganzi: String,
    pub branch: String,
    pub phase: String,
    pub is_life: bool,
    pub is_body: bool,
    pub direction: [u32; 2],
    pub small_direction: Vec<u32>,
    pub stars_main: Vec<StarItem>,
    pub stars_assist: Vec<StarItem>,
    pub stars_evil: Vec<StarItem>,
    pub stars_others_good: Vec<StarItem>,
    pub stars_others_bad: Vec<StarItem>,
    pub stars_small: Vec<StarItem>,
    pub stars: Vec<String>,
}

/// 权威紫微斗数完整排盘推算 (1:1 严格对齐星阙端)。
///
/// 传本选项从 `params.options.<key>`（优先）或 `params.<key>` 读取；非法值 fail-closed。
/// `lateZi='dual'` 时返回「当日盘」并把「次日盘」挂在 `chart.dualAlt` / 顶层 `dualAlt`。
pub fn compute_ziwei(params: &Value) -> Result<Value, String> {
    let options = read_ziwei_engine_options(params)?;

    if options.late_zi == LateZi::Dual {
        let mut day_options = options.clone();
        day_options.late_zi = LateZi::ZiZheng;
        let mut next_options = options.clone();
        next_options.late_zi = LateZi::ZiChu;

        let mut day = compute_ziwei_with_options(params, &day_options)?;
        let mut next = compute_ziwei_with_options(params, &next_options)?;

        let differ = day["chart"]["ziweiIndex"] != next["chart"]["ziweiIndex"]
            || day["chart"]["lifeHouseIndex"] != next["chart"]["lifeHouseIndex"]
            || day["chart"]["nongli"]["dayInt"] != next["chart"]["nongli"]["dayInt"];
        let labels = json!(["当日盘", "次日盘"]);

        let next_chart = {
            let chart = next
                .get_mut("chart")
                .and_then(Value::as_object_mut)
                .ok_or_else(|| "紫微双盘：次日盘缺少 chart".to_string())?;
            chart.insert("dualLabels".into(), labels.clone());
            Value::Object(chart.clone())
        };

        if let Some(chart) = day.get_mut("chart").and_then(Value::as_object_mut) {
            if differ {
                chart.insert("dualAlt".into(), next_chart.clone());
                chart.insert("dualLabels".into(), labels);
            }
            chart.insert("dualAvailable".into(), json!(differ));
            chart.insert("lateZi".into(), json!("dual"));
        }
        if differ {
            if let Some(obj) = day.as_object_mut() {
                obj.insert("dualAlt".into(), next_chart);
            }
        }
        return Ok(day);
    }

    compute_ziwei_with_options(params, &options)
}

fn compute_ziwei_with_options(
    params: &Value,
    options: &ZiWeiOptions,
) -> Result<Value, String> {
    let date_str = params.get("date").and_then(|v| v.as_str()).unwrap_or("2000-01-01");
    let time_str = params.get("time").and_then(|v| v.as_str()).unwrap_or("12:00:00");
    let gender_param = params.get("gender").and_then(|v| {
        if v.is_boolean() {
            Some(if v.as_bool().unwrap() { "male" } else { "female" })
        } else if v.is_number() {
            Some(if v.as_i64().unwrap_or(1) != 0 { "male" } else { "female" })
        } else {
            v.as_str()
        }
    }).unwrap_or("male");

    let is_male = gender_param == "male" || gender_param == "乾造" || gender_param == "男" || gender_param == "1";

    // 解析公历日期
    let d_parts: Vec<&str> = date_str.split(|c| c == '-' || c == '/').collect();
    let s_year: i32 = d_parts.get(0).and_then(|s| s.parse().ok()).unwrap_or(2000);
    let s_month: u32 = d_parts.get(1).and_then(|s| s.parse().ok()).unwrap_or(1).clamp(1, 12);
    let s_day: u32 = d_parts.get(2).and_then(|s| s.parse().ok()).unwrap_or(1).clamp(1, 31);

    let t_parts: Vec<&str> = time_str.split(':').collect();
    let s_hour: u32 = t_parts.get(0).and_then(|s| s.parse().ok()).unwrap_or(12);
    let s_minute: u32 = t_parts.get(1).and_then(|s| s.parse().ok()).unwrap_or(0);
    let s_second: u32 = t_parts.get(2).and_then(|s| s.parse().ok()).unwrap_or(0);

    let mut civil = CivilTime {
        year: s_year,
        month: s_month,
        day: s_day,
        hour: s_hour,
        minute: s_minute,
        second: s_second,
    };

    // timeAlg=0：真太阳时（经度+均时差）；缺经度如实回退并记录原因。
    let mut time_alg_applied = false;
    let mut time_alg_fallback_reason: Option<&'static str> = None;
    if options.time_alg == 0 {
        let longitude = parse_bazi_longitude(params.get("lon"))
            .or_else(|| parse_bazi_longitude(params.get("gpsLon")))
            .or_else(|| parse_bazi_longitude(params.get("longitude")));
        match longitude {
            Some(lon) => {
                let zone = parse_bazi_zone_hours(params.get("zone"));
                civil = adjust_bazi_solar_parts(&civil, zone, lon);
                time_alg_applied = true;
            }
            None => time_alg_fallback_reason = Some("missing_longitude"),
        }
    }

    // 展示用「计算时刻」＝仅经 timeAlg 校正后的民用时刻（不含子初换日的日期进位）。
    let apparent_civil = civil;

    // lateZi：23 点子时段的换日口径。
    let mut time_stem_day_shift = 0u8;
    let mut late_zi_advanced_day = false;
    if civil.hour == 23 {
        match options.late_zi {
            LateZi::ZiChu => {
                civil = add_civil_days(&civil, 1);
                late_zi_advanced_day = true;
            }
            LateZi::MidnightSplit => time_stem_day_shift = 1,
            _ => {}
        }
    }

    if options.year_boundary == YearBoundary::Lichun && !(1900..=2050).contains(&civil.year) {
        return Err(format!(
            "紫微年界=立春：{} 年超出 1900–2050 农历表域，无法判定立春",
            civil.year
        ));
    }

    // 农历精准推算（timeAlg/子初换日后的日期在此统一消费）
    let lunar = solar_to_lunar(civil.year, civil.month, civil.day);
    let zhuo_hai = options.late_zi == LateZi::QuanshuHai && civil.hour == 23;
    let pillar_time_branch = hour_to_branch(civil.hour);
    let pillar_time_idx = branch_index(pillar_time_branch);
    // 时干 (五鼠遁)；夜子时折中档用次日日干起子时；照《全书》四柱时柱仍作子时。
    let time_day_stem_idx = if time_stem_day_shift == 1 {
        let n = ganzhi_index(stem_index(lunar.day_gan), branch_index(lunar.day_zi));
        (n + 1) % 10
    } else {
        stem_index(lunar.day_gan)
    };
    let time_stem_idx = ((time_day_stem_idx % 5) * 2 + pillar_time_idx) % 10;
    let time_ganzi = format!("{}{}", STEMS[time_stem_idx], pillar_time_branch);
    // 照《全书》(quanshu_hai)：23 点段安星时支作亥，不换日。
    let time_branch = if zhuo_hai { "亥" } else { pillar_time_branch };
    let time_idx = branch_index(time_branch);

    // yearBoundary：正月初一（农历年）或 立春（按立春日期换年，同 lunar-javascript）。
    let (year_gan_idx, year_zi_idx) = effective_year_indices(
        civil.year,
        civil.month,
        civil.day,
        options.year_boundary,
        &lunar,
    )?;
    let year_gan = STEMS[year_gan_idx];
    let year_zi = BRANCHES[year_zi_idx];
    let year_polar = is_yang_stem(year_gan);
    let is_clockwise = (year_polar && is_male) || (!year_polar && !is_male);

    // leapMonth：mid_split 十六起归下月（默认）/ next 整月归下月 / prev 整月归上月（不改月序）。
    let mut calc_month = lunar.lunar_month;
    if lunar.is_leap {
        match options.leap_month {
            LeapMonth::Next => calc_month += 1,
            LeapMonth::MidSplit if lunar.lunar_day >= 16 => calc_month += 1,
            _ => {}
        }
    }

    // 1. 五虎遁起寅宫干
    let wuhu_start = match year_gan {
        "甲" | "己" => "丙",
        "乙" | "庚" => "戊",
        "丙" | "辛" => "庚",
        "丁" | "壬" => "壬",
        _ => "甲",
    };
    let wuhu_start_idx = stem_index(wuhu_start);

    // 十二宫天干分配 (0=子, 1=丑, 2=寅, ..., 11=亥)
    let mut palace_stems: [&str; 12] = [""; 12];
    palace_stems[0] = STEMS[(wuhu_start_idx + 10) % 10]; // 子
    palace_stems[1] = STEMS[(wuhu_start_idx + 11) % 10]; // 丑
    for i in 2..12 {
        palace_stems[i] = STEMS[(wuhu_start_idx + i - 2) % 10];
    }

    // 2. 安命身宫
    let loc = 2 + calc_month as i32 - 1; // 寅(2)起正月
    let life_house_idx = ((loc - time_idx as i32) % 12 + 12) as usize % 12;
    let body_house_idx = ((loc + time_idx as i32) % 12 + 12) as usize % 12;

    // 3. 定五行局 (命宫干支六十甲子纳音)
    let life_ganzi = format!("{}{}", palace_stems[life_house_idx], BRANCHES[life_house_idx]);
    let nayin_el = get_nayin_element(&life_ganzi);
    let (wuxing_ju, wuxing_ju_text) = match nayin_el {
        "水" => (2, "水二局"),
        "木" => (3, "木三局"),
        "金" => (4, "金四局"),
        "土" => (5, "土五局"),
        _ => (6, "火六局"),
    };

    // 4. 定长生起宫 (水土申/木亥/金巳/火寅)
    let cs_start = match wuxing_ju {
        2 => 8,  // 水: 申
        3 => 11, // 木: 亥
        4 => 5,  // 金: 巳
        5 => 8,  // 土: 申 (水土同宫)
        _ => 2,  // 火: 寅
    };

    // 5. 定紫微星与天府星
    let ziwei_idx = ziwei_pos(lunar.lunar_day, wuxing_ju);
    let tianfu_idx = tianfu_pos(ziwei_idx);

    // 加载星阙端 JSON 规则字典
    let stars_main_rule: Value = serde_json::from_str(STARS_MAIN_JSON).unwrap_or_default();
    let stars_year_gan_rule: Value = serde_json::from_str(STARS_YEAR_GAN_JSON).unwrap_or_default();
    let stars_year_zi_rule: Value = serde_json::from_str(STARS_YEAR_ZI_JSON).unwrap_or_default();
    let stars_month_rule: Value = serde_json::from_str(STARS_MONTH_JSON).unwrap_or_default();
    let stars_time_zi_rule: Value = serde_json::from_str(STARS_TIME_ZI_JSON).unwrap_or_default();
    let stars_huolin_rule: Value = serde_json::from_str(STARS_HUOLIN_JSON).unwrap_or_default();
    let stars_jiang_rule: Value = serde_json::from_str(STARS_JIANG_JSON).unwrap_or_default();
    let _stars_dou_rule: Value = serde_json::from_str(STARS_DOU_JSON).unwrap_or_default();
    let stars_xiaoxian_rule: Value = serde_json::from_str(STARS_XIAOXIAN_JSON).unwrap_or_default();
    let stars_light_rule: Value = serde_json::from_str(STARS_LIGHT_JSON).unwrap_or_default();
    let sihua_rule: Value = serde_json::from_str(SIHUA_JSON).unwrap_or_default();
    let _ge_rule: Value = serde_json::from_str(GE_JSON).unwrap_or_default();

    // 生年四化 (禄权科忌)
    let cur_sihua: Vec<&str> = sihua_rule.get("gan")
        .and_then(|g| g.get(year_gan))
        .and_then(|arr| arr.as_array())
        .map(|arr| arr.iter().filter_map(|v| v.as_str()).collect())
        .unwrap_or_default();

    let sihua_types = ["禄", "权", "科", "忌"];

    // 辅助星曜装饰函数
    let decorate_star = |name: &str, house_branch: &str| -> StarItem {
        let base_name = if name.starts_with('副') { &name[3..] } else { name };
        let starlight = stars_light_rule.get(base_name)
            .and_then(|obj| obj.get(house_branch))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let mut sihua = None;
        let mut sihua_starlight = None;
        for (idx, &target_star) in cur_sihua.iter().enumerate() {
            if target_star == base_name {
                let h_name = sihua_types[idx];
                sihua = Some(h_name.to_string());
                let h_key = format!("化{}", h_name);
                sihua_starlight = stars_light_rule.get(&h_key)
                    .and_then(|obj| obj.get(house_branch))
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());
                break;
            }
        }

        StarItem {
            name: name.to_string(),
            starlight,
            sihua,
            sihua_starlight,
        }
    };

    // 初始化 12 宫
    let mut houses: Vec<HouseItem> = Vec::with_capacity(12);
    let mut star_house_indices: HashMap<String, usize> = HashMap::new();

    for i in 0..12 {
        let branch = BRANCHES[i];
        let p_ganzi = format!("{}{}", palace_stems[i], branch);

        // 长生十二神
        let phase_idx = if is_clockwise {
            (i as i32 - cs_start as i32 + 24) % 12
        } else {
            (cs_start as i32 - i as i32 + 24) % 12
        } as usize;
        let phase = CHANGSHENG_12[phase_idx].to_string();

        // 宫名
        let delta = i as i32 - life_house_idx as i32;
        let name_idx = if delta <= 0 {
            (-delta) as usize
        } else {
            (12 - delta) as usize
        };
        let p_name = HOUSES[name_idx].to_string();

        // 大限区间
        let direction = if is_clockwise {
            if name_idx == 0 {
                [wuxing_ju, wuxing_ju + 9]
            } else {
                [10 * (12 - name_idx as u32) + wuxing_ju, 10 * (12 - name_idx as u32) + wuxing_ju + 9]
            }
        } else {
            [10 * name_idx as u32 + wuxing_ju, 10 * name_idx as u32 + wuxing_ju + 9]
        };

        houses.push(HouseItem {
            name: p_name,
            ganzi: p_ganzi,
            branch: branch.to_string(),
            phase,
            is_life: i == life_house_idx,
            is_body: i == body_house_idx,
            direction,
            small_direction: Vec::new(),
            stars_main: Vec::new(),
            stars_assist: Vec::new(),
            stars_evil: Vec::new(),
            stars_others_good: Vec::new(),
            stars_others_bad: Vec::new(),
            stars_small: Vec::new(),
            stars: Vec::new(),
        });
    }

    // 6. 十四主星安星
    if let Some(north) = stars_main_rule.get("north").and_then(|v| v.as_object()) {
        for (star_name, step_val) in north {
            let step = step_val.as_i64().unwrap_or(0) as i32;
            let h_idx = ((ziwei_idx as i32 + step) % 12 + 12) as usize % 12;
            let item = decorate_star(star_name, BRANCHES[h_idx]);
            houses[h_idx].stars_main.push(item);
            houses[h_idx].stars.push(star_name.clone());
            star_house_indices.insert(star_name.clone(), h_idx);
        }
    }

    if let Some(south) = stars_main_rule.get("south").and_then(|v| v.as_object()) {
        for (star_name, step_val) in south {
            let step = step_val.as_i64().unwrap_or(0) as i32;
            let h_idx = ((tianfu_idx as i32 + step) % 12 + 12) as usize % 12;
            let item = decorate_star(star_name, BRANCHES[h_idx]);
            houses[h_idx].stars_main.push(item);
            houses[h_idx].stars.push(star_name.clone());
            star_house_indices.insert(star_name.clone(), h_idx);
        }
    }

    // 7. 年干系星 (禄存/擎羊/陀罗/魁钺/天官/天福/天厨/截空)
    if let Some(obj) = stars_year_gan_rule.as_object() {
        for (star_name, def) in obj {
            let s_type = def.get("type").and_then(|v| v.as_i64()).unwrap_or(3);
            if let Some(pos) = def.get("pos").and_then(|p| p.get(year_gan)).and_then(|v| v.as_str()) {
                if pos.chars().count() == 2 {
                    // 截空双星逐支判断
                    for (b_sub, ch) in pos.chars().enumerate() {
                        let ch_str = ch.to_string();
                        let b_idx = branch_index(&ch_str);
                        let is_fu = is_yang_branch(b_idx) != year_polar;
                        let full_name = if is_fu { format!("副{}", star_name) } else { star_name.clone() };
                        let item = decorate_star(&full_name, BRANCHES[b_idx]);
                        if s_type == 1 {
                            houses[b_idx].stars_assist.push(item);
                        } else if s_type == 2 {
                            houses[b_idx].stars_evil.push(item);
                        } else if s_type == 4 {
                            houses[b_idx].stars_others_bad.push(item);
                        } else {
                            houses[b_idx].stars_others_good.push(item);
                        }
                        houses[b_idx].stars.push(full_name.clone());
                        if b_sub == 0 {
                            star_house_indices.insert(star_name.clone(), b_idx);
                        }
                    }
                } else {
                    let b_idx = branch_index(pos);
                    let item = decorate_star(star_name, BRANCHES[b_idx]);
                    if s_type == 1 {
                        houses[b_idx].stars_assist.push(item);
                    } else if s_type == 2 {
                        houses[b_idx].stars_evil.push(item);
                    } else if s_type == 4 {
                        houses[b_idx].stars_others_bad.push(item);
                    } else {
                        houses[b_idx].stars_others_good.push(item);
                    }
                    houses[b_idx].stars.push(star_name.clone());
                    star_house_indices.insert(star_name.clone(), b_idx);
                }
            }
        }
    }

    // 8. 天才与天寿
    let tiancai_idx = (life_house_idx + year_zi_idx) % 12;
    houses[tiancai_idx].stars_others_good.push(decorate_star("天才", BRANCHES[tiancai_idx]));
    houses[tiancai_idx].stars.push("天才".to_string());
    star_house_indices.insert("天才".to_string(), tiancai_idx);

    let tianshou_idx = (body_house_idx + year_zi_idx) % 12;
    houses[tianshou_idx].stars_others_good.push(decorate_star("天寿", BRANCHES[tianshou_idx]));
    houses[tianshou_idx].stars.push("天寿".to_string());
    star_house_indices.insert("天寿".to_string(), tianshou_idx);

    // 9. 年支系星 (年马/天空/天哭/天虚/龙池/凤阁/红鸾/天喜/孤寡等)
    if let Some(obj) = stars_year_zi_rule.as_object() {
        for (star_name, def) in obj {
            // year 档「年马」与年支三合马同位，跳过以免同盘两颗马星。
            if star_name == "年马" && options.tianma_basis == TianmaBasis::Year {
                continue;
            }
            let s_type = def.get("type").and_then(|v| v.as_i64()).unwrap_or(3);
            if let Some(pos) = def.get("pos").and_then(|p| p.get(year_zi)).and_then(|v| v.as_str()) {
                let b_idx = branch_index(pos);
                let item = decorate_star(star_name, BRANCHES[b_idx]);
                if s_type == 1 {
                    houses[b_idx].stars_assist.push(item);
                } else if s_type == 2 {
                    houses[b_idx].stars_evil.push(item);
                } else if s_type == 4 {
                    houses[b_idx].stars_others_bad.push(item);
                } else {
                    houses[b_idx].stars_others_good.push(item);
                }
                houses[b_idx].stars.push(star_name.clone());
                star_house_indices.insert(star_name.clone(), b_idx);
            }
        }
    }

    // 10. 生月系星 (左辅/右弼/天刑/天姚/解神/天巫/天月/阴煞/天马)
    let month_key = LUNAR_MONTH_NAMES[calc_month.saturating_sub(1) as usize % 12];
    if let Some(obj) = stars_month_rule.as_object() {
        for (star_name, def) in obj {
            // year 档跳过生月「天马」，下面按年支单独置一颗。
            if star_name == "天马" && options.tianma_basis == TianmaBasis::Year {
                continue;
            }
            let s_type = def.get("type").and_then(|v| v.as_i64()).unwrap_or(3);
            if let Some(pos) = def.get("pos").and_then(|p| p.get(month_key)).and_then(|v| v.as_str()) {
                let b_idx = branch_index(pos);
                let item = decorate_star(star_name, BRANCHES[b_idx]);
                if s_type == 1 {
                    houses[b_idx].stars_assist.push(item);
                } else if s_type == 2 {
                    houses[b_idx].stars_evil.push(item);
                } else if s_type == 4 {
                    houses[b_idx].stars_others_bad.push(item);
                } else {
                    houses[b_idx].stars_others_good.push(item);
                }
                houses[b_idx].stars.push(star_name.clone());
                star_house_indices.insert(star_name.clone(), b_idx);
            }
        }
    }
    // 年支起天马：只在 year 档补这一颗（month 档已由生月系置「天马」）。
    if options.tianma_basis == TianmaBasis::Year {
        let b_idx = branch_index(YEAR_TIANMA[year_zi_idx]);
        houses[b_idx]
            .stars_assist
            .push(decorate_star("天马", BRANCHES[b_idx]));
        houses[b_idx].stars.push("天马".to_string());
        star_house_indices.insert("天马".to_string(), b_idx);
    }

    // 11. 生时系星 (文昌/文曲/地劫/地空/台辅/封诰)
    if let Some(obj) = stars_time_zi_rule.as_object() {
        for (star_name, def) in obj {
            let s_type = def.get("type").and_then(|v| v.as_i64()).unwrap_or(3);
            if let Some(pos) = def.get("pos").and_then(|p| p.get(time_branch)).and_then(|v| v.as_str()) {
                let b_idx = branch_index(pos);
                let item = decorate_star(star_name, BRANCHES[b_idx]);
                if s_type == 1 {
                    houses[b_idx].stars_assist.push(item);
                } else if s_type == 2 {
                    houses[b_idx].stars_evil.push(item);
                } else if s_type == 4 {
                    houses[b_idx].stars_others_bad.push(item);
                } else {
                    houses[b_idx].stars_others_good.push(item);
                }
                houses[b_idx].stars.push(star_name.clone());
                star_house_indices.insert(star_name.clone(), b_idx);
            }
        }
    }

    // 12. 火星与铃星 (三合起时)
    let triad_key = match year_zi {
        "寅" | "午" | "戌" => "寅午戌",
        "申" | "子" | "辰" => "申子辰",
        "巳" | "酉" | "丑" => "巳酉丑",
        _ => "亥卯未",
    };
    if let Some(triad_obj) = stars_huolin_rule.get(triad_key) {
        for star_name in &["火星", "铃星"] {
            if let Some(pos) = triad_obj.get(star_name).and_then(|p| p.get(time_branch)).and_then(|v| v.as_str()) {
                let b_idx = branch_index(pos);
                let item = decorate_star(star_name, BRANCHES[b_idx]);
                houses[b_idx].stars_evil.push(item);
                houses[b_idx].stars.push(star_name.to_string());
                star_house_indices.insert(star_name.to_string(), b_idx);
            }
        }
    }

    // 13. 生日系星 (三台/八座/恩光/天贵)
    if let Some(&zf_idx) = star_house_indices.get("左辅") {
        let st_idx = (zf_idx + lunar.lunar_day as usize + 11) % 12;
        houses[st_idx].stars_others_good.push(decorate_star("三台", BRANCHES[st_idx]));
        houses[st_idx].stars.push("三台".to_string());
    }
    if let Some(&yb_idx) = star_house_indices.get("右弼") {
        let bz_idx = ((yb_idx as i32 - lunar.lunar_day as i32 + 37) % 12 + 12) as usize % 12;
        houses[bz_idx].stars_others_good.push(decorate_star("八座", BRANCHES[bz_idx]));
        houses[bz_idx].stars.push("八座".to_string());
    }
    if let Some(&wc_idx) = star_house_indices.get("文昌") {
        let eg_idx = (wc_idx + lunar.lunar_day as usize + 10) % 12;
        houses[eg_idx].stars_others_good.push(decorate_star("恩光", BRANCHES[eg_idx]));
        houses[eg_idx].stars.push("恩光".to_string());
    }
    if let Some(&wq_idx) = star_house_indices.get("文曲") {
        let tg_idx = (wq_idx + lunar.lunar_day as usize + 10) % 12;
        houses[tg_idx].stars_others_good.push(decorate_star("天贵", BRANCHES[tg_idx]));
        houses[tg_idx].stars.push("天贵".to_string());
    }

    // 14. 旬空 (有效年柱口径；yearBoundary=lichun 时必须用立春年柱)
    let y_gz_idx = ganzhi_index(year_gan_idx, year_zi_idx);
    let xun_start_branch = (y_gz_idx - (y_gz_idx % 10)) % 12;
    let xun_empty_branches = [
        (xun_start_branch + 10) % 12,
        (xun_start_branch + 11) % 12,
    ];
    for &b_idx in &xun_empty_branches {
        let is_fu = is_yang_branch(b_idx) != year_polar;
        let star_name = if is_fu { "副旬空" } else { "旬空" };
        houses[b_idx].stars_others_bad.push(decorate_star(star_name, BRANCHES[b_idx]));
        houses[b_idx].stars.push(star_name.to_string());
    }

    // 15. 博士十二神 (起禄存)
    if let Some(&lc_idx) = star_house_indices.get("禄存") {
        let bosi_names = [
            "博士", "力士", "青龙", "小耗", "将军", "奏书",
            "飞廉", "喜神", "病符", "大耗", "伏兵", "官符",
        ];
        for (i, &b_name) in bosi_names.iter().enumerate() {
            let b_idx = if is_clockwise {
                (lc_idx + i) % 12
            } else {
                ((lc_idx as i32 - i as i32 + 24) % 12 + 12) as usize % 12
            };
            houses[b_idx].stars_small.push(decorate_star(b_name, BRANCHES[b_idx]));
            houses[b_idx].stars.push(b_name.to_string());
        }
    }

    // 16. 将前十二神 (三合起将星)
    if let Some(jiang_obj) = stars_jiang_rule.get(triad_key).and_then(|v| v.as_object()) {
        for (star_name, pos_val) in jiang_obj {
            if let Some(pos) = pos_val.as_str() {
                let b_idx = branch_index(pos);
                houses[b_idx].stars_small.push(decorate_star(star_name, BRANCHES[b_idx]));
                houses[b_idx].stars.push(star_name.clone());
            }
        }
    }

    // 17. 岁前十二神 (太岁起岁建)
    let taisui_names = [
        "岁建", "晦气", "丧门", "贯索", "官符", "小耗",
        "岁破", "龙德", "白虎", "天德", "吊客", "病符",
    ];
    for (i, &t_name) in taisui_names.iter().enumerate() {
        let b_idx = (year_zi_idx + i) % 12;
        houses[b_idx].stars_small.push(decorate_star(t_name, BRANCHES[b_idx]));
        houses[b_idx].stars.push(t_name.to_string());
    }

    // 18. 天伤与天使 (天伤交友宫命-7，天使疾厄宫命-5)
    let tianshang_idx = ((life_house_idx as i32 - 7) % 12 + 12) as usize % 12;
    houses[tianshang_idx].stars_others_bad.push(decorate_star("天伤", BRANCHES[tianshang_idx]));
    houses[tianshang_idx].stars.push("天伤".to_string());

    let tianshi_idx = ((life_house_idx as i32 - 5) % 12 + 12) as usize % 12;
    houses[tianshi_idx].stars_others_bad.push(decorate_star("天使", BRANCHES[tianshi_idx]));
    houses[tianshi_idx].stars.push("天使".to_string());

    // 19. 小限推算 (1..100 岁)
    if let Some(xx_start_str) = stars_xiaoxian_rule.get(triad_key).and_then(|v| v.as_str()) {
        let xx_start = branch_index(xx_start_str);
        for age in 1..=100 {
            let k = (age - 1) % 12;
            let idx = if is_male {
                (xx_start + k) % 12
            } else {
                ((xx_start as i32 - k as i32 + 24) % 12 + 12) as usize % 12
            };
            houses[idx].small_direction.push(age as u32);
        }
    }

    // 20. 命主、身主、子斗、斗君
    let life_master_map: HashMap<&str, &str> = [
        ("子", "贪狼"), ("丑", "巨门"), ("寅", "禄存"), ("卯", "文曲"),
        ("辰", "廉贞"), ("巳", "武曲"), ("午", "破军"), ("未", "武曲"),
        ("申", "廉贞"), ("酉", "文曲"), ("戌", "禄存"), ("亥", "巨门"),
    ].into_iter().collect();

    let body_master_map: HashMap<&str, &str> = [
        ("子", "火星"), ("丑", "天相"), ("寅", "天梁"), ("卯", "天同"),
        ("辰", "文昌"), ("巳", "天机"), ("午", "火星"), ("未", "天相"),
        ("申", "天梁"), ("酉", "天同"), ("戌", "文昌"), ("亥", "天机"),
    ].into_iter().collect();

    let life_master = life_master_map.get(BRANCHES[life_house_idx]).copied().unwrap_or("禄存");
    let body_master = body_master_map.get(year_zi).copied().unwrap_or("天相");

    let zidou_idx = ((time_idx as i32 - (calc_month as i32 - 1)) % 12 + 24) as usize % 12;
    let zidou = BRANCHES[zidou_idx];
    let doujun = BRANCHES[(zidou_idx + year_zi_idx) % 12];

    // 21. 格局识别 (Pattern Detection)
    let trine_set: HashSet<usize> = [
        life_house_idx,
        (life_house_idx + 4) % 12,
        ((life_house_idx as i32 - 4 + 12) % 12) as usize,
        (life_house_idx + 6) % 12,
    ].into_iter().collect();

    let mut patterns: Vec<Value> = Vec::new();

    // 快速命中经典格局
    let has_in_ming = |s: &str| star_house_indices.get(s).copied() == Some(life_house_idx);
    let has_in_trine = |s: &str| star_house_indices.get(s).map(|idx| trine_set.contains(idx)).unwrap_or(false);

    if has_in_ming("紫微") && has_in_ming("天府") {
        patterns.push(json!({
            "name": "紫府同宫格",
            "category": "吉格",
            "duanyi": "紫微天府同临命垣，帝座得库，主一生富贵双全、福禄绵长。"
        }));
    }
    if has_in_trine("天府") && has_in_trine("天相") {
        patterns.push(json!({
            "name": "府相朝垣格",
            "category": "吉格",
            "duanyi": "天府天相于三方来朝命垣，仓廪充盈，衣食丰足，一生平稳得贵。"
        }));
    }
    if has_in_trine("天机") && has_in_trine("太阴") && has_in_trine("天同") && has_in_trine("天梁") {
        patterns.push(json!({
            "name": "机月同梁格",
            "category": "吉格",
            "duanyi": "天机太阴天同天梁会聚命垣三方，宜公门文教、计谋策划，安稳致贵。"
        }));
    }
    if (has_in_ming("七杀") || has_in_ming("破军") || has_in_ming("贪狼"))
        && has_in_trine("七杀") && has_in_trine("破军") && has_in_trine("贪狼")
    {
        patterns.push(json!({
            "name": "杀破狼格",
            "category": "变动",
            "duanyi": "七杀破军贪狼于三方会聚，主开创进取、敢为人先、大起大落之象。"
        }));
    }
    if has_in_ming("太阳") && has_in_ming("巨门") {
        patterns.push(json!({
            "name": "巨日同宫格",
            "category": "吉格",
            "duanyi": "太阳巨门同临寅申宫守命，光芒破暗，主名扬四海、利于博达。"
        }));
    }
    if has_in_trine("禄存") && has_in_trine("天马") {
        patterns.push(json!({
            "name": "禄马交驰格",
            "category": "吉格",
            "duanyi": "禄存天马同宫或三方拱照，主远方发财、经商遂意、动中得财。"
        }));
    }

    // 组装最终结果
    // 「计算时刻」：timeAlg 实际生效时为校正后的民用时刻；否则保持原始输入串（零回归）。
    let clock_time = format!("{} {}", date_str, time_str);
    let birth_display = if time_alg_applied {
        format_civil(&apparent_civil)
    } else {
        clock_time.clone()
    };
    let lunar_year_ganzi = format!("{}{}", lunar.year_gan, lunar.year_zi);

    let nongli_obj = json!({
        "birth": birth_display,
        "clockTime": clock_time,
        // 农历显示仍按农历年，不随 yearBoundary 被改写。
        "year": lunar_year_ganzi,
        "yearGanZi": lunar_year_ganzi,
        "month": lunar.month_name,
        "day": lunar.day_name,
        "dayInt": lunar.lunar_day,
        "monthInt": lunar.lunar_month,
        "time": time_ganzi,
        "leap": lunar.is_leap,
        // 安星实际锚（子初换日/真太阳时后）：供快照与排查核对。
        "ziweiDayInt": lunar.lunar_day,
        "ziweiMonthInt": lunar.lunar_month,
        "ziweiLeap": lunar.is_leap,
        "timeAlgApplied": time_alg_applied,
        "timeAlgFallbackReason": time_alg_fallback_reason,
        "lateZiAdvancedDay": late_zi_advanced_day,
    });

    let four_pillars_obj = json!({
        // 年柱按所选年界：lunar_1_1=农历年 / lichun=立春换年。
        "year": format!("{}{}", year_gan, year_zi),
        "month": format!("{}{}", lunar.month_gan, lunar.month_zi),
        "day": format!("{}{}", lunar.day_gan, lunar.day_zi),
        "time": time_ganzi
    });

    let houses_val = serde_json::to_value(&houses).unwrap_or(Value::Array(Vec::new()));

    let mut chart_obj = json!({
        "birth": birth_display,
        "gender": if is_male { "Male" } else { "Female" },
        "yearGan": year_gan,
        "yearZi": year_zi,
        "yearPolar": if year_polar { "Positive" } else { "Negative" },
        "timeZi": time_branch,
        "lifeHouseIndex": life_house_idx,
        "bodyHouseIndex": body_house_idx,
        "wuxingJu": wuxing_ju,
        "wuxingJuText": wuxing_ju_text,
        "ziweiIndex": ziwei_idx,
        "lifeMaster": life_master,
        "bodyMaster": body_master,
        "zidou": zidou,
        "doujun": doujun,
        "nongli": nongli_obj,
        "fourPillars": four_pillars_obj,
        "houses": houses_val,
        "patterns": patterns,
        // 传本口径回显（唯一真值来自 read_ziwei_engine_options）。
        "engineOptions": options.to_json(),
        "timeAlg": options.time_alg,
        "timeAlgApplied": time_alg_applied,
        "timeAlgFallbackReason": time_alg_fallback_reason,
        "lateZi": options.late_zi.as_str(),
        "lateZiAdvancedDay": late_zi_advanced_day,
        "leapMonth": options.leap_month.as_str(),
        "yearBoundary": options.year_boundary.as_str(),
        "tianmaBasis": options.tianma_basis.as_str(),
        "chartType": options.chart_type,
        "displayMode": if options.chart_type == 0 { "sanhe" } else { "sihua" },
    });
    if zhuo_hai {
        chart_obj["quanshuHai"] = json!(true);
    }

    Ok(json!({
        "kind": "ziwei",
        "houses": houses_val,
        "chart": chart_obj,
        // 与 TS 引擎同形的顶层口径回显（dual 时取「当日盘」档）。
        "engineOptions": options.to_json(),
        "timeAlgApplied": time_alg_applied,
        "timeAlgFallbackReason": time_alg_fallback_reason,
        "lateZiAdvancedDay": late_zi_advanced_day
    }))
}

#[cfg(test)]
mod ziwei_school_option_tests {
    use super::*;
    use serde_json::json;

    const GROUPS: [&str; 6] = [
        "starsMain",
        "starsAssist",
        "starsEvil",
        "starsOthersGood",
        "starsOthersBad",
        "starsSmall",
    ];

    fn star_branch(chart: &Value, name: &str) -> Option<String> {
        for house in chart["houses"].as_array()? {
            for group in GROUPS {
                if let Some(stars) = house.get(group).and_then(Value::as_array) {
                    if stars
                        .iter()
                        .any(|star| star.get("name").and_then(Value::as_str) == Some(name))
                    {
                        return house.get("branch").and_then(Value::as_str).map(str::to_string);
                    }
                }
            }
        }
        None
    }

    fn chart_of(params: Value) -> Value {
        compute_ziwei(&params).expect("ziwei computes")["chart"].clone()
    }

    /// 未传选项 = 显式传默认选项，且既有金标字段不变（零回归）。
    #[test]
    fn default_options_keep_legacy_chart_byte_identical() {
        let legacy = chart_of(json!({
            "date": "1950-03-12", "time": "10:30:00", "gender": "male", "zone": "+08:00"
        }));
        let explicit = chart_of(json!({
            "date": "1950-03-12", "time": "10:30:00", "gender": "male", "zone": "+08:00",
            "options": {
                "timeAlg": 1, "lateZi": "zi_zheng", "leapMonth": "mid_split",
                "yearBoundary": "lunar_1_1", "tianmaBasis": "year", "chartType": 1
            }
        }));
        // 既有 Tauri 契约测试所锁定的字段（v3.16.0 默认 tianmaBasis=year）。
        assert_eq!(legacy["yearGan"], json!("庚"));
        assert_eq!(legacy["yearZi"], json!("寅"));
        assert_eq!(legacy["timeZi"], json!("巳"));
        assert_eq!(legacy["lifeHouseIndex"], json!(9));
        assert_eq!(legacy["bodyHouseIndex"], json!(7));
        assert_eq!(legacy["wuxingJu"], json!(2));
        assert_eq!(legacy["ziweiIndex"], json!(1));
        assert_eq!(legacy["zidou"], json!("巳"));
        assert_eq!(legacy["doujun"], json!("未"));
        assert_eq!(legacy["nongli"]["year"], json!("庚寅"));
        assert_eq!(legacy["nongli"]["month"], json!("正月"));
        assert_eq!(legacy["nongli"]["day"], json!("廿四"));
        assert_eq!(legacy["birth"], json!("1950-03-12 10:30:00"));
        assert_eq!(legacy["houses"], explicit["houses"]);
        assert_eq!(legacy["fourPillars"], explicit["fourPillars"]);
        assert_eq!(legacy["patterns"], explicit["patterns"]);
        assert_eq!(
            legacy["engineOptions"],
            json!({
                "timeAlg": 1, "lateZi": "zi_zheng", "leapMonth": "mid_split",
                "yearBoundary": "lunar_1_1", "tianmaBasis": "year", "chartType": 1
            })
        );
    }

    #[test]
    fn late_zi_zichu_advances_day_and_ziwei() {
        let zheng = chart_of(json!({
            "date": "2000-01-01", "time": "23:30:00", "gender": "male",
            "options": {"lateZi": "zi_zheng"}
        }));
        let chu = chart_of(json!({
            "date": "2000-01-01", "time": "23:30:00", "gender": "male",
            "options": {"lateZi": "zi_chu"}
        }));
        assert_eq!(zheng["nongli"]["dayInt"], json!(25));
        assert_eq!(chu["nongli"]["dayInt"], json!(26));
        assert_eq!(zheng["nongli"]["lateZiAdvancedDay"], json!(false));
        assert_eq!(chu["nongli"]["lateZiAdvancedDay"], json!(true));
        assert_eq!(zheng["lifeHouseIndex"], chu["lifeHouseIndex"]);
        assert_ne!(zheng["ziweiIndex"], chu["ziweiIndex"]);
        assert_eq!(zheng["fourPillars"]["day"], json!("戊午"));
        assert_eq!(chu["fourPillars"]["day"], json!("己未"));
        assert_eq!(zheng["fourPillars"]["time"], json!("壬子"));
        assert_eq!(chu["fourPillars"]["time"], json!("甲子"));
        assert_eq!(star_branch(&zheng, "紫微").as_deref(), Some("丑"));
        assert_eq!(star_branch(&chu, "紫微").as_deref(), Some("寅"));
        // 非 23 点两档同盘。
        let noon_a = chart_of(json!({
            "date": "2000-01-01", "time": "12:00:00", "gender": "male",
            "options": {"lateZi": "zi_zheng"}
        }));
        let noon_b = chart_of(json!({
            "date": "2000-01-01", "time": "12:00:00", "gender": "male",
            "options": {"lateZi": "zi_chu"}
        }));
        assert_eq!(noon_a["houses"], noon_b["houses"]);
    }

    #[test]
    fn late_zi_midnight_split_keeps_day_pillar_but_uses_next_day_stem() {
        let split = chart_of(json!({
            "date": "2000-01-01", "time": "23:30:00", "gender": "male",
            "options": {"lateZi": "midnight_split"}
        }));
        assert_eq!(split["nongli"]["dayInt"], json!(25));
        assert_eq!(split["nongli"]["lateZiAdvancedDay"], json!(false));
        // 日柱不换，时干按次日日干（己未 → 甲子）起。
        assert_eq!(split["fourPillars"]["day"], json!("戊午"));
        assert_eq!(split["fourPillars"]["time"], json!("甲子"));
        assert_eq!(split["timeZi"], json!("子"));
        // 与默认子正档：仅时柱不同。
        let zheng = chart_of(json!({
            "date": "2000-01-01", "time": "23:30:00", "gender": "male",
            "options": {"lateZi": "zi_zheng"}
        }));
        assert_eq!(split["fourPillars"]["day"], zheng["fourPillars"]["day"]);
        assert_ne!(split["fourPillars"]["time"], zheng["fourPillars"]["time"]);
        assert_eq!(split["houses"], zheng["houses"]);
    }

    #[test]
    fn late_zi_dual_attaches_next_day_chart_only_when_different() {
        let dual = compute_ziwei(&json!({
            "date": "2000-01-01", "time": "23:30:00", "gender": "male",
            "options": {"lateZi": "dual"}
        }))
        .unwrap();
        let chart = &dual["chart"];
        assert_eq!(chart["lateZi"], json!("dual"));
        assert_eq!(chart["dualAvailable"], json!(true));
        assert_eq!(chart["dualLabels"], json!(["当日盘", "次日盘"]));
        assert_eq!(chart["ziweiIndex"], json!(1));
        assert_eq!(chart["dualAlt"]["ziweiIndex"], json!(2));
        assert_eq!(chart["dualAlt"]["nongli"]["dayInt"], json!(26));
        assert_eq!(chart["dualAlt"]["dualLabels"], json!(["当日盘", "次日盘"]));
        assert_eq!(dual["dualAlt"], chart["dualAlt"]);

        let noon = compute_ziwei(&json!({
            "date": "2000-01-01", "time": "12:00:00", "gender": "male",
            "options": {"lateZi": "dual"}
        }))
        .unwrap();
        assert_eq!(noon["chart"]["dualAvailable"], json!(false));
        assert!(noon["chart"].get("dualAlt").is_none());
        assert!(noon.get("dualAlt").is_none());
        assert_eq!(noon["chart"]["lateZi"], json!("dual"));
    }

    #[test]
    fn leap_month_basis_changes_life_ju_and_month_stars() {
        let mid = chart_of(json!({
            "date": "2023-03-25", "time": "12:00:00", "gender": "male",
            "options": {"leapMonth": "mid_split"}
        }));
        let next = chart_of(json!({
            "date": "2023-03-25", "time": "12:00:00", "gender": "male",
            "options": {"leapMonth": "next_month"}
        }));
        let prev = chart_of(json!({
            "date": "2023-03-25", "time": "12:00:00", "gender": "male",
            "options": {"leapMonth": "prev_month"}
        }));
        assert_eq!(mid["nongli"]["leap"], json!(true));
        assert_eq!(mid["nongli"]["dayInt"], json!(4));
        assert_eq!(mid["lifeHouseIndex"], json!(9));
        assert_eq!(next["lifeHouseIndex"], json!(10));
        assert_eq!(mid["wuxingJu"], json!(3));
        assert_eq!(next["wuxingJu"], json!(2));
        assert_eq!(star_branch(&mid, "左辅").as_deref(), Some("巳"));
        assert_eq!(star_branch(&next, "左辅").as_deref(), Some("午"));
        assert_eq!(star_branch(&mid, "右弼").as_deref(), Some("酉"));
        assert_eq!(star_branch(&next, "右弼").as_deref(), Some("申"));
        // prev 档与 mid_split 前半月同口径（TS 语义：不额外减月）。
        assert_eq!(prev["houses"], mid["houses"]);

        // 闰二月十六：mid_split 与 next 同归下月。
        let mid16 = chart_of(json!({
            "date": "2023-04-06", "time": "12:00:00", "gender": "male",
            "options": {"leapMonth": "mid_split"}
        }));
        let next16 = chart_of(json!({
            "date": "2023-04-06", "time": "12:00:00", "gender": "male",
            "options": {"leapMonth": "next"}
        }));
        assert_eq!(mid16["nongli"]["dayInt"], json!(16));
        assert_eq!(mid16["houses"], next16["houses"]);
    }

    #[test]
    fn year_boundary_lichun_changes_year_pillar_stars_and_xun() {
        let lunar = chart_of(json!({
            "date": "2024-02-05", "time": "12:00:00", "gender": "male",
            "options": {"yearBoundary": "lunar_1_1"}
        }));
        let lichun = chart_of(json!({
            "date": "2024-02-05", "time": "12:00:00", "gender": "male",
            "options": {"yearBoundary": "lichun"}
        }));
        assert_eq!(lunar["yearGan"], json!("癸"));
        assert_eq!(lunar["yearZi"], json!("卯"));
        assert_eq!(lichun["yearGan"], json!("甲"));
        assert_eq!(lichun["yearZi"], json!("辰"));
        assert_eq!(lunar["fourPillars"]["year"], json!("癸卯"));
        assert_eq!(lichun["fourPillars"]["year"], json!("甲辰"));
        // 农历显示仍按农历年。
        assert_eq!(lunar["nongli"]["year"], json!("癸卯"));
        assert_eq!(lichun["nongli"]["year"], json!("癸卯"));
        // 五虎遁宫干、五行局、年支系星、旬空随有效年柱改变。
        assert_eq!(lunar["houses"][2]["ganzi"], json!("甲寅"));
        assert_eq!(lichun["houses"][2]["ganzi"], json!("丙寅"));
        assert_eq!(lunar["wuxingJu"], json!(6));
        assert_eq!(lichun["wuxingJu"], json!(5));
        assert_eq!(star_branch(&lunar, "天马").as_deref(), Some("巳"));
        assert_eq!(star_branch(&lichun, "天马").as_deref(), Some("寅"));
        assert_eq!(star_branch(&lunar, "年马"), None);
        assert_eq!(star_branch(&lichun, "年马"), None);
        // 旬空：癸卯旬空在辰/巳，甲辰旬空在寅/卯。
        assert_eq!(star_branch(&lunar, "旬空").as_deref(), Some("巳"));
        assert_eq!(star_branch(&lichun, "旬空").as_deref(), Some("寅"));
        assert_eq!(
            lunar["houses"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|h| h["stars"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|s| s == "旬空" || s == "副旬空"))
                .map(|h| h["branch"].as_str().unwrap().to_string())
                .collect::<Vec<_>>(),
            vec!["辰".to_string(), "巳".to_string()]
        );
        assert_eq!(
            lichun["houses"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|h| h["stars"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|s| s == "旬空" || s == "副旬空"))
                .map(|h| h["branch"].as_str().unwrap().to_string())
                .collect::<Vec<_>>(),
            vec!["寅".to_string(), "卯".to_string()]
        );
        // 立春按「日期」换年：2024-02-03（立春前一日）仍属癸卯。
        let eve = chart_of(json!({
            "date": "2024-02-03", "time": "23:30:00", "gender": "male",
            "options": {"yearBoundary": "lichun"}
        }));
        assert_eq!(eve["yearGan"], json!("癸"));
        assert_eq!(eve["yearZi"], json!("卯"));
        // 春节后两档同盘。
        let after_lunar = chart_of(json!({
            "date": "2024-03-01", "time": "12:00:00", "gender": "male",
            "options": {"yearBoundary": "lunar_1_1"}
        }));
        let after_lichun = chart_of(json!({
            "date": "2024-03-01", "time": "12:00:00", "gender": "male",
            "options": {"yearBoundary": "lichun"}
        }));
        assert_eq!(after_lunar["houses"], after_lichun["houses"]);

        // 超出立春表域（1900–2050）显式报错，不回退农历年冒充。
        let out_of_range = compute_ziwei(&json!({
            "date": "1899-06-01", "time": "12:00:00", "gender": "male",
            "options": {"yearBoundary": "lichun"}
        }))
        .expect_err("lichun outside 1900-2050 must fail closed");
        assert!(out_of_range.contains("超出 1900–2050"), "{out_of_range}");
    }

    #[test]
    fn tianma_basis_year_uses_year_branch_horse_only() {
        let month = chart_of(json!({
            "date": "2023-02-01", "time": "12:00:00", "gender": "male",
            "options": {"tianmaBasis": "month"}
        }));
        let year = chart_of(json!({
            "date": "2023-02-01", "time": "12:00:00", "gender": "male",
            "options": {"tianmaBasis": "year"}
        }));
        assert_eq!(star_branch(&month, "年马").as_deref(), Some("巳"));
        assert_eq!(star_branch(&year, "年马"), None);
        assert_eq!(star_branch(&month, "天马").as_deref(), Some("申"));
        assert_eq!(star_branch(&year, "天马").as_deref(), Some("巳"));
    }

    #[test]
    fn time_alg_true_solar_matches_ts_and_falls_back_without_longitude() {
        let clock = chart_of(json!({
            "date": "1985-06-15", "time": "12:30:00", "gender": "male",
            "zone": "+08:00", "lon": 135, "options": {"timeAlg": 1}
        }));
        let solar = chart_of(json!({
            "date": "1985-06-15", "time": "12:30:00", "gender": "male",
            "zone": "+08:00", "lon": 135, "options": {"timeAlg": 0}
        }));
        assert_eq!(clock["timeAlgApplied"], json!(false));
        assert_eq!(solar["timeAlgApplied"], json!(true));
        assert_eq!(clock["nongli"]["timeAlgApplied"], json!(false));
        assert_eq!(solar["nongli"]["timeAlgApplied"], json!(true));
        assert_eq!(solar["nongli"]["birth"], json!("1985-06-15 13:29:39"));
        assert_eq!(clock["timeZi"], json!("午"));
        assert_eq!(solar["timeZi"], json!("未"));
        assert_ne!(clock["lifeHouseIndex"], solar["lifeHouseIndex"]);
        assert_eq!(clock["fourPillars"]["time"], json!("壬午"));
        assert_eq!(solar["fourPillars"]["time"], json!("癸未"));

        // 缺经度：不假装生效，回退钟表时间并记录原因。
        let missing = chart_of(json!({
            "date": "2000-01-01", "time": "12:00:00", "gender": "male",
            "options": {"timeAlg": 0}
        }));
        assert_eq!(missing["timeAlgApplied"], json!(false));
        assert_eq!(missing["timeAlgFallbackReason"], json!("missing_longitude"));
        assert_eq!(missing["nongli"]["timeAlgFallbackReason"], json!("missing_longitude"));
        assert_eq!(missing["nongli"]["birth"], json!("2000-01-01 12:00:00"));
        assert_eq!(
            missing["houses"],
            chart_of(json!({
                "date": "2000-01-01", "time": "12:00:00", "gender": "male"
            }))["houses"]
        );
    }

    #[test]
    fn chart_type_is_display_only() {
        let sihua = chart_of(json!({
            "date": "2000-01-01", "time": "12:00:00", "gender": "male",
            "options": {"chartType": 1}
        }));
        let sanhe = chart_of(json!({
            "date": "2000-01-01", "time": "12:00:00", "gender": "male",
            "options": {"chartType": 0}
        }));
        assert_eq!(sihua["houses"], sanhe["houses"]);
        assert_eq!(sihua["lifeHouseIndex"], sanhe["lifeHouseIndex"]);
        assert_eq!(sihua["displayMode"], json!("sihua"));
        assert_eq!(sanhe["displayMode"], json!("sanhe"));
        assert_eq!(sihua["chartType"], json!(1));
        assert_eq!(sanhe["chartType"], json!(0));
    }

    #[test]
    fn option_sources_and_aliases_follow_ts_rules() {
        // 平铺 / 嵌套两种落点都生效，嵌套优先。
        let flat = chart_of(json!({
            "date": "2000-01-01", "time": "23:30:00", "gender": "male", "lateZi": "zi_chu"
        }));
        let nested = chart_of(json!({
            "date": "2000-01-01", "time": "23:30:00", "gender": "male",
            "lateZi": "zi_zheng", "options": {"lateZi": "zi_chu"}
        }));
        assert_eq!(flat["nongli"]["dayInt"], json!(26));
        assert_eq!(nested["nongli"]["dayInt"], json!(26));
        assert_eq!(
            read_ziwei_engine_options(&json!({"options": {"leapMonth": "next_month"}}))
                .unwrap()
                .leap_month,
            LeapMonth::Next
        );
        assert_eq!(
            read_ziwei_engine_options(&json!({"options": {"leapMonth": "prev_month"}}))
                .unwrap()
                .leap_month,
            LeapMonth::Prev
        );
        assert_eq!(
            read_ziwei_engine_options(&json!({"options": {"lateZi": "global"}}))
                .unwrap()
                .late_zi,
            LateZi::ZiZheng
        );
        // 经度原版写法。
        assert_eq!(parse_bazi_longitude(Some(&json!("118e27"))), Some(118.45));
        assert_eq!(parse_bazi_longitude(Some(&json!("118.45"))), Some(118.45));
    }

    #[test]
    fn invalid_option_values_are_fail_closed() {
        let cases = [
            ("timeAlg", json!(9)),
            ("lateZi", json!("bogus")),
            ("leapMonth", json!("bogus")),
            ("yearBoundary", json!("bogus")),
            ("tianmaBasis", json!("bogus")),
            ("chartType", json!(7)),
        ];
        for (key, value) in cases {
            let error = compute_ziwei(&json!({
                "date": "2000-01-01", "time": "12:00:00", "gender": "male",
                "options": {key: value.clone()}
            }))
            .expect_err("invalid option must fail closed");
            assert!(
                error.contains("紫微传本参数非法") && error.contains(key),
                "unexpected error for {key}: {error}"
            );
            assert!(
                read_ziwei_engine_options(&json!({"options": {key: value}})).is_err(),
                "reader must reject {key}"
            );
        }
    }
}
