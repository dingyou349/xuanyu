//! The four foundation nakshatra dasha families from reference JyotishEngine.
//! This module receives a resolved D1 seed; it never substitutes chart data.
use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime, Timelike};
use serde_json::{json, Map, Value};

const VARIANTS: &[(&str, &[&str])] = &[
    (
        "ashtottariReckoning",
        &["ardradi", "krittikadi", "auto_by_rahu"],
    ),
    ("vedhaBlockers", &["all", "exclude_nodes"]),
    (
        "kalachakraCycle",
        &["carry", "repeat", "same_nak_carry", "reset"],
    ),
    (
        "kalachakraApplicability",
        &["universal", "navamsa_stronger"],
    ),
    ("charaDirection", &["lagna_parity_sign", "ninth_foot"]),
    ("charaDignity", &["plus_minus_one", "none"]),
    ("jaiminiStrengthOrder", &["standard", "ak_first"]),
    ("rasiAntarFirst", &["dasa_sign_first", "dasa_sign_last"]),
    ("rasiAntarSplit", &["proportional", "equal"]),
    ("chakraDayStart", &["bphs", "reversed"]),
    ("naisargikaOrder", &["fixed_natural", "kendra_strength"]),
    ("nisargayuHarana", &["pindayu_like", "none"]),
    (
        "amsayuMultiplier",
        &["majority_highest", "bphs_literal", "saravali_multiply"],
    ),
    ("krurodayaDenominator", &["zodiac21600", "nav108"]),
    ("ayuClassBoundaries", &["bphs_32_64_120", "popular_32_70"]),
    ("satruksetraExemption", &["retrograde", "mars"]),
    (
        "ayurdayaMethod",
        &["auto", "pindayu", "nisargayu", "amsayu"],
    ),
    ("annualNakYearBasis", &["classical360", "julian365_25"]),
    (
        "patyayiniYearConstant",
        &["gregorian365_2425", "d365", "sidereal365_2563", "savana360"],
    ),
    ("patyayiniLagnaPoint", &["degree", "cusp"]),
    ("haddaScheme", &["egyptian", "equal6"]),
    ("deeptadiKhala", &["malefic_sign", "debilitation"]),
    ("varnadaPeriodRule", &["count_to_lord", "equal_nine"]),
];

/// All 23 source switches are normalized even when their owning technique
/// is outside these four families. Unknown keys and invalid values are ignored.
pub fn normalize_dasha_variants(raw: &Value) -> Value {
    let parsed = raw
        .as_str()
        .and_then(|text| serde_json::from_str::<Value>(text).ok());
    let data = parsed.as_ref().unwrap_or(raw);
    let mut result = Map::new();
    for &(key, choices) in VARIANTS {
        let selected = data
            .get(key)
            .and_then(Value::as_str)
            .filter(|value| choices.contains(value))
            .unwrap_or(choices[0]);
        result.insert(key.into(), json!(selected));
    }
    Value::Object(result)
}

pub fn nakshatra_from_lon(lon: f64) -> Result<Value, String> {
    if !lon.is_finite() {
        return Err("Nakshatra longitude must be finite".into());
    }
    Ok(xuanyu_ephe::nakshatra::from_longitude(lon))
}

/// CPython's timedelta(days=float) splits the fractional days into seconds
/// before rounding leftover microseconds to even. Rounding days*86400e6
/// directly changes the result at real period boundaries.
pub fn timedelta_microseconds(days: f64) -> Result<i64, String> {
    if !days.is_finite() || days.abs() > 106_751_990.0 {
        return Err("Dasha timedelta overflow".into());
    }
    let whole_days = days.trunc() as i64;
    let seconds = (days - days.trunc()) * 86400.0;
    let whole_seconds = seconds.trunc() as i64;
    let micros = ((seconds - seconds.trunc()) * 1_000_000.0).round_ties_even() as i64;
    whole_days
        .checked_mul(86_400_000_000)
        .and_then(|value| {
            whole_seconds
                .checked_mul(1_000_000)
                .and_then(|sec| value.checked_add(sec))
        })
        .and_then(|value| value.checked_add(micros))
        .ok_or_else(|| "Dasha timedelta overflow".into())
}

