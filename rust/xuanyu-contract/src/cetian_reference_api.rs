//! Full raw Python `/cetian/pan` adapter.
//!
//! The existing `cetian_mount` stays a stricter AI-snapshot contract. This
//! layer implements the Python controller's input defaults and output shape,
//! while reusing that contract's independently verified chart and sections.

use xuanyu_ephe::runtime_clock;
use serde_json::{json, Map, Value};

use crate::shusuan_kinastro::{build_snapshot, row};

use xuanyu_core::shared_primitives::{BRANCHES, STEMS};
const MONTHS: [&str; 12] = [
    "正月",
    "二月",
    "三月",
    "四月",
    "五月",
    "六月",
    "七月",
    "八月",
    "九月",
    "十月",
    "十一月",
    "十二月",
];
const HOURS: [&str; 12] = [
    "子時(23-01)",
    "丑時(01-03)",
    "寅時(03-05)",
    "卯時(05-07)",
    "辰時(07-09)",
    "巳時(09-11)",
    "午時(11-13)",
    "未時(13-15)",
    "申時(15-17)",
    "酉時(17-19)",
    "戌時(19-21)",
    "亥時(21-23)",
];

// Python `str` for the JSON input types used by the source controller. Lists
// and dictionaries use Python representations when displayed in a request.
fn python_repr(value: &Value) -> String {
    match value {
        Value::String(text) => format!("'{}'", text.replace('\\', "\\\\").replace('\'', "\\'")),
        Value::Array(items) => format!(
            "[{}]",
            items.iter().map(python_repr).collect::<Vec<_>>().join(", ")
        ),
        Value::Object(items) => format!(
            "{{{}}}",
            items
                .iter()
                .map(|(key, value)| {
                    format!("{}: {}", python_repr(&json!(key)), python_repr(value))
                })
                .collect::<Vec<_>>()
                .join(", ")
        ),
        _ => python_text(value),
    }
}

pub(crate) fn python_text(value: &Value) -> String {
    match value {
        Value::Null => "None".into(),
        Value::Bool(value) => if *value { "True" } else { "False" }.into(),
        Value::String(value) => value.clone(),
        Value::Array(_) | Value::Object(_) => python_repr(value),
        _ => value.to_string(),
    }
}

pub(crate) fn clean_text(value: Option<&Value>) -> String {
    match value {
        None | Some(Value::Null) => String::new(),
        Some(value) => python_text(value).trim().to_string(),
    }
}

pub(crate) use xuanyu_core::shared_primitives::truthy_py as truthy;

/// Python `left or right` returns the right operand even when it is zero.
fn either<'a>(left: Option<&'a Value>, right: Option<&'a Value>) -> Option<&'a Value> {
    left.filter(|value| truthy(value)).or(right)
}

pub(crate) fn integer(value: Option<&Value>) -> Option<i64> {
    match value? {
        Value::Bool(value) => Some(i64::from(*value)),
        Value::Number(value) => value.as_i64().or_else(|| {
            value
                .as_f64()
                .filter(|number| {
                    number.is_finite() && *number >= i64::MIN as f64 && *number <= i64::MAX as f64
                })
                .map(|number| number.trunc() as i64)
        }),
        Value::String(value) => value.trim().parse().ok(),
        _ => None,
    }
}

fn parse_float(text: &str, default: f64) -> f64 {
    text.trim().parse().unwrap_or(default)
}

pub(crate) fn timezone(value: Option<&Value>) -> f64 {
    let text = clean_text(value);
    if text.is_empty() {
        return 8.0;
    }
    if let Ok(value) = text.parse::<f64>() {
        return value;
    }
    let text = text.to_uppercase().replace("UTC", "").replace("GMT", "");
    let text = text.trim();
    if text.is_empty() {
        return 8.0;
    }
    let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
    let text = text.trim_start_matches(['+', '-']);
    if let Some((hour, minute)) = text.split_once(':') {
        sign * (parse_float(hour, 8.0) + parse_float(minute, 0.0) / 60.0)
    } else {
        sign * parse_float(text, 8.0)
    }
}

