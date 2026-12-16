//! 旧核心 `vendor/kinwuzhao/config.py` 的逐函数还原（阶段 A：干支/農曆/甲子表）。
//!
//! 所有 `行号` 均指
//! `.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/vendor/kinwuzhao/config.py`
//! （下文简写 `config.py:行`）。
//!
//! 唯一不复刻底层两件事：天干地支历的星历（旧核心用 sxtwl + ephem），
//! 这里用全仓唯一口径 `xuanyu_bazi::kin_civil_calendar::compute_calendar`
//! （寿星表定朔 + Swiss 定气），已用旧核心 Python oracle 逐例验证一致（见 tests）。
use serde_json::{json, Value};

pub const TIAN_GAN: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
pub const DI_ZHI: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

/// config.py:78-82 `jiazi()`：60 甲子。
pub fn jiazi() -> Vec<String> {
    (0..60)
        .map(|x| format!("{}{}", TIAN_GAN[x % 10], DI_ZHI[x % 12]))
        .collect()
}

/// config.py:100-103 `new_list(olist, o)` 的索引形式：返回 o 在 60 甲子中的位置。
pub fn new_list_index(o: &str) -> Option<usize> {
    jiazi().iter().position(|x| x == o)
}

/// config.py:60-63 `new_list`：从 o 起循环旋转 60 甲子。
pub fn new_list(o: &str) -> Option<Vec<String>> {
    let list = jiazi();
    let a = new_list_index(o)?;
    let mut out = Vec::with_capacity(60);
    out.extend_from_slice(&list[a..]);
    out.extend_from_slice(&list[..a]);
    Some(out)
}

/// config.py:54-58 `multi_key_dict_get`：按 `k` 在双字键的任一字符上命中。
fn multi_key_dict_get<const N: usize>(
    table: &'static [(&'static str, &'static str); N],
    k: &str,
) -> Option<&'static str> {
    let k = k.chars().next()?;
    for (keys, v) in table {
        if keys.chars().any(|c| c == k) {
            return Some(v);
        }
    }
    None
}

/// config.py:241-253 `find_lunar_hour`（五鼠遁，起子時）→ 地支 → 時柱。
/// 注意旧核心实现是「命中返回」，不会走到第二字符；此处保持同一顺序。
pub fn find_lunar_hour(day: &str) -> Option<Vec<String>> {
    const FIVE_RATS: [(&str, &str); 5] = [
        ("甲己", "甲子"),
        ("乙庚", "丙子"),
        ("丙辛", "戊子"),
        ("丁壬", "庚子"),
        ("戊癸", "壬子"),
    ];
    let start = multi_key_dict_get(&FIVE_RATS, day)?;
    let rot = new_list(start)?;
    Some(rot[..12].to_vec())
}

/// config.py:226-238 `find_lunar_month`（五虎遁，起正月）→ 農曆月 1..12 → 月柱。
pub fn find_lunar_month(year_gan: &str) -> Option<Vec<String>> {
    const FIVE_TIGERS: [(&str, &str); 5] = [
        ("甲己", "丙寅"),
        ("乙庚", "戊寅"),
        ("丙辛", "庚寅"),
        ("丁壬", "壬寅"),
        ("戊癸", "甲寅"),
    ];
    let start = multi_key_dict_get(&FIVE_TIGERS, year_gan)?;
    let rot = new_list(start)?;
    Some(rot[..12].to_vec())
}

/// config.py:255-267 `find_lunar_minute`（五狗遁，起子時）→ 返回旋转起点在 60 甲子中的下标。
/// 旧核心按 `hour[0]`（時柱天干）查表：甲己→甲戌、乙庚→丙戌、丙辛→戊戌、丁壬→庚戌、戊癸→壬戌。
pub fn find_lunar_minute_start(hour_pillar: &str) -> Option<usize> {
    const FIVE_DOGS: [(&str, &str); 5] = [
        ("甲己", "甲戌"),
        ("乙庚", "丙戌"),
        ("丙辛", "戊戌"),
        ("丁壬", "庚戌"),
        ("戊癸", "壬戌"),
    ];
    let start = multi_key_dict_get(&FIVE_DOGS, hour_pillar)?;
    new_list_index(start)
}

