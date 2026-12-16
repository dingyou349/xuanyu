//! Source Python PredictSrv adapters.
//!
//! These methods keep the Python handler's array and default-argument
//! semantics separate from the pre-existing Java-shaped native entrypoints.
use crate::astro_predictive::{
    arc_aspects_to_natal, aspects_to_natal, solar_return_jd, swiss_body, NatalChart,
    TROPICAL_YEAR,
};
use xuanyu_ephe::{chart_parameters, civil_calendar};
use serde_json::{json, Map, Value};

fn python_truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(value) => *value,
        Value::Number(value) => value.as_f64().is_some_and(|n| n != 0.0),
        Value::String(value) => !value.is_empty(),
        Value::Array(value) => !value.is_empty(),
        Value::Object(value) => !value.is_empty(),
    }
}

fn python_number(value: &Value) -> Option<f64> {
    match value {
        Value::Number(value) => value.as_f64(),
        Value::Bool(value) => Some(if *value { 1.0 } else { 0.0 }),
        Value::String(value) => value.trim().parse().ok(),
        _ => None,
    }
}

fn chart_input(params: &Value) -> Result<Map<String, Value>, String> {
    let normalized = crate::chart_reference_api::source_input(params, false)?;
    let mut input = normalized.as_object().cloned().ok_or("request must be an object")?;
    // Source validate_geo performs optional GPS checks first. An unparseable
    // GPS value exits that optional check but does not reject the request.
    for (key, limit) in [("gpsLat", 90.0), ("gpsLon", 180.0)] {
        if let Some(value) = input.get(key).filter(|value| !value.is_null()) {
            match python_number(value) {
                Some(number) if number.is_finite() && number.abs() > limit => {
                    return Err(format!("invalid_coordinates: {key}"));
                }
                Some(_) => {}
                None => break,
            }
        }
    }
    for (key, limit) in [("lat", 90.0), ("lon", 180.0)] {
        let value = input.get(key).ok_or_else(|| format!("missing {key}"))?;
        chart_parameters::coordinate(Some(value), f64::NAN, limit)?;
    }
    for key in ["date", "time", "zone"] {
        let value = input.get(key).ok_or_else(|| format!("missing {key}"))?;
        if value.is_null() || value.as_str().is_some_and(str::is_empty) {
            return Err(format!("invalid {key}"));
        }
    }
    // PredictSrv works on flat data and unconditionally disables tradition.
    // Avoid the Java BFF alias/rounding and options overlay in the shared chart.
    input.remove("latitude");
    input.remove("longitude");
    input.remove("options");
    input.insert("tradition".into(), json!(false));
    input.entry("strongRecption").or_insert(json!(true));
    for key in ["lat", "lon"] {
        if let Some(Value::Number(number)) = input.get(key) {
            input.insert(key.into(), Value::String(number.to_string()));
        }
    }
    Ok(input)
}

fn orb(params: &Value, fallback: f64) -> Result<f64, String> {
    match params.get("asporb") {
        None => Ok(fallback),
        Some(Value::Bool(value)) => Ok(if *value { 1.0 } else { 0.0 }),
        Some(Value::Number(value)) => value.as_f64().filter(|n| n.is_finite())
            .ok_or_else(|| "invalid asporb".to_owned()),
        _ => Err("invalid asporb".into()),
    }
}

fn target_jd(date: &str, time: &str, zone: &Value) -> Result<f64, String> {
    Ok(chart_parameters::chart_time(&json!({"date":date, "time":time, "zone":zone}))?.jd)
}

