//! `bazi` / `ziwei`（以及将来 `liureng-gods`）共用的旧 Java 口径层。
//!
//! 单一口径来源，避免多份真值：
//! - `java_nongli`：旧 `NongLi.toMap()` 的 30 字段（`NongliHelper.getNongLi/getNongli` 逐行）；
//! - `ordered_four_columns`：旧 `FourColumns` 形状 + 神煞顺序（`GodRule` 家族真实插入序 + Java `HashSet` 桶序）；
//! - `reshape_direction`：旧 `FateDirect[9]` 形状（含 `gong12God`/`gong12GodDirect`）；
//! - `direct_time_jdn`：旧 `BaZiDirect` 的 JD 累加（9 步 `+= 10*365.2425` 后的值）。
//!
//! 依赖方向：`shared_bazi` → `god_rule`/`java_hashset`/`java_order`/`gong12`/`jieqi`；
//! `bazi.rs` 与 `ziwei.rs` 只依赖本模块（互不依赖）。

use serde_json::{json, Map, Value};
use std::collections::HashMap;

use xuanyu_core::shared_primitives::{BRANCHES, STEMS};

/// 二十四节气（立春起，0 基）：旧核心 `jieord` 用的就是这个序（大雪=20、夏至=9）。
const TERMS: [&str; 24] = [
    "立春", "雨水", "惊蛰", "春分", "清明", "谷雨", "立夏", "小满", "芒种", "夏至", "小暑", "大暑",
    "立秋", "处暑", "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至", "小寒", "大寒",
];

/// 六十甲子纳音（30 组，每组两个干支）——旧 `StemBranch.getNaYing/getNaYingElement` 同表。
const NAYIN: [(&str, &str); 30] = [
    ("海中金", "金"), ("炉中火", "火"), ("大林木", "木"), ("路旁土", "土"), ("剑锋金", "金"),
    ("山头火", "火"), ("涧下水", "水"), ("城头土", "土"), ("白蜡金", "金"), ("杨柳木", "木"),
    ("泉中水", "水"), ("屋上土", "土"), ("霹雳火", "火"), ("松柏木", "木"), ("长流水", "水"),
    ("砂中金", "金"), ("山下火", "火"), ("平地木", "木"), ("壁上土", "土"), ("金箔金", "金"),
    ("覆灯火", "火"), ("天河水", "水"), ("大驿土", "土"), ("钗钏金", "金"), ("桑柘木", "木"),
    ("大溪水", "水"), ("砂中土", "土"), ("天上火", "火"), ("石榴木", "木"), ("大海水", "水"),
];

/// 人元司令表：旧核心以 classpath 资源加载，原样 vendored（见 `data/PROVENANCE.md`）。
pub(crate) const JIEQI_CHEF_JSON: &str = include_str!("../data/jieqi_chef.json");


pub(crate) fn jiazi() -> Vec<String> {
    (0..60)
        .map(|i| format!("{}{}", STEMS[i % 10], BRANCHES[i % 12]))
        .collect()
}

/// 干支 → 六十甲子序号（0 基）。
pub(crate) fn jiazi_index(ganzi: &str) -> Option<usize> {
    jiazi().iter().position(|z| z == ganzi)
}

/// 干支 → (纳音名, 纳音五行)。
pub(crate) fn nayin_of(ganzi: &str) -> Option<(&'static str, &'static str)> {
    Some(NAYIN[jiazi_index(ganzi)? / 2])
}

/// 旧 `DateTimeUtility.getDayOfWeek(double jdn)`：`(long)(jdn + 2) % 7`（0=周日…6=周六）。
pub(crate) fn day_of_week(jdn: f64) -> i64 {
    ((jdn + 2.0).trunc() as i64) % 7
}

/// 旧 `DateTimeUtility.getOnlyDateNum`（公历/儒略历分界与地板除口径逐行照抄）。
pub(crate) fn only_date_num(date: &str) -> i64 {
    let negative = date.starts_with('-');
    let parts: Vec<i64> = date.trim_start_matches('-')
        .split('-')
        .filter(|s| !s.is_empty())
        .map(|s| s.parse::<i64>().unwrap_or(0))
        .collect();
    let mut iter = parts.iter();
    let first = *iter.next().unwrap_or(&0);
    let rest: Vec<i64> = iter.cloned().collect();
    let (neg, year, month, day) = if rest.len() == 3 {
        (true, first, rest[0], rest[1])
    } else {
        (false, first, rest.first().cloned().unwrap_or(1), rest.get(1).cloned().unwrap_or(1))
    };
    let year = if (neg || negative) && year > 0 { -year } else { year };
    let a = (14 - month) / 12;
    let mut y = year + 4800 - a;
    if year < 0 {
        y += 1;
    }
    let m = month + 12 * a - 3;
    let grego = !(year < 1582 || (year == 1582 && month < 10) || (year == 1582 && month == 10 && day < 15));
    if grego {
        day + (153 * m + 2) / 5 + 365 * y + y.div_euclid(4) - y.div_euclid(100) + y.div_euclid(400) - 32045
    } else {
        day + (153 * m + 2) / 5 + 365 * y + y.div_euclid(4) - 32083
    }
}

/// 旧 `DateTimeUtility.getTimeNum`：`(h + m/60 + s/3600)/24`。
pub(crate) fn time_num(time: &str) -> f64 {
    let parts: Vec<&str> = time.split(':').collect();
    let mut n = parts.first().and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.0)
        + parts.get(1).and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.0) / 60.0;
    if let Some(sec) = parts.get(2).and_then(|v| v.parse::<f64>().ok()) {
        n += sec / 3600.0;
    }
    n / 24.0
}