pub(crate) fn source_birth(value: Option<&str>) -> Option<NaiveDateTime> {
    let (date, time) = value?.split_once(' ')?;
    let fields = date
        .split('-')
        .map(|field| field.trim().parse::<i32>())
        .collect::<Result<Vec<_>, _>>()
        .ok()?;
    if fields.len() != 3 || !(1..=9999).contains(&fields[0]) {
        return None;
    }
    let mut parts = time
        .split(':')
        .map(|field| field.trim().parse::<u32>())
        .collect::<Result<Vec<_>, _>>()
        .ok()?;
    parts.resize(parts.len().max(3), 0);
    let (year, month, day) = if (fields[0], fields[1], fields[2]) < (1582, 10, 15) {
        let jd = xuanyu_ephe::civil_calendar::julday(fields[0], fields[1].try_into().ok()?, fields[2].try_into().ok()?, 12.0);
        let (year, month, day, _) = xuanyu_ephe::reverse_julian_day(jd, true);
        (year, month, day)
    } else { (fields[0], fields[1].try_into().ok()?, fields[2].try_into().ok()?) };
    if !(1..=9999).contains(&year) { return None; }
    NaiveDate::from_ymd_opt(
        year,
        month,
        day,
    )?
    .and_hms_opt(parts[0], parts[1], parts[2])
}

pub(crate) fn add_days(start: NaiveDateTime, days: f64) -> Result<NaiveDateTime, String> {
    let value = start
        .checked_add_signed(Duration::microseconds(timedelta_microseconds(days)?))
        .ok_or_else(|| "Dasha datetime overflow".to_string())?;
    if !(1..=9999).contains(&value.year()) {
        return Err("Dasha datetime overflow".into());
    }
    Ok(value)
}

pub(crate) fn date_string(value: NaiveDateTime) -> String {
    let jd = xuanyu_ephe::julian_day(value.year(), value.month(), value.day(), 12.0, true);
    let (year, month, day, _) = xuanyu_ephe::civil_calendar::revjul(jd);
    xuanyu_ephe::civil_calendar::format_display_date(year, month, day, '-')
}
fn iso_string(value: NaiveDateTime) -> String {
    let base = value.format("%Y-%m-%dT%H:%M:%S").to_string();
    if value.nanosecond() == 0 {
        base
    } else {
        format!("{base}.{:06}", value.nanosecond() / 1000)
    }
}

pub(crate) fn zone_minutes(zone: &Value) -> Option<i64> {
    let hours = if let Some(text) = zone.as_str() {
        let text = text.trim();
        if text.is_empty() { return None; }
        if let Ok(value) = text.parse::<f64>() { value } else {
            let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
            let (hours, minutes) = text.trim_start_matches(['+', '-']).split_once(':')?;
            sign * (hours.parse::<f64>().ok()? + minutes.parse::<f64>().ok()? / 60.0)
        }
    } else { crate::india_primitives::source_number(zone).ok()? };
    hours.is_finite().then(|| (hours * 60.0).round_ties_even() as i64)
}

fn iso_with_zone(value: NaiveDateTime, zone: Option<i64>) -> String {
    let base = iso_string(value);
    match zone {
        Some(minutes) => format!("{base}{}{:02}:{:02}", if minutes < 0 { '-' } else { '+' }, minutes.unsigned_abs() / 60, minutes.unsigned_abs() % 60),
        None => base,
    }
}

pub(crate) fn parse_local_iso(value: &str) -> Option<NaiveDateTime> {
    chrono::DateTime::parse_from_rfc3339(value).ok().map(|dt| dt.naive_local())
        .or_else(|| NaiveDateTime::parse_from_str(value, "%Y-%m-%dT%H:%M:%S%.f").ok())
}

pub(crate) fn vimshottari_antars(parent: &Value, year: f64) -> Option<Value> {
    let start = parse_local_iso(parent["startIso"].as_str()?)?;
    let lord = VIM.iter().position(|lord| parent["lord"]["key"] == lord.key)?;
    let context = Context {birth:start, now:start, year, selected:String::new(), lon:0.0, nak:Value::Null, zone_minutes:None};
    sub_periods(&context, VIM, 120.0, lord, start, VIM[lord].years * year, 2, 0).ok()
}
fn age(value: NaiveDateTime, birth: NaiveDateTime, year: f64) -> f64 {
    (value - birth).num_microseconds().unwrap() as f64 / 1_000_000.0 / 86400.0 / year
}