fn birth_anniversaries(input: &Map<String, Value>) -> Result<Vec<(String, f64)>, String> {
    let date = input.get("date").and_then(Value::as_str).ok_or("invalid birth date")?;
    let time = input.get("time").and_then(Value::as_str).ok_or("invalid birth time")?;
    let zone = input.get("zone").ok_or("invalid birth zone")?;
    let ad = input.get("ad").and_then(|value| value.as_i64()
        .or_else(|| value.as_str().and_then(|text| text.parse().ok()))).unwrap_or(1);
    let (astro_year, month, day) = civil_calendar::parse_date(date, if ad == 1 { 1 } else { -1 })?;
    let birth_jdn = civil_calendar::julday(astro_year, month, day, 12.0).floor();
    let mut dates = Vec::with_capacity(99);
    for years in 1..=99 {
        let anniversary = civil_calendar::solar_anniversary_jdn(birth_jdn, years, false);
        let (year, month, day, _) = civil_calendar::revjul(anniversary);
        let year = civil_calendar::display_year(year);
        let date = civil_calendar::format_display_date(year, month, day, '-');
        dates.push((date.clone(), target_jd(&date, time, zone)?));
    }
    Ok(dates)
}

fn dated_target(method: &str, params: &Value, input: &Map<String, Value>) -> Result<Option<(String, f64)>, String> {
    let datetime = match params.get("datetime") {
        None | Some(Value::Null) => return Ok(None),
        Some(Value::String(value)) if value.is_empty() => return Ok(None),
        Some(Value::String(value)) => value,
        _ => return Err("invalid datetime".into()),
    };
    // Python `str.split(' ')` keeps the requested date/time string in the
    // response. A date without a time is interpreted as midnight.
    let mut parts = datetime.split(' ');
    let date = parts.next().unwrap_or("");
    let time = parts.next().unwrap_or("00:00");
    // getProfectionByDate receives a supplied dirZone verbatim (even 0,
    // false, or empty); the arc handlers instead use `data.get(...) or None`.
    let selected_zone = if method == "profection" {
        params.get("dirZone")
    } else {
        params.get("dirZone").filter(|value| python_truthy(value))
    }.or_else(|| input.get("zone")).ok_or("missing zone")?;
    // In Python bool is an integer, so Flatlib treats false/true as 0/1 hour.
    let zone = match selected_zone {
        Value::Bool(value) => json!(i32::from(*value)),
        value => value.clone(),
    };
    Ok(Some((datetime.clone(), target_jd(date, time, &zone)?)))
}