pub(crate) fn coordinate(value: Option<&Value>, default: f64) -> f64 {
    let text = clean_text(value);
    if text.is_empty() {
        return default;
    }
    let lower = text.to_lowercase();
    if !lower
        .chars()
        .any(|c| matches!(c, 'e' | 'w' | 'n' | 's' | '°' | '\'' | '"'))
    {
        if let Ok(value) = text.parse::<f64>() {
            return value;
        }
    }
    let sign = if lower.contains('w') || lower.contains('s') || lower.starts_with('-') {
        -1.0
    } else {
        1.0
    };
    let text = lower.replace(['e', 'w', 'n', 's', '°', 'd', '\'', '"'], " ");
    let parts: Vec<_> = text.split_whitespace().collect();
    if parts.is_empty() {
        return default;
    }
    let degrees = parse_float(parts[0], default).abs();
    let minutes = parts
        .get(1)
        .map_or(0.0, |part| parse_float(part, 0.0).abs());
    let seconds = parts
        .get(2)
        .map_or(0.0, |part| parse_float(part, 0.0).abs());
    sign * (degrees + minutes / 60.0 + seconds / 3600.0)
}

pub(crate) struct BirthTime {
    pub(crate) year: i32,
    pub(crate) month: u32,
    pub(crate) day: u32,
    pub(crate) hour: i64,
    pub(crate) minute: i64,
    pub(crate) second: i64,
}

impl BirthTime {
    pub(crate) fn date(&self) -> String {
        xuanyu_ephe::civil_calendar::format_display_date(self.year, self.month, self.day, '-')
    }
    pub(crate) fn time(&self) -> String {
        format!("{:02}:{:02}:{:02}", self.hour, self.minute, self.second)
    }
}

pub(crate) fn birth_time(input: &Map<String, Value>) -> Result<BirthTime, String> {
    let date_text = clean_text(input.get("date"));
    let mut time_text = clean_text(input.get("time"));
    let date = if date_text.is_empty() {
        None
    } else {
        let first = date_text.split(' ').next().unwrap_or("").replace('/', "-");
        let negative = first.starts_with('-');
        let mut parts = first.trim_start_matches('-').split('-');
        let y = parts.next().and_then(|v| v.parse::<i64>().ok());
        let m = parts.next().and_then(|v| v.parse::<i64>().ok());
        let d = parts.next().and_then(|v| v.parse::<i64>().ok());
        match (y, m, d) {
            (Some(y), Some(m), Some(d)) if y != 0 => {
                let ad = integer(input.get("ad")).unwrap_or(1);
                let y = if negative || ad < 0 {
                    y.checked_abs().and_then(i64::checked_neg)
                } else {
                    Some(y)
                };
                y.map(|y| (y, m, d))
            }
            _ => None,
        }
    };
    if time_text.is_empty() {
        time_text = date_text
            .split_whitespace()
            .nth(1)
            .unwrap_or("")
            .to_string();
    }
    let parsed_time = || -> Option<(i64, i64, i64)> {
        let mut parts = time_text.split(':');
        let h = parts
            .next()
            .filter(|part| !part.is_empty())
            .map_or(Some(0), |part| part.trim().parse().ok())?;
        let m = parts
            .next()
            .map_or(Some(0), |part| part.trim().parse().ok())?;
        let s = parts
            .next()
            .filter(|part| !part.is_empty())
            .map_or(Some(0), |part| {
                part.trim()
                    .parse::<f64>()
                    .ok()
                    .filter(|number| number.is_finite())
                    .map(|number| number.trunc() as i64)
            })?;
        Some((h, m, s))
    };
    let (mut hour, mut minute, mut second) = if time_text.is_empty() {
        (0, 0, 0)
    } else {
        parsed_time().unwrap_or((0, 0, 0))
    };
    let (year, month, day) = match date {
        Some(date) => date,
        None => {
            let year = integer(input.get("year"))
                .filter(|year| *year != 0)
                .ok_or("缺少日期(date 或 year)")?;
            hour = integer(input.get("hour")).unwrap_or(hour);
            minute = integer(input.get("minute")).unwrap_or(minute);
            second = integer(input.get("second")).unwrap_or(second);
            (
                year,
                integer(input.get("month")).unwrap_or(1),
                integer(input.get("day")).unwrap_or(1),
            )
        }
    };
    let year = i32::try_from(year).map_err(|_| "日期年份超出原生历法范围")?;
    let month = month.clamp(1, 12) as u32;
    let day = day.clamp(1, 31) as u32;
    if !xuanyu_ephe::civil_calendar::ymd_valid(year, month, day) {
        return Err("民用日期不存在".into());
    }
    Ok(BirthTime {
        year,
        month,
        day,
        hour: hour.clamp(0, 23),
        minute: minute.clamp(0, 59),
        second: second.clamp(0, 59),
    })
}