#[derive(Clone, Copy)]
struct Lord {
    key: &'static str,
    id: &'static str,
    label: &'static str,
    years: f64,
    yogini: Option<&'static str>,
}
impl Lord {
    fn value(self) -> Value {
        let mut value =
            json!({"key": self.key, "id": self.id, "label": self.label, "years": self.years});
        if let Some(name) = self.yogini {
            value["yogini"] = json!(name);
        }
        value
    }
}
const VIM: &[Lord] = &[
    Lord {
        key: "Ketu",
        id: "South Node",
        label: "计都",
        years: 7.0,
        yogini: None,
    },
    Lord {
        key: "Venus",
        id: "Venus",
        label: "金星",
        years: 20.0,
        yogini: None,
    },
    Lord {
        key: "Sun",
        id: "Sun",
        label: "太阳",
        years: 6.0,
        yogini: None,
    },
    Lord {
        key: "Moon",
        id: "Moon",
        label: "月亮",
        years: 10.0,
        yogini: None,
    },
    Lord {
        key: "Mars",
        id: "Mars",
        label: "火星",
        years: 7.0,
        yogini: None,
    },
    Lord {
        key: "Rahu",
        id: "North Node",
        label: "罗睺",
        years: 18.0,
        yogini: None,
    },
    Lord {
        key: "Jupiter",
        id: "Jupiter",
        label: "木星",
        years: 16.0,
        yogini: None,
    },
    Lord {
        key: "Saturn",
        id: "Saturn",
        label: "土星",
        years: 19.0,
        yogini: None,
    },
    Lord {
        key: "Mercury",
        id: "Mercury",
        label: "水星",
        years: 17.0,
        yogini: None,
    },
];
const YOGINI: &[Lord] = &[
    Lord {
        key: "Moon",
        id: "Moon",
        label: "月亮",
        years: 1.0,
        yogini: Some("Mangala"),
    },
    Lord {
        key: "Sun",
        id: "Sun",
        label: "太阳",
        years: 2.0,
        yogini: Some("Pingala"),
    },
    Lord {
        key: "Jupiter",
        id: "Jupiter",
        label: "木星",
        years: 3.0,
        yogini: Some("Dhanya"),
    },
    Lord {
        key: "Mars",
        id: "Mars",
        label: "火星",
        years: 4.0,
        yogini: Some("Bhramari"),
    },
    Lord {
        key: "Mercury",
        id: "Mercury",
        label: "水星",
        years: 5.0,
        yogini: Some("Bhadrika"),
    },
    Lord {
        key: "Saturn",
        id: "Saturn",
        label: "土星",
        years: 6.0,
        yogini: Some("Ulka"),
    },
    Lord {
        key: "Venus",
        id: "Venus",
        label: "金星",
        years: 7.0,
        yogini: Some("Siddha"),
    },
    Lord {
        key: "Rahu",
        id: "North Node",
        label: "罗睺",
        years: 8.0,
        yogini: Some("Sankata"),
    },
];
const ASHT: &[Lord] = &[
    Lord {
        key: "Sun",
        id: "Sun",
        label: "太阳",
        years: 6.0,
        yogini: None,
    },
    Lord {
        key: "Moon",
        id: "Moon",
        label: "月亮",
        years: 15.0,
        yogini: None,
    },
    Lord {
        key: "Mars",
        id: "Mars",
        label: "火星",
        years: 8.0,
        yogini: None,
    },
    Lord {
        key: "Mercury",
        id: "Mercury",
        label: "水星",
        years: 17.0,
        yogini: None,
    },
    Lord {
        key: "Saturn",
        id: "Saturn",
        label: "土星",
        years: 10.0,
        yogini: None,
    },
    Lord {
        key: "Jupiter",
        id: "Jupiter",
        label: "木星",
        years: 19.0,
        yogini: None,
    },
    Lord {
        key: "Rahu",
        id: "North Node",
        label: "罗睺",
        years: 12.0,
        yogini: None,
    },
    Lord {
        key: "Venus",
        id: "Venus",
        label: "金星",
        years: 21.0,
        yogini: None,
    },
];

struct Context {
    birth: NaiveDateTime,
    now: NaiveDateTime,
    year: f64,
    selected: String,
    lon: f64,
    nak: Value,
    zone_minutes: Option<i64>,
}

pub fn normalized_dasha_year_length(params: &Value) -> f64 {
    let year=crate::india_primitives::source_number(&params["dashaYearLength"]).unwrap_or(365.25);
    if [365.25,365.2425,360.0,365.2422,365.2563].iter().any(|c|(year-c).abs()<1e-6) {year}
    else {365.25}
}

