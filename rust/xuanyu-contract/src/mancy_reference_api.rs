//! Raw Python mancy inputs, separate from the strictly validated workbench
//! contract. Date parsing follows each source handler, not a shared BFF schema.
use serde_json::{json, Map, Value};
use xuanyu_core::cast_random::{
    is_entropy_seed, new_entropy_seed, reference_integer_seed, GEOMANCY_ENTROPY_BYTES, MANTIC_ENTROPY_BYTES,
};

use crate::cetian_reference_api::{birth_time, clean_text, coordinate, integer, python_text, timezone, truthy, BirthTime};
use crate::kin_python::integer_or;
use crate::{ContractError, Validated};

fn message(error: ContractError) -> String {
    match error {
        ContractError::InvalidInput => "INVALID_INPUT".into(),
        ContractError::Engine(message) => message,
    }
}

fn gender(value: Option<&Value>) -> &'static str {
    match clean_text(value).as_str() {
        "女" | "female" | "F" | "f" | "0" | "2" => "female",
        _ => "male",
    }
}

fn component_time(kind: &str, input: &Map<String, Value>) -> Result<BirthTime, String> {
    let default_year = match kind { "taixuan" => 2026, "shenyishu" => 2023, "wangji" | "wuzhao" => 2025, _ => 0 };
    let year = integer(input.get("year")).unwrap_or(default_year);
    let mut month = integer(input.get("month")).unwrap_or(if kind == "shenyishu" { 7 } else { 1 });
    let mut day = integer(input.get("day")).unwrap_or(if kind == "shenyishu" { 4 } else { 1 });
    let raw_hour = if kind == "shenyishu" && clean_text(input.get("hourSource")) == "manual" { input.get("manualHour") } else { input.get("hour") };
    let mut hour = integer(raw_hour).unwrap_or(0);
    if matches!(kind, "taixuan" | "shenyishu") { hour = hour.clamp(0, 23); }
    if kind == "taixuan" { month = month.clamp(1, 12); day = day.clamp(1, 31); }
    let year = i32::try_from(year).map_err(|_| "year outside native range")?;
    if !xuanyu_ephe::civil_calendar::ymd_valid(year, month as u32, day as u32) { return Err("invalid civil date".into()); }
    Ok(BirthTime { year, month: month as u32, day: day as u32, hour,
        minute: if kind == "taixuan" { 0 } else { integer(input.get("minute")).unwrap_or(0) },
        second: if matches!(kind, "taixuan" | "taiyi" | "wangji" | "wuzhao") { 0 } else { integer(input.get("second")).unwrap_or(0) } })
}

fn switch(value: Option<&Value>) -> Option<bool> {
    match value {
        Some(Value::Bool(value)) => return Some(*value),
        Some(Value::Number(value)) if value.is_i64() || value.is_u64() => return Some(value.as_f64()? != 0.0),
        _ => {},
    }
    match clean_text(value).to_lowercase().as_str() {
        "true" | "yes" | "on" => Some(true),
        "false" | "no" | "off" => Some(false),
        text => text.parse::<i64>().ok().map(|value| value != 0),
    }
}

pub(crate) fn raw_input(v: &Validated) -> Option<&Map<String, Value>> {
    v.options.get("_referenceMancyInput")?.as_object()
}

/// Source handlers can calculate from numeric fields while echoing the original
/// date/time values. Apply that policy before sections and snapshots are built.
/// The strictly validated workbench has no marker and retains its own display.
pub(crate) fn apply_display_input(pan: &mut Value, v: &Validated) {
    let Some(input) = raw_input(v) else { return; };
    for (field, target) in [("date", "dateStr"), ("time", "timeStr")] {
        if let Some(value) = input.get(field) {
            if v.module.kind != "shenyishu" || truthy(value) { pan[target] = value.clone(); }
        } else if v.module.kind == "wangji" {
            let date = pan["raw"]["日期"].as_str().unwrap_or("");
            let value = if field == "date" { date.split(' ').next() } else { date.split(' ').next_back() };
            pan[target] = json!(value.unwrap_or(""));
        }
    }
}

pub(crate) fn display_value(value: &Value) -> String {
    match value { Value::String(value) => value.clone(), _ => python_text(value) }
}