/// config.py:269-279 `minutes_jiazi_d(hour)` 的等价取值：
/// `t = [f"{h}:{m}" for h in range(24) for m in range(60)]` 与 `cycle(rotate)` 配对，
/// 故 `"h:m"` → `rotate[(h*60+m) % 60]`。
pub fn minute_pillar(zi_pillar: &str, hour: u32, minute: u32) -> Option<String> {
    let start = find_lunar_minute_start(zi_pillar)?;
    let idx = ((hour as usize * 60 + minute as usize) % 60 + start) % 60;
    Some(jiazi()[idx].clone())
}

/// config.py:66-67 `liujiashun_dict()`：六旬（十干首 12 支）→ 旬首。
pub fn liujiashun() -> Vec<(Vec<String>, String)> {
    let list = jiazi();
    let mut out = Vec::new();
    for i in (0..60).step_by(10) {
        let head = list[i].clone();
        let rot = new_list(&head).expect("旬首必在 60 甲子");
        out.push((rot[..10].to_vec(), head));
    }
    out
}

/// config.py:41 `sumlist`。
pub fn sumlist(items: &[f64]) -> Vec<f64> {
    let mut total = 0.0;
    items
        .iter()
        .map(|x| {
            total += *x;
            total
        })
        .collect()
}

// ---------------------------------------------------------------------------
// 五行关系（config.py:27-28）
// ---------------------------------------------------------------------------

/// config.py:27 `wuxing` 逐行（每行是一个「我」的十种目标）。
const WUXING_ROWS: [&str; 5] = [
    "火水金火木金水土土木",
    "水火火金金木土水木土",
    "火火金金木木土土水水",
    "火木水金木水土火金土",
    "木火金水水木火土土金",
];

/// config.py:27-28 `wuxing_relation_2` 的关系名（与 5 行一一对应）。
pub const REL_NAMES: [&str; 5] = ["尅我", "我尅", "比和", "生我", "我生"];

/// config.py:27-28 `wuxing_relation_2` 的真实形态：
/// `dict(zip([tuple(re.findall("..", row)) for row in wuxing.split(",")], ...))`
/// ⇒ 5 个键，每个键是该行切成的 5 个「我+目标」二元组。
/// `multi_key_dict_get` 用 `if k in keys` 逐行命中，25 组「五行×五行」正好各命中一行。
pub fn wuxing_relation_pairs() -> Vec<(String, &'static str)> {
    let mut out = Vec::new();
    for (i, row) in WUXING_ROWS.iter().enumerate() {
        let chars: Vec<char> = row.chars().collect();
        for j in 0..(chars.len() / 2) {
            let pair: String = chars[j * 2..j * 2 + 2].iter().collect();
            out.push((pair, REL_NAMES[i]));
        }
    }
    out
}

/// config.py:27-28 + `kinwuzhao.py:68-81 FiveElementsMapper.relation(my, target)` 的查表步骤：
/// 返回「我+目标」命中的关系名（尅我/我尅/比和/生我/我生）。
pub fn wuxing_relation_pair(my: &str, target: &str) -> Option<&'static str> {
    let key = format!("{my}{target}");
    wuxing_relation_pairs()
        .into_iter()
        .find(|(k, _)| *k == key)
        .map(|(_, v)| v)
}

// ---------------------------------------------------------------------------
// 農曆（config.py:58-64）
// ---------------------------------------------------------------------------

/// config.py:58-64 `lunar_date_d` 的月名表（注意「腊月」用简体「腊」）。
pub const LUNAR_MONTH_NAMES: [&str; 13] = [
    "占位", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月",
    "腊月",
];

/// 一次历法解算的结果（供 srv 层复用，避免重复调用共享历法）。
#[derive(Clone, Debug)]
pub struct Calendar {
    /// config.gangzhi 的五柱 [年,月,日,時,分]。
    pub pillars: Vec<String>,
    /// config.lunar_date_d 的 {年,農曆月,月,日}（`月` 可為負 = 閏月，sxtwl 約定）。
    pub lunar: Value,
    /// config.lunar_date_d 的 `月`（有符號，閏月為負）。
    pub lunar_month_signed: i64,
    /// 本機牆鐘（用於節氣/時間字串）。
    pub date: String,
    pub time: String,
}

fn part_str(v: &Value, key: &str) -> Result<String, String> {
    v.get(key)
        .and_then(|x| x.as_str())
        .map(|x| x.to_string())
        .ok_or_else(|| format!("calendar missing {key}"))
}