/// 旧 `DateTimeUtility.getZoneJdn`：`sym*(hour + minute/60.0)/24.0`。
pub(crate) fn zone_jdn(zone: &str) -> f64 {
    let (sym, rest) = match zone.strip_prefix('-') {
        Some(rest) => (-1.0, rest),
        None => (1.0, zone.strip_prefix('+').unwrap_or(zone)),
    };
    let mut parts = rest.split(':');
    let hour: f64 = parts.next().and_then(|v| v.parse().ok()).unwrap_or(0.0);
    let minute: f64 = parts.next().and_then(|v| v.parse().ok()).unwrap_or(0.0);
    sym * (hour + minute / 60.0) / 24.0
}

/// 旧 `DateTimeUtility.getDateNum(datestr, zone)`：`onlyDate + (timeNum - zoneJdn) - 0.5`。
/// 运算顺序必须与 Java 完全一致（金标 `nongli.jdn` 与 `directTimeJdn` 只对这条路径逐位相同）。
pub fn date_num(datetime: &str, zone: &str) -> f64 {
    let mut iter = datetime.split(' ');
    let date = iter.next().unwrap_or("1970-01-01");
    let time = iter.next().unwrap_or("00:00:00");
    only_date_num(date) as f64 + (time_num(time) - zone_jdn(zone)) - 0.5
}

pub(crate) fn stem_element(stem: &str) -> &'static str {
    match stem {
        "甲" | "乙" => "木",
        "丙" | "丁" => "火",
        "戊" | "己" => "土",
        "庚" | "辛" => "金",
        _ => "水",
    }
}

pub(crate) fn get(obj: &Value, key: &str) -> Value {
    obj.get(key).cloned().unwrap_or(Value::Null)
}

/// 递归去掉 UI 路径专用的 `naYin` 别名（legacy 契约的列里没有该键）。
pub(crate) fn strip_na_yin(value: &Value) -> Value {
    match value {
        Value::Object(map) => {
            let mut out = Map::new();
            for (k, v) in map {
                if k == "naYin" {
                    continue;
                }
                out.insert(k.clone(), strip_na_yin(v));
            }
            Value::Object(out)
        }
        Value::Array(list) => Value::Array(list.iter().map(strip_na_yin).collect()),
        other => other.clone(),
    }
}

/// v3.16.1 `NongliHelper.getJieqiInEffect`: last solar term (Jie or Zhongqi)
/// strictly before local 00:00:00 of `clock_date` in `zone`.
fn day_start_jieqi(clock_date: &str, zone: &str) -> (Value, Value) {
    use std::sync::{Mutex, OnceLock};
    static CACHE: OnceLock<Mutex<HashMap<(i32, String), Vec<(String, f64, String)>>>> =
        OnceLock::new();
    let load_year = |year: i32| -> Vec<(String, f64, String)> {
        let cache = CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        let key = (year, zone.to_string());
        if let Ok(guard) = cache.lock() {
            if let Some(hit) = guard.get(&key) {
                return hit.clone();
            }
        }
        let mut list = Vec::new();
        if let Ok(value) = xuanyu_bazi::traditional_solar_terms::compute_solar_terms(&json!({
            "year": year,
            "zone": zone,
        })) {
            if let Some(terms) = value.pointer("/fenzhi/terms").and_then(Value::as_array) {
                for term in terms {
                    let name = term
                        .get("jieqi")
                        .and_then(Value::as_str)
                        .unwrap_or_default()
                        .to_string();
                    let jd = term.get("jd").and_then(Value::as_f64).unwrap_or(f64::NAN);
                    let time = term
                        .get("time")
                        .and_then(Value::as_str)
                        .unwrap_or_default()
                        .to_string();
                    if !name.is_empty() && jd.is_finite() && !time.is_empty() {
                        list.push((name, jd, time));
                    }
                }
            }
        }
        if let Ok(mut guard) = cache.lock() {
            guard.insert(key, list.clone());
        }
        list
    };
    let Some(year) = clock_date
        .rsplit_once('-')
        .and_then(|(ym, _)| ym.rsplit_once('-'))
        .and_then(|(y, _)| y.parse::<i32>().ok())
    else {
        return (Value::Null, Value::Null);
    };
    if year == 0 {
        return (Value::Null, Value::Null);
    }
    let day_start_jdn = date_num(&format!("{clock_date} 00:00:00"), zone);
    let last_before = |terms: &[(String, f64, String)]| -> Option<(String, String)> {
        terms
            .iter()
            .filter(|(_, jd, _)| *jd < day_start_jdn)
            .max_by(|a, b| a.1.total_cmp(&b.1))
            .map(|(name, _, stamp)| (name.clone(), stamp.clone()))
    };
    let prev_year = if year == 1 { -1 } else { year - 1 };
    let next_year = if year == -1 { 1 } else { year + 1 };
    let mut span = load_year(prev_year);
    span.extend(load_year(year));
    span.extend(load_year(next_year));
    let found = last_before(&span)
        .or_else(|| {
            // `traditional_solar_terms::compute_solar_terms` is restricted to 1800..=2399;
            // fall back to `java_lunar` for 1582 reform gap, 1582-10-15..1799, 1800-01 early Jan, and >=2400.
            let lunar = xuanyu_bazi::java_lunar::for_java_clock_date(clock_date, zone).ok()?;
            let name = lunar.get("jieqiAtDayStart")?.as_str()?.to_string();
            let stamp = lunar.get("jieqiAtDayStartTime")?.as_str()?.to_string();
            Some((name, stamp))
        });
    match found {
        Some((name, stamp)) => (json!(name), json!(stamp)),
        None => (Value::Null, Value::Null),
    }
}

