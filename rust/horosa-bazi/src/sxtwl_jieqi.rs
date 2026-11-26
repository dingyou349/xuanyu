//! sxtwl（寿星天文历）节气时刻表：**只服务 sxtwl 口径的 kind**。
//!
//! # 为什么需要它
//!
//! 参考工程里奇门/太乙这些 kind 的「当前节气」不是 pyephem/Swiss，而是 sxtwl：
//! * `vendor/kinqimen/jieqi.py:158-166` `_jieqi_instant`：
//!   `datetime(t.Y,t.M,t.D)+timedelta(hours=int(t.h), minutes=round(t.m))` —— **丢秒**；
//! * `vendor/kinqimen/jieqi.py:168-264` `get_current_jieqi_start_date` / `jq()`：
//!   逐日回扫，`cand <= now` 取最近一次已过交节；
//! * `vendor/kinqimen/jieqi.py:506-560` `gangzhi()`：年月柱是 **sxtwl 日级**基准，
//!   仅当「该日有交节且请求时刻 < 交节时刻」才回退一天。
//!
//! 本仓的节气链走 Swiss 星历，与 sxtwl 对同一节气差 14-16 秒：
//!
//! | 节气 | sxtwl | 本仓 Swiss |
//! |---|---|---|
//! | 2024 立春 | 16:26:53 | 16:27:07 |
//! | 2024 冬至 | 17:20:19 | 17:20:35 |
//!
//! 因为参考实现把 sxtwl 时刻截到分钟，16:26:53 这一档等价 16:26:00 —— 请求 16:26:xx
//! 在参考里判为立春，在本仓 Swiss 口径要等 16:27:07。这不是取整规则能救的差异，
//! 只能复刻参考的数据源（Lead 批准的「方案 A」）。
//!
//! # 服务范围
//!
//! `qimen`（含刻家/金函段）、`taiyi`、`wangji`、`fendjing` 使用 sxtwl 口径：
//! * 奇门 `vendor/kinqimen/jieqi.py:158-166`；太乙同上；
//! * 王迹 `vendor/kinwangji/jieqi.py:28-31`（`import sxtwl`）、`:211-216`（fromSolar/hasJieQi/JD2DD），
//!   四柱 `vendor/kinwangji/wanji.py:461-467`（`fromSolar(...).getYearGZ()` = 日级）；
//! * 分经 `vendor/kinastro/astro/fendjing/fendjing_calculator.py:145,163,183`
//!   （`sxtwl.fromSolar` + `d.getYearGZ()`，月柱另按農曆月五虎遁）。
//! * v3.15.0 皇极、五兆、神易数的年/月柱及太乙晚子时年/月柱共用 `kin_year_domain.py`
//!   的 sxtwl 交节规则。
//! **禁止**：`wuzhao.solarTerm`、`nongli`/`bazi`/calendar 的显示串等 Swiss 口径字段。
//! 那些字段已经逐字对齐 Swiss 链（见 `bazi_calendar::cn_time_rounded`），改用本表会反向破坏。
//!
//! # 数据文件
//!
//! `rust/horosa-bazi/data/sxtwl-jieqi.bin`，由 `scripts/gen-sxtwl-jieqi-table.py` 生成；
//! 生成环境：`.runtime` 内置 python 的 `sxtwl.py`，
//! 模块 sha256 = `04ff66502e3019357f9dd1683390110ad2e69481fd6a267fea49cbfeb15a2c5a`。
//! 表覆盖 1900..=2399 年（下界原因见生成脚本注释：1900 年前 sxtwl 自身跨年矛盾）。
//!
//! 表 sha256 = `c6f3f430d9f82aa44c792d3be57cd1153077bfce6ee25442e0ae611ce0a75edf`
//! 未丢秒版本（含秒）sha256 = `317181e7994ea5baa06c17079ea753202953470674ba59e567c3e140302ab94b`
//! 24 气各自的秒值 sha256（用于核验口径没被偷换）：
//!
//!   [00] 小寒  971ed2fd9eaa8031b80fc7abf50e1bfbc89e9e66de6fbeb69d7b80c1d344ab96
//!   [01] 大寒  8cb95d9723ef38178bccff13f7152dfd4dc56e15649e1e1783c45a6586fc3176
//!   [02] 立春  efd2f1c6baee1b351625a8e4cdcd22d70f584fc4053474ecbebe3312aac62440
//!   [03] 雨水  c6ecb526e07c4e99f9eef7ba5805eb57f30ab825f083bf321789ac039123cb3a
//!   [04] 驚蟄  edfd946d82f6741902ad303d2892439d0797b54e4b92c865bb509eecb2babb00
//!   [05] 春分  19517d3a0c96f3f7cb07ab50d98b04adbc25542baf90e588a4f0543cd9ff5492
//!   [06] 清明  7679e572942543561a876183aa5fa6571430dfc23c96a656b8d0b662419445fb
//!   [07] 穀雨  9c852742a82b3b5bb88f1e40c2559de8ce0ae7701370a74cb4cb6fdd828553cf
//!   [08] 立夏  1ec32cc31df3f40a890b242658f2cd8d35d3d44054186b3f873bfdd3fa7f9fed
//!   [09] 小滿  c56ce6bfedea89e0ec63d7296395705cadc5ee1f70393a5e01da7da9c714949e
//!   [10] 芒種  c524a916248e40cf1d155aff8530c070490dc61c0f822de3d4dc3965cd75fbdc
//!   [11] 夏至  15c0d095703c38e079134ca99e634a3a0de665a57ef428e9a7a0f06ed448c695
//!   [12] 小暑  587ddc98732a7cc0fe63a038cb50665998f255d61736b49d9bf698431a76b0fd
//!   [13] 大暑  32428bf1475175581a6295f3eccb644dfeedfe3d2f1a46d8eed671b0602453f6
//!   [14] 立秋  57ac852eecd558a0337d82293adc09c6827679222eb5eae4651c05680c2861d9
//!   [15] 處暑  48643ed97a5365e7bfcedeb838f5d828264b1ddd16bcd901b1f78d5ede97cd4c
//!   [16] 白露  84199a589032468e34b53ae6ca588ffefbf032583ecdfc37f4a64fdb85557abc
//!   [17] 秋分  5c548fa28a00914559017bc96fcbbbc1e5524ed4503f942714bd92ae4066609e
//!   [18] 寒露  a64acfbc664b545815f5f61b4e9510c1fa903c264681836b045004319a360087
//!   [19] 霜降  39c5a6bf7cec0c47fc6c9c304c5678d43471b6f2a991e3b9e3a99b0d2956cfbd
//!   [20] 立冬  5504384077162c8f1d7641e4cc01e2fedbfc8daf9eb1dd977fd7dc6d27f77e2d
//!   [21] 小雪  00eab9525624fabc9c43f9c335e328301e78fe7d9a6e7510402734687565d94d
//!   [22] 大雪  daf84c0a888b92ca75b5766ec552ddbbc01cb425a069ab3980372e54a6b2a752
//!   [23] 冬至  19e66a05fbe45d59a17d544da6aceb5040dc74c1a8ee14e93cc2db249ac9c024
//!
//! # 时区语义（勿「修正」）
//!
//! 参考实现拿**请求墙钟**（params 里的 date/time 原样）直接和北京时的交节时刻比较，
//! `zone` 不参与换算（金标 b23：2024-12-21 12:00 +01:00 仍判大雪/陰遁，因为 12:00 < 17:20）。
//! 所以本模块所有查询都吃「日期 + 墙钟时间」字符串，**不接受 zone 参数**。