fn source_flag(input: &Map<String, Value>, key: &str) -> bool {
    let text = input
        .get(key)
        .map(python_text)
        .unwrap_or_else(|| "1".into());
    !["0", "false", "no", "off", ""].contains(&text.trim().to_lowercase().as_str())
}

fn chosen(input: &Map<String, Value>, key: &str, fallback: &str) -> String {
    input
        .get(key)
        .filter(|v| truthy(v))
        .map(python_text)
        .unwrap_or_else(|| fallback.into())
        .to_lowercase()
}

fn day_name(day: usize) -> Result<String, String> {
    let units = [
        "", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十",
    ];
    match day {
        1..=10 => Ok(format!("初{}", units[day])),
        11..=19 => Ok(format!("十{}", units[day - 10])),
        20 => Ok("二十".into()),
        21..=29 => Ok(format!("廿{}", units[day - 20])),
        30 => Ok("三十".into()),
        _ => Err("策天农历日无效".into()),
    }
}

fn indexed<'a>(chart: &Value, key: &str, items: &'a [&str]) -> Result<&'a str, String> {
    let index = chart[key]
        .as_u64()
        .and_then(|value| usize::try_from(value).ok())
        .ok_or_else(|| format!("策天缺少 {key}"))?;
    items
        .get(index)
        .copied()
        .ok_or_else(|| format!("策天 {key} 越界"))
}

fn float_text(number: f64) -> String {
    if number.fract() == 0.0 {
        format!("{number:.1}")
    } else {
        number.to_string()
    }
}

