//! Raw return/transit handlers, distinct from the workbench input adapter.
use super::*;
use xuanyu_ephe::{chart_parameters, civil_calendar};

fn source_orb(params: &Value) -> Result<f64, String> {
    match params.get("asporb") {
        None => Ok(-1.0),
        Some(Value::Bool(value)) => Ok(f64::from(u8::from(*value))),
        Some(Value::Number(value)) => value.as_f64().ok_or_else(|| "invalid asporb".into()),
        _ => Err("invalid asporb".into()),
    }
}

fn coordinate(value: &Value, limit: f64) -> Result<f64, String> {
    if value.is_null() {
        return Err("null direction coordinate".into());
    }
    chart_parameters::coordinate(Some(value), f64::NAN, limit)
}

fn source_dir_chart(params: &Value, input: &Value) -> Result<Value, String> {
    let mut construction = crate::chart_reference_api::source_input(params, true)?;
    for key in RETURN_CLASSICAL_CONTEXT {
        if let Some(value) = input.get(*key) {
            construction[*key] = value.clone();
        }
    }
    let pc = kinperchart::PerChart::new(&construction)?;
    crate::chart_reference_api::helper_result(&pc, params)
}

fn params_at(
    params: &Value,
    input: &Value,
    zone: &Value,
    lat: &Value,
    lon: &Value,
    date: Value,
    time: Value,
    ayanamsa: &str,
) -> Value {
    let mut out = json!({"date":date,"time":time,"zone":zone,"lat":lat,"lon":lon,
        "hsys":params["hsys"],"siderealAyanamsa":ayanamsa});
    if let Some(value) = params.get("zodiacal") {
        out["zodiacal"] = value.clone();
    }
    if ayanamsa == "user" {
        for key in ["userAyanT0", "userAyanDeg"] {
            if let Some(value) = input.get(key) {
                out[key] = value.clone();
            }
        }
    }
    out
}

