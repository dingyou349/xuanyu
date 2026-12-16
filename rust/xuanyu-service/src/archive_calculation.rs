//! Local archive lookup for the reference's saved-natal-chart calculation.
use crate::{
    reference_techniques::Admission,
    storage::{validate::is_uuid, StoreError},
    storage_api::{storage, storage_error},
    AppState,
};
use axum::{
    extract::{rejection::JsonRejection, Path, State},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    Extension, Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ChartOptions {
    hsys: Option<i32>,
    zodiacal: Option<i32>,
    sidereal_ayanamsa: Option<String>,
    predictive: Option<bool>,
    include_primary_direction: Option<bool>,
    pdtype: Option<i32>,
    pd_method: Option<String>,
    pd_time_key: Option<String>,
    gps_lat: Option<f64>,
    gps_lon: Option<f64>,
}

fn stored_params(record: &Value) -> Result<Value, StoreError> {
    let invalid = || StoreError::Invalid("档案缺少可复算的本命资料".into());
    if record["recordType"] != "chart" {
        return Err(invalid());
    }

    let raw = &record["legacy"]["raw"];
    let (source, date, time, legacy) = if record["legacy"]["format"] == "horosa-local-charts"
        && matches!(record["kind"].as_str(), Some("astrology" | "pc-legacy"))
        && raw.is_object()
    {
        let birth = raw["birth"].as_str().ok_or_else(invalid)?;
        let mut parts = birth.split_whitespace();
        let date = parts.next().ok_or_else(invalid)?;
        let time = parts.next().ok_or_else(invalid)?;
        if parts.next().is_some() {
            return Err(invalid());
        }
        (raw, date, time, true)
    } else if record["kind"] == "astrology" {
        let params = &record["chart"]["params"];
        let date = params["date"].as_str().ok_or_else(invalid)?;
        let time = params["time"].as_str().ok_or_else(invalid)?;
        (params, date, time, false)
    } else {
        return Err(invalid());
    };

    let coordinate = |short: &str, long: &str, latitude: bool| -> Result<String, StoreError> {
        let value = source.get(short).or_else(|| source.get(long));
        let limit = if latitude { 90.0 } else { 180.0 };
        let degrees = xuanyu_ephe::chart_parameters::coordinate(value, f64::NAN, limit)
            .map_err(|_| invalid())?;
        if !degrees.is_finite() || degrees.abs() > limit {
            return Err(invalid());
        }
        Ok(value
            .and_then(Value::as_str)
            .map(str::to_owned)
            .unwrap_or_else(|| xuanyu_contract::java_direction(degrees, latitude)))
    };
    let zone = source["zone"]
        .as_str()
        .filter(|zone| !zone.is_empty())
        .ok_or_else(invalid)?;
    let mut params = json!({
        "date":date, "time":time, "zone":zone,
        "lat":coordinate("lat", "latitude", true)?,
        "lon":coordinate("lon", "longitude", false)?,
    });

    for key in ["ad", "after23NewDay", "lateZiHourUseNextDay"] {
        if let Some(value) = source.get(key).or_else(|| source["options"].get(key)) {
            params[key] = value.clone();
        }
    }
    if !legacy {
        for key in [
            "hsys",
            "zodiacal",
            "siderealAyanamsa",
            "pdtype",
            "pdMethod",
            "pdTimeKey",
        ] {
            if let Some(value) = source.get(key).or_else(|| source["options"].get(key)) {
                params[key] = value.clone();
            }
        }
    }
    Ok(params)
}

fn with_options(mut params: Value, options: ChartOptions) -> Result<Value, StoreError> {
    let params_map = params
        .as_object_mut()
        .expect("stored chart parameters are an object");
    for (key, override_value) in [("hsys", options.hsys), ("zodiacal", options.zodiacal)] {
        let current = xuanyu_ephe::java_parameters::integer(params_map.get(key), 0);
        params_map.insert(key.into(), json!(override_value.map_or(current, i64::from)));
    }
    for (key, value) in [
        ("siderealAyanamsa", options.sidereal_ayanamsa),
        ("pdMethod", options.pd_method),
        ("pdTimeKey", options.pd_time_key),
    ] {
        if let Some(value) = value {
            if value.len() > 80 {
                return Err(StoreError::Invalid(format!("{key} 超过长度限制")));
            }
            params_map.insert(key.into(), json!(value));
        }
    }
    if let Some(value) = options.pdtype {
        params_map.insert("pdtype".into(), json!(value));
    }
    for (key, coordinate, limit) in [
        ("gpsLat", options.gps_lat, 90.0),
        ("gpsLon", options.gps_lon, 180.0),
    ] {
        if coordinate.is_some_and(|value| value.abs() > limit) {
            return Err(StoreError::Invalid(format!("{key} 超出范围")));
        }
        params_map.insert(key.into(), json!(coordinate));
    }
    params_map.insert(
        "predictive".into(),
        json!(options.predictive.unwrap_or(false)),
    );
    params_map.insert(
        "includePrimaryDirection".into(),
        json!(options.include_primary_direction.unwrap_or(false)),
    );
    Ok(params)
}

pub async fn calculate(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Extension(permit): Extension<Admission>,
    body: Result<Json<ChartOptions>, JsonRejection>,
) -> Response {
    if !is_uuid(&id) {
        return storage_error(StoreError::Invalid("id must be a UUID".into()));
    }
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let Json(options) = match body {
        Ok(body) => body,
        Err(error) => return crate::json_rejection_response(error),
    };
    let params = match storage
        .get_active_archive(&id)
        .await
        .and_then(|record| stored_params(&record))
        .and_then(|params| with_options(params, options))
    {
        Ok(params) => params,
        Err(error) => return storage_error(error),
    };
    let result = permit.run(move || xuanyu_contract::chart_reference_api::calculate_archive_chart(&params)).await;
    match result {
        Ok(Ok(chart)) => (
            [(header::CACHE_CONTROL, "no-store")],
            Json(json!({"ResultCode":0, "Result":chart})),
        )
            .into_response(),
        Ok(Err(message)) => storage_error(StoreError::Invalid(message)),
        Err(_) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"code":"ENGINE_ERROR","message":"档案复算未能完成"})),
        )
            .into_response(),
    }
}