use serde_json::{json, Value};

/// 表覆盖的起始年（含）。
pub const BASE_YEAR: i32 = 1900;
/// 表覆盖的结束年（含）。
pub const END_YEAR: i32 = 2399;
/// 表文件自身的 sha256（`sha2` 在审计测试里复算）。
pub const TABLE_SHA256: &str = "c6f3f430d9f82aa44c792d3be57cd1153077bfce6ee25442e0ae611ce0a75edf";

const TABLE: &[u8] = include_bytes!("../data/sxtwl-jieqi.bin");
// v3.12 historical extension: true sxtwl day cursors, preserving 1900..2399
// in the original table above. Civil years can contain 23, 24 or 25 terms.
const HISTORICAL: &[u8] = include_bytes!("../data/sxtwl-historical-terms.bin");

pub fn terms_for_year(year: i32) -> Result<Vec<TermInstant>, String> {
    if (BASE_YEAR..=END_YEAR).contains(&year) {
        return (0..24).map(|index| term(year, index)).collect();
    }
    if !(1..=9999).contains(&year) { return Err(format!("sxtwl source year outside 1..9999: {year}")); }
    let offset = 10 + (year as usize - 1) * 176;
    let count = HISTORICAL[offset] as usize;
    if !(23..=25).contains(&count) { return Err(format!("sxtwl historical table incomplete: {year}")); }
    (0..count).map(|i| {
        let at = offset + 1 + i * 7;
        let jdn = i32::from_le_bytes(HISTORICAL[at..at+4].try_into().unwrap());
        let minute = u16::from_le_bytes(HISTORICAL[at+4..at+6].try_into().unwrap());
        let (ay,m,d,_) = horosa_ephe::civil_calendar::revjul(jdn as f64 - 0.5);
        Ok(TermInstant { index:HISTORICAL[at+6] as usize,
            date:horosa_ephe::civil_calendar::format_display_date(horosa_ephe::civil_calendar::display_year(ay),m,d,'-'), minute })
    }).collect()
}
#[allow(dead_code)]
const MAGIC: &[u8; 4] = b"SXTJ";
const ENTRY_BYTES: usize = 6; // u32 day + u16 minute
const HEADER_BYTES: usize = 10; // 4 magic + 3 × u16