/// Execute the original Python request semantics. `method` is one of
/// `profection`, `solararc` or `planetaryarc`; successful source results are
/// objects for a target date and 99-element arrays for annual requests.
pub fn calculate(method: &str, params: &Value) -> Result<Value, String> {
    if !matches!(method, "profection" | "solararc" | "planetaryarc") {
        return Err("unknown Python predictive method".into());
    }
    let input = chart_input(params)?;
    // Source solararc() without the datetime key calls getSolarArc() without
    // its required asporb argument; the handler returns param error.
    if method == "solararc" && params.get("datetime").is_none() {
        return Err("param error".into());
    }
    let dated = dated_target(method, params, &input)?;
    let targets = match dated {
        Some(target) => vec![target],
        None => birth_anniversaries(&input)?,
    };
    let annual = params.get("datetime").is_none_or(|value| value.is_null() || value.as_str() == Some(""));
    // The source profection branch omitting datetime calls getProfection()
    // without forwarding either parameter; null/empty do forward them.
    let ignore_options = method == "profection" && params.get("datetime").is_none();
    let node_retrograde = !ignore_options && params.get("nodeRetrograde").is_some_and(python_truthy);
    let asporb = if ignore_options { -1.0 } else { orb(params, if method == "profection" { -1.0 } else { 1.0 })? };
    let arc_source = if method == "planetaryarc" {
        match params.get("arcSource") {
            None => "Moon",
            Some(Value::String(value)) => value,
            _ => return Err("invalid arcSource".into()),
        }
    } else { "Sun" };

    // Full natal chart and the original rich objects are constructed once;
    // the 99-year branch rotates independent copies like the reference.
    let natal = NatalChart::load(&input).map_err(|error| format!("{error:?}"))?;
    let natal_chart = (!annual && method != "profection").then(|| {
        let mut result = natal.arc_natal_chart();
        // PerChart leaves the label empty when no ayanamsa was requested,
        // even though Swiss uses its own default for the actual calculation.
        let requested_ayanamsa = input.get("siderealAyanamsa").filter(|v| python_truthy(v))
            .or_else(|| input.get("ayanamsa").filter(|v| python_truthy(v)));
        if requested_ayanamsa.is_none() {
            result["chart"]["siderealAyanamsa"] = json!("");
        }
        result
    });
    let sidereal = chart_parameters::is_sidereal(&Value::Object(input.clone()));
    let flags = xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED |
        if sidereal { xuanyu_ephe::SIDEREAL } else { 0 };
    // Both the source's newly-created arc day chart and the profection return
    // search use the default sidereal mode after the natal chart is complete.
    let session = xuanyu_ephe::EphemerisSession::new(None)?;
    let sun_lon = if method == "profection" { Some(natal.object_lon("Sun").ok_or("missing natal Sun")?) } else { None };
    let (arc_number, natal_arc_lon) = if method != "profection" {
        (Some(swiss_body(arc_source).map_err(|error| format!("{error:?}"))?),
         Some(natal.object_lon(arc_source).ok_or("missing arc-source body")?))
    } else { (None, None) };
    let mut result = Vec::with_capacity(targets.len());
    for (date, jd) in targets {
        let rotation = if let Some(sun_lon) = sun_lon {
            let previous = solar_return_jd(&session, jd, sun_lon, false, flags)?;
            let next = solar_return_jd(&session, jd, sun_lon, true, flags)?;
            let span = next - previous;
            let within = if span > 1e-9 { 30.0 * (jd - previous) / span } else { 0.0 };
            let age = ((previous - natal.jd) / TROPICAL_YEAR).round_ties_even();
            30.0 * age + within
        } else {
            let jd_progressed = natal.jd + (jd - natal.jd) / TROPICAL_YEAR;
            session.planet(jd_progressed, arc_number.unwrap(), flags)?[0] - natal_arc_lon.unwrap()
        };
        let objects = natal.rotated_objects(rotation, node_retrograde);
        let progressed = natal.rotated_aspect_objects(rotation, node_retrograde);
        let aspects = if method == "profection" {
            aspects_to_natal(&progressed, &natal.aspect_objects, asporb)
        } else {
            arc_aspects_to_natal(&progressed, &natal.aspect_objects,
                if asporb < 0.0 { 1.0 } else { asporb })
        };
        let mut item = json!({"date":date, "chart":{"objects":objects, "aspects":aspects},
            "lots":natal.rotated_lots(rotation)});
        if !annual && method != "profection" {
            item["natalChart"] = natal_chart.clone().expect("dated arc natal chart");
            if method == "planetaryarc" { item["arcSource"] = json!(arc_source); }
        }
        result.push(item);
    }
    if annual { Ok(Value::Array(result)) } else { Ok(result.remove(0)) }
}

/// Execute the Java PredictiveController protocol for its predictive routes.
pub fn calculate_java(method: &str, params: &Value) -> Result<Value, String> {
    if !matches!(method, "profection" | "solararc" | "planetaryarc") {
        return Err("unknown Java predictive method".into());
    }
    let forwarded = xuanyu_western::primary_direction_reference_api::java_params(params)?;
    // Java's AstroHelper decodes the Python engine response as Map. The
    // missing/null/empty datetime branches return a 99-item array and thus
    // fail at that boundary rather than becoming a successful Java result.
    if forwarded.get("datetime").is_none_or(|value| value.is_null() || value.as_str() == Some("")) {
        return Err("Java predictive annual result is not an object".into());
    }
    calculate(method, &forwarded)
}

pub(crate) fn chart_entry_args(v: &crate::Validated) -> Result<Map<String, Value>, crate::ContractError> {
    let mut args = crate::java_args(v);
    let date = v.options["targetDate"].as_str().ok_or(crate::ContractError::InvalidInput)?;
    let datetime = match v.options.get("targetTime").and_then(Value::as_str) {
        Some(time) => format!("{date} {time}"),
        None => date.to_owned(),
    };
    args.insert("datetime".into(), json!(datetime));
    if let Some(zone) = v.options.get("targetZone") {
        args.insert("dirZone".into(), zone.clone());
    }
    for (key, wire, latitude) in [("targetLatitude", "dirLat", true), ("targetLongitude", "dirLon", false)] {
        if let Some(value) = v.options.get(key).and_then(Value::as_f64) {
            args.insert(wire.into(), json!(crate::java_direction(value, latitude)));
        }
    }
    Ok(args)
}