fn validated(kind: &str, input: &Map<String, Value>) -> Result<Validated, String> {
    let moment = if matches!(kind, "jinkou" | "taiyi" | "taixuan" | "shenyishu" | "wangji") {
        component_time(kind, input)?
    } else { birth_time(input)? };
    let sex = if kind == "taiyi" {
        let female = input.get("sex").is_some_and(|v| matches!(v, Value::Bool(false)) || v.as_f64() == Some(0.0)
            || matches!(v.as_str(), Some("女" | "female" | "Female" | "0")));
        if female { "female" } else { "male" }
    } else { gender(input.get("gender")) };
    let zone = input.get("zone").filter(|v| truthy(v)).or_else(|| input.get("timezone"));
    let zone_hours = timezone(zone);
    let mut options = input.clone();
    // A nested `options` object is not read by these Python controllers.
    options.remove("options");
    options.insert("_referenceMancyInput".into(), Value::Object(input.clone()));
    for field in ["after23NewDay", "lateZiHourUseNextDay"] {
        let value = if matches!(kind, "jinkou" | "taiyi" | "taixuan" | "shenyishu" | "wangji") {
            Some(integer(input.get(field)).unwrap_or(1) != 0)
        } else { switch(input.get(field)) };
        match value {
            Some(value) => { options.insert(field.into(), json!(value)); },
            None => { options.remove(field); },
        }
    }
    if matches!(kind, "jinkou" | "taiyi") {
        options.remove("timeBasis");
        options.remove("includeDisplayMetadata");
    }
    if kind == "shenyishu" {
        options.insert("manualHour".into(), json!(moment.hour));
        for field in ["hourSource", "seasonSource"] {
            let value = clean_text(input.get(field));
            options.insert(field.into(), json!(if value.is_empty() { "auto" } else { &value }));
        }
    }
    for field in ["beijiSex", "chunziSex", "fendjingSex", "nanjiSex", "shaoziSex", "tiebanSex", "qizhengkinSex"] {
        options.insert(field.into(), json!(sex));
    }
    if kind == "beiji" {
        let manual = clean_text(input.get("beijiKeMode").filter(|v| truthy(v)).or_else(|| input.get("keMode"))) == "manual"
            || input.get("useKe").is_some_and(truthy);
        let ke = ["beijiKe", "keValue", "ke"].iter().find_map(|key| input.get(*key).filter(|v| truthy(v)));
        if let Some(ke) = integer(ke) { options.insert("beijiKe".into(), json!(ke.clamp(1, 8))); }
        options.insert("beijiKeMode".into(), json!(if manual { "manual" } else { "auto" }));
    }
    if kind == "taiyi" {
        options.insert("gameTheory".into(), json!(input.get("enableGameTheory").is_some_and(|v|
            v.as_bool() == Some(true) || v.as_f64() == Some(1.0)
                || matches!(v.as_str(), Some("True" | "true" | "1")))));
    }
    let latitude = input.get("gpsLat").filter(|v| truthy(v)).or_else(|| input.get("lat"));
    let longitude = input.get("gpsLon").filter(|v| truthy(v)).or_else(|| input.get("lon"));
    let mut params = input.clone();
    params.insert("date".into(), json!(moment.date()));
    params.insert("time".into(), json!(moment.time()));
    params.insert("zone".into(), json!(zone_hours.to_string()));
    params.insert("latitude".into(), json!(coordinate(latitude, 0.0)));
    params.insert("longitude".into(), json!(coordinate(longitude, 0.0)));
    params.insert("gender".into(), json!(sex));
    Ok(Validated { module: crate::find_module(kind).ok_or("unknown mancy kind")?, params: Value::Object(params), options })
}

fn entropy_record(value: &Value) -> Option<&str> {
    // Python request_entropy_seed uses a lowercase prefix and case-insensitive hex digits.
    value.as_str().map(str::trim).filter(|seed| seed.starts_with("tr1-") && is_entropy_seed(seed))
}

pub fn calculate(kind: &str, input: &Value) -> Result<Value, String> {
    calculate_at(kind, input, crate::local_today())
}