pub(crate) fn calculate(method: &str, params: &Value, input: &Value) -> Result<Value, String> {
    let args = input.as_object().ok_or("missing source input")?;
    let natal = NatalChart::load(args).map_err(|error| format!("{error:?}"))?;
    let zone = params.get("dirZone").unwrap_or(&params["zone"]);
    let zone_hours = chart_parameters::zone(Some(zone))?.0;
    let zone_text = match zone {
        Value::String(value) => value.clone(),
        Value::Number(value) => value.to_string(),
        Value::Bool(value) => u8::from(*value).to_string(),
        _ => return Err("invalid direction zone".into()),
    };
    let relocated =
        method != "solarreturn" || params.get("dirLat").is_some() && params.get("dirLon").is_some();
    let (lat, lon) = if relocated {
        (&params["dirLat"], &params["dirLon"])
    } else {
        (&params["lat"], &params["lon"])
    };
    let position = ReturnPosition {
        lat: coordinate(lat, 90.0)?,
        lon: coordinate(lon, 180.0)?,
        zone: zone_text,
        lat_arg: geo_arg(Some(lat), "0n00"),
        lon_arg: geo_arg(Some(lon), "0e00"),
    };
    let orb = source_orb(params)?;
    let datetime = match params.get("datetime") {
        None | Some(Value::Null) => None,
        Some(Value::String(value)) if value.is_empty() => None,
        Some(Value::String(value)) => Some(value.as_str()),
        _ => return Err("invalid datetime".into()),
    };
    if method == "solarreturn" && datetime.is_none() {
        let birth_date = args["date"].as_str().ok_or("invalid source date")?;
        let ad = args.get("ad").and_then(Value::as_i64).unwrap_or(1);
        let (_birth_year, _, _) =
            civil_calendar::parse_date(birth_date, if ad == 1 { 1 } else { -1 })?;
        let birth_zone = &params["zone"];
        let birth_position = ReturnPosition {
            lat: natal.lat,
            lon: natal.lon,
            zone: match birth_zone {
                Value::String(value) => value.clone(),
                value => value.to_string(),
            },
            lat_arg: input["lat"].clone(),
            lon_arg: input["lon"].clone(),
        };
        let sun = natal.object_lon("Sun").ok_or("missing natal Sun")?;
        let sidereal = chart_parameters::is_sidereal(input);
        let flags = xuanyu_ephe::SWIEPH
            | xuanyu_ephe::SPEED
            | if sidereal { xuanyu_ephe::SIDEREAL } else { 0 };
        // Chart.solarReturn creates a fresh raw Chart. It does not repeat
        // PerChart.setupSouthChart on the returned geometry.
        let mut raw_args = args.clone();
        raw_args.remove("southchart");
        let birth_zone_hours = chart_parameters::zone(Some(birth_zone))?.0;
        let year_days = if sidereal { 365.25636 } else { 365.24219 };
        let mut rows = Vec::with_capacity(89);
        for offset in 1..=89 {
            let raw_seed = natal.jd + (offset as f64) * year_days - 10.0;
            let (s_day, s_hours, _, _) = flatlib_local_parts(raw_seed, birth_zone_hours);
            let seed = s_day + s_hours / 24.0 - birth_zone_hours / 24.0 - 0.5;
            let jd = {
                // v3.17.0: solarReturnNearAnniversary preserves natal sidereal_mode and uses dateSolarReturn.
                let session = ephemeris_session(args).map_err(|error| format!("{error:?}"))?;
                return_moment_jd(&session, seed, sun, 0, flags)?
            };
            // Chart.solarReturn retains the natal place and natal UTC offset.
            // dirZone changes only the subsequent Datetime.fromJD display.
            let built = build_return_chart_from_jd(
                &natal,
                &raw_args,
                &birth_position,
                jd,
                if params.get("datetime").is_some() {
                    -1.0
                } else {
                    orb
                },
                kinperchart::PerChart::new_flatlib_return,
            )
            .map_err(|error| format!("{error:?}"))?;
            let (year, month, day, hour, minute, second) = {
                let session = ephemeris_session(args).map_err(|error| format!("{error:?}"))?;
                let local_jd = built.jd + zone_hours / 24.0;
                session.ut1_to_utc(local_jd, local_jd >= 2299160.5)
            };
            let stamp_date = civil_calendar::format_display_date(
                civil_calendar::display_year(year),
                month,
                day,
                '-',
            );
            let stamp_time = format!("{hour:02}:{minute:02}:{:02}", second as u32);
            let mut item = Value::Object(built.core);
            item["date"] = json!(format!("{stamp_date} {stamp_time}"));
            item.as_object_mut().unwrap().remove("pos");
            item["dirParams"] = params_at(
                params,
                input,
                zone,
                &params["lat"],
                &params["lon"],
                json!(stamp_date),
                json!(stamp_time),
                &natal.ayanamsa,
            );
            rows.push(item);
        }
        return Ok(Value::Array(rows));
    }
    let datetime = datetime.ok_or("missing datetime")?;
    let mut parts = datetime.split(' ');
    let date = parts.next().unwrap_or("");
    let time = parts.next();
    let time = if method == "givenyear" {
        time.ok_or("givenyear requires time")?
    } else {
        time.unwrap_or("00:00")
    };
    if method == "givenyear" {
        let mut target = return_derived_args(args.clone());
        target.insert("date".into(), json!(date));
        target.insert("time".into(), json!(time));
        target.insert("zone".into(), zone.clone());
        target.insert("lat".into(), position.lat_arg.clone());
        target.insert("lon".into(), position.lon_arg.clone());
        let mut target = Value::Object(target);
        civil_calendar::reset_ad_for_date(&mut target);
        let chart = kinperchart::PerChart::new(&target)?;
        let objects = flat_objects(chart.chart().pointer("/chart/objects"));
        let aspects = aspects_to_natal(
            &chart_order_objects(&Value::Array(objects.clone()), &chart),
            &natal.aspect_objects,
            orb,
        );
        let dir_params = params_at(
            params,
            input,
            zone,
            lat,
            lon,
            json!(date),
            json!(time),
            &natal.ayanamsa,
        );
        return Ok(
            json!({"date":datetime,"pos":{"lat":position.lat,"lon":position.lon},
            "chart":{"objects":sorted_by_lon(objects),"aspects":aspects},"lots":chart.chart()["lots"],
            "dirChart":source_dir_chart(&dir_params, input)?,"dirParams":dir_params}),
        );
    }
    let (seed_date, seed_time) = if method == "lunarreturn" {
        let (year, month, _) = civil_calendar::parse_date(date, 1)?;
        (
            civil_calendar::format_display_date(civil_calendar::display_year(year), month, 1, '-'),
            "00:00",
        )
    } else {
        (date.to_string(), time)
    };
    let built = build_return_chart(
        &natal,
        args,
        &position,
        &seed_date,
        seed_time,
        method == "solarreturn",
        orb,
    )
    .map_err(|error| format!("{error:?}"))?;
    let stamp_date = built.stamp_date.clone();
    let first_month = built.month;
    let first_day = built.day;
    let mut out = Value::Object(built.core);
    if method == "lunarreturn" && first_day < 5 {
        let (year, month, _) = civil_calendar::parse_date(&stamp_date, 1)?;
        let second = build_return_chart(
            &natal,
            args,
            &position,
            &civil_calendar::format_display_date(
                civil_calendar::display_year(year),
                month,
                21,
                '-',
            ),
            "00:00",
            false,
            orb,
        )
        .map_err(|error| format!("{error:?}"))?;
        if second.month == first_month {
            out["secLuneReturn"] = Value::Object(second.core);
        }
    }
    for key in [None, Some("secLuneReturn")] {
        let item = match key {
            None => &mut out,
            Some(key) => match out.get_mut(key) {
                Some(item) => item,
                None => continue,
            },
        };
        let mut dir_params = params_at(
            params,
            input,
            zone,
            lat,
            lon,
            item["dirParams"]["date"].clone(),
            item["dirParams"]["time"].clone(),
            &natal.ayanamsa,
        );
        if method == "solarreturn" && params["returnLatitudeMode"] == "withLatitude" {
            dir_params["returnLatitudeMode"] = json!("withLatitude");
            dir_params["_isReturnChart"] = json!(1);
        }
        item["dirChart"] = source_dir_chart(&dir_params, input)?;
        item["dirParams"] = dir_params;
        if !relocated {
            item.as_object_mut().unwrap().remove("pos");
        }
    }
    let _ = zone_hours; // validation happens before ephemeris work, matching Datetime.
    Ok(out)
}