pub(crate) fn calculate_chart_entry(v: &crate::Validated) -> Result<Value, crate::ContractError> {
    let args = chart_entry_args(v)?;
    let mut result = calculate_java(v.module.kind, &Value::Object(args))
        .map_err(crate::calculate_engine_error)?;
    xuanyu_ephe::java_json::chart_result(&mut result);
    Ok(result)
}

/// Full raw PredictSrv boundary. Geometry inputs for distribution and age point
/// are built here from the same natal PerChart, never accepted from the caller.
pub fn calculate_source(method: &str, params: &Value) -> Value {
    if let Some(error) = crate::chart_reference_api::geography_error(params) { return error; }
    source_calculation(method, params).unwrap_or_else(|error| {
        if std::env::var_os("XUANYU_CHART_PREDICT_DIAGNOSTICS").is_some() {
            eprintln!("PredictSrv {method}: {error}");
        }
        json!({"err":"param error"})
    })
}

#[cfg(test)]
mod return_worker_tests {
    use super::*;
    use crate::reference_techniques::{dispatch, envelope};
    use flate2::read::GzDecoder;
    use xuanyu_ephe::ReferenceWorkerPool;
    use sha2::{Digest, Sha256};
    use std::{num::NonZeroUsize, sync::Arc};

    fn assert_source_tree(expected: &Value, actual: &Value, path: &str) {
        match (expected, actual) {
            (Value::Object(expected), Value::Object(actual)) => {
                assert_eq!(expected.len(), actual.len(), "{path} keys");
                for (key, value) in expected {
                    let next = format!("{path}/{key}");
                    let actual_value = actual.get(key).unwrap_or_else(|| panic!("{next} missing"));
                    assert_source_tree(value, actual_value, &next);
                }
            }
            (Value::Array(expected), Value::Array(actual)) => {
                assert_eq!(expected.len(), actual.len(), "{path} length");
                for (index, (expected, actual)) in expected.iter().zip(actual).enumerate() {
                    assert_source_tree(expected, actual, &format!("{path}/{index}"));
                }
            }
            (Value::Number(expected), Value::Number(actual)) => {
                let binary64 = |number: &serde_json::Number| {
                    const MAX_SAFE_INTEGER: u64 = (1 << 53) - 1;
                    if number.as_i64().is_some_and(|n| n.unsigned_abs() > MAX_SAFE_INTEGER)
                        || number.as_u64().is_some_and(|n| n > MAX_SAFE_INTEGER)
                    {
                        return None;
                    }
                    number.as_f64().map(|n| if n == 0.0 { 0 } else { n.to_bits() })
                };
                match (binary64(expected), binary64(actual)) {
                    (Some(expected_bits), Some(actual_bits)) => {
                        assert_eq!(expected_bits, actual_bits, "{path}: {expected} != {actual}");
                    }
                    _ => assert_eq!(expected, actual, "{path}"),
                }
            }
            (expected, actual) => assert_eq!(expected, actual, "{path}"),
        }
    }

    #[test]
    fn undated_solar_return_uses_flatlib_yearly_search() {
        let endpoint = "reference/python/predict/solarreturn";
        let params = json!({
            "date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 0,
        });
        let pool = Arc::new(ReferenceWorkerPool::new(NonZeroUsize::MIN));
        pool.controller(|| {
            let (status, response) = envelope(endpoint, dispatch(endpoint, &params).unwrap());
            assert_eq!(status, 200);
            assert_eq!(response["ResultCode"], 0);
            let rows = response["Result"].as_array().unwrap();
            assert_eq!(rows.len(), 89);
            // Both the frozen v3.15 HTTP recording and v3.16 PredictSrv.solarreturn
            // (3c71f9d4) returned these seconds for the undated request.
            assert_eq!(rows[0]["date"], "1991-01-01 17:52:29");
            assert_eq!(rows[43]["date"], "2034-01-01 04:28:08");
            assert_eq!(rows[88]["date"], "2079-01-01 02:42:57");
        });
    }

