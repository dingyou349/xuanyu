//! The workbench resolves the source solar crossing and uses the same
//! ChartController calculation on HTTP and Tauri.
use xuanyu_ephe::chart_parameters::{self, HOUSE_SYSTEMS};
use serde_json::{json, Value};

pub fn calculate(params: &Value) -> (u16, Value) {
    match request(params) {
        Ok(request) => match calculate_chart(params, request) {
            Ok(result) => (
                200,
                json!({"ResultCode":0,"Result":result,"completeOriginalJieqiAvailable":false}),
            ),
            Err(message) => (500, json!({"code":"ENGINE_ERROR","message":message})),
        },
        Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
    }
}

struct SeasonRequest {
    year: i32,
    name: String,
    latitude: f64,
    longitude: f64,
    zone: String,
    zone_hours: f64,
    hsys: usize,
    zodiacal: i32,
}

fn request(params: &Value) -> Result<SeasonRequest, String> {
    let raw_year = &params["year"];
    let year = raw_year
        .as_i64()
        .or_else(|| raw_year.as_str()?.parse().ok())
        .filter(|year| (-12999..=16799).contains(year) && *year != 0)
        .ok_or("分至年份超出支持范围，且没有公元零年")? as i32;
    let name = params["term"].as_str().ok_or("请选择二十四节气之一")?;
    // Invalid input should be rejected before entering the ephemeris.
    if !xuanyu_bazi::traditional_solar_terms::is_solar_term(name) {
        return Err("请选择二十四节气之一".into());
    }
    let coordinate = |key: &str, limit: f64| {
        chart_parameters::number(params.get(key))
            .filter(|value| value.abs() <= limit)
            .ok_or_else(|| format!("无效的地点坐标 {key}"))
    };
    let (zone_hours, zone) = chart_parameters::zone(params.get("zone"))?;
    let hsys = match params.get("hsys").filter(|value| !value.is_null()) {
        None => 1, // Historical RPC default; the workbench always sends the chosen index.
        Some(value) => value
            .as_u64()
            .and_then(|index| usize::try_from(index).ok())
            .or_else(|| {
                HOUSE_SYSTEMS
                    .iter()
                    .position(|(name, _)| value.as_str() == Some(*name))
            })
            .filter(|index| *index < HOUSE_SYSTEMS.len())
            .ok_or("不支持的分宫制")?,
    };
    let zodiacal = match &params["zodiacal"] {
        value if value.is_null() || value == 0 || value == "回归黄道" => 0,
        value if value == 1 || value == "恒星黄道" => 1,
        _ => return Err("不支持的黄道制式".into()),
    };
    let mut effective = params.clone();
    effective["zodiacal"] = json!(zodiacal);
    chart_parameters::flatten_options(&effective)?;
    Ok(SeasonRequest {
        year,
        name: name.into(),
        latitude: coordinate("latitude", 90.)?,
        longitude: coordinate("longitude", 180.)?,
        zone,
        zone_hours,
        hsys,
        zodiacal,
    })
}

// AstroHelper.splitDegree rounds seconds, carries 60 into the minutes, then
// convertLatToStr/convertLonToStr omit the remaining seconds from the chart.
fn display_coordinate(value: f64, latitude: bool) -> String {
    let degrees = value.abs();
    let minutes = degrees.fract() * 60.0;
    let carry = u32::from((minutes.fract() * 60.0).round() == 60.0);
    let total = degrees as u32 * 60 + minutes as u32 + carry;
    let direction = match (latitude, value < 0.0) {
        (true, false) => 'n',
        (true, true) => 's',
        (false, false) => 'e',
        (false, true) => 'w',
    };
    format!("{}{direction}{:02}", total / 60, total % 60)
}

