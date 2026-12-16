//! 七政四餘本命（Moira）step1：真实黄经 / 黄纬 / 逆行 / 二十八宿宿度 / 十二宫宫位。
//!
//! ## 原版依据（逐项对齐，不是近似）
//! 参考端实现：`vendor/kinastro/astro/qizheng/calculator.py`（`compute_chart`）与
//! `vendor/kinastro/astro/qizheng/constants.py`（星曜/宫/宿常量），
//! 以及 backend 入口 `astropy/websrv/webqizhengkinsrv.py::QiZhengKinSrv.pan`。
//!
//! | 项 | 原版做法 | 本模块做法 |
//! |---|---|---|
//! | 儒略日 | `swe.julday(y,m,d, h + min/60 - tz)` | `ephemeris::julian_day(..., true)`（同样的十进制小时，原版只取到**分钟**） |
//! | 七政 | `swe.calc_ut(jd, SUN..SATURN)` 默认 SWIEPH、地心、**回归**黄道 | `EphemerisSession::planet(jd, 0..6, SWIEPH\|SPEED)` |
//! | 四餘 | 計都=MEAN_NODE(10)、羅睺=計都+180°、月孛=MEAN_APOG(12)、紫氣=OSCU_APOG(13) | 同左 |
//! | 逆行 | `result[3] < 0` | 同左（speed < 0） |
//! | 上升/中天 | `swe.houses(jd, lat, lon, b"P")`（Placidus）取 `ascmc[0]/[1]` | `EphemerisSession::houses(..., b'P', 0)`（如退回 Porphyry，回包 self-report） |
//! | 立命 | `liming_lon = asc - (29.185 + (jd-2451545)*50.29/(365.25*3600))` | 同左（**只用于立命**；七政黄经本身是回归坐标，不自作恒星修正） |
//! | 命宫地支 | `(10 - sign_index(asc)) % 12` | 同左 |
//! | 十二宫 | 命宫起，男命地支递减/女命递增；宫头 `((10-branch)%12)*30` | 同左 |
//! | 28 宿界 | 原版三张**静态宿界表**（基线距星 / 今制 / 古制，见下方常量） | 逐字节随包（数值见各表注释与转录校验测试） |
//! | 岐度 | 宫/宿界 ±1.5° | 同左 |
//!
//! ## 严禁造假边界
//! - 本端点交付 **step1（黄经/黄纬/逆行/宿度/宫位/立命/命宫）** + **神煞 / 四柱**。
//!   神煞与四柱直接调用 `crate::shensha`（原版 `vendor/kinastro/astro/qizheng/shensha.py`
//!   逐字移植；契约 `qizhengkin` 用的是同一真值源），输入全部取自本盘真实字段。
//! - 庙旺、化曜、格局、大限属原版 **Java Moira 规则层**（`QizhengMoiraRuleService` +
//!   `moira_s.prop`）或尚未移植的年限层，仍未交付 → 回包里
//!   `completeQizhengNatalAvailable:false` 且 `pendingFields` 保留这四项；前端对它们
//!   继续显示「未取数」，**不得**用本文件里的任何字段冒充。
//! - 参数缺失/非法一律返回 `Err`（fail-closed），绝不返回「空成功」；神煞/四柱也绝不
//!   回退到固定清单或近似干支。
//!
//! ## 与既有模块的口径关系（重要）
//! - 本模块**复用** `qizheng_election_mansion` 的宿界查找算法（`mansion::mansion`）
//!   与动态距星表（`mansion::distars`，用于转录校验），但本命盘使用的宿界是
//!   原版本命页的三张静态表（`qizheng_election_mansion` 服务的是择日扫描，口径不同，
//!   已在回包 `mansionSystem` 自报）。
//! - 罗睺/计都标签与择日模块**相反**（择日：罗睺=交点；本命原版：计都=MEAN_NODE），
//!   此处以本命原版为准，见下表 `FOUR_REMAINDERS` 注释。
use crate::shensha as qz_shensha;
use xuanyu_ephe::{julian_day, EphemerisSession, SPEED, SWIEPH};
use xuanyu_western::qizheng_election_mansion as mansion;
use serde_json::{json, Map, Value};

// ───────────────────────── 原版常量（constants.py 逐字随包） ─────────────────────────

const EARTHLY_BRANCHES: [&str; 12] =
    ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

const TWELVE_PALACES: [&str; 12] = [
    "命宮", "財帛宮", "兄弟宮", "田宅宮", "男女宮", "奴僕宮", "夫妻宮", "疾厄宮", "遷移宮",
    "官祿宮", "福德宮", "相貌宮",
];

const TWELVE_SIGNS_CHINESE: [&str; 12] = [
    "戌宮(降婁)", "酉宮(大梁)", "申宮(實沈)", "未宮(鶉首)", "午宮(鶉火)", "巳宮(鶉尾)",
    "辰宮(壽星)", "卯宮(大火)", "寅宮(析木)", "丑宮(星紀)", "子宮(玄枵)", "亥宮(娵訾)",
];

const TWELVE_SIGNS_WESTERN: [&str; 12] = [
    "白羊", "金牛", "雙子", "巨蟹", "獅子", "處女", "天秤", "天蠍", "射手", "摩羯", "水瓶", "雙魚",
];

/// 十二宫星座五行（原版 ZODIAC_SIGN_ELEMENTS，索引 0=白羊..11=雙魚）。
const ZODIAC_SIGN_ELEMENTS: [&str; 12] = ["火", "金", "水", "月", "日", "水", "金", "火", "木", "土", "土", "木"];

/// 立命历元岁差模型（原版 `_TANG_EPOCH_AYANAMSA_AT_J2000` / `_compute_liming_lon`）。
/// 原版注明「依实测案例反推校准」，仅用于把回归上升点换算成传统立命黄道度。
const TANG_EPOCH_AYANAMSA_AT_J2000: f64 = 29.185;
const PRECESSION_ARCSEC_PER_YEAR: f64 = 50.29;
const JD_J2000: f64 = 2451545.0;

/// 二十八宿基线宿界表（原版 `TWENTY_EIGHT_MANSIONS`，`qizheng.planets[].mansionName` 用它）。
/// 原版注释：宿界参考 MOIRA 精确距星黄经；MOIRA 缺 室宿距星(α Pegasi)，依传统取 ≈353.49° 补全。
/// 顺序为宿序（角→軫），`start_lon` 会跨 0°，查找时需先排序。
const MANSIONS_BASE: [(&str, &str, f64); 28] = [
    ("角", "木", 203.8375), ("亢", "金", 214.4899), ("氐", "土", 225.0216), ("房", "日", 242.9360),
    ("心", "月", 249.7584), ("尾", "火", 256.1517), ("箕", "水", 271.2576),
    ("斗", "木", 280.1775), ("牛", "金", 304.0435), ("女", "土", 311.7193), ("虛", "日", 323.3912),
    ("危", "月", 333.3486), ("室", "火", 353.49), ("壁", "水", 9.1522),
    ("奎", "木", 22.3721), ("婁", "金", 33.9661), ("胃", "土", 46.9312), ("昴", "日", 59.4080),
    ("畢", "月", 68.4612), ("觜", "火", 83.7030), ("參", "水", 84.6775),
    ("井", "木", 95.2980), ("鬼", "金", 125.7246), ("柳", "土", 130.3005), ("星", "日", 147.2753),
    ("張", "月", 155.6874), ("翼", "火", 173.6856), ("軫", "水", 190.7218),
];

/// 二十八宿今制宿界（原版 `TWENTY_EIGHT_MANSIONS_LIMING`，立命用）。
/// 原版注明：以 1985-08-26 02:55 香港男命为参考案例反推校准，各宿界在基线值上统一平移。
const MANSIONS_LIMING: [(&str, &str, f64); 28] = [
    ("角", "木", 181.6044), ("亢", "金", 205.6564), ("氐", "土", 211.0925), ("房", "日", 220.8775),
    ("心", "月", 223.0520), ("尾", "火", 227.4008), ("箕", "水", 235.0114),
    ("斗", "木", 243.3424), ("牛", "金", 265.5584), ("女", "土", 273.7085), ("虛", "日", 285.9337),
    ("危", "月", 296.1214), ("室", "火", 322.6570), ("壁", "水", 345.0027),
    ("奎", "木", 1.7621), ("婁", "金", 17.1248), ("胃", "土", 33.8841), ("昴", "日", 50.6434),
    ("畢", "月", 58.3216), ("觜", "火", 71.9719), ("參", "水", 72.8250),
    ("井", "木", 81.3564), ("鬼", "金", 111.2764), ("柳", "土", 115.5747), ("星", "日", 129.3294),
    ("張", "月", 135.8294), ("翼", "火", 153.9364), ("軫", "水", 169.6149),
];