/// 24 气名（**繁体**，与参考 `jieqi_name` 同名同序：0=小寒 … 11=夏至 … 23=冬至）。
pub const TERM_NAMES: [&str; 24] = [
    "小寒", "大寒", "立春", "雨水", "驚蟄", "春分", "清明", "穀雨", "立夏", "小滿", "芒種", "夏至",
    "小暑", "大暑", "立秋", "處暑", "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
];

/// 一次交节：节气序号 + 本地（北京时）日期 + 当日分钟数。
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TermInstant {
    /// 0=小寒 … 11=夏至 … 23=冬至（`TERM_NAMES` 下标）。
    pub index: usize,
    /// `YYYY-MM-DD`（北京时）。
    pub date: String,
    /// 当日分钟数 0..=1439，已按参考语义**丢秒**。
    pub minute: u16,
}

fn u16_at(offset: usize) -> u16 {
    u16::from_le_bytes([TABLE[offset], TABLE[offset + 1]])
}

fn u32_at(offset: usize) -> u32 {
    u32::from_le_bytes([
        TABLE[offset],
        TABLE[offset + 1],
        TABLE[offset + 2],
        TABLE[offset + 3],
    ])
}

#[allow(dead_code)]
fn years() -> usize {
    debug_assert_eq!(&TABLE[0..4], MAGIC, "sxtwl-jieqi.bin 魔数不正确");
    u16_at(8) as usize
}

/// 基准日 JDN（`BASE_YEAR-01-01`）：由表头年份反推，避免与脚本重复硬编码。
fn base_jdn() -> i64 {
    jdn_of(BASE_YEAR, 1, 1)
}

/// Gregorian → JDN（正午编号），与生成脚本 `jdn_of` 同算法。
fn jdn_of(year: i32, month: i32, day: i32) -> i64 {
    let a = (14 - month) / 12;
    let y = i64::from(year) + 4800 - i64::from(a);
    let m = i64::from(month) + 12 * i64::from(a) - 3;
    i64::from(day) + (153 * m + 2) / 5 + 365 * y + y / 4 - y / 100 + y / 400 - 32045
}

/// JDN → `(year, month, day)`（Gregorian，域内算法，不依赖 chrono）。
fn civil_of_jdn(jdn: i64) -> (i32, i32, i32) {
    let a = jdn + 32044;
    let b = (4 * a + 3) / 146097;
    let c = a - 146097 * b / 4;
    let d = (4 * c + 3) / 1461;
    let e = c - 1461 * d / 4;
    let m = (5 * e + 2) / 153;
    let day = e - (153 * m + 2) / 5 + 1;
    let month = m + 3 - 12 * (m / 10);
    let year = 100 * b + d - 4800 + m / 10;
    (year as i32, month as i32, day as i32)
}

/// 取某个 (年, 节气) 的交节时刻。
///
/// 1900..=2399 使用主表，其他支持年份查扩展表。
pub fn term(year: i32, index: usize) -> Result<TermInstant, String> {
    if index >= 24 {
        return Err(format!("sxtwl 节气序号越界: {index}"));
    }
    if !(BASE_YEAR..=END_YEAR).contains(&year) {
        return terms_for_year(year)?.into_iter().find(|t|t.index==index)
            .ok_or_else(||format!("sxtwl source year {year} has no term {index}"));
    }
    let row = (year - BASE_YEAR) as usize;
    let offset = HEADER_BYTES + (row * 24 + index) * ENTRY_BYTES;
    debug_assert!(offset + ENTRY_BYTES <= TABLE.len(), "sxtwl-jieqi.bin 截断");
    let day = i64::from(u32_at(offset));
    let minute = u16_at(offset + 4);
    let (y, m, d) = civil_of_jdn(base_jdn() + day);
    Ok(TermInstant {
        index,
        date: format!("{y:04}-{m:02}-{d:02}"),
        minute,
    })
}