    #[test]
    fn historical_solar_return_preserves_worker_files_for_derived_chart() {
        let bytes = include_bytes!("../test-data/solar-return-worker-v316.json.gz");
        let fixture: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap();
        assert_eq!(fixture["meta"]["referenceRevision"], "3c71f9d45a8d393ee18bfb9a300a5547b1f06b99");
        assert_eq!(fixture["meta"]["referenceProfile"], "Fast:TraceWorkers:KeepSwiss");
        let rows = fixture["cases"].as_array().unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0]["sourceEndpoint"], "/predict/solarreturn");
        assert_eq!(rows[1]["sourceEndpoint"], "/chart12");
        assert!(rows[0]["sourceWorker"].as_u64().is_some_and(|worker| worker > 0));
        assert_eq!(rows[0]["sourceWorker"], rows[1]["sourceWorker"]);
        let pool = Arc::new(ReferenceWorkerPool::new(NonZeroUsize::MIN));
        pool.controller(|| {
            for row in rows {
                let endpoint = format!("reference/python{}", row["sourceEndpoint"].as_str().unwrap());
                let original = row["decodedText"].as_str().unwrap();
                let input = row["requestText"].as_str().unwrap();
                assert_eq!(row["encrypted"], false);
                assert_eq!(row["rawBodySha256"], row["decodedSha256"]);
                assert_eq!(format!("{:x}", Sha256::digest(original)), row["decodedSha256"].as_str().unwrap());
                assert_eq!(format!("{:x}", Sha256::digest(input)), row["requestSha256"].as_str().unwrap());
                let (status, actual) = envelope(&endpoint, dispatch(&endpoint, &serde_json::from_str(input).unwrap()).unwrap());
                assert_eq!(u64::from(status), row["httpStatus"].as_u64().unwrap());
                assert_eq!(actual["ResultCode"], 0);
                assert_source_tree(&serde_json::from_str(original).unwrap(), &actual["Result"], &endpoint);
            }
        });
    }
}

fn source_calculation(method: &str, params: &Value) -> Result<Value, String> {
    // Return and dice chart serialization read data['hsys']; PerChart itself
    // defaults it. The Java controller supplies the field before forwarding.
    let input = crate::chart_reference_api::source_input(params,
        matches!(method, "givenyear" | "solarreturn" | "lunarreturn" | "dice"))?;
    match method {
        "profection"|"solararc"|"planetaryarc" => calculate(method, params),
        "pd" => xuanyu_western::primary_direction_reference_api::calculate_python(&input),
        "td" => xuanyu_western::term_direction_api::calculate(&input),
        "zr" => crate::zodiacal_release_api::calculate(&input),
        "pd3d" => xuanyu_western::astro_primary_sky_geometry::compute(&input),
        "pdpoles" => xuanyu_western::astro_primary_poles_original::compute(&input),
        "pdchart" => crate::astro_predictive::primary_directed_chart(&input).map_err(|error| format!("{error:?}")),
        "persianchart" => {
            let mut input = input;
            if let Some(value) = input.get("asporb").filter(|value| value.is_null() || value.is_string()) {
                let _ = value;
                return Err("invalid asporb".into());
            }
            // source_input already preserves numeric precision and cardinal
            // strings. In particular, 118e27 is DMS, not a float exponent.
            if let Some(value) = input.get("asporb").and_then(Value::as_bool) {
                input["asporb"] = json!(u8::from(value));
            }
            crate::astro_predictive::persianchart_source(&input).map_err(|error| format!("{error:?}"))
        },
        "givenyear" | "solarreturn" | "lunarreturn" => {
            // PredictSrv keeps its natal, return search and returned chart on
            // the same Swiss worker for the duration of this handler.
            xuanyu_ephe::forwarded_ephemeris_request(
                xuanyu_ephe::ReferenceEphemerisPolicy::configured(),
                || crate::astro_predictive::source_return(method, params, &input),
            )
        }
        "agepoint"|"dist" => {
            let pc = kinperchart::PerChart::new(&input)?;
            let mut geometry = input;
            let objects = pc.chart()["chart"]["objects"].clone();
            geometry["natalAsc"] = json!(pc.object_lon("Asc").ok_or("missing Asc")?);
            geometry["natalObjects"] = objects;
            if method == "agepoint" {
                Ok(json!({"agepoint":xuanyu_western::astro_direction_swiss_original::age_point(&geometry)?}))
            } else { xuanyu_western::astro_term_distributions_original::compute(&geometry) }
        },
        "dice" => dice_source(params, &input),
        _ => Err("unknown PredictSrv action".into()),
    }
}