/// Fix the calculation date for replaying date-dependent source results (such as 太乙年卦).
pub fn calculate_at(kind: &str, input: &Value, today: (i64, i64, i64)) -> Result<Value, String> {
    let empty = Map::new();
    let input = if truthy(input) { input.as_object().ok_or("Python request has no get method")? } else { &empty };
    if kind == "wuzhao" {
        let moment = component_time(kind, input)?;
        let mut params = input.clone();
        params.remove("options");
        params.insert("date".into(), json!(moment.date()));
        params.insert("time".into(), json!(moment.time()));
        params.insert("zone".into(), json!("+08:00"));
        let mut source_options = input.clone();
        if let Some(value) = input.get("castSeed") {
            if let Some(record) = entropy_record(value) {
                source_options.insert("castSeed".into(), json!(record));
            } else if let Some(seed) = integer(Some(value)) {
                source_options.insert("castSeed".into(), json!(seed));
            } else {
                source_options.remove("castSeed");
            }
        }
        for key in ["manual", "qianAuto"] {
            source_options.insert(key.into(), json!(input.get(key).is_some_and(truthy)));
        }
        return kinwuzhao::srv::reference_pan(&Value::Object(params), &source_options);
    }
    if matches!(kind, "jingjue" | "geomancy") {
        let mut options = input.clone();
        options.remove("options");
        let seed = if kind == "geomancy" {
            let method = clean_text(input.get("castMethod"));
            let cast_method = match method.as_str() {
                "rng" | "time" | "manual" | "dice" | "sand" | "coins" | "tablets" | "numbers" => method.as_str(),
                "" => match clean_text(input.get("seedMode").filter(|value| truthy(value))
                    .or_else(|| input.get("seed_mode"))).as_str() {
                    "manual" => "manual",
                    "time_seed" => "time",
                    _ => "rng",
                },
                _ => "rng",
            };
            options.insert("castMethod".into(), json!(cast_method));
            let raw = input.get("seed").filter(|value| truthy(value)).or_else(|| input.get("manualSeed"));
            if let Some(record) = raw.and_then(entropy_record) {
                json!(record)
            } else {
                let numeric = if cast_method == "time" { input.get("timeSeed") } else { raw };
                match numeric.and_then(reference_integer_seed) {
                    Some(seed) => Value::Number(seed),
                    None if cast_method == "manual" => json!(0),
                    None => json!(new_entropy_seed(GEOMANCY_ENTROPY_BYTES)?),
                }
            }
        } else {
            let raw = input.get("seed");
            if let Some(record) = raw.and_then(entropy_record) {
                json!(record)
            } else if let Some(seed) = raw.and_then(reference_integer_seed) {
                let number = seed.as_i64().unwrap_or_else(|| {
                    if seed.to_string().starts_with('-') { 0 } else { 999_999_999 }
                });
                json!(number.clamp(0, 999_999_999))
            } else {
                json!(new_entropy_seed(MANTIC_ENTROPY_BYTES)?)
            }
        };
        options.insert("seed".into(), seed);
        let mut params = Value::Object(input.clone());
        if kind == "jingjue" {
            let date = input.get("date").filter(|v| truthy(v)).cloned().unwrap_or_else(|| {
                let y = integer(input.get("year")).unwrap_or(0);
                let m = integer(input.get("month")).unwrap_or(0);
                let d = integer(input.get("day")).unwrap_or(0);
                let sign = if y < 0 { "-" } else { "" };
                json!(if y != 0 && m != 0 && d != 0 { format!("{sign}{:04}-{m:02}-{d:02}", y.unsigned_abs()) } else { String::new() })
            });
            params["date"] = date;
            params["time"] = input.get("time").filter(|v| truthy(v)).cloned().unwrap_or_else(|| json!(format!("{:02}:{:02}:{:02}",
                integer(input.get("hour")).unwrap_or(0), integer(input.get("minute")).unwrap_or(0), integer(input.get("second")).unwrap_or(0))));
        } else {
            params["latitude"] = json!(coordinate(input.get("lat"), 0.0));
            params["longitude"] = json!(coordinate(input.get("lon"), 0.0));
        }
        let value = Validated { module: crate::find_module(kind).ok_or("unknown mancy kind")?, params, options };
        return if kind == "jingjue" { crate::kinds::b_vendor_python::jingjue::jingjue(&value) }
            else { crate::kinds::b_vendor_python::geomancy::reference(&value) }.map_err(message);
    }
    if kind == "taiyi" {
        let style = integer_or(input.get("style"), 3);
        let method = integer_or(input.get("tn"), 0);
        // 年/月计 require a named accumulation constant. 日/时/分计 use
        // per-method tables with a zero adjustment for unlisted methods.
        if !(0..=5).contains(&style) || (style <= 1 && !(0..=3).contains(&method)) {
            return Err("invalid taiyi calculation method".into());
        }
        let mut normalized = input.clone();
        for (key, default) in [
            ("year", 0), ("month", 1), ("day", 1), ("hour", 0), ("minute", 0),
            ("after23NewDay", 1), ("lateZiHourUseNextDay", 1),
        ] {
            normalized.insert(key.into(), json!(integer_or(input.get(key), default)));
        }
        normalized.insert("style".into(), json!(style));
        normalized.insert("tn".into(), json!(method));
        let value = validated(kind, &normalized)?;
        return crate::calculate_legacy_at(&value, today).map_err(message);
    }
    let mut value = validated(kind, input)?;
    if kind == "taixuan" {
        let raw = input.get("seed");
        match raw.and_then(entropy_record) {
            Some(record) => { value.options.insert("seed".into(), json!(record)); }
            None => {
                if let Some(seed) = integer(raw) {
                    value.options.insert("seed".into(), json!(seed));
                } else {
                    value.options.remove("seed");
                }
            }
        }
    }
    crate::shusuan_kinastro::with_reference_display(|| crate::calculate_legacy(&value)).map_err(message)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reference_jingjue_and_taixuan_replay_records_and_integer_inputs() {
        let mut input = json!({"year": 2026, "month": 11, "day": 21, "hour": 10, "zone": "+08:00", "seed": 12345});
        let jingjue = calculate("jingjue", &input).unwrap();
        assert_eq!(jingjue["jingjue"]["key"], "141");
        assert_eq!(jingjue["jingjue"]["divider"], 23);
        let taixuan = calculate("taixuan", &input).unwrap();
        input["seed"] = json!("12345");
        assert_eq!(calculate("taixuan", &input).unwrap(), taixuan);

        for kind in ["taixuan", "jingjue"] {
            let record = format!("tr1-{}", "9f3a12cd77e0".repeat(6));
            input["seed"] = json!(record);
            let first = calculate(kind, &input).unwrap();
            assert_eq!(first["seed"], record);
            assert_eq!(calculate(kind, &input).unwrap(), first);
            assert!(first["snapshot"].as_str().unwrap().contains("真随机 9f3a12cd…"));
        }
    }


    #[test]
    fn reference_release_v315_geomancy_resolves_seed_precedence_without_truncating() {
        for (input, expected) in [
            (json!({"castMethod":"time", "timeSeed":2611211030_i64}), 2611211030_i64),
            (json!({"seedMode":"time_seed", "timeSeed":2611211030_i64}), 2611211030_i64),
            (json!({"castMethod":"manual", "seed":2147483648_i64}), 2147483648_i64),
            (json!({"castMethod":"manual", "seed":0, "manualSeed":42}), 42),
            (json!({"castMethod":"manual", "seed":null, "manualSeed":42}), 42),
            (json!({"castMethod":"manual", "seed":"0", "manualSeed":42}), 0),
            (json!({"cast_method":"time", "timeSeed":10, "seed":42}), 42),
            (json!({"castMethod":"invalid", "seedMode":"time_seed", "timeSeed":10, "seed":42}), 42),
        ] {
            let result = calculate("geomancy", &input).unwrap();
            assert_eq!(result["reading"]["seed"], expected, "{input}");
        }
    }

    #[test]
    fn reference_release_v315_geomancy_retains_python_integer_seeds() {
        let mut input = json!({"castMethod":"manual", "seed":"9_007_199_254_740_993_000_000"});
        let result = calculate("geomancy", &input).unwrap();
        assert_eq!(result["reading"]["seed"].to_string(), "9007199254740993000000");
        input["seed"] = serde_json::from_str("9007199254740993000000").unwrap();
        assert_eq!(calculate("geomancy", &input).unwrap(), result);
    }

    #[test]
    fn reference_release_v315_jingjue_formats_the_historical_display_year() {
        let input = json!({"year":-300,"month":10,"day":1,"seed":42});
        let result = calculate("jingjue", &input).unwrap();
        assert_eq!(result["dateStr"], "-0300-10-01");
    }

    #[test]
    fn reference_release_v315_jingjue_only_reads_its_own_seed_field() {
        let mut input = json!({"year":1990, "month":5, "day":18, "castMethod":"manual", "manualSeed":42});
        let first = calculate("jingjue", &input).unwrap();
        let record = first["seed"].as_str().expect("京诀应返回真随机记录");
        assert!(is_entropy_seed(record));
        assert_eq!(record.len(), 68);
        input["seed"] = json!(record);
        assert_eq!(calculate("jingjue", &input).unwrap(), first);
    }

    #[test]
    fn reference_entropy_prefix_is_case_sensitive_but_hex_digits_are_not() {
        let mut input = json!({"year":1990,"month":5,"day":18,"castMethod":"manual","seed":" TR1-aBcD "});
        let fresh = calculate("jingjue", &input).unwrap();
        let record = fresh["seed"].as_str().unwrap();
        assert!(record.starts_with("tr1-") && record.len() == 68);
        let earth = calculate("geomancy", &input).unwrap();
        assert_eq!(earth["reading"]["seed"], 0);
        let grand = calculate("taixuan", &input).unwrap();
        input.as_object_mut().unwrap().remove("seed");
        assert_eq!(grand, calculate("taixuan", &input).unwrap());
        input["seed"] = json!(" tr1-aBcD ");
        for kind in ["jingjue", "taixuan", "geomancy"] {
            let pan = calculate(kind, &input).unwrap();
            let seed = if kind == "geomancy" { &pan["reading"]["seed"] } else { &pan["seed"] };
            assert_eq!(seed, "tr1-aBcD", "{kind}");
        }
    }

    #[test]
    fn reference_wuzhao_replays_explicit_integer_and_entropy_seeds() {
        let mut input = json!({"year": 1990, "month": 1, "day": 1, "mode": "dunhuang"});
        let unseeded: Vec<_> = (0..8).map(|_| calculate("wuzhao", &input).unwrap()).collect();
        assert!(unseeded[1..].iter().any(|pan| pan["shifaDetail"] != unseeded[0]["shifaDetail"]));

        input["castSeed"] = json!(0);
        let seeded = calculate("wuzhao", &input).unwrap();
        assert_eq!(calculate("wuzhao", &input).unwrap(), seeded);
        input["castSeed"] = json!("0");
        assert_eq!(calculate("wuzhao", &input).unwrap(), seeded);

        input["mode"] = json!("qian");
        input["qianThrows"] = json!([0, 1, 2, 3, 4, 0]);
        input["qianAuto"] = json!("false");
        let coins = calculate("wuzhao", &input).unwrap();
        assert_eq!(coins["qianAuto"], true);

        input["mode"] = json!("tang");
        input.as_object_mut().unwrap().remove("castSeed");
        let generated = calculate("wuzhao", &input).unwrap();
        assert!(generated.get("castSeed").is_none());
        input["castSeed"] = json!(" tr1-aBcD ");
        let from_record = calculate("wuzhao", &input).unwrap();
        assert!(from_record.get("castSeed").is_none());
        input["castSeed"] = json!("tr1-aBcD");
        assert_eq!(calculate("wuzhao", &input).unwrap(), from_record);
        // Local workbench archives still get the record needed to reopen a fresh cast.
        let chart = json!({"date":"1990-01-01","time":"00:00:00","zone":"+08:00"});
        let mut options = Map::from_iter([("mode".into(), json!("tang"))]);
        let local = kinwuzhao::srv::pan(&chart, Some(&options)).unwrap();
        assert!(local["castSeed"].as_str().is_some_and(is_entropy_seed));
        options.insert("castSeed".into(), local["castSeed"].clone());
        assert_eq!(kinwuzhao::srv::pan(&chart, Some(&options)).unwrap(), local);
        input["manualSplits"] = json!([8, 16, 15, 19, 20, 21]);
        input["manual"] = json!(1);
        let manual = calculate("wuzhao", &input).unwrap();
        assert_eq!(manual["manualSplits"], input["manualSplits"]);
        assert_eq!(calculate("wuzhao", &input).unwrap(), manual);
    }
}