/// Return the complete reference pan body or an error for rejected inputs.
pub fn calculate(params: &Value) -> Result<Value, String> {
    let input = params.as_object().ok_or("策天请求必须是对象")?;
    let birth = birth_time(input)?;
    let zone = timezone(either(input.get("zone"), input.get("timezone")));
    let latitude = coordinate(either(input.get("lat"), input.get("latitude")), 26.0667);
    let longitude = coordinate(either(input.get("lon"), input.get("longitude")), 119.3167);
    if !zone.is_finite() || !latitude.is_finite() || !longitude.is_finite() {
        return Err("策天时区或坐标不是有限数值".into());
    }
    let loc = clean_text(either(
        either(input.get("location"), input.get("place")),
        input.get("pos"),
    ));
    let gender_text = clean_text(input.get("gender"));
    let gender = if ["0", "2", "女", "female", "F", "f"].contains(&gender_text.as_str()) {
        "女"
    } else {
        "男"
    };
    let method =
        if ["kentang", "classic", "original"].contains(&chosen(input, "method", "book").as_str()) {
            "kentang"
        } else {
            "book"
        };
    let liunian = match integer(input.get("liunianYear").filter(|v| truthy(v)))
        .filter(|value| (1..=9999).contains(value))
    {
        Some(year) => year,
        None if method != "kentang" => i64::from(runtime_clock::request_local_year(input)?),
        None => i64::from(runtime_clock::local_year()),
    };

    // The reference stores coordinates without using them in this algorithm.
    // The AI mount intentionally rejects numeric zero and out-of-range inputs,
    // so use a string for zero and safe internal coordinates for out-of-range
    // values; restore the actual source values in the raw chart and rows below.
    let safe_coordinate = |value: f64, bound: f64, fallback: f64| -> Value {
        if value == 0.0 {
            json!("0.0")
        } else if value.abs() <= bound {
            json!(value)
        } else {
            json!(fallback)
        }
    };
    let mut normalized = input.clone();
    normalized.insert("date".into(), json!(birth.date()));
    normalized.insert("time".into(), json!(birth.time()));
    normalized.remove("ad");
    normalized.insert("zone".into(), json!(zone));
    normalized.insert("latitude".into(), safe_coordinate(latitude, 90.0, 26.0667));
    normalized.insert(
        "longitude".into(),
        safe_coordinate(longitude, 180.0, 119.3167),
    );
    normalized.insert("gender".into(), json!(gender));
    normalized.insert("location".into(), json!(loc));
    normalized.insert("method".into(), json!(method));
    normalized.insert("liunianYear".into(), json!(liunian));
    let mut mount = crate::cetian_mount::compute(&Value::Object(normalized))?;
    let chart = mount["cetian"].as_object_mut().ok_or("策天缺少原生盘")?;
    chart.insert("latitude".into(), json!(latitude));
    chart.insert("longitude".into(), json!(longitude));

    // Only dataclass fields belong to the Python response; the native core's
    // completeness/provenance diagnostics are retained by the AI mount.
    let fields = [
        "year",
        "month",
        "day",
        "hour",
        "minute",
        "timezone",
        "latitude",
        "longitude",
        "location_name",
        "julian_day",
        "gender",
        "lunar_year",
        "lunar_month",
        "lunar_day",
        "is_leap_month",
        "lunar_year_stem",
        "lunar_year_branch",
        "hour_branch",
        "ming_gong_branch",
        "shen_gong_branch",
        "wu_xing_ju",
        "ziwei_branch",
        "yin_yang",
        "sihua",
        "palaces",
        "star_flight",
        "solar_term_influence",
        "sanhe_groups",
        "active_patterns",
        "method",
        "lunar_mode",
        "star_order",
        "shen_gong_mode",
        "daxian_mode",
        "brightness_school",
    ];
    let raw_chart = Value::Object(
        fields
            .into_iter()
            .map(|key| {
                chart
                    .get(key)
                    .cloned()
                    .map(|value| (key.to_string(), value))
                    .ok_or_else(|| format!("策天原生盘缺少 {key}"))
            })
            .collect::<Result<Map<String, Value>, String>>()?,
    );
    let month = raw_chart["lunar_month"]
        .as_u64()
        .and_then(|value| usize::try_from(value).ok())
        .filter(|value| (1..=12).contains(value))
        .ok_or("策天农历月无效")?;
    let day = raw_chart["lunar_day"]
        .as_u64()
        .and_then(|value| usize::try_from(value).ok())
        .ok_or("策天农历日无效")?;
    let lunar = format!(
        "{}年{}{}年 {}{}{}",
        raw_chart["lunar_year"],
        indexed(&raw_chart, "lunar_year_stem", &STEMS)?,
        indexed(&raw_chart, "lunar_year_branch", &BRANCHES)?,
        if raw_chart["is_leap_month"] == true {
            "闰"
        } else {
            ""
        },
        MONTHS[month - 1],
        day_name(day)?
    );
    let date = input
        .get("date")
        .cloned()
        .unwrap_or_else(|| json!(birth.date()));
    let time = input
        .get("time")
        .cloned()
        .unwrap_or_else(|| json!(birth.time()));
    let mut sections = mount["sections"].clone();
    let first = sections
        .as_array_mut()
        .and_then(|s| s.first_mut())
        .and_then(|s| s["rows"].as_array_mut())
        .ok_or("策天缺少起盘正文")?;
    let start_time = format!("{} {}", python_text(&date), python_text(&time));
    for line in first {
        match line["label"].as_str() {
            Some("起盘时间") => *line = row("起盘时间", &json!(start_time.trim())),
            Some("经度") => *line = row("经度", &json!(float_text(longitude))),
            Some("纬度") => *line = row("纬度", &json!(float_text(latitude))),
            _ => {}
        }
    }
    let mut rules: Value = serde_json::from_str(include_str!("cetian_display_constants.json"))
        .map_err(|e| e.to_string())?;
    if method == "book" {
        for key in ["sihuaTable", "flyingRules", "patterns"] {
            rules.as_object_mut().unwrap().remove(key);
        }
    }
    let classics = if method == "kentang" {
        json!([{"title":"来源","rows":[
            row("依据", &json!("原法=标准紫微嫁接(五行局/按农历日起紫微/四化飞化格局),非本书")),
            row("说明", &json!("左栏可切「书法/原法」;原法另可选 农历(天文历算(修正) / 原(闰月旧法)) 与 正曜(逆布/顺布)。"))]}])
    } else {
        json!([{"title":"来源","rows":[
            row("依据", &json!("《十八飞星策天紫微斗数（附地星会源）》卷一安星定宫法；《正命二十八宿移语》(道藏系策天古籍)流年飞星/神煞/杂曜/运限/诸星格")),
            row("说明", &json!("命/身/紫微/宫序按古籍安星法；庙旺/身宫/大限口径可切两古籍流派(默认移语本)；流年飞星、神煞四表、杂曜、断诀依《正命二十八宿移语》。"))]}])
    };
    let mut pan = json!({
        "source":"horosa", "engine":"horosa-cetian", "technique":"cetian", "title":"策天飞星",
        "dateStr":date, "timeStr":time, "timezone":zone, "latitude":latitude, "longitude":longitude, "location":loc,
        "lunar":{"text":lunar}, "hourBranch":indexed(&raw_chart,"hour_branch",&HOURS)?,
        "mingGong":format!("{}宫", indexed(&raw_chart,"ming_gong_branch",&BRANCHES)?),
        "shenGong":format!("{}宫", indexed(&raw_chart,"shen_gong_branch",&BRANCHES)?),
        "ziwei":format!("{}宫", indexed(&raw_chart,"ziwei_branch",&BRANCHES)?),
        "method":raw_chart["method"], "lunarMode":raw_chart["lunar_mode"], "starOrder":raw_chart["star_order"],
        "cetian":raw_chart, "rules":rules, "classics":classics,
        "capabilities":{"inputs":["date","time","gender","timezone","latitude","longitude","location",
            "method","lunarMode","starOrder","shenGongMode","daxianMode","brightnessSchool","tianluoMode","palaceNameMode",
            "liunianYear","liunianQishaMode","showLiunian","showShensha","showZaYao","showDuanjue","showXiu","showBianyao"],
            "outputs":["lunarDate","mingShen","palaces","18Stars","starAttributes","brightness","sanheGroups","solarTerm",
            "zayao","liunianFeixing","shensha","yunxian","huizhao","xiu","bianyao","duanjue"]},
        "sections":sections
    });
    if method == "kentang" {
        pan["wuXingJu"] = match pan["cetian"]["wu_xing_ju"].as_i64() {
            Some(2) => json!("水二局"),
            Some(3) => json!("木三局"),
            Some(4) => json!("金四局"),
            Some(5) => json!("土五局"),
            Some(6) => json!("火六局"),
            _ => pan["cetian"]["wu_xing_ju"].clone(),
        };
    } else {
        pan["yiyu"] = mount["yiyu"].clone();
        pan["palaceNameMode"] = json!(if chosen(input, "palaceNameMode", "common") == "monk" {
            "monk"
        } else {
            "common"
        });
        pan["liunianYear"] = json!(liunian);
        pan["showFlags"] = json!({"liunian":source_flag(input,"showLiunian"),"shensha":source_flag(input,"showShensha"),
            "zayao":source_flag(input,"showZaYao"),"duanjue":source_flag(input,"showDuanjue"),"xiu":source_flag(input,"showXiu"),"bianyao":source_flag(input,"showBianyao")});
        pan["shenGongMode"] = pan["cetian"]["shen_gong_mode"].clone();
        pan["daxianMode"] = pan["cetian"]["daxian_mode"].clone();
        pan["brightnessSchool"] = pan["cetian"]["brightness_school"].clone();
        pan["tianluoMode"] = json!(if chosen(input, "tianluoMode", "benshu") == "zhongtian" {
            "zhongtian"
        } else {
            "benshu"
        });
        pan["liunianQishaMode"] = json!(
            if chosen(input, "liunianQishaMode", "shengshi") == "suishu" {
                "suishu"
            } else {
                "shengshi"
            }
        );
    }
    pan["snapshot"] = json!(build_snapshot(&pan));
    Ok(pan)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reference_release_v315_cetian_fallback_year_uses_the_pinned_client_clock() {
        let mut input = json!({"date":"1990-05-18", "time":"16:30:25", "zone":"+08:00",
            "lat":"31n12", "lon":"121e30", "method":"book", "clientNowMs":1893459600000_i64});
        for (offset, expected) in [(-300, 2029), (480, 2030)] {
            input["clientNowOffsetMin"] = json!(offset);
            let pan = calculate(&input).unwrap();
            assert_eq!(pan["liunianYear"], expected);
            assert_eq!(pan["yiyu"]["liunian"]["liunian_year"], expected);

            let mut explicit = input.clone();
            explicit["liunianYear"] = json!(expected);
            assert_eq!(pan, calculate(&explicit).unwrap());
            explicit["liunianYear"] = json!(2042);
            assert_eq!(calculate(&explicit).unwrap()["liunianYear"], 2042);
            explicit["liunianYear"] = json!(-1);
            assert_eq!(calculate(&explicit).unwrap(), pan);
        }
    }
}