pub(crate) fn build_ordered_vimshottari_periods(order: &[&str], birth: NaiveDateTime,
        now: NaiveDateTime, year: f64, remaining: f64, zone: Option<i64>) -> Result<Value,String> {
    let sequence:Vec<Lord>=order.iter().filter_map(|id|VIM.iter().find(|lord|lord.id==*id).copied()).collect();
    if sequence.is_empty() {return Err("Missing planets for ordered dasha".into());}
    let context=Context {birth,now,year,selected:String::new(),lon:0.0,nak:Value::Null,zone_minutes:zone};
    periods(&context,&sequence,120.0,0,remaining,"tara",1.0,None,0)
}
fn sub_periods(
    ctx: &Context,
    sequence: &[Lord],
    total: f64,
    parent: usize,
    start: NaiveDateTime,
    parent_days: f64,
    depth: u32,
    offset: usize,
) -> Result<Value, String> {
    let mut result = Vec::new();
    let mut current = start;
    for i in 0..sequence.len() {
        let index = (parent + offset + i) % sequence.len();
        let lord = sequence[index];
        let days = parent_days * lord.years / total;
        let end = add_days(current, days)?;
        let mut item = json!({"lord":lord.value(), "start":date_string(current), "end":date_string(end),
            "startIso":iso_with_zone(current, ctx.zone_minutes), "endIso":iso_with_zone(end, ctx.zone_minutes), "years":days / ctx.year});
        if depth > 2 {
            item["pratyantardashas"] = sub_periods(
                ctx,
                sequence,
                total,
                index,
                current,
                days,
                depth - 1,
                offset,
            )?;
        }
        result.push(item);
        current = end;
    }
    Ok(json!(result))
}

fn periods(
    ctx: &Context,
    sequence: &[Lord],
    total: f64,
    initial: usize,
    remaining: f64,
    family: &str,
    scale: f64,
    fixed_count: Option<usize>,
    offset: usize,
) -> Result<Value, String> {
    let lord = sequence[initial];
    let balance = lord.years * scale * remaining;
    let elapsed = lord.years * scale - balance;
    let cycle_start = add_days(ctx.birth, -(elapsed * ctx.year))?;
    let horizon = if fixed_count.is_none() {
        Some(add_days(ctx.birth, 120.0 * ctx.year)?)
    } else {
        None
    };
    let mut current_start = cycle_start;
    let mut items = Vec::new();
    let mut current = Value::Null;
    for i in 0..fixed_count.unwrap_or(60) {
        if horizon.is_some_and(|horizon| current_start >= horizon) {
            break;
        }
        let index = (initial + i) % sequence.len();
        let lord = sequence[index];
        let years = lord.years * scale;
        let days = years * ctx.year;
        let end = add_days(current_start, days)?;
        let active = current_start <= ctx.now && ctx.now < end;
        let mut item = json!({"lord":lord.value(), "years":years,
            "start":date_string(current_start), "end":date_string(end),
            "startIso":iso_with_zone(current_start, ctx.zone_minutes), "endIso":iso_with_zone(end, ctx.zone_minutes),
            "startAge":age(current_start, ctx.birth, ctx.year), "endAge":age(end, ctx.birth, ctx.year),
            "birthBalance":i==0, "active":active});
        if family == "tribhagi" {
            item["bhaga"] =
                json!(["Alpa（短寿分）", "Madhya（中寿分）", "Pūrṇa（全寿分）"][(i / 9).min(2)]);
        }
        if ctx.selected == family {
            item["antardashas"] =
                sub_periods(ctx, sequence, total, index, current_start, days, 3, offset)?;
        }
        if active {
            current = item.clone();
        }
        items.push(item);
        current_start = end;
    }
    Ok(
        json!({"cycleStart":date_string(cycle_start), "firstBalanceYears":balance,
        "firstElapsedYears":elapsed, "current":current, "mahadashas":items}),
    )
}