pub fn java_nongli(args: &Value, core: &Value) -> Result<Value, String> {
    let calendar = get(core, "calendar");
    // OnlyFourColumns uses the selected basis for the calendar and Julian day.
    // BaZi retains the initially computed true-solar timestamp for display.
    let source_calendar = args["_sourcePerChartCalendar"] == true;
    let display_solar_time = calendar["solarTime"].as_str().unwrap_or_default();
    let solar_time = calendar
        .get(if source_calendar { "basisTime" } else { "solarTime" })
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let clock_time = calendar
        .get("clockTime")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    // BaZi.oldBirth only replaces separators; it retains supplied year width.
    // The calendar's calculated dates still use the reference %02d formatting.
    let clock_time = match (
        args.get("date").and_then(Value::as_str),
        args.get("time").and_then(Value::as_str),
    ) {
        (Some(date), Some(time)) => {
            let era = if clock_time.starts_with('-') && !date.starts_with('-') {
                "-"
            } else {
                ""
            };
            format!("{era}{} {time}", date.replace('/', "-"))
        }
        _ => clock_time,
    };
    // 旧 `NongliHelper.getNongLi`：农历按**真太阳时**（`realBirth`）取，不是钟表时刻
    // （`NongliHelper.java:456-464`：先 addOffset 得 realBirth，再 getNongli(ad, realBirth, ...)）。
    let lunar_args = {
        let mut m = args.as_object().cloned().unwrap_or_default();
        m.remove("options");
        if let Some((date, time)) = solar_time.split_once(' ') {
            m.insert("date".into(), json!(date));
            m.insert("time".into(), json!(time));
        }
        // `solar_time` 已是真太阳时（历法层 addOffset 后的 realBirth）；Java `getNongli`
        // 直接按它取农历，不再二次校正。这里标成 direct，避免 `compute_ui_calendar`
        // 按钟表时刻再叠加一次经度时差（晚子/凌晨会跨日界，农历日差一天）。
        m.insert("timeAlg".into(), json!(1));
        Value::Object(m)
    };
    // NongliHelper carries orgad through the solar-time round trip. A BC birth
    // remains on the historical month-table path if its corrected stamp is AD.
    let clock_bc = clock_time.starts_with('-')
        || args.get("ad").and_then(Value::as_i64).is_some_and(|ad| ad != 1);
    let original_bc = solar_time.starts_with('-') || clock_bc;
    let solar_date = solar_time.split(' ').next().unwrap_or_default();
    let historical = original_bc || solar_date.rsplit_once('-')
        .and_then(|(ym, d)| ym.rsplit_once('-').map(|(y, m)| (y, m, d)))
        .and_then(|(y, m, d)| Some((y.parse::<i32>().ok()?, m.parse::<u32>().ok()?, d.parse::<u32>().ok()?)))
        .is_some_and(|ymd| ymd < (1582, 10, 15) || ymd.0 > 9999);
    let lunar_date = if original_bc && !solar_date.starts_with('-') {
        format!("-{solar_date}")
    } else {
        solar_date.to_string()
    };
    let lunar = if historical {
        let zone = args.get("zone").and_then(Value::as_str).unwrap_or("+08:00");
        xuanyu_bazi::java_lunar::for_date(&lunar_date, zone)?
    } else {
        get(&xuanyu_bazi::bazi_lunar::compute_ui_calendar(&lunar_args)?, "nongli")
    };
    let lunar_year_gz = lunar
        .get("yearGZByLunar")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    // 金标 `month` 不带闰前缀（闰信息只在 `leap` 布尔里；金标 b17/b18：
    // `2023-03-22` → `month="二月"` + `leap=true`），而 `compute_ui_calendar` 的
    // `nongli.month` 复用 lunar-javascript 的显示（闰月带「闰」前缀），故此处剥前缀。
    let month_name_raw = lunar.get("month").and_then(Value::as_str).unwrap_or_default().to_string();
    let month_name = month_name_raw
        .strip_prefix('闰')
        .or_else(|| month_name_raw.strip_prefix('閏'))
        .unwrap_or(&month_name_raw)
        .to_string();
    let day_name = lunar.get("day").and_then(Value::as_str).unwrap_or_default().to_string();
    let leap = lunar.get("leap").and_then(Value::as_bool).unwrap_or(false);
    let month_num = lunar.get("monthNum").and_then(Value::as_i64).unwrap_or(0);
    let day_num = lunar.get("dayNum").and_then(Value::as_i64).unwrap_or(0);
    let year = if lunar_year_gz.is_empty() {
        calendar.get("year").and_then(|y| y.get("ganzi")).and_then(Value::as_str).unwrap_or_default().to_string()
    } else {
        lunar_year_gz
    };
    let mut year_jieqi = calendar.get("year").and_then(|y| y.get("ganzi")).and_then(Value::as_str).unwrap_or_default().to_string();
    let mut month_ganzi = if calendar.get("southMonth").and_then(Value::as_str) == Some("chong") {
        // 对冲只换四柱月柱；农历 monthGanZi 按未对冲的节气月与立春年干五虎遁
        // （Java `BaZiHelper.getMonthGanziStr(yearJieqi, nongliMonth)`）。
        let yi = calendar.pointer("/year/stemIndex").and_then(Value::as_u64).unwrap_or(0) as i64;
        let mi = calendar.get("monthNumber").and_then(Value::as_i64).unwrap_or(1) - 1;
        format!(
            "{}{}",
            STEMS[((yi % 5) * 2 + 2 + mi).rem_euclid(10) as usize],
            BRANCHES[(mi + 2).rem_euclid(12) as usize]
        )
    } else {
        calendar.get("month").and_then(|y| y.get("ganzi")).and_then(Value::as_str).unwrap_or_default().to_string()
    };
    let day_ganzi = calendar.get("day").and_then(|y| y.get("ganzi")).and_then(Value::as_str).unwrap_or_default().to_string();
    let time_ganzi = calendar.get("hour").and_then(|y| y.get("ganzi")).and_then(Value::as_str).unwrap_or_default().to_string();
    let (year_naying, year_element) = nayin_of(&year).unwrap_or(("  ", "  "));
    let zone = args.get("zone").and_then(Value::as_str).unwrap_or("+08:00");
    let jdn = date_num(&solar_time, zone);
    let clock_jdn = date_num(&clock_time, zone);
    let day_of_week = day_of_week(jdn);
    let prev_jie = get(&calendar, "prevJie");
    let mut prev_name = prev_jie.get("name").and_then(Value::as_str).unwrap_or_default().to_string();
    // 南半球（lat<0）时历法层把节气名按「对季」标注（金标 b08 的 `calendar.lichun.name` 是「立秋」，
    // 时刻却是 2024-02-04 立春）。旧 `NongLi` 的 `jieord/chef/jiedelta` 用北半球标准名，
    // 故按 24 节气序还原 +12 位。
    let northern_lichun = calendar
        .pointer("/lichun/name")
        .and_then(Value::as_str)
        .unwrap_or("立春");
    if northern_lichun != "立春" {
        if let Some(pos) = TERMS.iter().position(|t| *t == prev_name) {
            prev_name = TERMS[(pos + 12) % 24].to_string();
        }
    }
    // v3.17.0 NongliHelper.getNongLi: 缺省 jieqiFrame="apparent"（按换算后的视时比交节）；
    // 仅显式 jieqiFrame="absolute" 时按钟表时刻（绝对时刻）比交节。
    let jieqi_by_clock = args.get("jieqiFrame").and_then(Value::as_str) == Some("absolute");
    let ref_jdn = if jieqi_by_clock { clock_jdn } else { jdn };
    let prev_jd = prev_jie.get("jd").and_then(Value::as_f64).unwrap_or(ref_jdn);
    let delta_days = (ref_jdn - prev_jd).trunc() as i64;
    let jiedelta = format!("{prev_name}后第{}天", delta_days + 1);
    let jieord = TERMS.iter().position(|t| *t == prev_name).map(|i| i as i64).unwrap_or(0);
    let clock_date_raw = clock_time.split(' ').next().unwrap_or_default();
    // The clock lookup must retain the input era even if apparent solar time
    // moved across the BCE/CE boundary in the first lookup.
    let clock_date = if clock_bc && !clock_date_raw.starts_with('-') {
        format!("-{clock_date_raw}")
    } else {
        clock_date_raw.to_string()
    };
    let clock_lunar_diff = jieqi_by_clock && clock_date != lunar_date;
    let clock_lunar_opt = if clock_lunar_diff && (source_calendar || historical) {
        let clock_historical = clock_bc || clock_date_raw.rsplit_once('-')
            .and_then(|(ym, d)| ym.rsplit_once('-').map(|(y, m)| (y, m, d)))
            .and_then(|(y, m, d)| Some((y.parse::<i32>().ok()?, m.parse::<u32>().ok()?, d.parse::<u32>().ok()?)))
            .is_some_and(|ymd| ymd < (1582, 10, 15) || ymd.0 > 9999);
        if clock_historical {
            Some(xuanyu_bazi::java_lunar::for_java_clock_date(&clock_date, zone)?)
        } else {
            let mut m = args.as_object().cloned().unwrap_or_default();
            m.remove("options");
            if let Some((d, t)) = clock_time.split_once(' ') {
                m.insert("date".into(), json!(d));
                m.insert("time".into(), json!(t));
            }
            m.insert("timeAlg".into(), json!(1));
            Some(get(&xuanyu_bazi::bazi_lunar::compute_ui_calendar(&Value::Object(m))?, "nongli"))
        }
    } else {
        None
    };
    let ref_date = if jieqi_by_clock { &clock_date } else { &lunar_date };
    let ref_lunar = clock_lunar_opt.as_ref().unwrap_or(&lunar);
    if source_calendar {
        let clk_month_num = ref_lunar.get("monthNum").and_then(Value::as_i64).unwrap_or(month_num);
        let clk_year_gz = ref_lunar
            .get("yearGZByLunar")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| year.clone());
        if (1..=12).contains(&clk_month_num) {
            if let Some(mut cycle) = jiazi_index(&clk_year_gz) {
                // NongliHelper derives this label from the reference lunar month and term.
                let term_month = jieord / 2 + 1;
                let mut month = clk_month_num;
                if term_month != clk_month_num {
                    if month == 12 && term_month == 1 {
                        month = 1;
                        cycle = (cycle + 1) % 60;
                    } else if term_month < clk_month_num {
                        month -= 1;
                    }
                    if term_month == 12 {
                        // v3.17.0: 过了小寒即丑月；冬月(11)里过了小寒节气年不变，但月柱须为丑月(12)。
                        if month != 11 {
                            cycle = (cycle + 59) % 60;
                        }
                        month = 12;
                    } else if term_month > clk_month_num {
                        month = term_month;
                    }
                }
                let month_index = (month - 1) as usize;
                year_jieqi = format!("{}{}", STEMS[cycle % 10], BRANCHES[cycle % 12]);
                month_ganzi = format!(
                    "{}{}",
                    STEMS[((cycle % 5) * 2 + 2 + month_index) % 10],
                    BRANCHES[(month_index + 2) % 12],
                );
            }
        }
    }
    let (jieqi_year_naying, jieqi_year_element) = nayin_of(&year_jieqi).unwrap_or(("  ", "  "));
    let chef_table: Value =
        serde_json::from_str(JIEQI_CHEF_JSON).map_err(|e| format!("jieqi_chef.json: {e}"))?;
    let mut gan = "甲".to_string();
    if let Some(segments) = chef_table.get(&prev_name).and_then(Value::as_array) {
        let mut cnt = 0i64;
        let mut picked = false;
        for seg in segments {
            if let Some(obj) = seg.as_object() {
                if let Some((g, days)) = obj.iter().next() {
                    gan = g.clone();
                    cnt += days.as_i64().unwrap_or(0);
                    // v3.17.0 NongliHelper.chefGan: delta_days 为 0 起，第 cnt 天（delta_days == cnt - 1）仍属本段，
                    // delta_days == cnt 即进入下一段。
                    if delta_days < cnt {
                        picked = true;
                        break;
                    }
                }
            }
        }
        if !picked {
            if let Some(last) = segments.last().and_then(Value::as_object) {
                if let Some((g, _)) = last.iter().next() {
                    gan = g.clone();
                }
            }
        }
    }
    let chef = format!("{gan}{}用事", stem_element(&gan));
    let date = lunar_date.clone();
    // v3.17.0: 当日交气与当日 0 点当令节气按交节比较口径的日期 ref_date 判。
    let (jieqi, jieqi_time, jieqi_jdn) = {
        let mut found: Option<(Value, Value, Value)> = None;
        for term in [get(&calendar, "prevJie"), get(&calendar, "nextJie")] {
            let name = term.get("name").and_then(Value::as_str).unwrap_or_default();
            let Some(term_jd) = term.get("jd").and_then(Value::as_f64) else {
                continue;
            };
            let stamp = match term.get("time").and_then(Value::as_str) {
                Some(text) if !text.is_empty() => text.to_string(),
                _ => {
                    let zone_shift = crate::jieqi::zone_hours(zone);
                    let (y, mo, d, h, mi, s) =
                        crate::jieqi::jd_to_parts(term_jd + zone_shift / 24.0);
                    format!("{y:04}-{mo:02}-{d:02} {h:02}:{mi:02}:{s:02}")
                }
            };
            if name.is_empty() || stamp.split(' ').next() != Some(ref_date.as_str()) {
                continue;
            }
            let name = if northern_lichun != "立春" {
                TERMS
                    .iter()
                    .position(|t| *t == name)
                    .map(|pos| TERMS[(pos + 12) % 24].to_string())
                    .unwrap_or_else(|| name.to_string())
            } else {
                name.to_string()
            };
            found = Some((json!(name), json!(stamp), json!(term_jd)));
            break;
        }
        if found.is_none() {
            let birth_year = ref_date
                .rsplit_once('-')
                .and_then(|(ym, _)| ym.rsplit_once('-'))
                .and_then(|(y, _)| y.parse::<i32>().ok())
                .unwrap_or(0);
            if birth_year != 0 {
                let prev_y = if birth_year == 1 { -1 } else { birth_year - 1 };
                let next_y = if birth_year == -1 { 1 } else { birth_year + 1 };
                let years = [prev_y, birth_year, next_y];
                if let Some((name, stamp, term_jd)) =
                    crate::jieqi::term_on_date(&years, zone, ref_date)
                {
                    found = Some((json!(name), json!(stamp), json!(term_jd)));
                }
            }
        }
        if historical { (get(ref_lunar, "jieqi"), get(ref_lunar, "jieqiTime"), get(ref_lunar, "jieqiJdn")) }
        else { found.unwrap_or((Value::Null, Value::Null, json!(0.0))) }
    };
    let (jieqi_at_day_start, jieqi_at_day_start_time) = if historical {
        (
            get(ref_lunar, "jieqiAtDayStart"),
            get(ref_lunar, "jieqiAtDayStartTime"),
        )
    } else {
        day_start_jieqi(ref_date, zone)
    };
    let ad = if original_bc { -1 } else { args.get("ad").and_then(Value::as_i64).unwrap_or(1) };
    // `moonTime/moonJdn`：旧 `NongliHelper.getNongli` 只在「出生日（真太阳时日期）== 该农历月朔日」
    // 时填（`firstDt.equals(date)`），值是月表里的合朔瞬时与东八区时刻串（`flatlib toCNString`，
    // 秒截断）。金标 bazi/liureng b17 `moonJdn 2460025.224416382` / `moonTime "01:23:09"`，
    // b19/b20 `2460675.4352901126` / `"06:26:48"`；非朔日恒 `0.0/null`。
    let (moon_jdn, moon_time) = if historical { (get(&lunar, "moonJdn"), get(&lunar, "moonTime")) } else { match xuanyu_bazi::bazi_calendar::moon_of_date(&date) {
        Some((instant, stamp)) => {
            let clock = stamp
                .split_once(' ')
                .map(|(_, t)| t.to_string())
                .unwrap_or_else(|| stamp.clone());
            // 月表按东八区编算：非 +08:00 用例仍给北京时间并附注（与 contract `/nongli` 同口径）。
            let clock = if zone == "+08:00" {
                clock
            } else {
                format!("{clock}（北京时间）")
            };
            (json!(instant), Value::String(clock))
        }
        None => (json!(0.0), Value::Null),
    }};

    Ok(json!({
        "birth": display_solar_time,
        "year": year,
        "yearJieqi": year_jieqi,
        "month": month_name,
        "day": day_name,
        "dayInt": day_num,
        "monthInt": month_num,
        "time": time_ganzi,
        "leap": leap,
        "monthGanZi": month_ganzi,
        "dayGanZi": day_ganzi,
        "yearNaying": year_naying,
        "yearNayingElement": year_element,
        "jieqiYearNaying": jieqi_year_naying,
        "jieqiYearNayingElement": jieqi_year_element,
        "ad": ad,
        "dayOfWeek": day_of_week,
        "jdn": jdn,
        "jieqi": jieqi,
        "jieqiTime": jieqi_time,
        "jieqiJdn": jieqi_jdn,
        "jieqiAtDayStart": jieqi_at_day_start,
        "jieqiAtDayStartTime": jieqi_at_day_start_time,
        "moonTime": moon_time,
        "moonJdn": moon_jdn,
        "date": date,
        "chef": chef,
        "jiedelta": jiedelta,
        "jieord": jieord,
        "qimengYearGua": Value::Null,
        "solarTime": display_solar_time,
        "clockTime": clock_time,
    }))
}

