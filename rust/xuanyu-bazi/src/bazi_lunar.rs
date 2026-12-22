//! Original UI lunar-javascript 1.7.7 calendar basis, independent of Java Bazi.
#[path = "bazi_lunar_core.rs"]
mod core;
#[path = "bazi_lunar_shouxing.rs"]
mod shouxing;
use core::{ganzi, pillar, Lunar, LunarYear, Solar, Term};
use serde_json::{json, Map, Value};

pub(crate) const STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
pub(crate) const BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

// ECMAScript WhiteSpace + LineTerminator differs from Rust str::trim:
// it includes BOM and excludes U+0085 (NEXT LINE).
fn js_trim(value: &str) -> &str {
    value.trim_matches(|ch: char| matches!(ch as u32,0x9..=0xd|0x20|0xa0|0x1680|0x2000..=0x200a|0x2028|0x2029|0x202f|0x205f|0x3000|0xfeff))
}
fn js_string(value: &Value) -> String {
    match value {
        Value::Null => "null".into(),
        Value::Bool(v) => v.to_string(),
        Value::Number(v) => v.to_string(),
        Value::String(v) => v.clone(),
        Value::Array(v) => v
            .iter()
            .map(|x| {
                if x.is_null() {
                    String::new()
                } else {
                    js_string(x)
                }
            })
            .collect::<Vec<_>>()
            .join(","),
        Value::Object(_) => "[object Object]".into(),
    }
}
pub(crate) fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(v) => *v,
        Value::Number(v) => v.as_f64().is_some_and(|v| v != 0.0),
        Value::String(v) => !v.is_empty(),
        _ => true,
    }
}