fn family(ctx: &Context, family: &str, variants: &Value, params: &Value) -> Result<Value, String> {
    let remaining = ctx.nak["remainingRatio"].as_f64().unwrap();
    let nak_index = ctx.nak["index"].as_u64().unwrap() as usize;
    let vim_initial = VIM
        .iter()
        .position(|lord| Some(lord.key) == ctx.nak["lord"].as_str())
        .unwrap();
    let (sequence, total, initial, ratio, scale, count, offset, display, krittikadi) = match family
    {
        "vimshottari" => (
            VIM,
            120.0,
            vim_initial,
            remaining,
            1.0,
            Some(10),
            0,
            "Vimshottari",
            false,
        ),
        "tribhagi" => (
            VIM,
            120.0,
            vim_initial,
            remaining,
            1.0 / 3.0,
            Some(28),
            0,
            "Tribhagi",
            false,
        ),
        "yogini" => (
            YOGINI,
            36.0,
            ((nak_index + 3 + 7) % 8),
            remaining,
            1.0,
            None,
            0,
            "Yogini",
            false,
        ),
        "ashtottari" => {
            let reckoning = variants["ashtottariReckoning"].as_str().unwrap();
            let valid_sign = |key: &str| {
                params["_dashaContext"][key]
                    .as_i64()
                    .filter(|n| (0..12).contains(n))
            };
            let automatic = valid_sign("lagnaSign")
                .zip(valid_sign("rahuSign"))
                .is_some_and(|(lagna, rahu)| [5, 9].contains(&((rahu - lagna).rem_euclid(12) + 1)));
            let krittikadi =
                reckoning == "krittikadi" || (reckoning == "auto_by_rahu" && automatic);
            let arcs: [(usize, usize); 8] = [
                (6, 4),
                (10, 3),
                (13, 4),
                (17, 3),
                (20, 3),
                (23, 3),
                (26, 4),
                (3, 3),
            ];
            let (initial, first, count) = arcs
                .iter()
                .enumerate()
                .find_map(|(i, &(first, count))| {
                    let first = if krittikadi {
                        (first + 27 - 4) % 27 + 1
                    } else {
                        first
                    };
                    (0..count)
                        .any(|offset| (first - 1 + offset) % 27 + 1 == nak_index)
                        .then_some((i, first, count))
                })
                .unwrap();
            let width = 360.0 / 27.0;
            let start = (first - 1) as f64 * width;
            let length = count as f64 * width;
            let elapsed = crate::india_primitives::norm(ctx.lon - start).min(length);
            (
                ASHT,
                108.0,
                initial,
                (length - elapsed) / length,
                1.0,
                None,
                1,
                "Ashtottari",
                krittikadi,
            )
        }
        _ => unreachable!(),
    };
    let mut result = periods(
        ctx, sequence, total, initial, ratio, family, scale, count, offset,
    )?;
    result["available"] = json!(true);
    result["system"] = json!(display);
    result["yearLengthDays"] = json!(ctx.year);
    result["moonLongitude"] = json!(ctx.lon);
    result["moonNakshatra"] = ctx.nak.clone();
    result["firstLord"] = sequence[initial].value();
    if family != "vimshottari" {
        result["totalYears"] = json!(total);
    }
    if family == "yogini" {
        result["firstYogini"] = sequence[initial].value();
    }
    if family == "ashtottari" {
        result["reckoning"] = json!(if krittikadi { "Krittikadi" } else { "Ardradi" });
    }
    if family == "tribhagi" {
        result["bhagaYears"] = json!(40);
        result["note"] = json!("Vimśottarī ÷3,9 曜序绕 3 遍=120 年(Alpa/Madhya/Pūrṇa 三分寿)。");
    }
    Ok(result)
}