/// config.py:185-223 `gangzhi(year, month, day, hour, minute)`。
///
/// 旧核心四柱来自 sxtwl（`getYearGZ/getMonthGZ/getDayGZ/getHourGZ`）：
/// - 23 时且 `after23_new_day=1` → 日期先 +1 天再解算（`config.py:200-204`）；
/// - `hour == 23 && hour_gan_use_next_day` → 時柱取「次日日干五鼠遁起子」（`config.py:131-147`）；
/// - 日柱在 23:xx 进次日、時柱随次日日干 —— 与 `compute_ui_calendar` 的
///   `after23NewDay/lateZiHourUseNextDay` 语义一致（已用旧核心 oracle 逐例核对）。
/// - `year < 1900` 时月柱退回「五虎遁 × 農曆月」（`config.py:212-215`，保真复刻）。
pub fn gangzhi(date: &str, time: &str, zone: &str) -> Result<Calendar, String> {
    gangzhi_with_boundary(date, time, zone, true, true)
}

/// Raw Python controllers pass both switches through to the shared calendar.
/// Wuzhao's lateZi=0 follows the selected day pillar, including after23=1.
pub fn gangzhi_with_boundary(date: &str, time: &str, zone: &str, after23: bool, late_zi: bool) -> Result<Calendar, String> {
    let (hh, mm) = split_hm(time);
    let input=xuanyu_bazi::kin_civil_calendar::date_time_parts(&json!({"date":date,"time":time}))?;
    if !(1..=9999).contains(&input.0){
        let p=xuanyu_bazi::kin_civil_calendar::extreme_pillars(&json!({"date":date,"time":time,"zone":"+08:00","after23NewDay":after23,"lateZiHourUseNextDay":after23 || late_zi}))?;
        let lunar=xuanyu_bazi::kin_civil_calendar::source_sxtwl_lunar_date(input.0,input.1,input.2)?;
        let month=lunar["month"].as_i64().ok_or("source lunar month missing")?;
        let day=lunar["day"].as_i64().ok_or("source lunar day missing")?;
        let year=lunar["year"].as_i64().ok_or("source lunar year missing")?;
        let pick=|key:&str|p[key].as_str().unwrap_or("").to_string();
        let minute=minute_pillar(p["zi"].as_str().unwrap_or(""),hh,mm).ok_or("minute pillar missing")?;
        return Ok(Calendar{pillars:vec![pick("year"),pick("month"),pick("day"),pick("hour"),minute],
            lunar:json!({"年":year,"農曆月":LUNAR_MONTH_NAMES[month.unsigned_abs().min(12) as usize],"月":month.abs(),"日":day}),
            lunar_month_signed:month,date:date.to_string(),time:time.to_string()});
    }
    // 一次解算：四柱 + 農曆。
    let sol = json!({
        "date": date, "time": time, "zone": zone,
        "after23NewDay": after23, "lateZiHourUseNextDay": after23 || late_zi,
    });
    let cal = xuanyu_bazi::kin_civil_calendar::compute_calendar(&sol)?;
    // 年月柱：1900..=9999 按 sxtwl 精确交节时刻（含 jie_eve_fix）；
    // v3.16.1: 1..1900 改走 sun_year_month（太阳视黄经定节气月与立春年）。
    let (y, m) = if let Some(pillars) =
        xuanyu_bazi::kin_civil_calendar::exact_jie_year_month(date, time)?
    {
        pillars
    } else {
        xuanyu_bazi::kin_civil_calendar::sun_year_month(date, time, 8.0)?
    };
    let d = part_str(&cal["pillars"], "day")?;
    let h = part_str(&cal["pillars"], "hour")?;

    let lunar_v = cal.get("lunar").cloned().unwrap_or(Value::Null);
    let lmonth = lunar_v
        .get("month")
        .and_then(|x| x.as_i64())
        .ok_or_else(|| "calendar missing lunar.month".to_string())?;
    let lyear = lunar_v
        .get("year")
        .and_then(|x| x.as_i64())
        .ok_or_else(|| "calendar missing lunar.year".to_string())?;
    let lday = lunar_v
        .get("day")
        .and_then(|x| x.as_i64())
        .ok_or_else(|| "calendar missing lunar.day".to_string())?;

    // config.py:216-219 `zi = gangzhi1(year, month, day, 0, 0)[3]`：00:00 的時柱（未进次日）。
    let zi_cal = xuanyu_bazi::kin_civil_calendar::compute_calendar(&json!({
        "date": date, "time": "00:00:00", "zone": zone,
        "after23NewDay": 1, "lateZiHourUseNextDay": 1,
    }))?;
    let zi = part_str(&zi_cal["pillars"], "hour")?;
    let minute = minute_pillar(&zi, hh, mm).ok_or_else(|| "minute pillar miss".to_string())?;

    let lunar = json!({
        "年": lyear,
        "農曆月": if lmonth >= 1 && lmonth <= 12 {
            LUNAR_MONTH_NAMES[lmonth as usize].to_string()
        } else if lmonth < 0 && -lmonth <= 12 {
            // sxtwl 闰月用负号；月名仍按绝对值取（保真复刻 `lunar_m[int(...)]`
            // 在负索引下的实际行为见 srv 层 single 处理）。
            LUNAR_MONTH_NAMES[(-lmonth) as usize].to_string()
        } else {
            String::new()
        },
        // 参考 lunar_date_d() 的「月」是**正数月序**（闰月不带负号）：金标 b17
        // 2023-03-22（闰二月初一）月=2、b18 2020-05-23（闰四月初一）月=4。
        // 旧核心农历表用负号编码闰月，故导出绝对值；闰月信息只留在
        // lunar_month_signed（classic 层需要）。
        "月": lmonth.abs(),
        "日": lday,
    });
    let _ = h;

    Ok(Calendar {
        pillars: vec![y, m, d, h, minute],
        lunar,
        lunar_month_signed: lmonth,
        date: date.to_string(),
        time: time.to_string(),
    })
}

