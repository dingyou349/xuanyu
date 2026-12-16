//! 六壬行年：`LiuRengController.runyear` 与 `LiuRengHelper.runYear`。
use serde_json::{json, Map, Value};

const STEMS: &[char] = &['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const BRANCHES: &[char] = &[
    '子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥',
];

fn ganzi_at(index: i32) -> String {
    let i = index.rem_euclid(60) as usize;
    format!("{}{}", STEMS[i % 10], BRANCHES[i % 12])
}

/// Java normalizeGanZi chooses the first adjacent stem+branch even if it is
/// not one of the 60 valid pairs. `isValidGanZi` does not check cycle parity.
fn normalize_ganzi(text: &str) -> Option<String> {
    let chars: Vec<char> = text.trim().chars().collect();
    chars.windows(2).find_map(|pair| {
        (STEMS.contains(&pair[0]) && BRANCHES.contains(&pair[1])).then(|| pair.iter().collect())
    })
}

fn cycle_index(text: &str) -> Option<i32> {
    (0..60).find(|i| ganzi_at(*i) == text)
}

/// `ConvertUtility.getValueAsBool` returns the requested default for values it
/// cannot recognize (including "male" and "female" in the source service).
fn java_bool(value: Option<&Value>, default: bool) -> bool {
    let raw = match value {
        None | Some(Value::Null) => return default,
        Some(Value::Bool(v)) => return *v,
        Some(Value::String(v)) => v.to_uppercase(),
        Some(v) => v.to_string().to_uppercase(),
    };
    match raw.as_str() {
        "N" | "FALSE" | "否" | "关" | "NO" | "0" | "0.0" | "OFF" | "INACTIVE" | "DISABLE" => {
            false
        }
        "Y" | "TRUE" | "是" | "开" | "YES" | "1" | "1.0" | "ON" | "ACTIVE" | "ENABLE" => true,
        _ => default,
    }
}

/// `ConvertUtility.getValueAsInt`: decimal and float values truncate; failed
/// conversions fall back to the controller's field-specific default.
fn java_int(value: Option<&Value>, default: i32) -> i32 {
    match value {
        None | Some(Value::Null) => default,
        Some(Value::Bool(v)) => i32::from(*v),
        Some(Value::Number(n)) => n
            .as_i64()
            .map(|v| v as i32)
            .or_else(|| n.as_u64().map(|v| v as i32))
            .or_else(|| {
                n.as_f64()
                    .filter(|v| v.is_finite())
                    .map(|v| (v.trunc() as i64) as i32)
            })
            .unwrap_or(default),
        Some(Value::String(text)) if text.trim() == text => {
            if let Some(hex) = text.strip_prefix("0x").or_else(|| text.strip_prefix("0X")) {
                hex.chars()
                    .try_fold(0u32, |n, c| {
                        c.to_digit(16).map(|v| n.wrapping_mul(16).wrapping_add(v))
                    })
                    .map(|n| n as i32)
                    .unwrap_or(default)
            } else {
                text.parse::<i64>()
                    .map(|v| v as i32)
                    .or_else(|_| text.parse::<f64>().map(|v| (v.trunc() as i64) as i32))
                    .unwrap_or(default)
            }
        }
        _ => default,
    }
}

fn java_string(value: Option<&Value>) -> Option<String> {
    match value? {
        Value::Null => None,
        Value::String(text) => Some(text.clone()),
        other => Some(other.to_string()),
    }
}

fn optional_text(value: Option<&Value>) -> Option<String> {
    java_string(value).filter(|s| !s.is_empty())
}

/// `CivilDateParts.parse` keeps a leading BCE sign and ignores a time suffix.
fn solar_year(date: &str) -> Option<i32> {
    let s = date.trim().split([' ', 'T']).next()?.replace('/', "-");
    let negative = s.starts_with('-');
    let year = s
        .trim_start_matches('-')
        .split('-')
        .next()?
        .trim()
        .parse::<i32>()
        .ok()?;
    if year == 0 {
        return None;
    }
    if negative {
        year.checked_abs()?.checked_neg()
    } else {
        Some(year)
    }
}

/// Nearest matching cycle, with equal distances choosing the earlier year.
fn resolve_cycle_year(index: i32, approximate_year: i32) -> i64 {
    let base = 1984 + i64::from(index);
    let year = i64::from(approximate_year);
    let first = base + (year - base).div_euclid(60) * 60;
    let second = first + 60;
    if second - year < year - first {
        second
    } else {
        first
    }
}

