//! Original UI flows and directions, calculated from source calendar primitives.
use super::{array, core, integer, merge, metadata, tables, text};
use core::{ganzi, pillar, Lunar, LunarYear, Solar};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::{HashMap, VecDeque};

thread_local! {
    // Flow consumers revisit the same pure calendar dates and solar years across
    // directions/flow_months/option changes. Caching LunarYear avoids recomputing
    // 26 VSOP87 solar terms + 16 new moons 24x per year during bazi_workbench.
    static LUNAR_CACHE: RefCell<VecDeque<(Solar,Lunar)>> = RefCell::new(VecDeque::new());
    static LUNAR_YEAR_CACHE: RefCell<HashMap<i32, LunarYear>> = RefCell::new(HashMap::new());
}
fn lunar_at(solar: Solar) -> Result<Lunar, String> {
    if let Some(value) = LUNAR_CACHE.with(|cache| {
        cache
            .borrow()
            .iter()
            .find(|(date, _)| *date == solar)
            .map(|(_, value)| value.clone())
    }) {
        return Ok(value);
    }
    let value = LUNAR_YEAR_CACHE.with(|years| {
        let mut map = years.borrow_mut();
        if map.len() >= 192 && !map.contains_key(&solar.year) {
            map.clear();
        }
        let ly = map.entry(solar.year).or_insert_with(|| LunarYear::new(solar.year));
        Lunar::with_year(solar, ly)
    })?;
    LUNAR_CACHE.with(|cache| {
        let mut cache = cache.borrow_mut();
        if cache.len() >= 512 {
            cache.pop_front();
        }
        cache.push_back((solar, value.clone()));
    });
    Ok(value)
}