/// 時:分切片（容忍 "HH:MM" / "HH:MM:SS"）。
pub fn split_hm(time: &str) -> (u32, u32) {
    let mut it = time.split(':');
    let h = it.next().and_then(|x| x.trim().parse().ok()).unwrap_or(0);
    let m = it.next().and_then(|x| x.trim().parse().ok()).unwrap_or(0);
    (h, m)
}

/// config.py:23-24 索引工具。
pub fn gan_index(c: &str) -> Option<usize> {
    TIAN_GAN.iter().position(|x| *x == c)
}
pub fn zhi_index(c: &str) -> Option<usize> {
    DI_ZHI.iter().position(|x| *x == c)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Upstream `vendor/test_month_pillar_boundary.py` (`kinwuzhao.config`).
    #[test]
    fn test_wuzhao_month_pillar_boundary_v3161() {
        let cases = [
            ("1850-02-08", "12:00:00", "庚戌", "戊寅"),
            ("1682-09-04", "12:00:00", "壬戌", "戊申"),
            ("1785-06-10", "12:00:00", "乙巳", "壬午"),
            ("1600-08-07", "12:00:00", "庚子", "癸未"),
            ("1917-12-07", "12:00:00", "丁巳", "辛亥"),
            ("1917-12-08", "00:00:00", "丁巳", "辛亥"),
            ("1917-12-08", "00:02:00", "丁巳", "壬子"),
            ("1927-09-08", "12:00:00", "丁卯", "戊申"),
            ("1927-09-08", "23:30:00", "丁卯", "戊申"),
            ("1927-09-09", "00:06:00", "丁卯", "己酉"),
            ("1917-12-06", "23:30:00", "丁巳", "辛亥"),
            ("1927-09-07", "23:30:00", "丁卯", "戊申"),
        ];
        for (date, time, want_y, want_m) in cases {
            let cal = gangzhi(date, time, "+08:00").unwrap();
            assert_eq!(cal.pillars[0], want_y, "wuzhao year {date} {time}");
            assert_eq!(cal.pillars[1], want_m, "wuzhao month {date} {time}");
        }
    }

    /// Upstream `test_vendor_hour_pillar_ephem_rounding.py`.
    #[test]
    fn test_wuzhao_hour_branch_follows_clock_hour() {
        for year in [1, 800, 1500, 1700, 2083, 2099, 5000] {
            for hour in (1u32..23).step_by(2) {
                let date = format!("{year:04}-07-22");
                let time = format!("{hour:02}:30:00");
                let want = DI_ZHI[((hour + 1) / 2 % 12) as usize];
                let cal = gangzhi(&date, &time, "+08:00").unwrap();
                assert!(
                    cal.pillars[3].ends_with(want),
                    "wuzhao {date} {time}: got {}, want branch {want}",
                    cal.pillars[3]
                );
            }
        }
    }
}