/// Build only the fields consumed by BaZi in this controller; unrelated
/// request options (southMonth, adjustJieqi, etc.) must not affect it.
fn calendar_params(input: &Map<String, Value>) -> Result<Value, String> {
    for key in ["date", "time", "zone", "lat", "lon"] {
        if !input.contains_key(key) {
            return Err(format!("miss.{key}"));
        }
    }
    let mut out = Map::new();
    for key in ["date", "time", "zone", "lat", "lon"] {
        out.insert(
            key.to_owned(),
            input.get(key).cloned().unwrap_or(Value::Null),
        );
    }
    let time_alg = java_int(input.get("timeAlg"), 0);
    out.insert(
        "timeAlg".into(),
        json!(match time_alg {
            1 | 2 => 1,
            3 => 3,
            _ => 0,
        }),
    );
    // checkParams infers ad=-1 from a signed birth date only when the
    // caller omitted ad; runyear reuses that inferred value as guaAd's default.
    let inferred_ad = if java_string(input.get("date")).is_some_and(|s| s.starts_with('-')) { -1 } else { 1 };
    let ad = java_int(input.get("ad"), inferred_ad);
    out.insert("ad".into(), json!(ad));
    out.insert(
        "after23NewDay".into(),
        json!(java_int(input.get("after23NewDay"), 1) == 1),
    );
    out.insert(
        "lateZiHourUseNextDay".into(),
        json!(java_int(input.get("lateZiHourUseNextDay"), 1) == 1),
    );
    Ok(Value::Object(out))
}

fn effective_date(date: &str, ad: i32) -> String {
    if ad != 1 && !date.starts_with('-') {
        format!("-{date}")
    } else if ad == 1 {
        date.trim_start_matches('-').to_owned()
    } else {
        date.to_owned()
    }
}

pub fn compute(params: &Value) -> Result<Value, String> {
    let input = params.as_object().ok_or("miss.date")?;
    let birth_params = calendar_params(input)?;
    let birth_cal = xuanyu_bazi::bazi_calendar::compute_calendar(&birth_params)?;
    let birth_ganzi = birth_cal["year"]["ganzi"]
        .as_str()
        .ok_or("miss.birth.yearganzi")?;
    let birth_index = cycle_index(birth_ganzi);
    let ad = birth_params["ad"].as_i64().unwrap_or(1) as i32;

    // The controller signs the birth date only for an explicitly non-1 ad;
    // an already negative date remains negative when ad is omitted.
    let birth_date = java_string(input.get("date")).unwrap_or_default();
    let birth_date = if ad != 1 && !birth_date.starts_with('-') {
        format!("-{birth_date}")
    } else {
        birth_date
    };
    let birth_solar_year = solar_year(&birth_date);

    let gua_ad = java_int(input.get("guaAd"), ad);
    let gua_date = optional_text(input.get("guaDate")).map(|s| effective_date(&s, gua_ad));
    let mut gua_ganzi = java_string(input.get("guaYearGanZi")).and_then(|s| normalize_ganzi(&s));
    if gua_ganzi.is_none() {
        if let Some(date) = &gua_date {
            let mut gua_params = birth_params.clone();
            gua_params["date"] = json!(date);
            gua_params["ad"] = json!(gua_ad);
            for (dst, src) in [
                ("time", "guaTime"),
                ("zone", "guaZone"),
                ("lon", "guaLon"),
                ("lat", "guaLat"),
            ] {
                if let Some(value) = optional_text(input.get(src)) {
                    gua_params[dst] = json!(value);
                }
            }
            let after = java_int(input.get("after23NewDay"), 1) == 1;
            gua_params["after23NewDay"] =
                json!(java_int(input.get("guaAfter23NewDay"), i32::from(after)) == 1);
            let gua_cal = xuanyu_bazi::bazi_calendar::compute_calendar(&gua_params)?;
            gua_ganzi = gua_cal["year"]["ganzi"].as_str().and_then(normalize_ganzi);
        }
    }
    let gua_ganzi = gua_ganzi.ok_or("miss.gua.yearganzi")?;
    let gua_index = cycle_index(&gua_ganzi);
    let cycle = (gua_index.unwrap_or(0) - birth_index.unwrap_or(0)).rem_euclid(60);
    let mut age = i64::from(cycle);
    if let (Some(birth_index), Some(gua_index), Some(birth_year), Some(gua_year)) = (
        birth_index,
        gua_index,
        birth_solar_year,
        gua_date.as_deref().and_then(solar_year),
    ) {
        let absolute =
            resolve_cycle_year(gua_index, gua_year) - resolve_cycle_year(birth_index, birth_year);
        if absolute >= 0 {
            age = absolute;
        }
    }
    let male = java_bool(input.get("gender"), true);
    let year = if male {
        ganzi_at(2 + cycle)
    } else {
        ganzi_at(8 - cycle)
    };
    Ok(json!({"age":age, "ageCycle":cycle, "year":year}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn nearest_cycle_year_ties_favor_the_earlier_year() {
        assert_eq!(resolve_cycle_year(0, 2014), 1984);
        assert_eq!(resolve_cycle_year(0, 2015), 2044);
    }
    #[test]
    fn source_finds_the_first_stem_branch_pair_even_if_cycle_invalid() {
        assert_eq!(normalize_ganzi("出生甲丑年后甲子"), Some("甲丑".into()));
        assert_eq!(cycle_index("甲丑"), None);
    }
}
