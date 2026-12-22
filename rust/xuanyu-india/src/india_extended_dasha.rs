//! Original conditional Nakshatra dashas and independent-D1 wrapper.
use crate::{india_dasha as d, india_primitives as p, india_rasi_dasha as r};
use serde_json::{json, Map, Value};
type R = Result<Value, String>;
const YEAR_DAYS: [(&str, f64); 5] = [
    ("julian", 365.25),
    ("solar", 365.2425),
    ("savana", 360.0),
    ("tropical", 365.2422),
    ("sidereal", 365.2563),
];
const NAK_NAMES: [&str; 27] = [
    "Ashwini",
    "Bharani",
    "Krittika",
    "Rohini",
    "Mrigashira",
    "Ardra",
    "Punarvasu",
    "Pushya",
    "Ashlesha",
    "Magha",
    "Purva Phalguni",
    "Uttara Phalguni",
    "Hasta",
    "Chitra",
    "Swati",
    "Vishakha",
    "Anuradha",
    "Jyeshtha",
    "Mula",
    "Purva Ashadha",
    "Uttara Ashadha",
    "Shravana",
    "Dhanishta",
    "Shatabhisha",
    "Purva Bhadrapada",
    "Uttara Bhadrapada",
    "Revati",
];
const NAK_LORDS: [&str; 9] = [
    "Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury",
];
struct Spec {
    key: &'static str,
    name: &'static str,
    label: &'static str,
    total: i64,
    seed: i64,
    reverse: bool,
    lords: &'static [(&'static str, i64)],
}
const SPECS: [Spec; 8] = [
    Spec {
        key: "shodashottari",
        name: "Shodashottari",
        label: "十六上行",
        total: 116,
        seed: 8,
        reverse: false,
        lords: &[
            ("Sun", 11),
            ("Mars", 12),
            ("Jupiter", 13),
            ("Saturn", 14),
            ("Ketu", 15),
            ("Moon", 16),
            ("Mercury", 17),
            ("Venus", 18),
        ],
    },
    Spec {
        key: "dvadashottari",
        name: "Dvadashottari",
        label: "十二上行",
        total: 112,
        seed: 27,
        reverse: true,
        lords: &[
            ("Sun", 7),
            ("Jupiter", 9),
            ("Ketu", 11),
            ("Mercury", 13),
            ("Rahu", 15),
            ("Mars", 17),
            ("Saturn", 19),
            ("Moon", 21),
        ],
    },
    Spec {
        key: "panchottari",
        name: "Panchottari",
        label: "百五",
        total: 105,
        seed: 17,
        reverse: false,
        lords: &[
            ("Sun", 12),
            ("Mercury", 13),
            ("Saturn", 14),
            ("Mars", 15),
            ("Venus", 16),
            ("Moon", 17),
            ("Jupiter", 18),
        ],
    },
    Spec {
        key: "shatabdika",
        name: "Shatabdika",
        label: "百年",
        total: 100,
        seed: 27,
        reverse: false,
        lords: &[
            ("Sun", 5),
            ("Moon", 5),
            ("Venus", 10),
            ("Mercury", 10),
            ("Jupiter", 20),
            ("Mars", 20),
            ("Saturn", 30),
        ],
    },
    Spec {
        key: "chaturashitiSama",
        name: "Chaturashiti-sama",
        label: "八十四均",
        total: 84,
        seed: 15,
        reverse: false,
        lords: &[
            ("Sun", 12),
            ("Moon", 12),
            ("Mars", 12),
            ("Mercury", 12),
            ("Jupiter", 12),
            ("Venus", 12),
            ("Saturn", 12),
        ],
    },
    Spec {
        key: "dwisaptatiSama",
        name: "Dwisaptati-sama",
        label: "七十二均",
        total: 72,
        seed: 19,
        reverse: false,
        lords: &[
            ("Sun", 9),
            ("Moon", 9),
            ("Mars", 9),
            ("Mercury", 9),
            ("Jupiter", 9),
            ("Venus", 9),
            ("Saturn", 9),
            ("Rahu", 9),
        ],
    },
    Spec {
        key: "shashtihayani",
        name: "Shashtihayani",
        label: "六十",
        total: 60,
        seed: 0,
        reverse: false,
        lords: &[
            ("Jupiter", 10),
            ("Sun", 10),
            ("Mars", 10),
            ("Moon", 6),
            ("Mercury", 6),
            ("Venus", 6),
            ("Saturn", 6),
            ("Rahu", 6),
        ],
    },
    Spec {
        key: "shattrimshaSama",
        name: "Shattrimsha-sama",
        label: "三十六均",
        total: 36,
        seed: 22,
        reverse: false,
        lords: &[
            ("Moon", 1),
            ("Sun", 2),
            ("Jupiter", 3),
            ("Mars", 4),
            ("Mercury", 5),
            ("Saturn", 6),
            ("Venus", 7),
            ("Rahu", 8),
        ],
    },
];
fn spec(key: &str) -> Result<&'static Spec, String> {
    SPECS
        .iter()
        .find(|s| s.key == key)
        .ok_or_else(|| format!("Unknown conditional dasha {key}"))
}
fn truth(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(v) => *v,
        Value::Number(v) => v.as_f64() != Some(0.0),
        Value::String(v) => !v.is_empty(),
        Value::Array(v) => !v.is_empty(),
        Value::Object(v) => !v.is_empty(),
    }
}
fn hashable(v: &Value) -> bool {
    !matches!(v, Value::Array(_) | Value::Object(_))
}
fn real(v: &Value) -> Result<f64, String> {
    v.as_f64()
        .or_else(|| v.as_bool().map(|b| if b { 1.0 } else { 0.0 }))
        .filter(|v| v.is_finite())
        .ok_or_else(|| "Expected source real number".into())
}
fn source_float(v: &Value) -> Result<f64, String> {
    if let Ok(value) = p::source_number(v) {
        return Ok(value);
    }
    if let Some(text) = v.as_str() {
        let text = crate::india_varga::normalize_python_numeric_string(text)
            .ok_or("Invalid source float")?
            .to_lowercase();
        return match text.as_str() {
            "nan" | "+nan" | "-nan" => Ok(f64::NAN),
            "inf" | "+inf" | "infinity" | "+infinity" => Ok(f64::INFINITY),
            "-inf" | "-infinity" => Ok(f64::NEG_INFINITY),
            _ => text.parse().map_err(|_| "Invalid source float".into()),
        };
    }
    Err("Invalid source float".into())
}
fn source_equal(a: &Value, b: &Value) -> bool {
    let integer = |v: &Value| {
        v.as_i64()
            .map(i128::from)
            .or_else(|| v.as_u64().map(i128::from))
            .or_else(|| v.as_bool().map(|v| if v { 1 } else { 0 }))
    };
    match (a, b) {
        (Value::Number(_) | Value::Bool(_), Value::Number(_) | Value::Bool(_)) => {
            match (integer(a), integer(b)) {
                (Some(a), Some(b)) => a == b,
                (Some(a), None) => b
                    .as_f64()
                    .is_some_and(|b| b.is_finite() && b.fract() == 0.0 && a == b as i128),
                (None, Some(b)) => a
                    .as_f64()
                    .is_some_and(|a| a.is_finite() && a.fract() == 0.0 && a as i128 == b),
                (None, None) => a.as_f64() == b.as_f64(),
            }
        }
        (Value::Array(a), Value::Array(b)) => {
            a.len() == b.len() && a.iter().zip(b).all(|(a, b)| source_equal(a, b))
        }
        (Value::Object(a), Value::Object(b)) => {
            a.len() == b.len()
                && a.iter()
                    .all(|(key, a)| b.get(key).is_some_and(|b| source_equal(a, b)))
        }
        _ => a == b,
    }
}
pub fn year_days(mode: &Value) -> Result<f64, String> {
    if !truth(mode) {
        return Ok(365.25);
    }
    if !hashable(mode) {
        return Err("Unhashable year mode".into());
    }
    Ok(YEAR_DAYS
        .iter()
        .find(|(key, _)| mode.as_str() == Some(key))
        .map(|(_, days)| *days)
        .unwrap_or(365.2425))
}
pub fn year_mode_of(days: &Value) -> Result<&'static str, String> {
    let value = source_float(days)?;
    Ok(YEAR_DAYS
        .iter()
        .find(|(_, days)| (value - days).abs() < 1e-6)
        .map(|(mode, _)| *mode)
        .unwrap_or("custom"))
}
pub fn lord_dict(key: &Value, years: &Value) -> R {
    if !hashable(key) {
        return Err("Unhashable lord key".into());
    }
    let (id, label) = match key.as_str() {
        Some("Sun") => (Some("Sun"), Some("太阳")),
        Some("Moon") => (Some("Moon"), Some("月亮")),
        Some("Mars") => (Some("Mars"), Some("火星")),
        Some("Mercury") => (Some("Mercury"), Some("水星")),
        Some("Jupiter") => (Some("Jupiter"), Some("木星")),
        Some("Venus") => (Some("Venus"), Some("金星")),
        Some("Saturn") => (Some("Saturn"), Some("土星")),
        Some("Rahu") => (Some("North Node"), Some("罗睺")),
        Some("Ketu") => (Some("South Node"), Some("计都")),
        _ => (None, None),
    };
    Ok(
        json!({"key":key,"id":id,"label":label.map(|s|json!(s)).unwrap_or_else(||key.clone()),"years":years}),
    )
}
pub fn lord_dicts(key: &str) -> R {
    Ok(json!(spec(key)?
        .lords
        .iter()
        .map(|(key, years)| lord_dict(&json!(key), &json!(years)).unwrap())
        .collect::<Vec<_>>()))
}
pub fn validate_totals() -> R {
    for s in &SPECS {
        if s.lords.iter().map(|(_, years)| years).sum::<i64>() != s.total {
            return Err("Source conditional total mismatch".into());
        }
    }
    Ok(Value::Null)
}
pub fn seed_index(key: &str, index: &Value) -> Result<usize, String> {
    let s = spec(key)?;
    if s.seed == 0 {
        return Err("Shashtihayani uses grouped seed".into());
    }
    counted_seed_index(&json!(s.seed), index, s.lords.len(), s.reverse)
}
pub fn counted_seed_index(
    start: &Value,
    index: &Value,
    number_of_lords: usize,
    reverse: bool,
) -> Result<usize, String> {
    let n = i64::try_from(number_of_lords).map_err(|_| "Source lord count too large")?;
    let index = p::source_integer_modulo(index, n)?;
    let start = p::source_integer_modulo(start, n)?;
    Ok(if reverse {
        (start - index).rem_euclid(n)
    } else {
        (index - start).rem_euclid(n)
    } as usize)
}
pub fn shashtihayani_seed_index(
    index: &Value,
    lords: &Value,
    moon_lon: &Value,
    moon_name: &Value,
) -> Result<usize, String> {
    let mut name = moon_name.as_str();
    if moon_name.is_null() {
        if !moon_lon.is_null() && p::is_abhijit(p::source_number(moon_lon)?) {
            name = Some("Abhijit");
        }
        if name.is_none() {
            name =
                Some(NAK_NAMES[(p::source_integer_modulo(index, 27)? - 1).rem_euclid(27) as usize]);
        }
    } else if !hashable(moon_name) {
        return Err("Unhashable nakshatra name".into());
    }
    let lord = match name {
        Some("Ashwini" | "Bharani" | "Krittika" | "Punarvasu") => "Jupiter",
        Some("Rohini" | "Mrigashira" | "Ardra" | "Uttara Ashadha") => "Sun",
        Some("Pushya" | "Ashlesha" | "Magha" | "Revati") => "Mars",
        Some("Purva Phalguni" | "Uttara Phalguni" | "Hasta") => "Moon",
        Some("Swati" | "Vishakha" | "Anuradha") => "Mercury",
        Some("Jyeshtha" | "Mula" | "Purva Ashadha") => "Venus",
        Some("Abhijit" | "Shravana" | "Dhanishta") => "Saturn",
        Some("Shatabhisha" | "Purva Bhadrapada" | "Uttara Bhadrapada") => "Rahu",
        _ => NAK_LORDS[(p::source_integer_modulo(index, 27)? - 1).rem_euclid(27) as usize % 9],
    };
    let lords = lords.as_array().ok_or("Invalid source lord pairs")?;
    let mut keys = Vec::new();
    for pair in lords {
        let pair = pair
            .as_array()
            .filter(|a| a.len() == 2)
            .ok_or("Invalid source lord pair")?;
        keys.push(&pair[0]);
    }
    Ok(keys
        .iter()
        .position(|key| key.as_str() == Some(lord))
        .unwrap_or(0))
}
pub fn condition_eligible(key: &str, context: &Value) -> Result<bool, String> {
    let ctx = context
        .as_object()
        .ok_or("Invalid condition context mapping")?;
    let get = |key: &str| ctx.get(key).unwrap_or(&Value::Null);
    Ok(match key {
        "shodashottari" => {
            !get("is_day").is_null()
                && !get("paksha").is_null()
                && ((truth(get("is_day")) && get("paksha") == "Krishna")
                    || (!truth(get("is_day")) && get("paksha") == "Shukla"))
        }
        "dvadashottari" => get("d9_lagna_sign") == "Taurus" || get("d9_lagna_sign") == "Libra",
        "panchottari" => get("lagna_sign") == "Cancer" && get("d12_lagna_sign") == "Cancer",
        "shatabdika" => {
            if get("lagna_is_vargottama").is_null()
                && !get("lagna_sign").is_null()
                && !get("d9_lagna_sign").is_null()
            {
                source_equal(get("lagna_sign"), get("d9_lagna_sign"))
            } else {
                truth(get("lagna_is_vargottama"))
            }
        }
        "chaturashitiSama" => truth(get("tenth_lord_in_tenth")),
        "dwisaptatiSama" => truth(get("lagna_lord_in_1_or_7")),
        "shashtihayani" => truth(get("sun_in_lagna")),
        "shattrimshaSama" => {
            !get("is_day").is_null()
                && !get("lagna_hora").is_null()
                && ((truth(get("is_day")) && get("lagna_hora") == "Sun")
                    || (!truth(get("is_day")) && get("lagna_hora") == "Moon"))
        }
        _ => return Err("Unknown source conditional predicate".into()),
    })
}
pub fn sub_periods(
    lords: &Value,
    total: &Value,
    parent: &Value,
    parent_years: &Value,
    max_depth: &Value,
    start_offset: &Value,
) -> R {
    let lords = lords.as_array().ok_or("Invalid lord list")?;
    let idx = lords
        .iter()
        .position(|l| l.get("key") == parent.get("key"))
        .ok_or("Parent lord missing")?;
    let total = p::source_number(total)?;
    if total == 0.0 {
        return Err("Zero source dasha total".into());
    }
    let years = real(parent_years)?;
    let depth = real(max_depth)?;
    let offset = if let Some(v) = start_offset.as_i64() {
        v
    } else if let Some(v) = start_offset.as_bool() {
        i64::from(v)
    } else {
        return Err("Non-integer source child offset".into());
    };
    let mut out = Vec::new();
    for j in 0..lords.len() {
        let sub = &lords[(idx as i64 + offset + j as i64).rem_euclid(lords.len() as i64) as usize];
        let sub_years = years * real(&sub["years"])? / total;
        let mut item = json!({"lord":sub,"years":sub_years});
        if depth > 2.0 {
            item["pratyantardashas"] = sub_periods(
                &json!(lords),
                &json!(total),
                sub,
                &json!(sub_years),
                &json!(depth - 1.0),
                &json!(offset),
            )?;
        }
        out.push(item);
    }
    Ok(json!(out))
}
pub fn build_nakshatra_dasha(
    key: &str,
    moon_lon: &Value,
    index: &Value,
    remaining: &Value,
    options: &Value,
) -> R {
    let s = spec(key)?;
    let lords = lord_dicts(key)?;
    let start = if key == "shashtihayani" {
        shashtihayani_seed_index(index, &json!(s.lords), moon_lon, &options["moon_nak_name"])?
    } else {
        seed_index(key, index)?
    };
    let remaining_number = p::source_number(remaining)?;
    let start_lord = &lords[start];
    let first_balance = start_lord["years"].as_f64().unwrap() * remaining_number;
    let first_elapsed = start_lord["years"].as_f64().unwrap() - first_balance;
    let ad_start = options
        .get("ad_start")
        .filter(|v| truth(v))
        .cloned()
        .unwrap_or(json!("self"));
    let offset = i64::from(ad_start == "next");
    let depth = options.get("max_depth").cloned().unwrap_or(json!(2));
    let depth_number = real(&depth)?;
    let mut maha = Vec::new();
    for i in 0..s.lords.len() {
        let lord = &lords[(start + i) % s.lords.len()];
        let years = if i == 0 {
            json!(first_balance)
        } else {
            lord["years"].clone()
        };
        let subs = if depth_number >= 2.0 {
            sub_periods(
                &lords,
                &json!(s.total),
                lord,
                &years,
                &depth,
                &json!(offset),
            )?
        } else {
            json!([])
        };
        maha.push(json!({"lord":lord,"years":years,"fullYears":lord["years"],"balance":i==0,"antardashas":subs}));
    }
    let ctx = &options["ctx"];
    let applicable = if ctx.is_null() {
        false
    } else {
        condition_eligible(key, ctx)?
    };
    let year = &options["year_length_days"];
    let (mode, days) = if truth(year) {
        (year_mode_of(year)?, p::source_number(year)?)
    } else {
        ("julian", 365.25)
    };
    let mut result = json!({"available":applicable,"system":s.name,"label":s.label,"totalYears":s.total,"yearMode":mode,"yearLengthDays":days,"adStart":ad_start,"lords":lords,"firstLord":start_lord,"firstBalanceYears":first_balance,"firstElapsedYears":first_elapsed,"moonNakshatraIndex":index,"moonNakRemainingRatio":remaining_number,"mahadashas":maha});
    if !applicable {
        result["reason"] = json!("condition_not_met");
    }
    Ok(result)
}
pub fn build_all_conditional_dashas(
    moon_lon: &Value,
    index: &Value,
    remaining: &Value,
    options: &Value,
) -> R {
    let mut out = Map::new();
    for s in &SPECS {
        out.insert(
            s.key.into(),
            build_nakshatra_dasha(s.key, moon_lon, index, remaining, options)?,
        );
    }
    Ok(json!(out))
}
pub fn chara_direction(lagna: &Value) -> Result<i64, String> {
    if !hashable(lagna) {
        return Err("Unhashable Chara Lagna".into());
    }
    Ok(if lagna.as_str().is_some_and(p::is_odd) {
        1
    } else {
        -1
    })
}
pub fn chara_lord(sign: &Value, signs: &Value, lons: &Value) -> Result<&'static str, String> {
    let s = sign.as_str().ok_or("Invalid Chara sign")?;
    if matches!(s, "Scorpio" | "Aquarius") && !signs.is_object() {
        return Err("Invalid Chara planet signs mapping".into());
    }
    r::chara_lord(s, signs, lons, "classic", "standard")
}
fn count_direction(value: &Value) -> Option<i64> {
    if value.is_null() {
        None
    } else {
        Some(if source_equal(value, &json!(1)) {
            1
        } else {
            -1
        })
    }
}
pub fn chara_period_years(
    sign: &Value,
    signs: &Value,
    lons: &Value,
    options: &Value,
) -> Result<i64, String> {
    if !signs.is_object() {
        return Err("Invalid Chara planet signs mapping".into());
    }
    let s = sign.as_str().ok_or("Invalid Chara sign")?;
    let dignity = options.get("dignity_rule").unwrap_or(&Value::Null);
    let bphs = options.get("bphs").map(truth).unwrap_or(false);
    let strength = options["strength_order"].as_str().unwrap_or("standard");
    r::chara_period_years(
        s,
        signs,
        lons,
        "classic",
        count_direction(&options["count_direction"]),
        dignity.as_str().unwrap_or("plus_minus_one"),
        bphs,
        strength,
    )
}
pub fn chara_antardashas(
    sign: &Value,
    direction: &Value,
    signs: &Value,
    lons: &Value,
    options: &Value,
) -> R {
    if !hashable(sign) || !signs.is_object() {
        return Err("Invalid Chara sign or mapping".into());
    }
    let direction = direction
        .as_i64()
        .or_else(|| direction.as_bool().map(i64::from))
        .ok_or("Non-integer Chara direction")?;
    let bphs = options.get("bphs").map(truth).unwrap_or(false);
    let strength = options["strength_order"].as_str().unwrap_or("standard");
    r::chara_antardashas(
        sign.as_str().unwrap_or("__source_unknown_hashable_sign__"),
        direction,
        signs,
        lons,
        "classic",
        options["antar_first"].as_str().unwrap_or("dasa_sign_first"),
        count_direction(&options["count_direction"]),
        options["dignity_rule"].as_str().unwrap_or("plus_minus_one"),
        bphs,
        strength,
    )
}
pub fn chara_dasha(lagna: &Value, signs: &Value, lons: &Value, options: &Value) -> R {
    if !hashable(lagna) || !signs.is_object() {
        return Err("Invalid Chara Lagna or mapping".into());
    }
    let variant = options
        .get("variant")
        .filter(|v| !v.is_null())
        .cloned()
        .unwrap_or(json!("classic"));
    let direction = options
        .get("direction_rule")
        .cloned()
        .unwrap_or(json!("lagna_parity_sign"));
    let dignity = options
        .get("dignity_rule")
        .cloned()
        .unwrap_or(json!("plus_minus_one"));
    let first = options
        .get("antar_first")
        .cloned()
        .unwrap_or(json!("dasa_sign_first"));
    let strength = options["strength_order"].as_str().unwrap_or("standard");
    let antars = options.get("with_antardashas").map(truth).unwrap_or(true);
    let mut chara = r::chara_dasha(
        lagna.as_str().unwrap_or("__source_unknown_hashable_sign__"),
        signs,
        lons,
        variant.as_str().unwrap_or("__source_other_variant__"),
        antars,
        direction.as_str().unwrap_or("__source_other_direction__"),
        dignity.as_str().unwrap_or("__source_other_dignity__"),
        first.as_str().unwrap_or("__source_other_first__"),
        strength,
    )?;
    chara["seed"] = lagna.clone();
    if lagna
        .as_str()
        .map(|v| !p::SIGNS.contains(&v))
        .unwrap_or(true)
    {
        chara["seedLabel"] = lagna.clone();
    }
    chara["variant"] = variant;
    chara["directionRule"] = direction;
    chara["dignityRule"] = dignity;
    Ok(chara)
}
pub fn build_extended_dashas(inputs: &Value) -> R {
    if !inputs.is_object() {
        return Err("Invalid source extended input mapping".into());
    }
    let lagna = &inputs["lagna_sign"];
    if lagna.is_null() {
        return Ok(json!({"available":false,"reason":"missing_lagna"}));
    }
    let conditional = if !inputs["moon_nak_index"].is_null()
        && !inputs["moon_nak_remaining_ratio"].is_null()
    {
        let options = json!({"ctx":inputs["conditionContext"],"moon_nak_name":inputs["moon_nak_name"],"year_length_days":inputs["year_length_days"]});
        build_all_conditional_dashas(
            &inputs["moon_lon"],
            &inputs["moon_nak_index"],
            &inputs["moon_nak_remaining_ratio"],
            &options,
        )?
    } else {
        json!({"available":false,"reason":"missing_moon_nakshatra"})
    };
    let empty = json!({});
    let signs = if truth(&inputs["planet_signs"]) {
        &inputs["planet_signs"]
    } else {
        &empty
    };
    if !signs.is_object() {
        return Err("Invalid planet signs mapping".into());
    }
    let dv = if truth(&inputs["dashaVariants"]) {
        &inputs["dashaVariants"]
    } else {
        &empty
    };
    if !dv.is_object() {
        return Err("Invalid dasha variants mapping".into());
    }
    let direction = dv
        .get("charaDirection")
        .cloned()
        .unwrap_or(json!("lagna_parity_sign"));
    let dignity = dv
        .get("charaDignity")
        .cloned()
        .unwrap_or(json!("plus_minus_one"));
    let first = dv
        .get("rasiAntarFirst")
        .cloned()
        .unwrap_or(json!("dasa_sign_first"));
    let mut strength = dv
        .get("jaiminiStrengthOrder")
        .and_then(Value::as_str)
        .unwrap_or("standard");
    let karaka_7 = inputs["karakaScheme"] == "7" || inputs["karakaScheme"] == 7;
    if strength == "ak_first" && karaka_7 {
        strength = "ak_first_7";
    }
    let options = json!({"variant":inputs["charaVariant"],"direction_rule":direction,"dignity_rule":dignity,"antar_first":first,"strength_order":strength});
    let chara = chara_dasha(lagna, signs, &inputs["planet_lons"], &options)?;
    Ok(json!({"available":true,"conditional":conditional,"chara":chara}))
}
fn chart(data: &Value) -> &Value {
    data.get("chart").unwrap_or(data)
}
fn object<'a>(data: &'a Value, id: &str) -> Option<&'a Value> {
    chart(data)["objects"]
        .as_array()?
        .iter()
        .find(|o| o["id"] == id)
}
fn sign_index(value: &Value) -> Result<usize, String> {
    p::SIGNS
        .iter()
        .position(|s| value.as_str() == Some(s))
        .ok_or_else(|| "Sign absent from source list".into())
}
use crate::india_primitives::SIGN_LORDS;
pub(crate) fn source_day_birth(d1: &Value) -> Result<bool, String> {
    let visible = || -> Result<bool, String> {
        let jd = source_float(&chart(d1)["date"]["jd"])?;
        let lat = source_float(&chart(d1)["geo"]["lat"])?;
        let lon = source_float(&chart(d1)["geo"]["lon"])?;
        let session = xuanyu_ephe::EphemerisSession::new(None)?;
        let geo = [lon, lat, 0.0];
        let sunrise = crate::india_kernel::last_sun_event_with_session(&session, jd, lat, lon, true)?;
        let sunset = session.rise_set_transit(sunrise, 0, 2, geo)?;
        let next_sunrise = session.rise_set_transit(sunset, 0, 1, geo)?;
        let previous_sunset = crate::india_kernel::last_sun_event_with_session(&session, sunrise, lat, lon, false)?;
        if !(previous_sunset < sunrise && sunrise < sunset && sunset < next_sunrise) {
            return Err("Bad Vedic day window".into());
        }
        Ok(sunrise <= jd && jd < sunset)
    };
    Ok(visible().unwrap_or_else(|_| chart(d1).get("isDiurnal").map(truth).unwrap_or(true)))
}
pub fn dasha_condition_context(_display: &Value, d1: &Value) -> Value {
    let mut ctx = Map::new();
    let populate = |ctx: &mut Map<String, Value>| -> Result<(), String> {
        let asc = object(d1, "Asc").ok_or("Missing source Asc")?;
        ctx.insert("lagna_sign".into(), asc["sign"].clone());
        ctx.insert(
            "is_day".into(),
            source_day_birth(d1)
                .map(|v| json!(v))
                .unwrap_or(Value::Null),
        );
        let sun = object(d1, "Sun");
        let moon = object(d1, "Moon");
        if let (Some(sun), Some(moon)) = (sun, moon) {
            let diff = (source_float(&moon["lon"])? - source_float(&sun["lon"])?).rem_euclid(360.0);
            ctx.insert(
                "paksha".into(),
                json!(if diff < 180.0 { "Shukla" } else { "Krishna" }),
            );
        }
        let day = || -> Result<i64, String> {
            let jd = source_float(&chart(d1)["date"]["jd"])?;
            let zone = source_float(&chart(d1)["date"]["utcoffset"]["value"])?;
            Ok(
                match (
                    source_float(&chart(d1)["geo"]["lat"]),
                    source_float(&chart(d1)["geo"]["lon"]),
                ) {
                    (Ok(lat), Ok(lon)) => p::vedic_weekday(jd, lat, lon, zone).0,
                    _ => p::local_weekday(jd, zone),
                },
            )
        };
        if let Ok(weekday) = day() {
            ctx.insert("weekday".into(), json!(weekday));
        }
        let lon = p::source_number(&asc["lon"])?;
        let d9 = p::sign_at(p::segment_index(lon.rem_euclid(360.0), 30.0 / 9.0, 108) % 12);
        ctx.insert("d9_lagna_sign".into(), json!(d9));
        ctx.insert(
            "lagna_is_vargottama".into(),
            json!(source_equal(&asc["sign"], &json!(d9))),
        );
        ctx.insert("d12_lagna_sign".into(), json!(p::varga_sign(lon, 12)));
        let d2 = p::varga_sign(lon, 2);
        ctx.insert(
            "lagna_hora".into(),
            json!(if d2 == "Leo" {
                Some("Sun")
            } else if d2 == "Cancer" {
                Some("Moon")
            } else {
                None
            }),
        );
        if let Some(sun) = sun {
            ctx.insert(
                "sun_in_lagna".into(),
                json!(source_equal(&sun["sign"], &asc["sign"])),
            );
        }
        let lidx = sign_index(&asc["sign"])?;
        let tenth = SIGN_LORDS[(lidx + 9) % 12];
        let lord = SIGN_LORDS[lidx];
        let house = |pid: &str| -> Result<Option<usize>, String> {
            object(d1, pid)
                .map(|obj| sign_index(&obj["sign"]).map(|i| (i + 12 - lidx) % 12 + 1))
                .transpose()
        };
        ctx.insert(
            "tenth_lord_in_tenth".into(),
            json!(house(tenth)? == Some(10)),
        );
        ctx.insert(
            "lagna_lord_in_1_or_7".into(),
            json!(matches!(house(lord)?, Some(1 | 7))),
        );
        Ok(())
    };
    // Original outer and inner exception scopes preserve already-built fields.
    let _ = populate(&mut ctx);
    json!(ctx)
}
pub fn compute_india_extended_dashas(
    display: &Value,
    params: &Value,
    d1: Option<&Value>,
    resolved_seed_lon: Option<f64>,
) -> R {
    let run = || -> R {
        let d1 = d1.unwrap_or(display);
        let asc = object(d1, "Asc").ok_or("Missing D1 Asc")?;
        let moon = object(d1, "Moon").ok_or("Missing D1 Moon")?;
        let mut signs = Map::new();
        let mut lons = Map::new();
        for pid in p::JYOTISH_PLANETS {
            if let Some(obj) = object(d1, pid) {
                signs.insert(pid.into(), obj["sign"].clone());
                lons.insert(pid.into(), obj["lon"].clone());
            }
        }
        let lon = match resolved_seed_lon {
            Some(v) => v,
            None => p::source_number(&moon["lon"])?,
        };
        let nak = d::nakshatra_from_lon(lon)?;
        let karaka_scheme = if params["karakaScheme"] == "7" || params["karakaScheme"] == 7 {
            "7"
        } else {
            "8"
        };
        let inputs = json!({"lagna_sign":asc["sign"],"planet_signs":signs,"planet_lons":lons,"moon_lon":lon,"moon_nak_index":nak["index"],"moon_nak_name":nak["name"],"moon_nak_remaining_ratio":nak["remainingRatio"],"conditionContext":dasha_condition_context(display,d1),"year_length_days":d::normalized_dasha_year_length(params),"dashaVariants":d::normalize_dasha_variants(&params["dashaVariants"]),"karakaScheme":karaka_scheme});
        build_extended_dashas(&inputs)
    };
    Ok(run().unwrap_or_else(|_| json!({"available":false})))
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::OnceLock;
    fn oracle() -> &'static Value {
        static ORACLE: OnceLock<Value> = OnceLock::new();
        ORACLE.get_or_init(|| {
            serde_json::from_str(include_str!(
                "../test-data/india-extended-dasha-oracle.json"
            ))
            .unwrap()
        })
    }
    fn assert_source(actual: &Value, expected: &Value, path: &str) {
        match (actual, expected) {
            (Value::Object(a), Value::Object(e)) => {
                assert_eq!(a.len(), e.len(), "object shape {path}");
                for (key, value) in e {
                    assert!(a.contains_key(key), "missing {path}.{key}");
                    assert_source(&a[key], value, &format!("{path}.{key}"));
                }
            }
            (Value::Array(a), Value::Array(e)) => {
                assert_eq!(a.len(), e.len(), "array shape {path}");
                for (i, (a, e)) in a.iter().zip(e).enumerate() {
                    assert_source(a, e, &format!("{path}[{i}]"));
                }
            }
            (Value::Number(a), Value::Number(e)) => {
                let (a, e) = (a.as_f64().unwrap(), e.as_f64().unwrap());
                assert!(
                    (a - e).abs() <= 1e-9_f64.max(e.abs() * 1e-12),
                    "numeric {path}: {a} != {e}"
                );
            }
            _ => assert_eq!(actual, expected, "value {path}"),
        }
    }
    fn initialize() {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let path = if root.join("resources/ephe").exists() {
            root.join("resources/ephe")
        } else {
            root.join("../../web/src-tauri/resources/ephe")
        };
        if let Err(error) = xuanyu_ephe::set_data_path(path) {
            assert!(error.contains("already configured"), "{error}");
        }
    }
    fn pure_call(case: &Value) -> R {
        let a = &case["args"];
        let kw = &case["kwargs"];
        let key = |i: usize| {
            a[i].as_str()
                .ok_or_else(|| "Invalid source key".to_string())
        };
        match case["name"].as_str().unwrap() {
            "build_extended_dashas" => build_extended_dashas(&case["args"][0]),
            "year_days" => Ok(json!(year_days(&a[0])?)),
            "year_mode_of" => Ok(json!(year_mode_of(&a[0])?)),
            "_lord_dict" => lord_dict(&a[0], &a[1]),
            "lord_dicts" => lord_dicts(key(0)?),
            "seed_index" => Ok(json!(seed_index(key(0)?, &a[1])?)),
            "_count_seed_fn" | "_count_seed_fn_reverse" => {
                let n = match &a[2] {
                    Value::Array(v) => v.len(),
                    Value::Object(v) => v.len(),
                    Value::String(v) => v.chars().count(),
                    _ => return Err("Invalid source sequence length".into()),
                };
                Ok(json!(counted_seed_index(
                    &a[0],
                    &a[1],
                    n,
                    case["name"] == "_count_seed_fn_reverse"
                )?))
            }
            "shashtihayani_seed_index" => Ok(json!(shashtihayani_seed_index(
                &a[0],
                &a[1],
                &kw["moon_lon"],
                &kw["moon_nak_name"]
            )?)),
            "build_nakshatra_dasha" => build_nakshatra_dasha(key(0)?, &a[1], &a[2], &a[3], kw),
            "build_all_conditional_dashas" => build_all_conditional_dashas(&a[0], &a[1], &a[2], kw),
            "_sub_periods" => sub_periods(&a[0], &a[1], &a[2], &a[3], &a[4], &a[5]),
            "_validate_totals" => validate_totals(),
            "_cond_day_krishna_or_night_shukla" => {
                Ok(json!(condition_eligible("shodashottari", &a[0])?))
            }
            "_cond_lagna_venus_navamsa" => Ok(json!(condition_eligible("dvadashottari", &a[0])?)),
            "_cond_lagna_cancer_d12_cancer" => Ok(json!(condition_eligible("panchottari", &a[0])?)),
            "_cond_lagna_vargottama" => Ok(json!(condition_eligible("shatabdika", &a[0])?)),
            "_cond_tenth_lord_in_tenth" => {
                Ok(json!(condition_eligible("chaturashitiSama", &a[0])?))
            }
            "_cond_lagna_lord_in_1_or_7" => Ok(json!(condition_eligible("dwisaptatiSama", &a[0])?)),
            "_cond_sun_in_lagna" => Ok(json!(condition_eligible("shashtihayani", &a[0])?)),
            "_cond_day_sunhora_or_night_moonhora" => {
                Ok(json!(condition_eligible("shattrimshaSama", &a[0])?))
            }
            "_chara_direction" => Ok(json!(chara_direction(&a[0])?)),
            "_chara_lord" => Ok(json!(chara_lord(&a[0], &a[1], &a[2])?)),
            "chara_period_years" => Ok(json!(chara_period_years(&a[0], &a[1], &a[2], kw)?)),
            "_chara_antardashas" => chara_antardashas(&a[0], &a[1], &a[2], &a[3], kw),
            "chara_dasha" => chara_dasha(&a[0], &a[1], &a[2], kw),
            name => Err(format!("Unimplemented native source helper {name}")),
        }
    }
    #[test]
    fn india_extended_dasha_all_pure_source_functions() {
        for (i, case) in oracle()["pureCases"].as_array().unwrap().iter().enumerate() {
            let path = format!("pure-{i}-{}", case["name"]);
            let result = pure_call(case);
            if case.get("expectedError").is_some() {
                assert!(result.is_err(), "{path} expected source error");
            } else {
                assert_source(
                    &result.unwrap_or_else(|e| panic!("{path}: {e}")),
                    &case["expected"],
                    &path,
                );
            }
        }
    }
    #[test]
    fn india_extended_dasha_direct_chara_source_helpers() {
        for (i, case) in oracle()["pureCases"]
            .as_array()
            .unwrap()
            .iter()
            .enumerate()
            .filter(|(_, case)| {
                matches!(
                    case["name"].as_str(),
                    Some(
                        "_chara_direction"
                            | "_chara_lord"
                            | "chara_period_years"
                            | "_chara_antardashas"
                            | "chara_dasha"
                    )
                )
            })
        {
            let path = format!("chara-{i}-{}", case["name"]);
            let result = pure_call(case);
            if case.get("expectedError").is_some() {
                assert!(result.is_err(), "{path}");
            } else {
                assert_source(
                    &result.unwrap_or_else(|e| panic!("{path}: {e}")),
                    &case["expected"],
                    &path,
                );
            }
        }
    }
    #[test]
    fn india_extended_dasha_python_boolean_numeric_condition_equality() {
        for (i, case) in oracle()["pureCases"]
            .as_array()
            .unwrap()
            .iter()
            .enumerate()
            .filter(|(_, case)| {
                case["name"] == "_cond_lagna_vargottama"
                    && case["args"][0]["lagna_sign"].is_boolean()
            })
        {
            assert_source(
                &pure_call(case).unwrap(),
                &case["expected"],
                &format!("equality-{i}"),
            );
        }
    }
    #[test]
    fn india_extended_dasha_source_weekday_numeric_shape() {
        initialize();
        for case in oracle()["cases"].as_array().unwrap() {
            let Some(expected) = case
                .get("conditionContext")
                .and_then(|ctx| ctx.get("weekday"))
            else {
                continue;
            };
            let actual = dasha_condition_context(&case["display"], &case["d1"]);
            assert_eq!(
                actual["weekday"].to_string(),
                expected.to_string(),
                "{} weekday shape",
                case["id"]
            );
        }
    }
    #[test]
    fn india_extended_dasha_actual_source_full_wrappers() {
        initialize();
        for case in oracle()["cases"].as_array().unwrap() {
            if case.get("expectedError").is_some() {
                continue;
            }
            let actual = compute_india_extended_dashas(
                &case["display"],
                &case["params"],
                Some(&case["d1"]),
                case["resolvedSeedLon"].as_f64(),
            )
            .unwrap();
            assert_source(&actual, &case["expected"], case["id"].as_str().unwrap());
        }
    }
    #[test]
    fn india_extended_dasha_source_partial_condition_contexts() {
        initialize();
        for case in oracle()["cases"].as_array().unwrap() {
            if let Some(expected) = case.get("conditionContext") {
                assert_source(
                    &dasha_condition_context(&case["display"], &case["d1"]),
                    expected,
                    case["id"].as_str().unwrap(),
                );
            }
        }
    }
    #[test]
    fn india_extended_dasha_actual_native_kernel_and_seed_composition() {
        initialize();
        for case in oracle()["cases"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|c| c["nativeKernel"] == true)
        {
            let d1 = crate::india_kernel::compute_india_kernel(&case["params"]).unwrap();
            let mut display = d1.clone();
            let chartnum = case["chartnum"].as_i64().unwrap();
            if chartnum != 1 {
                crate::india_kernel::apply_india_varga(
                    &mut display,
                    chartnum,
                    case["variant"].as_str(),
                )
                .unwrap();
            }
            let virtuals = crate::india_virtual_points::compute_india_virtual_points(
                &display,
                &case["params"],
                Some(&d1),
            )
            .unwrap();
            let seed =
                crate::india_virtual_points::resolve_dasha_seed(&d1, &case["params"], &virtuals)
                    .unwrap();
            assert_source(
                &serde_json::json!(seed.longitude),
                &case["resolvedSeedLon"],
                &format!("{} seed", case["id"]),
            );
            let actual =
                compute_india_extended_dashas(&display, &case["params"], Some(&d1), seed.longitude)
                    .unwrap();
            assert_source(&actual, &case["expected"], case["id"].as_str().unwrap());
        }
    }
}