fn calculate_chart(params: &Value, request: SeasonRequest) -> Result<Value, String> {
    let SeasonRequest {
        year,
        name,
        latitude,
        longitude,
        zone,
        zone_hours,
        hsys,
        zodiacal,
    } = request;
    let row = crate::calendar_reference_api::fenzhi_term(
        year,
        &name,
        zone_hours,
        latitude < 0.,
    )?;
    let (date, time) = row.time.split_once(' ').ok_or("节气交节时刻无效")?;
    let ad = if date.starts_with('-') { -1 } else { 1 };
    let mut chart_date = date.trim_start_matches('-').replace('-', "/");
    if ad < 0 {
        chart_date.insert(0, '-');
    }
    let mut chart_params = chart_parameters::flatten_options(params)?;
    if let Some(fields) = chart_params.as_object_mut() {
        fields.remove("latitude");
        fields.remove("longitude");
    }
    for (key, value) in [
        ("date", json!(chart_date)),
        ("time", json!(time)),
        ("ad", json!(ad)),
        ("zone", json!(zone)),
        ("lat", json!(display_coordinate(latitude, true))),
        ("lon", json!(display_coordinate(longitude, false))),
        ("gpsLat", json!(latitude)),
        ("gpsLon", json!(longitude)),
        ("hsys", json!(hsys)),
        ("zodiacal", json!(zodiacal)),
        ("predictive", json!(false)),
        ("tradition", json!(0)),
        ("strongRecption", json!(0)),
        ("simpleAsp", json!(0)),
        ("virtualPointReceiveAsp", json!(0)),
    ] {
        chart_params[key] = value;
    }
    // The workbench uses the Java chart entry with display coordinates and
    // separate GPS echoes. Its chart options and calendar handling are shared.
    let endpoint = "reference/java/chart";
    let result = crate::reference_techniques::dispatch(endpoint, &chart_params)
        .ok_or("分至星盘入口不可用")?;
    let (status, mut reply) = crate::reference_techniques::envelope(endpoint, result);
    if status != 200 {
        return Err(reply["Result"].as_str().unwrap_or("分至星盘计算失败").to_owned());
    }
    let mut chart = reply["Result"].take();
    // Legacy callers requested the 3D asset bundle implicitly. The workbench
    // now requests it lazily through the shared chart3d engine.
    if params["include3d"] != false {
        chart_params["options"] = json!({"center":"geo","orbitSamples":74});
        let mut scene = xuanyu_western::chart3d_state::compute(&chart_params)?;
        chart["bodies"] = scene["bodies"].take();
        chart["orbits"] = scene["orbits"].take();
    }
    let mut display_params = chart["params"].clone();
    for (key, value) in [
        ("date", json!(date)),
        ("time", json!(time)),
        ("ad", json!(ad)),
        ("zone", json!(zone)),
        ("latitude", json!(latitude)),
        ("longitude", json!(longitude)),
        ("hsys", json!(HOUSE_SYSTEMS[hsys].0)),
        (
            "zodiacal",
            json!(if zodiacal == 1 {
                "恒星黄道"
            } else {
                "回归黄道"
            }),
        ),
    ] {
        display_params[key] = value;
    }
    Ok(
        json!({"kind":"astrology","name":format!("{name}星盘"),"params":display_params,
        "result":chart,"sourceJD":row.jd,"nativeSwiss":true,"completeOriginalJieqiAvailable":false}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn season_chart_uses_the_source_workbench_coordinates() {
        // Windows v3.15 original YearJieQi + ChartController, fenzhi-season-00.
        let request = json!({"term":"春分","year":2026,"latitude":26.07,"longitude":119.32,
            "hsys":"Whole Sign","zodiacal":"回归黄道","include3d":false});
        let (status, reply) = calculate(&request);
        assert_eq!(status, 200, "{reply}");
        let result = &reply["Result"]["result"];
        assert_eq!(reply["Result"]["sourceJD"], 2461120.1152517926);
        assert_eq!(result["params"]["lat"], "26n04");
        assert_eq!(result["params"]["lon"], "119e19");
        assert_eq!(result["params"]["gpsLat"], 26.07);
        assert_eq!(result["params"]["gpsLon"], 119.32);
        assert_eq!(result["chart"]["beidou"][0]["altitudeAppa"], 54.12028271998988);
    }

    #[test]
    fn fenzhi_table_accepts_years_and_offsets_supported_by_the_source() {
        // These formerly rejected local inputs succeed in Windows v3.15 YearJieQi.
        for (year, zone, first_time) in [
            (1799, "+08:00", "1799-01-05 13:53:19"),
            (2400, "+08:00", "2400-01-06 10:58:00"),
            (2026, "+16:00", "2026-01-06 00:23:09"),
        ] {
            let request = json!({"endpoint":"jieqi/24-real-swiss","params":{"year":year,"zone":zone}});
            let (status, reply) = crate::predictive_rpc::calculate(&request, || unreachable!(), || unreachable!());
            assert_eq!(status, 200, "{year} {zone}: {reply}");
            let terms = reply["Result"]["fenzhi"]["terms"].as_array().unwrap();
            assert_eq!(terms.len(), 24);
            assert_eq!(terms[0]["jieqi"], "小寒");
            assert_eq!(terms[0]["time"], first_time);
        }
    }

    #[test]
    fn fenzhi_season_keeps_legacy_scene_and_rejects_invalid_inputs() {
        let request = json!({"term":"小满","year":2026,"latitude":26.07,"longitude":119.32,
            "hsys":"Alcabitus","zodiacal":"回归黄道"});
        let (status, output) = calculate(&request);
        assert_eq!(status, 200, "{output}");
        let result = &output["Result"]["result"];
        assert_eq!(result["chart"]["houses"].as_array().unwrap().len(), 12);
        let bodies = result["bodies"].as_array().unwrap();
        assert!(bodies.len() >= 10);
        assert!(bodies.iter().all(|body| ["lon", "lat", "dist"]
            .into_iter()
            .all(|key| body[key].as_f64().is_some_and(f64::is_finite))));
        assert_eq!(
            result["orbits"]["Jupiter"]["samples"]
                .as_array()
                .unwrap()
                .len(),
            74
        );
        for (key, value) in [
            ("year", json!(0)),
            ("term", json!("无效")),
            ("hsys", json!("Fictitious")),
            ("latitude", json!(95)),
            ("zone", json!("+08:70")),
            ("zodiacal", json!("未知")),
        ] {
            let mut invalid = request.clone();
            invalid[key] = value;
            let (status, result) = calculate(&invalid);
            assert_eq!(status, 400, "{key}");
            assert_eq!(result["code"], "INVALID_INPUT");
        }
    }
}