/// 二十八宿古制宿界（原版 `TWENTY_EIGHT_MANSIONS_ANCIENT`）。
const MANSIONS_ANCIENT: [(&str, &str, f64); 28] = [
    ("角", "木", 165.2075), ("亢", "金", 177.0998), ("氐", "土", 185.0280), ("房", "日", 202.6473),
    ("心", "月", 208.1533), ("尾", "火", 213.6594), ("箕", "水", 233.4811),
    ("斗", "木", 244.4932), ("牛", "金", 269.8209), ("女", "土", 278.6306), ("虛", "日", 290.7439),
    ("危", "月", 300.6547), ("室", "火", 317.1728), ("壁", "水", 333.6910),
    ("奎", "木", 343.6018), ("婁", "金", 2.3223), ("胃", "土", 13.3344), ("昴", "日", 29.8525),
    ("畢", "月", 43.0670), ("觜", "火", 58.6746), ("參", "水", 58.6850),
    ("井", "木", 69.8250), ("鬼", "金", 97.2405), ("柳", "土", 99.9820), ("星", "日", 114.4398),
    ("張", "月", 119.2591), ("翼", "火", 132.7530), ("軫", "水", 148.3600),
];

/// 七政（原版 SEVEN_GOVERNORS）：Swiss body id 0..6。
const SEVEN_GOVERNORS: [(&str, &str, &str, &str, i32); 7] = [
    // (原版名, 面板 id, 面板 label, 面板 fullName, Swiss body)
    ("太陽", "Sun", "日", "太阳", 0),
    ("太陰", "Moon", "月", "太阴", 1),
    ("水星", "Mercury", "水", "水星", 2),
    ("金星", "Venus", "金", "金星", 3),
    ("火星", "Mars", "火", "火星", 4),
    ("木星", "Jupiter", "木", "木星", 5),
    ("土星", "Saturn", "土", "土星", 6),
];

// Swiss body id（与 ephemeris.rs 的 C 常量一致：MEAN_NODE=10, MEAN_APOG=12, OSCU_APOG=13）
const MEAN_NODE: i32 = 10;
const MEAN_APOG: i32 = 12;
const OSCU_APOG: i32 = 13;

pub(crate) fn norm360(v: f64) -> f64 {
    v.rem_euclid(360.0)
}

/// 原版 kinastro 常量用**繁体**宿名（婁/畢/參/虛/張/軫），
/// 而移动端面板 `qizhengConstants.SU28` 用**简体**（娄/毕/参/虚/张/轸）且靠它做
/// 宿名→度主/入宿查找。回包统一输出简体（面板可直接消费），
/// 同时用 `*Traditional` 字段保留原版表格里的繁体原名。
fn su28_simplified(name: &str) -> &str {
    match name {
        "婁" => "娄",
        "畢" => "毕",
        "參" => "参",
        "虛" => "虚",
        "張" => "张",
        "軫" => "轸",
        other => other,
    }
}

pub(crate) fn sign_index(lon: f64) -> usize {
    (norm360(lon) / 30.0).floor() as usize % 12
}

fn sign_degree(lon: f64) -> f64 {
    norm360(lon) % 30.0
}

fn sign_text(lon: f64) -> String {
    let d = sign_degree(lon);
    let deg = d.floor();
    let min = ((d - deg) * 60.0).floor();
    let sec = (((d - deg) * 60.0 - min) * 60.0).round();
    let (mut deg, mut min, mut sec) = (deg as i64, min as i64, sec as i64);
    if sec >= 60 {
        sec = 0;
        min += 1;
    }
    if min >= 60 {
        min = 0;
        deg += 1;
    }
    format!("{deg:02}°{min:02}'{sec:02}\"")
}

fn deg_text(lon: f64) -> String {
    format!("{:.2}°", norm360(lon))
}

/// 输入解析：日期 / 时间 / 时区 / 经纬度 / 性别。
struct NatalInput {
    year: i32,
    month: u32,
    day: u32,
    hour: u32,
    minute: u32,
    second: u32,
    zone_hours: f64,
    latitude: f64,
    longitude: f64,
    female: bool,
    jd: f64,
}

fn parse_zone(text: &str) -> Result<f64, String> {
    let t = text.trim();
    if let Ok(hours) = t.parse::<f64>() {
        if hours.is_finite() && (-14.0..=14.0).contains(&hours) {
            return Ok(hours);
        }
        return Err(format!("时区超出 ±14 小时: {t}"));
    }
    let bytes = t.as_bytes();
    if bytes.len() == 6 && matches!(bytes[0], b'+' | b'-') && bytes[3] == b':' {
        let h: f64 = t[1..3].parse().map_err(|_| format!("时区小时非法: {t}"))?;
        let m: f64 = t[4..6].parse().map_err(|_| format!("时区分钟非法: {t}"))?;
        if m >= 60.0 {
            return Err(format!("时区分钟非法: {t}"));
        }
        let sign = if bytes[0] == b'-' { -1.0 } else { 1.0 };
        let hours = sign * (h + m / 60.0);
        if (-14.0..=14.0).contains(&hours) {
            return Ok(hours);
        }
        return Err(format!("时区超出 ±14 小时: {t}"));
    }
    Err(format!("时区须为 ±HH:MM 或十进制小时: {t}"))
}

fn parse_date(text: &str) -> Result<(i32, u32, u32), String> {
    let normalized = text.trim().replace('/', "-");
    let parts: Vec<&str> = normalized.trim_start_matches('-').split('-').collect();
    if parts.len() != 3 {
        return Err(format!("日期须为 YYYY-MM-DD: {text}"));
    }
    let year: i32 = parts[0].parse::<i32>().map_err(|_| format!("年份非法: {text}"))? * if normalized.starts_with('-'){-1}else{1};
    let month: u32 = parts[1].parse().map_err(|_| format!("月份非法: {text}"))?;
    let day: u32 = parts[2].parse().map_err(|_| format!("日非法: {text}"))?;
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return Err(format!("日期超出范围: {text}"));
    }
    Ok((year, month, day))
}

fn parse_time(text: &str) -> Result<(u32, u32, u32), String> {
    let parts: Vec<&str> = text.trim().split(':').collect();
    if parts.is_empty() || parts.len() > 3 {
        return Err(format!("时间须为 HH:MM[:SS]: {text}"));
    }
    let hour: u32 = parts[0].parse().map_err(|_| format!("小时非法: {text}"))?;
    let minute: u32 = if parts.len() > 1 {
        parts[1].parse().map_err(|_| format!("分钟非法: {text}"))?
    } else {
        0
    };
    let second: u32 = if parts.len() > 2 {
        parts[2].parse().map_err(|_| format!("秒非法: {text}"))?
    } else {
        0
    };
    if hour > 23 || minute > 59 || second > 59 {
        return Err(format!("时间超出范围: {text}"));
    }
    Ok((hour, minute, second))
}