/// 参考 `jq()`：请求**墙钟**日期+时间之前最近一次交节（分钟粒度比较）。
///
/// 比较对象是「日期 + 当日分钟」，所以 16:26:53 的交节在 16:26 就「已到」。
pub fn current_term(date: &str, time: &str) -> Result<TermInstant, String> {
    current_term_matching(date, time, |_| true)
}

pub(super) fn current_jie(date: &str, time: &str) -> Result<TermInstant, String> {
    current_term_matching(date, time, is_jie)
}

fn current_term_matching(
    date: &str,
    time: &str,
    includes: impl Fn(usize) -> bool,
) -> Result<TermInstant, String> {
    let (year, month, day) = parse_date(date)?;
    let minute = minute_of(time)?;
    let target = (civil_jdn(year, month, day)?, minute);
    let mut best: Option<(i64, u16, TermInstant)> = None;
    for candidate_year in [year - 1, year, year + 1] {
        if !(1..=9999).contains(&candidate_year) {
            continue;
        }
        for instant in terms_for_year(candidate_year)?
            .into_iter()
            .filter(|term| includes(term.index))
        {
            let key = instant_key(&instant)?;
            if key <= target && best.as_ref().map(|(d, m, _)| key > (*d, *m)).unwrap_or(true) {
                best = Some((key.0, key.1, instant));
            }
        }
    }
    best.map(|(_, _, instant)| instant).ok_or_else(|| {
        format!("sxtwl 节气表在 {date} {time} 之前没有可用的交节（表覆盖 {BASE_YEAR}..={END_YEAR}）")
    })
}

fn instant_key(instant: &TermInstant) -> Result<(i64, u16), String> {
    let (year, month, day) = parse_date(&instant.date)?;
    Ok((civil_jdn(year, month, day)?, instant.minute))
}

fn civil_jdn(year:i32,month:i32,day:i32)->Result<i64,String>{
    if !horosa_ephe::civil_calendar::ymd_valid(year,month as u32,day as u32){return Err("Invalid civil date".into())}
    Ok((horosa_ephe::civil_calendar::julday_display(year,month as u32,day as u32,0.)+0.5).floor() as i64)
}

fn parse_date(date: &str) -> Result<(i32, i32, i32), String> {
    let (ay,m,d)=horosa_ephe::civil_calendar::parse_date(date,1)?;
    let y=horosa_ephe::civil_calendar::display_year(ay);
    civil_jdn(y,m as i32,d as i32)?;
    Ok((y,m as i32,d as i32))
}

fn minute_of(time: &str) -> Result<u16, String> {
    let mut parts = time.split(':');
    let hour = parts
        .next()
        .and_then(|text| text.trim().parse::<u16>().ok())
        .ok_or_else(|| format!("时间无法解析: {time}"))?;
    let minute = parts
        .next()
        .and_then(|text| text.trim().parse::<u16>().ok())
        .ok_or_else(|| format!("时间无法解析: {time}"))?;
    Ok(hour * 60 + minute)
}

/// 该日期是否有交节（同日最多一个节气）。
pub fn term_on_date(date: &str) -> Result<Option<TermInstant>, String> {
    let (year, month, day) = parse_date(date)?;
    let target = civil_jdn(year, month, day)?;
    for candidate_year in [year - 1, year, year + 1] {
        if !(1..=9999).contains(&candidate_year) {
            continue;
        }
        for instant in terms_for_year(candidate_year)? {
            if instant_key(&instant)?.0 == target {
                return Ok(Some(instant));
            }
        }
    }
    Ok(None)
}

/// 12 節（月建边界）：小寒/立春/驚蟄/清明/立夏/芒種/小暑/立秋/白露/寒露/立冬/大雪 = 偶数下标。
pub fn is_jie(index: usize) -> bool {
    index % 2 == 0
}