pub(crate) fn column_cell(column: &Value, field: &str) -> String {
    column
        .get(field)
        .and_then(|v| v.get("cell"))
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string()
}

/// 方向列（`direction`/`smallDirection` 的 GanZi）神煞插入序：
/// 旧 `BaZiDirect.calculate:64-73` 对 `keygz ∈ {年, 日}` 逐键调 `GodsHelper.findGods(gz,keygz,yearZiIdx)`，
/// 本模块按源码重放命中（见 `src/god_rule.rs`），yearZiIdx 取 `fourColumns.year.branch.cell`。
pub(crate) fn direction_column_ranks(four: &Value, stem: &str, branch: &str) -> HashMap<String, usize> {
    let year_branch = four
        .pointer("/year/branch/cell")
        .and_then(Value::as_str)
        .unwrap_or_default();
    crate::god_rule::direction_ranks(four, stem, branch, year_branch)
}

/// 按 Java `HashSet` 桶序 + 真实插入序重排一个神煞数组。
/// 插入序来源：`god_rule`（按源码重放）；`taisuiGods` 例外——它来自 `taisui.json` 的
/// `gods1→gods2→gods3`（旧 `findTaiSuiGods`/`findGods(gz,keygz,yearZiIdx)` 用 List 追加），
/// 与规则表无关，不能被规则的近似 rank 覆盖。其余未知名字回落到 `java_order` 近似 rank。
pub(crate) fn sort_god_set(value: &Value, ranks: &HashMap<String, usize>, taisui: bool) -> Value {
    let Some(list) = value.as_array() else {
        return value.clone();
    };
    if !list.iter().all(Value::is_string) {
        return value.clone();
    }
    let names: Vec<String> = list
        .iter()
        .filter_map(Value::as_str)
        .map(str::to_string)
        .collect();
    let cap = crate::java_hashset::table_capacity(names.len());
    let mut keyed: Vec<(u32, usize, String)> = names
        .iter()
        .map(|name| {
            let rank = if taisui {
                crate::java_order::taisui_rank(name)
            } else {
                ranks
                    .get(name)
                    .copied()
                    .unwrap_or_else(|| crate::java_order::insertion_rank(name))
            };
            (
                crate::java_hashset::java_hash_bucket(
                    crate::java_hashset::java_string_hash(name),
                    cap,
                ),
                rank,
                name.clone(),
            )
        })
        .collect();
    keyed.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.cmp(&b.1)));
    Value::Array(keyed.into_iter().map(|(_, _, n)| Value::String(n)).collect())
}