fn parse_input(req: &Value, vendor_gregorian:bool) -> Result<NatalInput, String> {
    let date = req["date"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("七政本命缺少 date（拒绝以空盘冒充）")?;
    let time = req["time"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("七政本命缺少 time（拒绝以空盘冒充）")?;
    let zone = req["zone"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("七政本命缺少 zone（拒绝以空盘冒充）")?;
    let (year, month, day) = parse_date(date)?;
    let (hour, minute, second) = parse_time(time)?;
    let zone_hours = parse_zone(zone)?;
    let latitude = req
        .get("latitude")
        .or_else(|| req.get("lat"))
        .or_else(|| req.get("gpsLat"))
        .and_then(Value::as_f64)
        .ok_or("七政本命缺少 latitude（拒绝以空盘冒充）")?;
    let longitude = req
        .get("longitude")
        .or_else(|| req.get("lon"))
        .or_else(|| req.get("gpsLon"))
        .and_then(Value::as_f64)
        .ok_or("七政本命缺少 longitude（拒绝以空盘冒充）")?;
    if !(-90.0..=90.0).contains(&latitude) {
        return Err(format!("纬度超出 ±90: {latitude}"));
    }
    if !(-180.0..=180.0).contains(&longitude) {
        return Err(format!("经度超出 ±180: {longitude}"));
    }
    if !vendor_gregorian && !xuanyu_ephe::civil_calendar::ymd_valid(year,month,day) {
        return Err(format!("日期不存在: {date}"));
    }
    // 原版 webqizhengkinsrv 用 dt.hour / dt.minute，秒被丢弃；这里保持同一口径并回包提示。
    let decimal_hour = hour as f64 + minute as f64 / 60.0 - zone_hours;
    let jd = if vendor_gregorian {julian_day(year,month,day,decimal_hour,true)} else {xuanyu_ephe::civil_calendar::julday_display(year,month,day,decimal_hour)};
    if !jd.is_finite() {
        return Err("儒略日计算失败".into());
    }
    let female = match req["gender"].as_str().map(|s| s.trim()) {
        Some("female") | Some("女") | Some("坤造") | Some("f") => true,
        _ => false,
    };
    Ok(NatalInput {
        year,
        month,
        day,
        hour,
        minute,
        second,
        zone_hours,
        latitude,
        longitude,
        female,
        jd,
    })
}

/// 宿界表 → 升序 `(start_lon, name)` 列表；直接交给 `qizheng_election_mansion::mansion`
/// 复用其已过 9567 例原版金标的查找算法（不另写一套）。
fn sorted_bounds(table: &[(&str, &str, f64); 28]) -> Vec<(f64, String)> {
    let mut pairs: Vec<(f64, String)> = table
        .iter()
        .map(|(name, _, start)| (norm360(*start), (*name).to_string()))
        .collect();
    pairs.sort_by(|a, b| a.0.total_cmp(&b.0).then_with(|| a.1.cmp(&b.1)));
    pairs
}

/// 宿内度数：`lon - 该宿起始`（跨 0° 取模）。
fn mansion_degree(table: &[(&str, &str, f64); 28], name: &str, lon: f64) -> Result<f64, String> {
    let start = table
        .iter()
        .find(|(n, _, _)| *n == name)
        .map(|(_, _, start)| norm360(*start))
        .ok_or_else(|| format!("宿界表缺少 {name}"))?;
    Ok((norm360(lon) - start).rem_euclid(360.0))
}

fn mansion_element<'a>(table: &[(&'a str, &'a str, f64); 28], name: &str) -> &'a str {
    table
        .iter()
        .find(|(n, _, _)| *n == name)
        .map(|(_, element, _)| *element)
        .unwrap_or("")
}

/// 岐度：宫界或宿界 ±1.5°（原版 `_check_qidu`）。
fn is_qidu(lon: f64, mansion_name: &str, mansion_deg: f64) -> Result<bool, String> {
    const QIDU: f64 = 1.5;
    let sd = sign_degree(lon);
    if sd <= QIDU || sd >= 30.0 - QIDU {
        return Ok(true);
    }
    let width = mansion_width(mansion_name)?;
    Ok(mansion_deg <= QIDU || mansion_deg >= width - QIDU)
}

/// 宿宽（基线表按宿序取下一宿起始）。
fn mansion_width(name: &str) -> Result<f64, String> {
    let idx = MANSIONS_BASE
        .iter()
        .position(|(n, _, _)| *n == name)
        .ok_or_else(|| format!("基线宿界表缺少 {name}"))?;
    let start = norm360(MANSIONS_BASE[idx].2);
    let next = norm360(MANSIONS_BASE[(idx + 1) % 28].2);
    Ok((next - start).rem_euclid(360.0))
}

/// 行度描述（原版 UI 由月/五星速度与合日状态给出；此处只做**真实速度**的分档，
/// 不引入任何固定表）：逆行 / 留（|speed| <= 0.02°/日）/ 顺行。
fn motion_state(speed: f64) -> &'static str {
    if speed < -0.02 {
        "逆行"
    } else if speed.abs() <= 0.02 {
        "留"
    } else {
        "顺行"
    }
}

fn planet_entry(
    table: &[(&str, &str, f64); 28],
    traditional: &str,
    id: &str,
    label: &str,
    full_name: &str,
    longitude: f64,
    latitude: f64,
    speed: f64,
    retrograde: bool,
    is_qidu_flag: Option<bool>,
) -> Result<Value, String> {
    let bounds = sorted_bounds(table);
    let xiu = mansion::mansion(&bounds, longitude)?;
    let mdeg = mansion_degree(table, &xiu, longitude)?;
    let qidu = match is_qidu_flag {
        Some(flag) => flag,
        None => is_qidu(longitude, &xiu, mdeg)?,
    };
    Ok(json!({
        "id": id,
        "name": traditional,
        "label": label,
        "fullName": full_name,
        "longitude": longitude,
        "longitudeText": deg_text(longitude),
        "latitude": latitude,
        "latitudeText": deg_text(latitude),
        "signWestern": TWELVE_SIGNS_WESTERN[sign_index(longitude)],
        "signChinese": TWELVE_SIGNS_CHINESE[sign_index(longitude)],
        "signDegree": sign_degree(longitude),
        "signDegreeText": sign_text(longitude),
        "signDegreeTextOriginal": sign_text(longitude),
        "signElement": ZODIAC_SIGN_ELEMENTS[sign_index(longitude)],
        "element": five_element(id),
        "retrograde": retrograde,
        "status": if retrograde { "逆行" } else { "顺行" },
        "speed": speed,
        "motion": motion_state(speed),
        "mansion": format!("{}{} {:.2}°", su28_simplified(&xiu), mansion_element(table, &xiu), mdeg),
        "mansionName": su28_simplified(&xiu),
        "mansionNameTraditional": xiu,
        "mansionElement": mansion_element(table, &xiu),
        "mansionDegree": mdeg,
        "isQidu": qidu,
    }))
}

fn five_element(id: &str) -> &'static str {
    match id {
        "Sun" => "日",
        "Moon" => "月",
        "Mercury" => "水",
        "Venus" => "金",
        "Mars" => "火",
        "Jupiter" => "木",
        "Saturn" => "土",
        "Rahu" => "火",
        "Ketu" => "土",
        "DarkMoon" => "水",
        "PurpleClouds" => "木",
        _ => "",
    }
}

/// 契约 `qizhengkin` 的神煞形状（对应契约层 `_shensha_to_dict`）：
/// `items` 补 `branchName`，`branch_map` 的数值地支键换成地支名。
///
/// `crate::shensha::compute_shensha` 输出原版繁体条目名（`歲駕`…），契约展示层还会经
/// `display_safe` + zhconv 转简体；本模块不复制纯展示转换，条目名/支位/分类/来源与
/// 契约真值逐项相同（前端 `GOD_TRAD_TO_SIMP` 已能消费两种字形）。
fn shensha_to_contract(raw: &Value) -> Value {
    let mut items: Vec<Value> = Vec::new();
    if let Some(list) = raw["items"].as_array() {
        for item in list {
            let branch = item["branch"].as_i64().unwrap_or(-1);
            let mut map = item.as_object().cloned().unwrap_or_default();
            map.insert(
                "branchName".into(),
                json!(if (0..12).contains(&branch) {
                    EARTHLY_BRANCHES[branch as usize]
                } else {
                    ""
                }),
            );
            items.push(Value::Object(map));
        }
    }
    let mut branch_map: Map<String, Value> = Map::new();
    if let Some(map) = raw["branch_map"].as_object() {
        for (key, names) in map {
            let branch: i64 = key.parse().unwrap_or(-1);
            if (0..12).contains(&branch) {
                branch_map.insert(EARTHLY_BRANCHES[branch as usize].to_string(), names.clone());
            }
        }
    }
    json!({ "items": items, "branchMap": branch_map })
}

/// 原生本命四柱：与契约 `qizhengkin` 完全同口径。
///
/// 契约层在 `hour == 23` 时用次日 JD 求日柱/时柱（原版 `after23NewDay` /
/// `lateZiHourUseNextDay` 默认 1），这里照搬，保证两路输出逐项一致。
fn contract_bazi(
    year: i64,
    solar_month: i64,
    jd: f64,
    hour_branch: i64,
    timezone: f64,
    hour: u32,
) -> Value {
    let jd_for_day = jd + if hour == 23 { 1.0 } else { 0.0 };
    let jd_for_hour = if hour == 23 { jd + 1.0 } else { jd };
    let mut bazi = qz_shensha::get_bazi_stems_branches(
        year,
        solar_month,
        jd_for_day,
        hour_branch,
        timezone,
    );
    let hour_bazi = qz_shensha::get_bazi_stems_branches(
        year,
        solar_month,
        jd_for_hour,
        hour_branch,
        timezone,
    );
    if let Some(obj) = bazi.as_object_mut() {
        obj.insert("hour_stem".into(), hour_bazi["hour_stem"].clone());
        obj.insert("hour_pillar".into(), hour_bazi["hour_pillar"].clone());
    }
    bazi
}

/// `qizheng/natal` 主体。
pub fn compute(req: &Value) -> Result<Value, String> { compute_internal(req,false) }
/// Gregorian astronomical date input used by the v3.12 vendor adapter.
pub fn compute_vendor_gregorian(req:&Value)->Result<Value,String>{compute_internal(req,true)}
fn compute_internal(req: &Value, vendor_gregorian:bool) -> Result<Value, String> {
    let input = parse_input(req,vendor_gregorian)?;
    let jd = input.jd;
    // 与 qizheng_election_dynamic::new_scanner 同一 SiderealMode（原版 Moira Lahiri-user 口径），
    // 但七政黄经走 SWIEPH|SPEED（无 SIDEREAL 位）＝回归坐标，与原版 calc_ut 默认一致；
    // 该 sid_mode 只在显式请求恒星坐标时生效，因此这里不会偷偷改变黄经口径。
    let sid = xuanyu_ephe::SiderealMode {
        mode: 255,
        t0: julian_day(1300, 1, 1, 0., true),
        ayan_t0: 4.,
    };
    let swe = EphemerisSession::new(Some(sid))?;

    // 1) 上升/中天（Placidus；退回 Porphyry 时如实自报）
    let houses = swe.houses(jd, input.latitude, input.longitude, b'P', 0)?;
    let ascendant = norm360(houses.angles[0]);
    let midheaven = norm360(houses.angles[1]);
    let house_system = match houses.fallback {
        Some(name) => format!("placidus(fallback:{name})"),
        None => "placidus".to_string(),
    };

    // 2) 立命黄道度（原版 _compute_liming_lon：唐代历元 + 线性岁差）
    let ayanamsa = TANG_EPOCH_AYANAMSA_AT_J2000
        + (jd - JD_J2000) * (PRECESSION_ARCSEC_PER_YEAR / (365.25 * 3600.0));
    let liming_lon = norm360(ascendant - ayanamsa);

    // 3) 七政：真实黄经/黄纬/速度
    let mut planets: Vec<Value> = Vec::with_capacity(11);
    for (traditional, id, label, full_name, body) in SEVEN_GOVERNORS {
        let raw = swe.planet(jd, body, SWIEPH | SPEED)?;
        let lon = norm360(raw[0]);
        planets.push(planet_entry(
            &MANSIONS_BASE,
            traditional,
            id,
            label,
            full_name,
            lon,
            raw[1],
            raw[3],
            raw[3] < 0.0,
            None,
        )?);
    }
    // 4) 四餘（原版口径：計都=MEAN_NODE，羅睺=計都+180°，月孛=MEAN_APOG，紫氣=OSCU_APOG）
    let ketu = swe.planet(jd, MEAN_NODE, SWIEPH | SPEED)?;
    let ketu_lon = norm360(ketu[0]);
    let rahu_lon = norm360(ketu_lon + 180.0);
    planets.push(planet_entry(
        &MANSIONS_BASE, "羅睺", "Rahu", "罗", "罗睺", rahu_lon, -ketu[1], 0.0, false,
        Some(false),
    )?);
    planets.push(planet_entry(
        &MANSIONS_BASE, "計都", "Ketu", "计", "计都", ketu_lon, ketu[1], 0.0, false,
        Some(false),
    )?);
    let apog = swe.planet(jd, MEAN_APOG, SWIEPH | SPEED)?;
    planets.push(planet_entry(
        &MANSIONS_BASE, "月孛", "DarkMoon", "孛", "月孛", norm360(apog[0]), apog[1], 0.0, false,
        Some(false),
    )?);
    let oscu = swe.planet(jd, OSCU_APOG, SWIEPH | SPEED)?;
    planets.push(planet_entry(
        &MANSIONS_BASE, "紫氣", "PurpleClouds", "炁", "紫炁", norm360(oscu[0]), oscu[1], 0.0, false,
        Some(false),
    )?);

    // 5) 节气月 / 时辰 / 命宫地支（原版 _get_solar_month / _get_hour_branch / asc-derived）
    let sun_lon = planets[0]["longitude"].as_f64().ok_or("太阳黄经缺失")?;
    let solar_month = (((sun_lon - 315.0).rem_euclid(360.0)) / 30.0).floor() as i64 + 1;
    let total_minutes = input.hour * 60 + input.minute;
    let hour_branch: usize = if total_minutes < 60 || total_minutes >= 23 * 60 {
        0
    } else {
        (((total_minutes + 60) / 120) % 12) as usize
    };
    let ming_gong_branch = (10 + 12 - sign_index(ascendant)) % 12;

    // 5b) 神煞 / 四柱：复用原版 `shensha.py` 的仓库内移植（契约 `qizhengkin` 同一真值源）。
    // 输入全部是本盘已求得的真实字段：公历年 / 节气月 / JD / 时辰支 / 时区 / 命宫支。
    // `parse_input` 已对缺日期/时间/时区/经纬度 fail-closed，因此这里不会出现
    // 「用固定清单或近似干支补位」的路径。
    let jd_for_day = jd + if input.hour == 23 { 1.0 } else { 0.0 };
    let shensha_out = shensha_to_contract(&qz_shensha::compute_shensha(
        input.year as i64,
        solar_month,
        jd_for_day,
        hour_branch as i64,
        input.zone_hours,
        Some(ming_gong_branch as i64),
    ));
    let bazi_out = contract_bazi(
        input.year as i64,
        solar_month,
        jd,
        hour_branch as i64,
        input.zone_hours,
        input.hour,
    );
    // 分宫神煞按真实地支取 branchMap；某支无条目时保持空数组（不造名目）。
    let branch_shensha: Map<String, Value> = shensha_out["branchMap"]
        .as_object()
        .cloned()
        .unwrap_or_default();

    // 6) 十二宫：命宫起，男命地支递减 / 女命递增；宫头 = ((10-branch)%12)*30
    let direction: i64 = if input.female { 1 } else { -1 };
    let mut branch_to_palace: Map<String, Value> = Map::new();
    for palace_idx in 0..12i64 {
        let branch = ((ming_gong_branch as i64 + direction * palace_idx).rem_euclid(12)) as usize;
        branch_to_palace.insert(branch.to_string(), json!(palace_idx));
    }
    let mut palace_planets: Vec<Vec<String>> = vec![Vec::new(); 12];
    let mut planet_palace: Vec<(usize, usize)> = Vec::new(); // (planet index, palace index)
    for (idx, planet) in planets.iter().enumerate() {
        let lon = planet["longitude"].as_f64().ok_or("星曜黄经缺失")?;
        let branch = (10 + 12 - sign_index(lon)) % 12;
        let palace = branch_to_palace
            .get(&branch.to_string())
            .and_then(Value::as_i64)
            .unwrap_or(0) as usize;
        planet_palace.push((idx, palace));
        palace_planets[palace].push(
            planet["name"]
                .as_str()
                .ok_or("星曜名缺失")?
                .to_string(),
        );
    }
    // 回填 palaceIndex / houseName（面板按 palaceIndex 分组）
    for (planet_idx, palace) in &planet_palace {
        if let Some(obj) = planets[*planet_idx].as_object_mut() {
            obj.insert("palaceIndex".into(), json!(palace));
            obj.insert("houseName".into(), json!(TWELVE_PALACES[*palace]));
        }
    }
    let mut houses_out = Vec::with_capacity(12);
    for palace_idx in 0..12usize {
        let branch = ((ming_gong_branch as i64 + direction * palace_idx as i64).rem_euclid(12)) as usize;
        let branch_name = EARTHLY_BRANCHES[branch];
        let cusp = norm360((((10 + 12 - branch) % 12) * 30) as f64);
        houses_out.push(json!({
            "index": palace_idx,
            "name": TWELVE_PALACES[palace_idx],
            "branch": branch,
            "branchName": branch_name,
            "cusp": cusp,
            "cuspText": deg_text(cusp),
            "signWestern": TWELVE_SIGNS_WESTERN[sign_index(cusp)],
            "signChinese": TWELVE_SIGNS_CHINESE[sign_index(cusp)],
            "planets": palace_planets[palace_idx],
            // 真实分宫神煞（同契约 `houses[].shensha`）；无条目时为空数组，不造名目。
            "shensha": branch_shensha.get(branch_name).cloned().unwrap_or_else(|| json!([])),
        }));
    }

    // 7) 立命宿（今制／古制两套原版宿界）
    let liming_base_bounds = sorted_bounds(&MANSIONS_BASE);
    let liming_xiu = mansion::mansion(&liming_base_bounds, liming_lon)?;
    let liming_now_bounds = sorted_bounds(&MANSIONS_LIMING);
    let liming_now_xiu = mansion::mansion(&liming_now_bounds, liming_lon)?;
    let liming_now_deg = mansion_degree(&MANSIONS_LIMING, &liming_now_xiu, liming_lon)?;
    let liming_old_bounds = sorted_bounds(&MANSIONS_ANCIENT);
    let liming_old_xiu = mansion::mansion(&liming_old_bounds, liming_lon)?;
    let liming_old_deg = mansion_degree(&MANSIONS_ANCIENT, &liming_old_xiu, liming_lon)?;

    // 8) 两套宿度系统（对应原版 _mansions_to_dict 的 今制/古制 段）
    let systems = [
        ("今制", &MANSIONS_LIMING),
        ("古制", &MANSIONS_ANCIENT),
    ];
    let mut mansion_systems = Vec::with_capacity(2);
    for (label, table) in systems {
        let bounds = sorted_bounds(table);
        let mut rows = Vec::with_capacity(planets.len());
        for planet in &planets {
            let lon = planet["longitude"].as_f64().ok_or("星曜黄经缺失")?;
            let name = mansion::mansion(&bounds, lon)?;
            let deg = mansion_degree(table, &name, lon)?;
            rows.push(json!({
                "name": planet["name"],
                "mansionName": su28_simplified(&name),
                "mansionNameTraditional": name,
                "mansionElement": mansion_element(table, &name),
                "mansionDegree": deg,
                "mansionText": format!("{}{} {:.2}°", su28_simplified(&name), mansion_element(table, &name), deg),
            }));
        }
        let boundaries: Vec<Value> = table
            .iter()
            .map(|(name, element, start)| {
                json!({
                    "name": su28_simplified(name),
                    "nameTraditional": name,
                    "element": element,
                    "startLon": norm360(*start),
                    "positionText": sign_text(*start),
                })
            })
            .collect();
        mansion_systems.push(json!({
            "label": label,
            "boundaries": boundaries,
            "planets": rows,
        }));
    }

    // 9) 宿界表（供前端 mansionAtLongitude 与 AI 快照复用同一真值；简体宿名以匹配面板 SU28）
    let fixed_star_su28: Vec<Value> = MANSIONS_BASE
        .iter()
        .map(|(name, element, start)| {
            json!({
                "name": su28_simplified(name),
                "nameTraditional": name,
                "element": element,
                "lon": norm360(*start),
                "ra": norm360(*start),
            })
        })
        .collect();

    let mut warnings: Vec<String> = Vec::new();
    if input.second != 0 {
        warnings.push(format!(
            "原版 qizhengkin 排盘只取到分钟，{}:{:02}:{:02} 的秒被忽略（与后端同口径）",
            input.hour, input.minute, input.second
        ));
    }
    if !req["gender"].as_str().map(|s| !s.trim().is_empty()).unwrap_or(false) {
        warnings.push("未提供性别：按原版默认「男命」排（十二宫方向），命宫/宫位口径会随性别变化".into());
    }

    // 已真实交付：黄经/黄纬/逆行/宿度/宫位/立命/神煞/四柱。
    // 仍缺：庙旺、化曜、格局、大限（原版 Java Moira 规则层/年限层）。
    let pending_fields = ["dignity", "huayao", "pattern", "dasha"];

    let chart = json!({
        "julianDay": jd,
        "ascendant": ascendant,
        "ascendantText": deg_text(ascendant),
        "midheaven": midheaven,
        "midheavenText": deg_text(midheaven),
        "liming": liming_lon,
        "limingText": deg_text(liming_lon),
        "solarMonth": solar_month,
        "hourBranch": hour_branch,
        "hourBranchName": EARTHLY_BRANCHES[hour_branch % 12],
        "mingGongBranch": ming_gong_branch,
        "mingGongBranchName": EARTHLY_BRANCHES[ming_gong_branch % 12],
        "fixedStarSu28": fixed_star_su28,
    });

    Ok(json!({
        // ── 口径自报（缺一不可；前端必须据此校验后才渲染读数） ──
        "source": "swiss-ephemeris-2.10.03:swe_calc_ut(SEFLG_SWIEPH|SEFLG_SPEED, geocentric)",
        "zodiac": "tropical",
        "houseSystem": house_system,
        "ayanamsa": {
            "model": "tang-epoch-linear(_TANG_EPOCH_AYANAMSA_AT_J2000 + (jd-J2000)*50.29\"/yr)",
            "atJ2000Deg": TANG_EPOCH_AYANAMSA_AT_J2000,
            "rateArcsecPerYear": PRECESSION_ARCSEC_PER_YEAR,
            "valueDeg": ayanamsa,
            "appliesTo": "liming-only（七政黄经为回归坐标，未做恒星修正；与原版 calc_ut 默认一致）",
        },
        "mansionSystem": "kinastro-original-static(base/dynamic-lookup via qizheng_election_mansion::mansion)",
        "jd": jd,
        "utcOffsetHours": input.zone_hours,
        "input": {
            "date": format!("{:04}-{:02}-{:02}", input.year, input.month, input.day),
            "time": format!("{:02}:{:02}", input.hour, input.minute),
            "latitude": input.latitude,
            "longitude": input.longitude,
            "gender": if input.female { "female" } else { "male" },
        },
        "chart": chart,
        "planets": planets,
        "houses": houses_out,
        // 与契约 `qizhengkin` 同形：shensha.items[].branchName + branchMap（地支名→神煞名）；
        // bazi 为原版 `get_bazi_stems_branches` 的 snake_case 八字段 + 四柱字符串。
        "shensha": shensha_out,
        "bazi": bazi_out,
        "liming": {
            "lon": liming_lon,
            "lonText": deg_text(liming_lon),
            "signChinese": TWELVE_SIGNS_CHINESE[sign_index(liming_lon)],
            "zi": EARTHLY_BRANCHES[(10 + 12 - sign_index(liming_lon)) % 12],
            "mingGongBranchName": EARTHLY_BRANCHES[ming_gong_branch % 12],
            "mansionBase": su28_simplified(&liming_xiu),
            "mansionBaseTraditional": liming_xiu,
            "mansionNow": su28_simplified(&liming_now_xiu),
            "mansionNowTraditional": liming_now_xiu,
            "mansionNowDegree": liming_now_deg,
            "mansionNowText": format!("{}{} {:.2}°", su28_simplified(&liming_now_xiu), mansion_element(&MANSIONS_LIMING, &liming_now_xiu), liming_now_deg),
            "mansionOld": su28_simplified(&liming_old_xiu),
            "mansionOldTraditional": liming_old_xiu,
            "mansionOldDegree": liming_old_deg,
            "mansionOldText": format!("{}{} {:.2}°", su28_simplified(&liming_old_xiu), mansion_element(&MANSIONS_ANCIENT, &liming_old_xiu), liming_old_deg),
        },
        "mansions": mansion_systems,
        "warnings": warnings,
        // 神煞 / 四柱已真实交付；仍缺的是庙旺/化曜（Java Moira 规则层）、
        // 格局（规则层）与年限（大限）→ 保留在 pendingFields，complete 仍为 false。
        "completeQizhengNatalAvailable": pending_fields.is_empty(),
        "pendingFields": pending_fields,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request() -> Value {
        json!({
            "date": "1985-08-26",
            "time": "02:55:00",
            "zone": "+08:00",
            "latitude": 22.3193,
            "longitude": 114.1694,
            "gender": "male",
        })
    }

    #[test]
    fn natal_chart_is_real_swiss_and_deterministic() {
        let first = compute(&request()).expect("real natal chart");
        let second = compute(&request()).expect("repeat natal chart");
        assert_eq!(first, second, "同输入必须完全确定（不得引入时间戳/随机）");
        let out = &first;

        // 口径自报必须齐全
        for key in ["source", "zodiac", "houseSystem", "ayanamsa", "mansionSystem", "jd"] {
            assert!(!out[key].is_null(), "缺少口径字段 {key}");
        }
        assert_eq!(out["zodiac"], json!("tropical"));
        assert_eq!(out["houseSystem"], json!("placidus"));
        assert!(out["ayanamsa"]["valueDeg"].as_f64().unwrap() > 28.0);

        // 11 曜（七政 + 四餘）且黄经/黄纬/速度均为真实有限值
        let planets = out["planets"].as_array().unwrap();
        assert_eq!(planets.len(), 11);
        for planet in planets {
            let lon = planet["longitude"].as_f64().unwrap();
            let lat = planet["latitude"].as_f64().unwrap();
            let speed = planet["speed"].as_f64().unwrap();
            assert!((0.0..360.0).contains(&lon), "{} 黄经越界", planet["name"]);
            assert!(lat.abs() < 20.0, "{} 黄纬异常 {}", planet["name"], lat);
            assert!(speed.is_finite());
            assert!(!planet["mansionName"].as_str().unwrap().is_empty());
        }
        // 罗睺 = 计都 + 180°（原版定义），且四餘都不参与相位
        let ketu = planets.iter().find(|p| p["id"] == json!("Ketu")).unwrap();
        let rahu = planets.iter().find(|p| p["id"] == json!("Rahu")).unwrap();
        let diff = (rahu["longitude"].as_f64().unwrap() - ketu["longitude"].as_f64().unwrap())
            .rem_euclid(360.0);
        assert!((diff - 180.0).abs() < 1e-9, "罗睺应恒为计都+180°，实际 {diff}");

        // 十二宫：命宫永远在 index 0，且地支互不重复
        let houses = out["houses"].as_array().unwrap();
        assert_eq!(houses.len(), 12);
        assert_eq!(houses[0]["name"], json!("命宮"));
        assert_eq!(houses[0]["branchName"], out["chart"]["mingGongBranchName"]);
        let mut branches = std::collections::HashSet::new();
        for house in houses {
            assert!(branches.insert(house["branchName"].as_str().unwrap().to_string()));
        }
    }

    /// 与独立 Swiss 会话交叉校验（同 flags / 同 JD）：黄经一致到 1e-9。
    ///
    /// 说明：`qizheng_election_dynamic::Scanner::position` 是私有的，无法直接取数；
    /// 该模块与本模块用的是同一 Swiss 调用（SWIEPH|SPEED，同一 julian_day 口径），
    /// 因此这里用「独立会话 + 独立 FFI 调用」作为 1e-9 的数值对照，
    /// 另有 `natal_mansion_boundaries_match_election_distars_band` 与
    /// `natal_matches_election_explain_at_real_moment` 两条跨模块校验。
    #[test]
    fn natal_longitudes_equal_independent_swiss_session_at_1e_9() {
        let out = compute(&request()).expect("natal");
        let jd = out["jd"].as_f64().unwrap();
        let swe = EphemerisSession::new(Some(xuanyu_ephe::SiderealMode {
            mode: 255,
            t0: julian_day(1300, 1, 1, 0., true),
            ayan_t0: 4.,
        }))
        .expect("independent session");
        for (id, body) in [
            ("Sun", 0),
            ("Moon", 1),
            ("Mercury", 2),
            ("Venus", 3),
            ("Mars", 4),
            ("Jupiter", 5),
            ("Saturn", 6),
            ("Ketu", MEAN_NODE),
            ("DarkMoon", MEAN_APOG),
            ("PurpleClouds", OSCU_APOG),
        ] {
            let expected = norm360(swe.planet(jd, body, SWIEPH | SPEED).unwrap()[0]);
            let actual = out["planets"]
                .as_array()
                .unwrap()
                .iter()
                .find(|p| p["id"] == json!(id))
                .unwrap()["longitude"]
                .as_f64()
                .unwrap();
            let delta = (actual - expected).abs();
            assert!(
                delta < 1e-9,
                "{id} 黄经与独立 Swiss 会话不一致：{actual} vs {expected}（Δ={delta}）"
            );
        }
    }

    /// 宿界表转录校验：**基线表**（原版 `TWENTY_EIGHT_MANSIONS`，MOIRA 距星）必须与
    /// **已过 9567 例原版金标**的动态距星 (`qizheng_election_mansion::distars`) 大致同宿。
    ///
    /// 容差取「中位偏差 < 0.5° + 最大偏差 < 3°」，理由（实测，非猜测）：
    /// 原版本命基线表是 MOIRA 距星集合的**人工校订版**（原版注释：MOIRA 只有 27 个边界点，
    /// 室宿距星 α Pegasi 由传统值 ≈353.49° 补全；各宿界又与今制/古制一起按实测案例反推校准），
    /// 与择日模块使用的原始 MOIRA 距星表因此有个别宿差到 2° 量级（实测最大：心宿 ≈2.16°）。
    /// 该断言的作用是**粗粒度抓抄错**（整宿/整位小数抄错会立刻跳出中位数或 3° 上限）；
    /// 精确值保真由 `natal_liming_reproduces_original_calibration_case`（原版明写的
    /// 109.810°/80.825°/參八度/井十一度 锚点）负责。
    #[test]
    fn natal_mansion_tables_match_gold_dynamic_distars_band() {
        const MEDIAN_DRIFT: f64 = 0.5;
        const MAX_DRIFT: f64 = 3.0;
        let out = compute(&request()).expect("natal");
        let jd = out["jd"].as_f64().unwrap();
        // 真实（真黄赤交角）：Swiss SE_ECL_NUT 的第 0 位
        let swe = EphemerisSession::new(None).expect("session");
        let ecl = swe.planet(jd, -1, 0).expect("true obliquity");
        let distars = mansion::distars(jd, ecl[0]).expect("gold dynamic distars");
        assert_eq!(distars.len(), 28);
        drop(swe);
        let dynamic: std::collections::HashMap<String, f64> =
            distars.into_iter().map(|(name, lon)| (name, lon)).collect();

        let mut drifts: Vec<(f64, String)> = Vec::with_capacity(28);
        for (name, _, start) in MANSIONS_BASE.iter() {
            // 动态距星表用简体宿名（娄/毕/参/虚/张/轸），基线表用原版繁体 ⇒ 归一后比对
            let key = su28_simplified(name);
            let target = dynamic.get(key).unwrap_or_else(|| {
                panic!("动态距星表缺少 {key}（28 宿必须齐全；基线名 {name}）")
            });
            let drift = (norm360(*start) - norm360(*target)).abs();
            drifts.push((drift.min(360.0 - drift), (*name).to_string()));
        }
        assert_eq!(drifts.len(), 28);
        let mut sorted = drifts.clone();
        sorted.sort_by(|a, b| a.0.total_cmp(&b.0));
        let median = sorted[sorted.len() / 2].0;
        let worst = sorted.last().unwrap().clone();
        let top_three: Vec<String> = sorted
            .iter()
            .rev()
            .take(3)
            .map(|(d, name)| format!("{name}={d:.3}°"))
            .collect();
        assert!(
            median <= MEDIAN_DRIFT,
            "基线表与动态距星的中位偏差 {median:.3}° > {MEDIAN_DRIFT}°（疑似整表抄错）；top3={top_three:?}"
        );
        assert!(
            worst.0 <= MAX_DRIFT,
            "基线表 {name} 与动态距星偏差 {:.3}°，超出 {MAX_DRIFT}°（疑似抄错）；top3={top_three:?}",
            worst.0,
            name = worst.1
        );
    }

    /// 今制/古制表的结构完整性：28 宿各一次、数值在 0..360、宿序相邻间距为正向跨距。
    #[test]
    fn natal_liming_and_ancient_tables_are_structurally_sound() {
        let expected: std::collections::HashSet<&str> =
            MANSIONS_BASE.iter().map(|(name, _, _)| *name).collect();
        for (label, table) in [("今制", &MANSIONS_LIMING), ("古制", &MANSIONS_ANCIENT)] {
            let names: std::collections::HashSet<&str> =
                table.iter().map(|(name, _, _)| *name).collect();
            assert_eq!(names, expected, "{label}表宿名集合与基线表不一致");
            assert_eq!(table.len(), 28, "{label}表必须 28 宿");
            for (name, element, start) in table.iter() {
                assert!(
                    (0.0..360.0).contains(start),
                    "{label}表 {name} 起始 {start}° 越界"
                );
                assert!(!element.is_empty(), "{label}表 {name} 缺五行");
            }
            // 宿序相邻跨距必须落在 (0,360) 且合计 360°
            let mut total = 0.0;
            for idx in 0..28 {
                let start = norm360(table[idx].2);
                let next = norm360(table[(idx + 1) % 28].2);
                let width = (next - start).rem_euclid(360.0);
                assert!(width > 0.0, "{label}表 {idx} 宿宽为 0（宿序/数值抄错）");
                total += width;
            }
            assert!((total - 360.0).abs() < 1e-9, "{label}表宿宽合计 {total} ≠ 360");
        }
        // 今制/古制是**另一套校准**，不得与基线表相同（否则说明抄串了）
        let base: Vec<f64> = MANSIONS_BASE.iter().map(|(_, _, v)| norm360(*v)).collect();
        for (label, table) in [("今制", &MANSIONS_LIMING), ("古制", &MANSIONS_ANCIENT)] {
            let values: Vec<f64> = table.iter().map(|(_, _, v)| norm360(*v)).collect();
            assert_ne!(values, base, "{label}表与基线表完全相同（疑似抄串）");
        }
    }

    /// **原版实测案例金标**（来自 `calculator.py` 的校准注释）：
    /// 1985-08-26 02:55 香港男命 → 回归上升 ≈ 109.810°、立命 ≈ 80.825°，
    /// 且「今制=參水八度立命」（liming - 參起始 = 8.0°）、「古制=井木十一度立命」（= 11.0°）。
    /// 这条同时校验 Swiss 上升点、唐代历元岁差模型与今制/古制表转录。
    #[test]
    fn natal_liming_reproduces_original_calibration_case() {
        let out = compute(&json!({
            "date": "1985-08-26", "time": "02:55", "zone": "+08:00",
            "latitude": 22.3193, "longitude": 114.1694, "gender": "male",
        }))
        .expect("calibration case");
        let asc = out["chart"]["ascendant"].as_f64().unwrap();
        let liming = out["liming"]["lon"].as_f64().unwrap();
        eprintln!("CALIB asc={asc} liming={liming} 今制={} 古制={}",
            out["liming"]["mansionNow"], out["liming"]["mansionOld"]);
        // 原版注释给出的上升点 109.810°（其案例未给精确经纬度，故容差取 0.05°）
        assert!(
            (asc - 109.810).abs() < 0.05,
            "回归上升点与原版校准案例不符：本端 {asc}° vs 原版注释 109.810°"
        );
        assert!(
            (liming - 80.825).abs() < 0.05,
            "立命黄道度与原版校准案例不符：本端 {liming}° vs 原版反推 80.825°"
        );
        assert_eq!(out["liming"]["mansionNow"], json!("参"), "今制应立命於參宿");
        assert_eq!(out["liming"]["mansionOld"], json!("井"), "古制应立命於井宿");
        assert!(
            (out["liming"]["mansionNowDegree"].as_f64().unwrap() - 8.0).abs() < 0.05,
            "今制入宿度应为 8 度（原版：參水八度立命），实际 {}",
            out["liming"]["mansionNowDegree"]
        );
        assert!(
            (out["liming"]["mansionOldDegree"].as_f64().unwrap() - 11.0).abs() < 0.05,
            "古制入宿度应为 11 度（原版：井木十一度立命），实际 {}",
            out["liming"]["mansionOldDegree"]
        );
    }

    /// 宿界查找与宿内度数与已过金标的 `qizheng_election_mansion::mansion` 一致到 1e-9，
    /// 且「宿主」与择日模块的 11 条叶子里 `body_in_xiu` 的判定同源。
    #[test]
    fn natal_mansion_lookup_matches_gold_algorithm_at_1e_9() {
        let out = compute(&request()).expect("natal");
        let bounds = sorted_bounds(&MANSIONS_BASE);
        for planet in out["planets"].as_array().unwrap() {
            let lon = planet["longitude"].as_f64().unwrap();
            let direct = mansion::mansion(&bounds, lon).unwrap();
            assert_eq!(planet["mansionName"], json!(su28_simplified(&direct)));
            assert_eq!(planet["mansionNameTraditional"], json!(direct));
            let expected_deg = mansion_degree(&MANSIONS_BASE, &direct, lon).unwrap();
            let actual_deg = planet["mansionDegree"].as_f64().unwrap();
            assert!((actual_deg - expected_deg).abs() < 1e-9);
        }
        // 立命宿（今制/古制）同样走该算法
        let liming = out["liming"]["lon"].as_f64().unwrap();
        assert_eq!(
            out["liming"]["mansionNow"],
            json!(su28_simplified(
                &mansion::mansion(&sorted_bounds(&MANSIONS_LIMING), liming).unwrap()
            ))
        );
        assert_eq!(
            out["liming"]["mansionOld"],
            json!(su28_simplified(
                &mansion::mansion(&sorted_bounds(&MANSIONS_ANCIENT), liming).unwrap()
            ))
        );
    }

    /// 跨模块校验：与 `qizheng_election_dynamic::explain_at` 在同一真实时刻对同一星曜，
    /// 落宫必须完全一致；速度（该模块公开字符串只到 3 位小数）一致到 1e-3。
    #[test]
    fn natal_matches_election_explain_at_real_moment() {
        let out = compute(&request()).expect("natal");
        let jd = out["jd"].as_f64().unwrap();
        let mut mismatched = Vec::new();
        for (name, id) in [("日", "Sun"), ("月", "Moon"), ("木", "Jupiter"), ("火", "Mars")] {
            let natal = out["planets"]
                .as_array()
                .unwrap()
                .iter()
                .find(|p| p["id"] == json!(id))
                .unwrap();
            let natal_lon = natal["longitude"].as_f64().unwrap();
            let natal_gong = {
                const GONG: [&str; 12] = [
                    "戌", "酉", "申", "未", "午", "巳", "辰", "卯", "寅", "丑", "子", "亥",
                ];
                GONG[(natal_lon / 30.0).floor() as usize % 12]
            };
            let request = json!({
                "jd": jd,
                "gpsLat": 22.3193, "gpsLon": 114.1694,
                "nodeType": "mean", "lilithType": "mean",
                "conditions": {"type": "body_in_gong", "params": {"body": name, "values": ["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"]}},
            });
            let explained = crate::qizheng_election_dynamic::explain_at(&request).expect("explain_at");
            let actual = explained["tree"]["actual"].as_str().unwrap().to_string();
            // 形如 `日:戌宫·角宿·速+1.234`
            let gong = actual.split('·').next().unwrap().replace(&format!("{name}:"), "");
            let gong = gong.trim_end_matches('宫').to_string();
            if gong != natal_gong {
                mismatched.push(format!("{name}: 本命 {natal_gong}宫 vs 择日 {gong}宫"));
                continue;
            }
            if let Some(speed_text) = actual.split('速').nth(1) {
                let election_speed: f64 = speed_text.parse().unwrap();
                let natal_speed = natal["speed"].as_f64().unwrap();
                if (election_speed - natal_speed).abs() > 1e-3 {
                    mismatched.push(format!(
                        "{name}: 速度 本命 {natal_speed} vs 择日 {election_speed}（>1e-3）"
                    ));
                }
            }
        }
        assert!(mismatched.is_empty(), "跨模块口径漂移: {mismatched:?}");
    }

    /// 契约 `qizhengkin` 同口径参考实现：与 `xuanyu-contract/src/qizhengkin.rs`
    /// 调用 `shensha` 的表达式逐行一致（契约层为只读参考，不能反向依赖）。
    fn contract_reference(req: &Value) -> (Value, Value) {
        let natal = compute(req).expect("natal");
        let date = req["date"].as_str().unwrap();
        let time = req["time"].as_str().unwrap();
        let zone_hours = parse_zone(req["zone"].as_str().unwrap()).unwrap();
        let year: i64 = date[..4].parse().unwrap();
        let hour: u32 = time[..2].parse().unwrap();
        let jd = natal["jd"].as_f64().unwrap();
        let solar_month = natal["chart"]["solarMonth"].as_i64().unwrap();
        let hour_branch = natal["chart"]["hourBranch"].as_i64().unwrap();
        let ming_gong_branch = natal["chart"]["mingGongBranch"].as_i64().unwrap();
        let jd_for_day = jd + if hour == 23 { 1.0 } else { 0.0 };
        let jd_for_hour = if hour == 23 { jd + 1.0 } else { jd };
        let raw = qz_shensha::compute_shensha(
            year,
            solar_month,
            jd_for_day,
            hour_branch,
            zone_hours,
            Some(ming_gong_branch),
        );
        let mut bazi = qz_shensha::get_bazi_stems_branches(
            year, solar_month, jd_for_day, hour_branch, zone_hours,
        );
        let hour_bazi = qz_shensha::get_bazi_stems_branches(
            year, solar_month, jd_for_hour, hour_branch, zone_hours,
        );
        if let Some(obj) = bazi.as_object_mut() {
            obj.insert("hour_stem".into(), hour_bazi["hour_stem"].clone());
            obj.insert("hour_pillar".into(), hour_bazi["hour_pillar"].clone());
        }
        (shensha_to_contract(&raw), bazi)
    }

    /// 3 组与契约金标同生辰（1990-01-01 / 1984-02-04 23:30 / 2024-06-21）逐项对拍：
    /// 四柱字符串、神煞条数/支位/分类/来源与契约路径完全一致。
    #[test]
    fn natal_shensha_and_bazi_match_contract_path_for_three_births() {
        let cases = [
            (
                json!({
                    "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                    "latitude": 39.9, "longitude": 116.4, "gender": "male",
                }),
                ["庚午", "戊子", "丙寅", "甲午"],
            ),
            (
                json!({
                    "date": "1984-02-04", "time": "23:30:00", "zone": "+08:00",
                    "latitude": 31.2, "longitude": 121.5, "gender": "male",
                }),
                ["甲子", "丙寅", "己巳", "甲子"],
            ),
            (
                json!({
                    "date": "2024-06-21", "time": "05:51:00", "zone": "+10:00",
                    "latitude": -33.87, "longitude": 151.21, "gender": "female",
                }),
                ["甲辰", "庚午", "丙辰", "辛卯"],
            ),
        ];
        for (req, expected) in cases.iter() {
            let natal = compute(req).expect("natal");
            let (reference_shensha, reference_bazi) = contract_reference(req);
            assert_eq!(natal["shensha"], reference_shensha, "神煞与契约路径不一致: {req}");
            assert_eq!(natal["bazi"], reference_bazi, "四柱与契约路径不一致: {req}");

            let bazi = &natal["bazi"];
            assert_eq!(bazi["year_pillar"], json!(expected[0]));
            assert_eq!(bazi["month_pillar"], json!(expected[1]));
            assert_eq!(bazi["day_pillar"], json!(expected[2]));
            assert_eq!(bazi["hour_pillar"], json!(expected[3]));

            let items = natal["shensha"]["items"].as_array().unwrap();
            assert_eq!(items.len(), 120, "金标神煞条目数（{req}）");
            assert_eq!(natal["shensha"]["branchMap"].as_object().unwrap().len(), 12);
            // 首条恒为歲駕（原版地支系第一条）；支位随生辰变化，但字段必须齐全。
            assert_eq!(items[0]["name"], json!("歲駕"));
            assert_eq!(items[0]["category"], json!("中"));
            assert_eq!(items[0]["source"], json!("地支"));
            let branch = items[0]["branch"].as_i64().unwrap();
            assert_eq!(
                items[0]["branchName"],
                json!(EARTHLY_BRANCHES[branch as usize])
            );
        }
    }

    /// 分宫神煞与 `branchMap` 同源；pendingFields 只保留仍未交付的四项。
    #[test]
    fn natal_houses_carry_real_branch_shensha_and_pending_is_truthful() {
        let out = compute(&request()).expect("natal");
        let branch_map = out["shensha"]["branchMap"].as_object().unwrap().clone();
        assert!(!branch_map.is_empty(), "神煞 branchMap 不得为空");
        let mut covered = 0;
        for house in out["houses"].as_array().unwrap() {
            let branch = house["branchName"].as_str().unwrap();
            let expected = branch_map.get(branch).cloned().unwrap_or_else(|| json!([]));
            assert_eq!(house["shensha"], expected, "{branch} 支分宫神煞与 branchMap 不一致");
            if !expected.as_array().unwrap().is_empty() {
                covered += 1;
            }
        }
        assert_eq!(covered, 12, "金标 12 支均有神煞，分宫不应漏配");

        let pending: Vec<&str> = out["pendingFields"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_str().unwrap())
            .collect();
        assert!(
            !pending.contains(&"shensha"),
            "shensha 已真实交付，必须移出 pendingFields"
        );
        for key in ["dignity", "huayao", "pattern", "dasha"] {
            assert!(
                pending.contains(&key),
                "{key} 仍未交付，必须保留在 pendingFields"
            );
        }
        assert_eq!(out["completeQizhengNatalAvailable"], json!(false));
    }

    #[test]
    fn natal_rejects_missing_or_invalid_input() {
        for key in ["date", "time", "zone", "latitude", "longitude"] {
            let mut req = request();
            req.as_object_mut().unwrap().remove(key);
            let err = compute(&req).expect_err(&format!("缺少 {key} 必须 fail-closed"));
            assert!(err.contains(key), "缺 {key} 的报错没点名该字段: {err}");
        }
        for (key, bad) in [
            ("date", json!("1985/13/40")),
            ("time", json!("25:00")),
            ("zone", json!("+99:99")),
            ("latitude", json!(120.0)),
            ("longitude", json!(-200.0)),
        ] {
            let mut req = request();
            req[key] = bad;
            assert!(compute(&req).is_err(), "{key} 非法值必须拒绝");
        }
    }

    #[test]
    fn natal_flags_ignored_seconds_and_missing_gender_truthfully() {
        let mut req = request();
        req["time"] = json!("02:55:30");
        req.as_object_mut().unwrap().remove("gender");
        let out = compute(&req).expect("natal");
        let warnings = out["warnings"].as_array().unwrap();
        assert!(warnings.iter().any(|w| w.as_str().unwrap().contains("秒被忽略")));
        assert!(warnings.iter().any(|w| w.as_str().unwrap().contains("性别")));
    }
}