/// 日家分盘用：冬至→芒種为「陽遁」半区（`jieqi_name` 里从冬至起 12 名）。
///
/// 对应 `vendor/kinqimen/kinqimen.py:606-648` 的
/// `multi_key_dict_get({tuple(jieqi_name[0:12]): "冬至", tuple(jieqi_name[12:24]): "夏至"}, j_q)`。
pub fn is_yang_half(index: usize) -> bool {
    index <= 10 || index == 23
}

/// 参考 sxtwl 口径的「日级年月柱」（`vendor/kinqimen/jieqi.py:506-560 gangzhi()`）。
///
/// 基准是**当日日级**干支；仅当该日交 12 節、且请求墙钟分钟 < 交节分钟时，退回前一日。
/// `params` 需含 `date` / `time` 及 `compute_ui_calendar` 认识的其它键（zone/timeAlg/…）。
///
/// 返回 `None` 表示当日无交节、或交的是中氣（月建不变，调用方可沿用瞬时口径）。
pub fn day_level_year_month(params: &Value) -> Result<Option<(String, String)>, String> {
    let date = params.get("date").and_then(Value::as_str).unwrap_or("");
    let time = params.get("time").and_then(Value::as_str).unwrap_or("");
    let Some(instant) = term_on_date(date)? else {
        return Ok(None);
    };
    if !is_jie(instant.index) {
        return Ok(None);
    }
    let wall = minute_of(time)?;
    let mut daily = params.clone();
    daily["time"] = json!("23:59:59");
    let mut cal = crate::bazi_lunar::compute_ui_calendar(&daily)?;
    if wall < instant.minute {
        let (y, m, d) = parse_date(date)?;
        let prev = civil_of_jdn(jdn_of(y, m, d) - 1);
        let mut previous = params.clone();
        previous["date"] = json!(format!("{:04}-{:02}-{:02}", prev.0, prev.1, prev.2));
        previous["time"] = json!("12:00:00");
        cal = crate::bazi_lunar::compute_ui_calendar(&previous)?;
    }
    let year = cal["pillars"]["year"].as_str().unwrap_or("");
    let month = cal["pillars"]["month"].as_str().unwrap_or("");
    if year.chars().count() != 2 || month.chars().count() != 2 {
        return Err("日级四柱缺失".to_string());
    }
    Ok(Some((year.to_string(), month.to_string())))
}