pub(crate) fn reorder_column_gods_inner(
    column: &mut Value,
    ranks: &HashMap<String, usize>,
    skip_taisui: bool,
) {
    match column {
        Value::Object(map) => {
            for (key, child) in map.iter_mut() {
                if matches!(
                    key.as_str(),
                    "goodGods" | "badGods" | "neutralGods" | "taisuiGods"
                ) {
                    if !(skip_taisui && key == "taisuiGods") {
                        *child = sort_god_set(child, ranks, key == "taisuiGods");
                    }
                    continue;
                }
                reorder_column_gods_inner(child, ranks, skip_taisui);
            }
        }
        Value::Array(list) => {
            for item in list.iter_mut() {
                reorder_column_gods_inner(item, ranks, skip_taisui);
            }
        }
        _ => {}
    }
}

/// 对单个 GanZi 列（含 `stem`/`branch`/`stemInBranch` 子对象）重排全部神煞数组。
/// `skip_taisui` 用于 `guolaoGods`：其 `ziGods.*.taisuiGods` 已按 `taisui.json` 表序重建（List 语义），
/// 不能被 `HashSet` 桶序再排一次。
pub(crate) fn reorder_column_gods(column: &mut Value, ranks: &HashMap<String, usize>) {
    reorder_column_gods_inner(column, ranks, false);
}