fn js_number(value: Option<&Value>) -> f64 {
    let Some(value) = value else {
        return f64::NAN;
    };
    match value {
        Value::Null => 0.0,
        Value::Bool(v) => f64::from(u8::from(*v)),
        Value::Number(v) => v.as_f64().unwrap_or(f64::NAN),
        Value::String(raw) => {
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
        Value::Array(_) => js_number(Some(&Value::String(js_string(value)))),
        Value::Object(_) => f64::NAN,
    }
}

// Source parseZoneHours is deliberately permissive: a recognized prefix is
// sufficient, and an absent/unrecognized zone uses Beijing's eight hours.
fn zone_hours(value: Option<&Value>) -> f64 {
    let Some(value) = value else {
        return 8.0;
    };
    if value.is_null() || value.as_str() == Some("") {
        return 8.0;
    }
    if value.is_number() {
        return js_number(Some(value));
    }
    let s = js_string(value);
    let bytes = s.as_bytes();
    let mut p = usize::from(bytes.first().is_some_and(|c| *c == b'+' || *c == b'-'));
    let start = p;
    while p < bytes.len() && bytes[p].is_ascii_digit() && p - start < 2 {
        p += 1;
    }
    if p > start {
        let hour: f64 = s[start..p].parse().unwrap();
        if bytes.get(p) == Some(&b':') {
            p += 1;
        }
        let minute = if bytes.get(p).is_some_and(u8::is_ascii_digit)
            && bytes.get(p + 1).is_some_and(u8::is_ascii_digit)
        {
            s[p..p + 2].parse::<f64>().unwrap()
        } else {
            0.0
        };
        return (if bytes.first() == Some(&b'-') {
            -1.0
        } else {
            1.0
        }) * (hour + minute / 60.0);
    }
    let n = js_number(Some(&Value::String(s)));
    if n.is_finite() {
        n
    } else {
        8.0
    }
}

fn coordinate(value: Option<&Value>, limit: f64) -> Option<f64> {
    let value = value.filter(|v| !v.is_null() && v.as_str() != Some(""))?;
    if value.is_number() {
        return value.as_f64().filter(|v| v.abs() <= limit);
    }
    let text = js_trim(&js_string(value)).to_ascii_lowercase();
    if let Some(pos) = text.find(['e', 'w', 'n', 's']) {
        let valid_decimal = |s: &str| {
            let parts: Vec<_> = s.split('.').collect();
            (1..=2).contains(&parts.len())
                && parts
                    .iter()
                    .all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
        };
        if valid_decimal(&text[..pos]) && (pos + 1 == text.len() || valid_decimal(&text[pos + 1..]))
        {
            let d = text[..pos].parse::<f64>().ok()?;
            let m = if pos + 1 == text.len() {
                0.0
            } else {
                text[pos + 1..].parse::<f64>().ok()?
            };
            let sign = if matches!(text.as_bytes()[pos], b'w' | b's') {
                -1.0
            } else {
                1.0
            };
            let result = sign * (d + m / 60.0);
            return (result.is_finite() && result.abs() <= limit).then_some(result);
        }
    }
    let n = js_number(Some(&Value::String(text)));
    (n.is_finite() && n.abs() <= limit).then_some(n)
}

fn parse_parts(params: &Value) -> Result<Solar, String> {
    let date = params
        .get("date")
        .filter(|v| truthy(v))
        .map(js_string)
        .unwrap_or_default();
    let date = js_trim(&date)
        .split(' ')
        .next()
        .unwrap_or("")
        .replace('/', "-");
    let signed = date.starts_with('-');
    let positive = date.strip_prefix('-').unwrap_or(&date);
    let dates: Vec<_> = positive.split('-').collect();
    if dates.len() != 3
        || !(1..=5).contains(&dates[0].len())
        || dates
            .iter()
            .any(|p| p.is_empty() || !p.bytes().all(|b| b.is_ascii_digit()))
        || !(1..=2).contains(&dates[1].len())
        || !(1..=2).contains(&dates[2].len())
    {
        return Err("invalid bazi date".into());
    }
    let y: i32 = dates[0].parse().map_err(|_| "invalid bazi date")?;
    let year = if signed { -y } else { y };
    let month: i32 = dates[1].parse().map_err(|_| "invalid bazi date")?;
    let day: i32 = dates[2].parse().map_err(|_| "invalid bazi date")?;
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return Err("invalid bazi date".into());
    }
    if !(1..=9999).contains(&year) {
        return Err(format!(
            "公元 1~9999 年之外(输入 {year} 年)的农历/干支需走星历实算路径,本地速算不适用"
        ));
    }
    let time = params
        .get("time")
        .filter(|v| truthy(v))
        .map(js_string)
        .unwrap_or_else(|| "00:00:00".into());
    let times: Vec<_> = time.split(':').collect();
    let part = |index: usize| {
        let n = times
            .get(index)
            .map(|s| js_number(Some(&Value::String((*s).to_owned()))))
            .unwrap_or(f64::NAN);
        if n.is_finite() {
            n
        } else {
            0.0
        }
    };
    // Solar's own validation happens after the apparent-solar adjustment.
    Ok(Solar {
        year,
        month,
        day,
        hour: part(0),
        minute: part(1),
        second: part(2),
    })
}