/// Source four-family block. The caller supplies a resolved D1 seed and
/// trustworthy D1 signs; each family's arithmetic failure is caught as null.
pub fn compute_nakshatra_dashas(
    birth_local: Option<&str>,
    seed_lon: Option<f64>,
    params: &Value,
    now_local: &str,
) -> Result<Value, String> {
    let names = ["vimshottari", "yogini", "ashtottari", "tribhagi"];
    let Some((birth, lon)) = source_birth(birth_local).zip(seed_lon) else {
        let unavailable =
            json!({"available":false, "reason":"birth_date_outside_python_datetime_range"});
        return Ok(Value::Object(
            names
                .into_iter()
                .map(|name| (name.into(), unavailable.clone()))
                .collect(),
        ));
    };
    let now = NaiveDateTime::parse_from_str(now_local, "%Y-%m-%d %H:%M:%S%.f")
        .or_else(|_| NaiveDateTime::parse_from_str(now_local, "%Y-%m-%dT%H:%M:%S%.f"))
        .map_err(|_| "Invalid local dasha clock".to_string())?;
    let year = normalized_dasha_year_length(params);
    let selected = params["dashaSystem"]
        .as_str()
        .unwrap_or("vimshottari")
        .to_lowercase();
    let selected = if names.contains(&selected.as_str()) {
        selected
    } else {
        "vimshottari".into()
    };
    let variants = normalize_dasha_variants(&params["dashaVariants"]);
    let nak = nakshatra_from_lon(lon);
    let mut output = Map::new();
    for name in names {
        let result = match &nak {
            Ok(nak) => family(
                &Context {
                    birth,
                    now,
                    year,
                    selected: selected.clone(),
                    lon,
                    nak: nak.clone(),
                    zone_minutes: zone_minutes(&params["zone"]),
                },
                name,
                &variants,
                params,
            )
            .unwrap_or(Value::Null),
            Err(_) => Value::Null,
        };
        output.insert(name.into(), result);
    }
    Ok(Value::Object(output))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::OnceLock;

    fn oracle() -> &'static Value {
        static ORACLE: OnceLock<Value> = OnceLock::new();
        ORACLE.get_or_init(|| {
            serde_json::from_str(include_str!("../test-data/india-dasha-oracle.json")).unwrap()
        })
    }

    fn assert_source(actual: &Value, expected: &Value, path: &str) {
        match expected {
            Value::Number(wanted) => {
                let wanted = wanted.as_f64().unwrap();
                let got = actual
                    .as_f64()
                    .unwrap_or_else(|| panic!("{path}: not a number: {actual}"));
                assert!((got - wanted).abs() <= 1e-10, "{path}: {got} != {wanted}");
            }
            Value::Array(wanted) => {
                let got = actual
                    .as_array()
                    .unwrap_or_else(|| panic!("{path}: not an array"));
                assert_eq!(got.len(), wanted.len(), "{path}: array length");
                for (i, (got, wanted)) in got.iter().zip(wanted).enumerate() {
                    assert_source(got, wanted, &format!("{path}[{i}]"));
                }
            }
            Value::Object(wanted) => {
                let got = actual
                    .as_object()
                    .unwrap_or_else(|| panic!("{path}: not an object"));
                assert_eq!(got.len(), wanted.len(), "{path}: key count");
                for (key, wanted) in wanted {
                    let got = got
                        .get(key)
                        .unwrap_or_else(|| panic!("{path}: missing {key}"));
                    assert_source(got, wanted, &format!("{path}.{key}"));
                }
            }
            _ => assert_eq!(actual, expected, "{path}"),
        }
    }

    #[test]
    fn india_dasha_four_families_match_actual_source() {
        for case in oracle()["cases"].as_array().unwrap() {
            let actual = compute_nakshatra_dashas(
                case["birthLocal"].as_str(),
                case["seedLon"].as_f64(),
                &case["params"],
                case["nowLocal"].as_str().unwrap(),
            )
            .unwrap_or_else(|error| panic!("{}: {error}", case["id"]));
            assert_source(&actual, &case["expected"], case["id"].as_str().unwrap());
        }
    }

    #[test]
    fn india_dasha_nakshatra_boundaries_match_actual_source() {
        for (index, case) in oracle()["nakshatraCases"]
            .as_array()
            .unwrap()
            .iter()
            .enumerate()
        {
            let actual = nakshatra_from_lon(case["lon"].as_f64().unwrap()).unwrap();
            assert_source(&actual, &case["expected"], &format!("nakshatra[{index}]"));
        }
    }

    #[test]
    fn india_dasha_all_23_variants_match_actual_source() {
        for (index, case) in oracle()["variantCases"]
            .as_array()
            .unwrap()
            .iter()
            .enumerate()
        {
            let actual = normalize_dasha_variants(&case["raw"]);
            assert_source(&actual, &case["expected"], &format!("variants[{index}]"));
            assert_eq!(actual.as_object().unwrap().len(), 23);
        }
    }

    #[test]
    fn india_dasha_timedelta_microseconds_match_actual_runtime() {
        for (index, case) in oracle()["timedeltaCases"]
            .as_array()
            .unwrap()
            .iter()
            .enumerate()
        {
            let actual = timedelta_microseconds(case["days"].as_f64().unwrap()).unwrap();
            assert_eq!(
                actual,
                case["microseconds"].as_i64().unwrap(),
                "timedelta[{index}]"
            );
        }
    }
}