/// `fourColumns.guolaoGods.ziGods[*].taisuiGods`：旧 `GodsHelper.findTaiSuiGods(yearzi)`
/// 用 `List` 按 `gods1 → gods2 → gods3` 顺序拼（`GodsHelper.java:214-240`），不走 `HashSet`。
/// 因此这一处必须按表序重建（含空串位），不能套 hash 序。
pub(crate) fn rebuild_guolao_taisui(four: &mut Value) {
    let year_zi = four
        .get("year")
        .and_then(|y| y.get("branch"))
        .and_then(|b| b.get("cell"))
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let Some(year_idx) = crate::gong12::branch_index(&year_zi) else {
        return;
    };
    let table = taisui_table();
    let Some(zi_gods) = four
        .get_mut("guolaoGods")
        .and_then(|g| g.get_mut("ziGods"))
        .and_then(Value::as_object_mut)
    else {
        return;
    };
    for (zi, node) in zi_gods.iter_mut() {
        let Some(zi_idx) = crate::gong12::branch_index(zi) else {
            continue;
        };
        let idx = (zi_idx + 12 - year_idx) % 12;
        let mut arr = Vec::with_capacity(3);
        for key in ["gods1", "gods2", "gods3"] {
            let name = table
                .get(key)
                .and_then(Value::as_array)
                .and_then(|a| a.get(idx))
                .cloned()
                .unwrap_or_else(|| json!(""));
            arr.push(name);
        }
        if let Some(obj) = node.as_object_mut() {
            obj.insert("taisuiGods".into(), Value::Array(arr));
        }
    }
}