fn dice_source(params: &Value, input: &Value) -> Result<Value, String> {
    let planet = params["planet"].as_str().ok_or("missing planet")?;
    let sign = params["sign"].as_str().ok_or("missing sign")?;
    let sign_index = crate::astro_predictive::LIST_SIGNS.iter().position(|value| *value == sign).ok_or("invalid sign")?;
    let house = match &params["house"] {
        Value::Number(value) => value.as_f64(), Value::Bool(value) => Some(f64::from(u8::from(*value))),
        _ => None,
    }.ok_or("house must be numeric")?;
    let natal = kinperchart::PerChart::new(input)?;
    let new_lon = sign_index as f64 * 30.0 + natal.object_lon(planet).ok_or("missing rolled object")?.rem_euclid(30.0);
    let houses = natal.chart()["chart"]["houses"].as_array().ok_or("missing houses")?;
    let house_index = (1..=12).find_map(|index| {
        let item = houses.iter().find(|item| item["id"] == format!("House{index}"))?;
        ((new_lon - item["lon"].as_f64()?).rem_euclid(360.0) <= item["size"].as_f64()?).then_some(index - 1)
    }).unwrap_or(0);
    let aspects = natal.aspects()?;
    let mut keep = vec![planet.to_string()];
    for bucket in ["Applicative", "Exact", "None", "Obvious", "Separative"] {
        if let Some(rows) = aspects[planet][bucket].as_array() {
            for row in rows {
                if let Some(id) = row["id"].as_str() {
                    if !["Asc", "Desc", "MC", "IC"].contains(&id) && !xuanyu_western::western_lots::LOT_IDS.contains(&id)
                        && !keep.iter().any(|other| other == id) { keep.push(id.to_string()); }
                }
            }
        }
    }
    let mut clone_input = input.clone();
    clone_input["objlists"] = json!(keep);
    clone_input["needpars"] = json!(false);
    let mut dice = kinperchart::PerChart::new(&clone_input)?;
    let delta = (f64::from(house_index) - house) * 30.0 + 360.0;
    for id in ["Asc", "MC", "Desc", "IC"] {
        dice.relocate_dice_point(id, dice.object_lon(id).ok_or("missing dice angle")? + delta)?;
    }
    for index in 1..=12 {
        let id = format!("House{index}");
        let longitude = dice.chart()["chart"]["houses"].as_array().unwrap().iter()
            .find(|item| item["id"] == id).unwrap()["lon"].as_f64().unwrap();
        dice.relocate_house(&id, longitude + delta);
    }
    dice.relocate_dice_point(planet, new_lon)?;
    dice.reinit()?;
    let mut dice_result = crate::chart_reference_api::helper_result(&dice, params)?;
    // The source reads current declinations after the axes and rolled body move.
    let (_, _, parallels) =
        xuanyu_western::astro_engine::derived_relation_tables(dice.objects(), dice.params());
    dice_result["declParallel"] = parallels;
    Ok(json!({"chart":crate::chart_reference_api::helper_result(&natal, params)?,
        "diceChart":dice_result,
        "planet":params["planet"],"sign":params["sign"],"house":params["house"]}))
}