pub(super) fn solar_from_parts(parts: &Value) -> Result<Solar, String> {
    Solar::new(
        integer(&parts["year"]),
        integer(&parts["month"]),
        integer(&parts["day"]),
        parts["hour"].as_f64().unwrap_or(0.0),
        parts["minute"].as_f64().unwrap_or(0.0),
        parts["second"].as_f64().unwrap_or(0.0),
    )
}
fn safe_year_date(year: i32, birth_month: i32, birth_day: i32) -> Result<Solar, String> {
    // Solar.fromYmd preserves calendar-edge days up to 31. Only its actual
    // constructor errors cause this original descending-day fallback.
    for day in (1..=birth_day).rev() {
        if let Ok(solar) = Solar::new(year, birth_month, day, 0.0, 0.0, 0.0) {
            return Ok(solar);
        }
    }
    Solar::new(year, 7, 1, 0.0, 0.0, 0.0)
}
fn star(solar: Solar) -> Value {
    let Ok(lunar) = lunar_at(solar) else {
        return Value::Null;
    };
    let week = (solar.jd() + 0.5).floor() as i64 + 7000001;
    let key = format!(
        "{}{}",
        super::BRANCHES[(lunar.day_cycle % 12) as usize],
        week.rem_euclid(7)
    );
    let name = text(&tables()["lunar"]["XIU"][key]);
    if name.is_empty() {
        return Value::Null;
    }
    let luck = text(&tables()["lunar"]["XIU_LUCK"][name]);
    let song = text(&tables()["lunar"]["XIU_SONG"][name]);
    let event = [
        if luck.is_empty() {
            String::new()
        } else {
            format!("{luck}宿")
        },
        song.to_owned(),
    ]
    .into_iter()
    .filter(|item| !item.is_empty())
    .collect::<Vec<_>>()
    .join("。");
    json!({"name":name,"luck":luck,"event":event})
}
pub(super) fn star_charger(year: i32, birth_month: i32, birth_day: i32) -> Value {
    safe_year_date(year, birth_month, birth_day)
        .map(star)
        .unwrap_or(Value::Null)
}
pub(super) fn flow_days(year: i32, month: i32, day_gan: &str) -> Value {
    if !(1..=9999).contains(&year) {
        return json!([]);
    }
    let mut output = Vec::new();
    // civilMonthDays enumerates real historical calendar labels: Julian leap
    // years before the reform, and no 5-14 October in 1582. Solar::new alone
    // deliberately accepts month-edge overflow, so it cannot validate days.
    for day in (1..=31).filter(|day|xuanyu_ephe::civil_calendar::ymd_valid(year,month as u32,*day as u32)) {
        let Ok(solar) = Solar::new(year, month, day, 0.0, 0.0, 0.0) else {
            continue;
        };
        let Ok(lunar) = lunar_at(solar) else {
            continue;
        };
        let gz = ganzi(lunar.day_cycle);
        output.push(merge(
            json!({"year":year,"month":month,"day":day,"date":solar.ymd(),"ganzi":gz,"ganzhi":gz}),
            metadata::pillar("日", &gz, day_gan, false, None),
        ));
    }
    json!(output)
}
pub(super) fn flow_hours(year: i32, month: i32, day: i32, day_gan: &str) -> Value {
    if !(1..=9999).contains(&year) {
        return json!([]);
    }
    let mut output = Vec::new();
    for index in 0..12 {
        let hour = index * 2;
        let Ok(solar) = Solar::new(year, month, day, hour as f64, 0.0, 0.0) else {
            break;
        };
        let Ok(lunar) = lunar_at(solar) else {
            break;
        };
        let gz = ganzi(lunar.time_cycle);
        output.push(merge(json!({"year":year,"month":month,"day":day,"hourIdx":index,"hour":hour,"ganzi":gz,"ganzhi":gz}),metadata::pillar("时",&gz,day_gan,false,None)));
    }
    json!(output)
}
fn month_cycle(lunar: &Lunar) -> i32 {
    // getMonthInGanZhi compares date strings, while EightChar's month uses
    // exact term timestamps. Flow months intentionally use the former.
    let time = lunar.solar.ymd();
    let mut start = None;
    let mut index = -3;
    for term in lunar.terms.iter().step_by(2) {
        let end = term.solar.ymd();
        let begin = start.unwrap_or_else(|| time.clone());
        if time >= begin && time < end {
            break;
        }
        start = Some(end);
        index += 1;
    }
    let offset = (((lunar.year_lichun_cycle % 10 + i32::from(index < 0)) % 5 + 1) * 2) % 10;
    pillar(
        ((if index < 0 { index + 10 } else { index }) + offset) % 10,
        ((if index < 0 { index + 12 } else { index }) + 2) % 12,
    )
}
fn flow_month(year: i32, term: &core::Term, day_gan: &str) -> Result<Value, String> {
    let solar = term.solar;
    let lunar = lunar_at(solar)?;
    let gz = ganzi(month_cycle(&lunar));
    Ok(merge(
        json!({"year":year,"month":solar.month,"day":solar.day,"term":term.name(),"date":solar.ymd(),"ganzi":gz,"ganzhi":gz}),
        metadata::pillar("月", &gz, day_gan, false, None),
    ))
}
pub(super) fn flow_months(year: i32, birth: Option<Solar>, day_gan: &str) -> Result<Value, String> {
    // The source requires both this year and the following year's solar
    // terms to stay inside the local lunar calendar's reliable domain.
    if !(1..9999).contains(&year) {
        return Ok(json!([]));
    }
    let indices: Vec<i32> = (1..=12)
        .filter(|month| birth.map_or(true, |birth| year != birth.year || *month >= birth.month))
        .collect();
    let mut seen = Vec::new();
    let mut output = Vec::new();
    for (index, month) in indices.iter().enumerate() {
        let seed = Solar::new(year, *month, 1, 0.0, 0.0, 0.0)?;
        let lunar = lunar_at(seed)?;
        let term = lunar
            .near(true, true, true)
            .ok_or("Cannot read properties of null (reading 'getName')")?;
        let name = term.name().to_owned();
        if *month == 1 && name == "小寒" {
            continue;
        }
        if !seen.contains(&name) {
            seen.push(name.clone());
            output.push(flow_month(year, &term, day_gan)?);
        }
        if index == indices.len() - 1 && name == "大雪" {
            let seed = Solar::new(year + 1, 1, 1, 0.0, 0.0, 0.0)?;
            let term = lunar_at(seed)?
                .near(true, true, true)
                .ok_or("Cannot read properties of null (reading 'getName')")?;
            output.push(flow_month(year + 1, &term, day_gan)?);
        }
    }
    Ok(json!(output))
}
pub(super) fn directions(
    calendar: &Value,
    current_year: i32,
    day_gan: &str,
) -> Result<(Value, Value, Value), String> {
    let birth = solar_from_parts(&calendar["apparentParts"])?;
    let rows = array(&calendar["yun"]["directions"]);
    let mut direction = Vec::new();
    let mut main = Vec::new();
    let mut small = Vec::new();
    let mut liunian_of = std::collections::HashMap::new();
    for row in rows {
        for year in array(&row["liuNian"]) {
            liunian_of.insert(integer(&year["year"]), text(&year["ganzi"]).to_string());
        }
    }
    for (index, row) in rows.iter().enumerate() {
        let gz = text(&row["ganzi"]);
        let start = integer(&row["startYear"]);
        let end = integer(&row["endYear"]);
        let mut item = json!({"age":row["startAge"],"startYear":start,"year":start,"ganzi":gz,"ganzhi":gz,"index":index});
        if !gz.is_empty() {
            item = merge(item, metadata::pillar("运", gz, day_gan, false, None));
        }
        main.push(item);
        if index > 0 {
            let eager = current_year >= start && current_year <= end;
            let mut sub = Vec::new();
            for year in array(&row["liuNian"]) {
                let number = integer(&year["year"]);
                let gz = text(&year["ganzi"]);
                sub.push(merge(json!({"year":number,"age":year["age"],"index":year["index"],"flowMonths":if eager{flow_months(number,Some(birth),day_gan)?}else{Value::Null},"starCharger":if eager{star_charger(number,birth.month,birth.day)}else{Value::Null}}),metadata::pillar("年",gz,day_gan,false,None)));
            }
            direction.push(json!({"age":row["startAge"],"startYear":start,"endYear":end,"mainDirect":metadata::pillar("运",gz,day_gan,false,None),"subDirect":sub}));
        }
        for item in array(&row["xiaoYun"]) {
            let year = integer(&item["year"]);
            let year_solar = safe_year_date(year, birth.month, birth.day)?;
            // v3.16.0: 小运每一格的流年 = 该公历年的流年干支（优先取大运流年表，表外取年中 7 月 1 日立春后年干支）。
            let year_gz = if let Some(gz) = liunian_of.get(&year) {
                gz.clone()
            } else {
                let mid = safe_year_date(year, 7, 1)?;
                ganzi(lunar_at(mid)?.year_lichun_cycle)
            };
            let gz = text(&item["ganzi"]);
            let direct = metadata::pillar("小", gz, day_gan, false, None);
            let year_pillar = merge(
                json!({"year":year,"age":item["age"],"starCharger":if year==current_year{star(year_solar)}else{Value::Null}}),
                metadata::pillar("年", &year_gz, day_gan, false, None),
            );
            small.push(merge(json!({"year":year,"age":item["age"],"ganzi":gz,"ganzhi":gz,"direct":direct,"yearGanzi":year_pillar}),direct));
        }
    }
    Ok((json!(direction), json!(main), json!(small)))
}