/// 递归重排「配对数组」（`ganHe/ziCong/…` = `Map<String, Set<Item>>`，顺序 = `HashSet<Item>` 桶序）。
/// `fourColumns` 的神煞数组已由逐列 `reorder_column_gods`（`GodRule` 真实插入序）处理，
/// 这里不再碰神煞，避免用近似 rank 覆盖已正确的结果。
pub(crate) fn reorder_pairs(value: &mut Value) {
    match value {
        Value::Object(map) => {
            for (key, child) in map.iter_mut() {
                if matches!(
                    key.as_str(),
                    "ganHe" | "ganCong" | "ziCong" | "ziHe6" | "ziHe3" | "ziHui" | "ziXing"
                        | "ziCuan" | "ziPo"
                ) {
                    if let Some(inner) = child.as_object_mut() {
                        for (_, pairs) in inner.iter_mut() {
                            *pairs = crate::java_hashset::reorder_item_array(pairs);
                        }
                    }
                    continue;
                }
                reorder_pairs(child);
            }
        }
        Value::Array(list) => {
            for item in list.iter_mut() {
                reorder_pairs(item);
            }
        }
        _ => {}
    }
}

/// 旧 `FateDirect`（`FateDirect.java:10-16`）形状：`{age,startYear,mainDirect,subDirect[10],gong12God[10],gong12GodDirect}`
/// - `subDirect[i]` 是纯 `GanZi`（无 UI 的 `year`/`age`）；
/// - `gong12God[i]` = `Gong12Helper.getLiuNianGong12(subDirect[i].支, mainDirect.干支, fourColumns)`；
/// - `gong12GodDirect` = `Gong12Helper.getLiuNianGong12(mainDirect.支, mainDirect.干支, fourColumns)`。
pub(crate) fn reshape_direction(core_direction: &Value, four: &Value) -> Value {
    let Some(list) = core_direction.as_array() else {
        return Value::Array(vec![]);
    };
    let items: Vec<Value> = list
        .iter()
        .map(|item| {
            let mut main = strip_na_yin(&get(item, "mainDirect"));
            let main_ganzi = main
                .get("ganzi")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string();
            let main_stem = column_cell(&main, "stem");
            let main_zi = main
                .get("branch")
                .and_then(|b| b.get("cell"))
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string();
            {
                let ranks = direction_column_ranks(four, &main_stem, &main_zi);
                reorder_column_gods(&mut main, &ranks);
            }
            let subs: Vec<Value> = get(item, "subDirect")
                .as_array()
                .map(|a| {
                    a.iter()
                        .map(|sub| {
                            let mut cleaned = strip_na_yin(sub);
                            if let Some(obj) = cleaned.as_object_mut() {
                                obj.remove("year");
                                obj.remove("age");
                            }
                            let stem = column_cell(&cleaned, "stem");
                            let zi = column_cell(&cleaned, "branch");
                            let ranks = direction_column_ranks(four, &stem, &zi);
                            reorder_column_gods(&mut cleaned, &ranks);
                            cleaned
                        })
                        .collect()
                })
                .unwrap_or_default();
            let gong12: Vec<Value> = subs
                .iter()
                .map(|sub| {
                    let zi = sub
                        .get("branch")
                        .and_then(|b| b.get("cell"))
                        .and_then(Value::as_str)
                        .unwrap_or_default();
                    crate::gong12::liunian_columns(zi, &main_ganzi, four)
                })
                .collect();
            let gong12_direct = crate::gong12::liunian_columns(&main_zi, &main_ganzi, four);
            json!({
                "age": get(item, "age"),
                "startYear": get(item, "startYear"),
                "mainDirect": main,
                "subDirect": subs,
                "gong12God": Value::Array(gong12),
                "gong12GodDirect": gong12_direct,
            })
        })
        .collect();
    Value::Array(items)
}