// civilCalendar.js keeps corrections on a continuous Julian/Gregorian wall
// clock axis. Retain floating arithmetic until source validation: extreme
// JavaScript clock values must return an error without integer overflow.
fn civil_wall_parts(wall_ms: f64) -> Result<Solar,String> {
    if !wall_ms.is_finite() {return Err("Cannot read properties of null (reading 'year')".into());}
    let day_n=(wall_ms/86400000.0).floor();
    let mut rem=wall_ms-day_n*86400000.0;
    let jd=(day_n+2440588.0).floor();
    let mut u0=jd+32082.5;
    if jd>=xuanyu_ephe::civil_calendar::GREG_START_JD {
        let mut u1=u0+(u0/36525.0).floor()-(u0/146100.0).floor()-38.0;
        if jd>=1830691.5 {u1+=1.0;}
        u0=u0+(u1/36525.0).floor()-(u1/146100.0).floor()-38.0;
    }
    let u2=(u0+123.0).floor();
    let u3=((u2-122.2)/365.25).floor();
    let u4=((u2-(365.25*u3).floor())/30.6001).floor();
    let mut month=(u4-1.0).trunc();if month>12.0 {month-=12.0;}
    let day=(u2-(365.25*u3).floor()-(30.6001*u4).floor()).trunc();
    let mut year=(u3+((u4-2.0)/12.0).floor()-4800.0).trunc();
    if year<=0.0 {year-=1.0;}
    let hour=(rem/3600000.0).floor();rem-=hour*3600000.0;
    let minute=(rem/60000.0).floor();rem-=minute*60000.0;
    let second=(rem/1000.0).floor();
    for (name,value,min,max) in [("month",month,1.0,12.0),("day",day,1.0,31.0),
        ("hour",hour,0.0,23.0),("minute",minute,0.0,59.0),("second",second,0.0,59.0)] {
        if !(min..=max).contains(&value) {return Err(format!("wrong {name} {}",core::js_number_text(value)));}
    }
    if !(i32::MIN as f64..=i32::MAX as f64).contains(&year) {return Err(format!("wrong solar year {}",core::js_number_text(year)));}
    Solar::new(year as i32,month as i32,day as i32,hour,minute,second)
}
fn apparent_parts(raw: Solar, params: &Value, force_true_solar: bool) -> Result<Solar, String> {
    let alg=if force_true_solar {0.0} else {js_number(params.get("timeAlg"))};
    if alg!=0.0 && alg!=3.0 {return Ok(raw);}
    let Some(lon)=coordinate(params.get("lon"),180.0).or_else(||coordinate(params.get("gpsLon"),180.0)) else {return Ok(raw);};
    if !xuanyu_ephe::civil_calendar::ymd_valid(raw.year,raw.month as u32,raw.day as u32) {return Ok(raw);}
    let zone=zone_hours(params.get("zone"));
    let wall_ms=(xuanyu_ephe::civil_calendar::julday_display(raw.year,raw.month as u32,raw.day as u32,0.0)+0.5-2440588.0)*86400000.0
        +((raw.hour*60.0+raw.minute)*60.0+raw.second)*1000.0;
    let utc_ms=wall_ms-zone*3600000.0;
    let ltc_seconds=(lon-zone*15.0)*4.0*60.0;
    let eot_seconds=if alg==0.0 {crate::solar_time::equation_of_time_minutes(utc_ms/86400000.0+2440587.5)*60.0} else {0.0};
    civil_wall_parts(wall_ms+(ltc_seconds+eot_seconds+0.5).floor()*1000.0)
}
fn validated(s: Solar) -> Result<Solar, String> {
    Solar::new(s.year, s.month, s.day, s.hour, s.minute, s.second)
}
fn positive_day_shift(value: Option<&Value>) -> bool {
    // Empty reference global setup defaults to after23. Explicit per-chart
    // zero/false keeps the independent after24 choice.
    !(matches!(value, Some(Value::Bool(false)))
        || value.is_some_and(|v| v.as_f64() == Some(0.0) || v.as_str() == Some("0")))
}
fn current_late_zi(value: Option<&Value>) -> bool {
    matches!(value, Some(Value::Bool(false)))
        || value.is_some_and(|v| v.as_f64() == Some(0.0) || v.as_str() == Some("0"))
}