/// 纯日级年月柱（参考 `vendor/kinwangji/wanji.py:460-467`）：sxtwl 的 `fromSolar`
/// `getYearGZ()/getMonthGZ()` **只看日期不看时刻**（实测 2024-02-04 00:00 也给 甲辰/丙寅），
/// 所以这里不做「请求时刻 < 交节」回退。仅当该日交 12 節 时返回 `Some`。
pub fn day_level_year_month_pure(params: &Value) -> Result<Option<(String, String)>, String> {
    let date = params.get("date").and_then(Value::as_str).unwrap_or("");
    let Some(instant) = term_on_date(date)? else {
        return Ok(None);
    };
    if !is_jie(instant.index) {
        return Ok(None);
    }
    let mut daily = params.clone();
    daily["date"] = json!(date);
    // 日级 = 「整个日期都算」：取当日 23:59:59 的四柱（23:18 这类深夜交节也归到当日）。
    daily["time"] = json!("23:59:59");
    let cal = crate::bazi_lunar::compute_ui_calendar(&daily)?;
    let year = cal["pillars"]["year"].as_str().unwrap_or("");
    let month = cal["pillars"]["month"].as_str().unwrap_or("");
    if year.chars().count() != 2 || month.chars().count() != 2 {
        return Err("日级四柱缺失".to_string());
    }
    Ok(Some((year.to_string(), month.to_string())))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 审计 ①：1900..=2398 每年 24 气无缺。
    #[test]
    fn table_covers_every_year_and_term() {
        assert_eq!(years(), (END_YEAR - BASE_YEAR + 1) as usize);
        for year in BASE_YEAR..=END_YEAR {
            for index in 0..24 {
                let instant = term(year, index).expect("表缺项");
                assert_eq!(instant.index, index);
                assert_eq!(instant.date.len(), 10, "{year} 年 {} 日期异常", TERM_NAMES[index]);
                assert!(instant.minute < 1440, "{year} 年 {} 分钟越界", TERM_NAMES[index]);
            }
        }
    }

    /// 审计 ②：全表按 (日期, 分钟) 严格单调递增。
    #[test]
    fn table_is_strictly_increasing() {
        let mut previous: Option<(i64, u16)> = None;
        for year in BASE_YEAR..=END_YEAR {
            for index in 0..24 {
                let instant = term(year, index).unwrap();
                let key = instant_key(&instant).unwrap();
                if let Some(previous) = previous {
                    assert!(
                        key > previous,
                        "{year} 年 {} 未单调递增: {:?} <= {previous:?}",
                        TERM_NAMES[index],
                        key
                    );
                }
                previous = Some(key);
            }
        }
    }

    /// 审计 ③：抽 12 点与内嵌常量相等（金标与参考实测值）。
    #[test]
    fn table_spot_checks_match_reference_values() {
        // (年, 节气下标, 期望日期, 期望分钟)
        let cases = [
            (2024, 2, "2024-02-04", 16 * 60 + 26),  // 立春：sxtwl 16:26:53 → 16:26（金标 qimen b13）
            (2024, 23, "2024-12-21", 17 * 60 + 20), // 冬至：sxtwl 17:20:19 → 17:20（金标 金函翻转点）
            (2024, 11, "2024-06-21", 4 * 60 + 50),  // 夏至：sxtwl 04:50:45 → 04:50
            (1984, 2, "1984-02-04", 23 * 60 + 18),  // 立春：sxtwl 23:18:44（金标 nongli b03）
            (2020, 9, "2020-05-20", 21 * 60 + 49),  // 小滿：金标 wangji b18 的当前节气
            (2023, 5, "2023-03-21", 5 * 60 + 24),   // 春分
            (1990, 23, "1990-12-22", 11 * 60 + 6),   // 冬至
            (2000, 3, "2000-02-19", 16 * 60 + 33),  // 雨水
            (2008, 14, "2008-08-07", 11 * 60 + 16), // 立秋
            (2026, 2, "2026-02-04", 4 * 60 + 1),    // 立春
            (2024, 0, "2024-01-06", 4 * 60 + 49),   // 小寒
            (2024, 22, "2024-12-06", 23 * 60 + 16), // 大雪
        ];
        for (year, index, date, minute) in cases {
            let instant = term(year, index).unwrap();
            assert_eq!(
                (instant.date.as_str(), instant.minute),
                (date, minute),
                "{year} 年 {} 与内嵌常量不一致",
                TERM_NAMES[index]
            );
        }
    }

    /// 审计 ④：表 sha256 与常量相等（防止有人偷偷重录表换口径）。
    #[test]
    fn table_sha256_matches_constant() {
        use sha2::{Digest, Sha256};
        let digest = Sha256::digest(TABLE);
        let text = digest
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        assert_eq!(text, TABLE_SHA256, "sxtwl-jieqi.bin 与常量不符（重录须同步改常量与文档）");
    }

    /// 语义自检：`current_term` 用墙钟分钟比较（金标 b13 16:26 → 立春）。
    #[test]
    fn current_term_uses_wall_clock_minutes() {
        let instant = current_term("2024-02-04", "16:26:00").unwrap();
        assert_eq!(TERM_NAMES[instant.index], "立春");
        assert_eq!((instant.date.as_str(), instant.minute), ("2024-02-04", 16 * 60 + 26));
        // 2024-02-04 16:25 仍是 大寒
        let earlier = current_term("2024-02-04", "16:25:59").unwrap();
        assert_eq!(TERM_NAMES[earlier.index], "大寒");
        // 金标 b15：2024-12-21 17:19 仍是 大雪；b23 墙钟 12:00（无视 zone）同为 大雪
        let b15 = current_term("2024-12-21", "17:19:00").unwrap();
        assert_eq!(TERM_NAMES[b15.index], "大雪");
        assert!(!is_yang_half(b15.index), "大雪属陰遁半区");
        let b23 = current_term("2024-12-21", "12:00:00").unwrap();
        assert_eq!(TERM_NAMES[b23.index], "大雪");
        // 冬至一刻起翻陽遁
        let flip = current_term("2024-12-21", "17:20:00").unwrap();
        assert_eq!(TERM_NAMES[flip.index], "冬至");
        assert!(is_yang_half(flip.index));
    }

    /// 该日交节查询（年月柱修正用）。
    #[test]
    fn term_on_date_finds_month_boundaries() {
        let instant = term_on_date("2024-02-04").unwrap().expect("立春当日");
        assert_eq!(TERM_NAMES[instant.index], "立春");
        assert!(is_jie(instant.index));
        assert!(term_on_date("2024-02-05").unwrap().is_none());
    }
}