/// 旧 `taisui.json`（与 `rust/xuanyu-bazi/resources/bazi/taisui.json` 同一份数据）。
const TAISUI_JSON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/xuanyu-bazi/resources/bazi/taisui.json"
));

pub(crate) fn taisui_table() -> Value {
    serde_json::from_str(TAISUI_JSON).unwrap_or(Value::Null)
}


/// v3.17.0 `BaZiDirect.forwardDirect/backwardDirect` 的 `directTimeJdn`：
/// `directTimeJdn = jieRefJdn() + (int)(jieSeconds*365.25/3)/3600.0/24.0`，
/// 随后 9 步大运循环里每步 `+= 10*365.2425`。
pub(crate) fn direct_time_jdn(core: &Value, args: &Value) -> Value {
    let calendar = get(core, "calendar");
    let zone = args
        .get("zone")
        .and_then(Value::as_str)
        .unwrap_or("+08:00");
    let jie_seconds = calendar
        .get("luck")
        .and_then(|l| l.get("jieSeconds"))
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    let sec = (jie_seconds * 365.25 / 3.0) as i64;
    let jieqi_by_clock = args.get("jieqiFrame").and_then(Value::as_str) == Some("absolute");
    let ref_time = if jieqi_by_clock {
        calendar.get("clockTime").and_then(Value::as_str).unwrap_or_default()
    } else {
        calendar
            .get("basisTime")
            .or_else(|| calendar.get("solarTime"))
            .and_then(Value::as_str)
            .unwrap_or_default()
    };
    let mut jd = date_num(ref_time, zone) + sec as f64 / 3600.0 / 24.0;
    for _ in 0..9 {
        jd += 10.0 * 365.2425;
    }
    json!(jd)
}

/// 旧 `FourColumns` 的 legacy 形状：去 UI 的 `naYin`，并按 Java 语义重排神煞与配对数组。
pub(crate) fn ordered_four_columns(base: &Value) -> Value {
    let mut four = strip_na_yin(&get(base, "fourColumns"));
    // 神煞顺序 = Java `HashSet` 桶序 + `GodRule` 家族真实插入序（`src/god_rule.rs`）。
    // `guolaoGods.ziGods.*.taisuiGods` 例外（`findTaiSuiGods` 用 List 按 gods1→gods2→gods3 拼）。
    rebuild_guolao_taisui(&mut four);
    let column_ranks = crate::god_rule::column_ranks(&four);
    for (field, zhu) in [
        ("year", "年"),
        ("month", "月"),
        ("day", "日"),
        ("time", "时"),
        ("tai", "胎"),
        ("ming", "命"),
        ("shen", "身"),
    ] {
        let Some(column) = four.get_mut(field) else {
            continue;
        };
        let ranks = column_ranks.get(zhu).cloned().unwrap_or_default();
        reorder_column_gods(column, &ranks);
    }
    // `guolaoGods` 不在 `GodRule` 体系内：用 `java_order` 近似 rank 兜底。
    if let Some(guolao) = four.get_mut("guolaoGods") {
        reorder_column_gods_inner(guolao, &HashMap::new(), true);
    }
    reorder_pairs(&mut four);
    four
}

#[cfg(test)]
mod tests {
    use super::*;

    fn nongli(ad: i32, date: &str, time: &str) -> Value {
        let args = json!({
            "ad": ad,
            "date": date,
            "time": time,
            "zone": "+08:00",
            "lon": "120e00",
            "lat": "39n54",
            "timeAlg": 1,
            "after23NewDay": false,
            "lateZiHourUseNextDay": true,
            "gender": true,
        });
        let cal = xuanyu_bazi::bazi_calendar::compute_calendar(&args).unwrap();
        java_nongli(&args, &json!({"calendar": cal})).unwrap()
    }

    /// Upstream `NongliJieqiAtDayStartTest.java`.
    #[test]
    fn test_nongli_jieqi_at_day_start() {
        let mid = nongli(-1, "-500-03-05", "10:00:00");
        assert_eq!(mid["jieqiAtDayStart"], "雨水");
        assert!(mid["jieqiAtDayStartTime"]
            .as_str()
            .unwrap()
            .starts_with("-500-02-24 "));
        assert!(mid["jiedelta"].as_str().unwrap().starts_with("立春后第"));

        let day = nongli(-1, "-500-02-24", "08:00:00");
        assert_eq!(day["jieqiAtDayStart"], "立春");
        assert_eq!(day["jieqi"], "雨水");
        assert!(day["jieqiTime"]
            .as_str()
            .unwrap()
            .starts_with("-500-02-24 09:59"));

        assert_eq!(nongli(1, "2026-02-25", "10:00:00")["jieqiAtDayStart"], "雨水");
        assert_eq!(nongli(1, "2026-03-10", "10:00:00")["jieqiAtDayStart"], "惊蛰");
        assert_eq!(nongli(1, "2026-01-03", "10:00:00")["jieqiAtDayStart"], "冬至");
    }
}