fn eight_char_auxiliary(
    year_cycle: i32,
    month_cycle: i32,
    day_cycle: i32,
    time_cycle: i32,
) -> Value {
    let m = (month_cycle % 12 + 10) % 12 + 1;
    let time_month = (time_cycle % 12 + 10) % 12 + 1;
    let sum = m + time_month;
    let mg = if sum >= 14 { 26 } else { 14 } - sum;
    let mut sg = m + time_cycle % 12 + 1;
    if sg > 12 {
        sg -= 12;
    }
    let palace = |n: i32| {
        ganzi(pillar(
            ((year_cycle % 10 + 1) * 2 + n - 1).rem_euclid(10),
            (n + 1) % 12,
        ))
    };
    let tai = ganzi(pillar(
        (month_cycle % 10 + 1) % 10,
        (month_cycle % 12 + 3) % 12,
    ));
    let he_zhi = [1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
    let tai_xi = ganzi(pillar(
        (day_cycle % 10 + 5) % 10,
        he_zhi[day_cycle as usize % 12],
    ));
    json!({"taiYuan":tai,"taiXi":tai_xi,"mingGong":palace(mg),"shenGong":palace(sg)})
}

fn nongli(
    local: &Lunar,
    solar: Solar,
    frame_solar: Solar,
    ziwei: &Lunar,
    absolute: &Lunar,
    prev_qi: &Term,
    term_shift_secs: i64,
) -> Result<Value, String> {
    let t = shouxing::tables();
    let local_prev = prev_qi.shifted_seconds(-term_shift_secs)?;
    let year = local
        .year
        .to_string()
        .chars()
        .map(|ch| {
            if ch == '-' {
                "前"
            } else {
                ch.to_digit(10)
                    .map(|i| t.number[i as usize].as_str())
                    .unwrap_or("")
            }
        })
        .collect::<String>();
    let month = format!(
        "{}{}月",
        if local.month < 0 { "闰" } else { "" },
        t.month[local.month.unsigned_abs() as usize]
    );
    let mut out = json!({
        "year":year,"month":month,"day":t.day[local.day as usize],"leap":local.month < 0,
        "monthNum":local.month.abs(),"dayNum":local.day,"ziweiMonthNum":ziwei.month.abs(),"ziweiDayNum":ziwei.day,"ziweiLeap":ziwei.month < 0,
        "ziweiYearGZByLunar":ganzi(ziwei.year_cycle),
        "yearGZByLunar":ganzi(local.year_cycle),
        "shengXiaoLichun":t.shengxiao[absolute.year_exact_cycle as usize % 12 + 1],
        "shengXiaoLunar":t.shengxiao[local.year_cycle as usize % 12 + 1],
        "birth":solar.text(),"jieqi":local_prev.name(),"jiedelta":format!("{}后第{}天",local_prev.name(),(frame_solar.subtract(local_prev.solar) + 1).max(1)),"chef":""
    });
    if ziwei.month < 0 {
        let first = Solar::from_jd(ziwei.month_info.first_jd)?.date();
        let passed = ziwei
            .near(false, true, true)
            .is_some_and(|term| term.solar.jd() >= first.jd());
        out["ziweiMonthDays"] = json!(ziwei.month_info.day_count);
        out["ziweiPassedNextJie"] = json!(passed);
    }
    Ok(out)
}

// Lives for one calendar calculation; year data depends only on the civil year.
#[derive(Default)]
struct RequestLunarYears(Vec<LunarYear>);

impl RequestLunarYears {
    fn lunar(&mut self, solar: Solar) -> Result<Lunar, String> {
        let index = match self.0.iter().position(|year| year.year == solar.year) {
            Some(index) => index,
            None => {
                self.0.push(LunarYear::new(solar.year));
                self.0.len() - 1
            }
        };
        Lunar::with_year(solar, &self.0[index])
    }
}

fn yun(
    years: &mut RequestLunarYears,
    solar: Solar,
    absolute: &Lunar,
    selected_month: i32,
    local_time: i32,
    gender: bool,
    prev: &Term,
    next: Option<&Term>,
    integer_precision: bool,
) -> Result<Value, String> {
    let forward = gender == (absolute.year_exact_cycle % 2 == 0);
    let start = if forward { solar } else { prev.solar };
    let end = if forward {
        next.ok_or("Cannot read properties of null (reading 'getSolar')")?
            .solar
    } else {
        solar
    };
    let zhi = |s: Solar| {
        if s.hour == 23.0 {
            11
        } else {
            let time = s.text();
            core::time_zhi_text(time.get(11..16).unwrap_or(""))
        }
    };
    let mut hour_diff = zhi(end) - zhi(start);
    let mut day_diff = end.subtract(start);
    if hour_diff < 0 {
        hour_diff += 12;
        day_diff -= 1;
    }
    let month_diff = (hour_diff * 10).div_euclid(30);
    let months = day_diff * 4 + month_diff;
    let day = hour_diff * 10 - month_diff * 30;
    let year = months.div_euclid(12);
    let month = months - year * 12;
    let hour = 0;
    let start_solar = solar
        .next_year(year)?
        .next_month(month)?
        .next(day)?
        .next_hour(hour)?;
    let info = if integer_precision {
        let rounded = (year as f64 + month as f64 / 12.0 + day as f64 / 365.0 + 0.5).floor() as i32;
        if rounded < 1 {
            "出生后不足1年起运".to_string()
        } else {
            format!("出生后约{}年起运", rounded)
        }
    } else {
        format!("出生后{year}年{month}个月{day}天起运")
    };
    // Original LiuNian starts from the normal-name Lichun entry, which may
    // belong to the neighboring civil year near a year-end input.
    let base_liu = years.lunar(absolute.terms[4].solar)?.year_exact_cycle;
    let mut directions = Vec::with_capacity(10);
    for index in 0..10 {
        let (start_year, start_age, end_year, end_age) = if index == 0 {
            (
                solar.year,
                1,
                start_solar.year - 1,
                start_solar.year - solar.year,
            )
        } else {
            let sy = start_solar.year + (index - 1) * 10;
            let sa = sy - solar.year + 1;
            (sy, sa, sy + 9, sa + 9)
        };
        let step = if forward { index } else { -index };
        let main = if index == 0 {
            String::new()
        } else {
            ganzi(selected_month + step)
        };
        let size = if index == 0 {
            end_year - start_year + 1
        } else {
            10
        };
        let liu_nian: Vec<Value> = (0..size).map(|i|json!({"index":i,"year":start_year + i,"age":start_age + i,"ganzi":ganzi(base_liu + i + if index > 0 {start_age - 1} else {0})})).collect();
        let xiao_yun: Vec<Value> = (0..size).map(|i|{let add = i + 1 + if index > 0 {start_age - 1} else {0};json!({"index":i,"year":start_year + i,"age":start_age + i,"ganzi":ganzi(local_time + if forward {add} else {-add})})}).collect();
        directions.push(json!({"index":index,"ganzi":main,"startAge":start_age,"endAge":end_age,"startYear":start_year,"endYear":end_year,"liuNian":liu_nian,"xiaoYun":xiao_yun}));
    }
    Ok(
        json!({"forward":forward,"startYear":year,"startMonth":month,"startDay":day,"startHour":hour,"startSolar":start_solar.text(),"directInfo":info,"directions":directions}),
    )
}

fn latitude_jieqi_shift_days(params: &Value) -> f64 {
    let enabled = match params.get("adjustJieqi") {
        Some(Value::Bool(b)) => *b,
        Some(v) => js_number(Some(v)) == 1.0,
        None => false,
    };
    if !enabled {
        return 0.0;
    }
    let Some(lat) = coordinate(params.get("lat"), 90.0)
        .or_else(|| coordinate(params.get("gpsLat"), 90.0))
    else {
        return 0.0;
    };
    if !lat.is_finite() || lat.abs() < 23.5 || lat.abs() > 66.5 {
        return 0.0;
    }
    if lat < 0.0 {
        (lat + 35.0) * 2.0
    } else {
        (lat - 35.0) * 2.0
    }
}

/// Exact original UI calendar basis. Local civil dates feed lunar/day/hour;
/// jieqiFrame ("apparent" default / "absolute") and latitude adjustJieqi control
/// the solar-term comparison coordinate for year/month/luck/jiedelta.
/// Raw `ad` is not consumed by the original UI; signed BCE dates are rejected
/// by its domain guard. Java's BCE-capable path is a separate engine.
pub fn compute_ui_calendar(params: &Value) -> Result<Value, String> {
    if !params.is_object() {
        return Err("Invalid Bazi UI calendar params: expected object".into());
    }
    let raw = parse_parts(params)?;
    let apparent = apparent_parts(raw, params, false)?;
    let solar = validated(apparent)?;
    let clock_solar = validated(raw)?;
    let mut years = RequestLunarYears::default();
    let local = years.lunar(solar)?;
    let zone = zone_hours(params.get("zone"));
    let shift = if zone.is_finite() {
        ((8.0 - zone) * 60.0 + 0.5).floor() as i32
    } else {
        0
    };
    let jieqi_by_clock = params.get("jieqiFrame").and_then(Value::as_str) == Some("absolute");
    let lat_secs = (latitude_jieqi_shift_days(params) * 86400.0).round() as i64;
    let term_shift_secs = i64::from(shift) * 60 - lat_secs;
    // v3.17.0: 交节比较口径缺省为 apparent（拿换算后的视时比交节）；absolute 才按钟表时刻比交节。
    // 节气按纬度调整（lat_secs）平移节气等效于比较时刻减 lat_secs，显示节气时刻加回 lat_secs。
    let frame_solar = if jieqi_by_clock { clock_solar } else { solar };
    let absolute = if term_shift_secs == 0 && frame_solar.jd().to_bits() == solar.jd().to_bits() {
        local.clone()
    } else if term_shift_secs == 0 {
        years.lunar(frame_solar)?
    } else {
        years.lunar(frame_solar.shift_seconds(term_shift_secs)?)?
    };
    let frame_time_cycle = if frame_solar.jd().to_bits() == solar.jd().to_bits() {
        local.time_cycle
    } else if term_shift_secs == 0 {
        absolute.time_cycle
    } else {
        years.lunar(frame_solar)?.time_cycle
    };
    let south = params.get("southMonth").and_then(Value::as_str) == Some("chong")
        && coordinate(params.get("lat"), 90.0)
            .or_else(|| coordinate(params.get("gpsLat"), 90.0))
            .is_some_and(|lat| lat < 0.0);
    let year_cycle = absolute.year_exact_cycle;
    let mut month_cycle = absolute.month_exact_cycle;
    if south {
        let branch = (month_cycle % 12 + 6) % 12;
        let month_num = (branch + 10) % 12 + 1;
        month_cycle = pillar((year_cycle % 5 * 2 + 2 + month_num - 1) % 10, branch);
    }
    let day_shift = positive_day_shift(params.get("after23NewDay"));
    let selected_day = if day_shift {
        local.day_exact_cycle
    } else {
        local.day_cycle
    };
    let use_today = current_late_zi(params.get("lateZiHourUseNextDay"));
    let selected_time = if use_today && solar.hour == 23.0 {
        pillar(
            local.day_cycle % 5 * 2 + local.time_cycle % 12,
            local.time_cycle % 12,
        )
    } else {
        local.time_cycle
    };
    let ziwei = if day_shift && solar.hour == 23.0 {
        years.lunar(solar.next(1)?)?
    } else {
        local.clone()
    };
    let source_null = "Cannot read properties of null (reading 'getSolar')";
    let prev = absolute.near(false, true, false).ok_or(source_null)?;
    let next = absolute.near(true, true, false);
    let prev_qi = absolute.near(false, false, false).ok_or(source_null)?;
    let next_qi = absolute.near(true, false, false);
    let local_prev = prev.shifted_seconds(-term_shift_secs)?;
    let local_next = next
        .as_ref()
        .map(|term| term.shifted_seconds(-term_shift_secs))
        .transpose()?;
    let mut nongli = nongli(
        &local,
        solar,
        frame_solar,
        &ziwei,
        &absolute,
        &prev_qi,
        term_shift_secs,
    )?;
    // The independently calculated true-solar display may cross the 1582
    // gap even after the selected calendar and clock have succeeded.
    nongli["clockTime"] = json!(clock_solar.text());
    if let Ok(display) = apparent_parts(raw, params, true).and_then(validated) {
        nongli["solarTime"] = json!(display.text());
    }
    let table: Map<String, Value> = absolute
        .terms
        .iter()
        .map(|term| {
            (
                shouxing::tables().terms[term.index].clone(),
                json!(term.solar.text()),
            )
        })
        .collect();
    let gender = js_number(params.get("gender")) != 0.0;
    let luck = yun(
        &mut years,
        frame_solar,
        &absolute,
        month_cycle,
        frame_time_cycle,
        gender,
        &local_prev,
        local_next.as_ref(),
        params.get("dayunPrecision").and_then(Value::as_str) == Some("integer"),
    )?;
    Ok(
        json!({"rawParts":raw.parts(),"apparentParts":apparent.parts(),"jd":solar.jd(),"lunar":local.value(),"nongli":nongli,
        "pillars":{"year":ganzi(year_cycle),"month":ganzi(month_cycle),"day":ganzi(selected_day),"hour":ganzi(selected_time)},
        "eightChar":eight_char_auxiliary(year_cycle,month_cycle,selected_day,local.time_cycle),
        "gender":if gender {"Male"} else {"Female"},"dayPillarShift":day_shift,"lateZiHourUseNextDay":if use_today {0} else {1},
        "prevJie":local_prev.value(),"nextJie":local_next.as_ref().map(Term::value),"prevJieQi":prev_qi.shifted_seconds(-term_shift_secs)?.value(),"nextJieQi":next_qi.as_ref().map(|term|term.shifted_seconds(-term_shift_secs).map(|term|term.value())).transpose()?,
        "daysAfterJie":frame_solar.jd() - local_prev.solar.jd(),"jieQiTable":table,"yun":luck}),
    )
}



/// The exact lunar-javascript JieQiTable shape used by the original Windows
/// DunJiaCalc.js source: 冬至 in key year Y is December of Y-1, while
/// 大雪 in Y is December Y (the following winter uses a separate alias).
/// Source coefficients, not Swiss approximate daily angles or fixture dates.
pub fn qimen_original_jieqi_seed(year: i32) -> Result<Value, String> {
    if !(1..=9998).contains(&year) {
        return Err("Original lunar-js Qimen JieQi year outside 1..9998".into());
    }
    let mut years = RequestLunarYears(vec![LunarYear::new(year)]);
    let mut out = Map::new();
    for index in 1..=24 {
        let solar = Solar::from_jd(years.0[0].term_jds[index])?;
        let term = Term { index, solar };
        let day = years.lunar(solar)?;
        out.insert(term.name().to_string(), json!({
            "dateKey":solar.ymd().replace('-', ""),
            "time":solar.text(),
            "dayGanzhi":ganzi(day.day_cycle)
        }));
    }
    if out.len() != 24 {return Err("Incomplete original 24 solar-term seed".into());}
    Ok(Value::Object(out))
}
pub fn compute_lunar_year(year: i32) -> Result<Value, String> {
    if !(1..=9999).contains(&year) {
        return Err(format!(
            "Lunar year {year} outside original UI domain 1–9999"
        ));
    }
    Ok(LunarYear::new(year).value())
}

#[cfg(test)]
mod request_year_reuse_tests {
    use super::*;

    fn constructed_years(params: Value) -> Vec<i32> {
        core::LUNAR_YEAR_CONSTRUCTIONS.with(|years| years.borrow_mut().clear());
        compute_ui_calendar(&params).expect("calendar should succeed");
        core::LUNAR_YEAR_CONSTRUCTIONS.with(|years| years.borrow().clone())
    }

    #[test]
    fn same_year_is_constructed_once_per_request() {
        let years = constructed_years(json!({"date":"2024-06-15", "time":"23:30:00", "zone":"+07:00", "timeAlg":1, "after23NewDay":1}));
        assert_eq!(years, vec![2024]);
    }

    #[test]
    fn cross_year_constructs_each_needed_year_once() {
        let years = constructed_years(json!({"date":"2024-12-31", "time":"23:30:00", "zone":"+07:00", "timeAlg":1, "after23NewDay":1}));
        assert_eq!(years, vec![2024, 2025]);
    }

    #[test]
    fn qimen_term_seed_constructs_each_year_once() {
        core::LUNAR_YEAR_CONSTRUCTIONS.with(|years| years.borrow_mut().clear());
        let seed = qimen_original_jieqi_seed(2024).unwrap();
        assert_eq!(seed["冬至"]["dateKey"], "20231222");
        assert_eq!(seed.as_object().unwrap().len(), 24);
        core::LUNAR_YEAR_CONSTRUCTIONS.with(|years| {
            assert_eq!(*years.borrow(), [2024, 2023]);
        });
    }
}
