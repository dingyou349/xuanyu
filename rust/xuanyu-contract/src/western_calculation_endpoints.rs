//! Western prediction calculations shared by WebAssembly and the HTTP service.

use serde_json::{json, Value};

pub fn calculate(
    endpoint: &str,
    method: Option<&str>,
    params: &Value,
    today: impl FnOnce() -> (i64, i64, i64),
) -> (u16, Value) {
    if endpoint == "astroextra/babylontables"
        || (endpoint == "astro_predictive_native" && method == Some("babylontables"))
    {
        return match xuanyu_western::astro_babylon_tables_v314::calculate(params) {
            Ok(value) => (200, json!({"ResultCode":0,"Result":value})),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }

    if endpoint == "astroextra/mundanecycles"
        || (endpoint == "astro_predictive_native" && method == Some("mundanecycles"))
    {
        return match xuanyu_western::astro_direction_swiss_original::calculate(
            "mundanecycles",
            params,
        ) {
            Ok(value) => (200, json!({"ResultCode":0,"Result":value})),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }

    let result = match endpoint {
        // astroextra 族：参考侧 `PredictiveController.predictiveArgs`（`backend/src/main/java/com/horosa/mobile/PredictiveController.java:183-217`）
        // 对**所有** endpoint 都先把 `latitude/longitude` 转成旧 Java 的 `39n54` / `116e24` 口径再转核心；
        // 参考 `AstroExtraController.getBaseParams` 只认 `lat/lon`，`astroextra.py:147-157 base_params`
        // 又只在缺键时补 `0n00/0e00`。不归一 → `calc_rise_set`/`calc_heliacal` 的 geopos 静默变成 (0,0)，
        // 升落时刻整套错到另一次地平线穿越（端点金标 b01-ephemeris 实测差 6 小时）。
        "astroextra/ephemeris" => {
            xuanyu_western::astroextra_engine::build_ephemeris(&spring_geo_args(params))
        }
        "astroextra/analysis" => {
            xuanyu_western::astroextra_engine::analyze_chart(&spring_geo_args(params))
        }
        "jieqi/24-real-swiss" => crate::calendar_reference_api::fenzhi_year(params),
        "astroextra/progressions" => {
            xuanyu_western::astro_direction_swiss_original::calculate("progressions", params)
        }
        _ => {
            let method = match method {
                Some(method) if !method.is_empty() => method,
                _ => {
                    return (
                        400,
                        json!({"code":"INVALID_INPUT","message":"method 不能为空"}),
                    )
                }
            };
            predict_method(method, params, today)
        }
    };
    match result {
        Ok(value) => (200, json!({"ResultCode": 0, "Result": value})),
        // 24 节气的失败均来自入参（年份/时区范围），按契约面返回 400，不冒充引擎故障。
        Err(error) if endpoint == "jieqi/24-real-swiss" => {
            (400, json!({"code":"INVALID_INPUT","message":error}))
        }
        Err(error) => (500, json!({"code":"ENGINE_ERROR","message":error})),
    }
}

/// Spring 扁平入参 → astroextra 引擎入参：`latitude/longitude` 转旧 Java 的度+方向+分串。
///
/// 只做整形不做数值加工：已经是 `39n54` 这类串的原样保留（不二次量化），缺经纬度就原样返回
/// （让引擎按参考侧 `base_params` 补 `0n00/0e00`，而不是在这里伪造坐标）。
fn spring_geo_args(params: &Value) -> Value {
    let mut out = params.clone();
    let Some(map) = out.as_object_mut() else {
        return out;
    };
    for (long_key, short_key, is_lat) in [("latitude", "lat", true), ("longitude", "lon", false)] {
        if map.contains_key(short_key) {
            continue;
        }
        match map.get(long_key) {
            Some(Value::Number(number)) => {
                if let Some(value) = number.as_f64() {
                    map.insert(
                        short_key.to_string(),
                        json!(crate::java_direction(value, is_lat)),
                    );
                }
            }
            Some(Value::String(text)) if text.chars().any(|c| c.is_ascii_alphabetic()) => {
                map.insert(short_key.to_string(), json!(text));
            }
            _ => {}
        }
    }
    out
}

/// Spring 扁平入参里属于契约层 `options` 的键（`/predict/*` 的「目标时刻」一族）。
///
/// 契约层 `map_arguments`（`rust/xuanyu-contract/src/lib.rs:666-691`）与
/// `astro_predictive::target_moment`（`astro_predictive.rs:485-519`）都只从 `options` 取
/// `targetDate/targetTime/targetZone`，端点层的顶层同名键必须先搬进 `options`。
const TARGET_MOMENT: &[&str] = &[
    "targetDate",
    "targetTime",
    "targetZone",
    "nodeRetrograde",
    "asporb",
];

/// 端点层 → 契约层：把 Spring 扁平入参归一成 [`crate::Validated`] 后调同一实现。
///
/// 为什么不走 `crate::validate`：那是 **HTTP 契约入参门**（只认 params 九键、
/// `check_date` 要求 `y >= 1`、`options` 走 `module.fields` 白名单），而 `/predict/native` 的
/// 入参是 Java 侧扁平口径（`targetDate/targetTime` 在顶层、没有 `options` 段）。
/// 端点自己的入参门是 `predict_native` 的白名单与各引擎的参数校验，不在此处放宽任何东西。
/// 同一套做法的先例见 `crate::kinds::c_python_core::astrology::astrology_flat`。
fn contract_kind(
    kind: &str,
    params: &Value,
    option_keys: &[&str],
    today: (i64, i64, i64),
) -> Result<Value, String> {
    let module = crate::find_module(kind).ok_or_else(|| format!("契约表缺少 kind {kind}"))?;
    // params 九键：缺 `hsys`/`zodiacal` 时按契约缺省 0（金标端点请求本就不带这两键）。
    let mut base = serde_json::Map::new();
    for key in ["date", "time", "zone", "latitude", "longitude", "gender"] {
        base.insert(
            key.to_string(),
            params.get(key).cloned().unwrap_or(Value::Null),
        );
    }
    for key in ["hsys", "zodiacal"] {
        base.insert(
            key.to_string(),
            params.get(key).cloned().unwrap_or(json!(0)),
        );
    }
    let mut options = serde_json::Map::new();
    for key in option_keys {
        if let Some(value) = params.get(*key) {
            if !value.is_null() {
                options.insert((*key).to_string(), value.clone());
            }
        }
    }
    let validated = crate::Validated {
        module,
        params: Value::Object(base),
        options,
    };
    let mut result =
        crate::calculate_legacy_at(&validated, today).map_err(|error| match error {
            crate::ContractError::InvalidInput => {
                format!("参数非法：{kind} 需要 targetDate(YYYY-MM-DD) 与 targetTime(HH:MM:SS)")
            }
            crate::ContractError::Engine(message) => message,
        })?;
    // 参考 `webpredictsrv.py:68-69`：`zodiacal` **只在 data 里有该键时**才进 `params`，
    // 因此端点金标 `dirParams` 没有 `zodiacal`，而 kind 级金标（请求带 `zodiacal:0`）有。
    // 端点请求不带 `zodiacal` 时把它从 `dirParams` 剥掉（含 `secLuneReturn.dirParams`），
    // 只剥回显、不动任何计算字段。
    if params.get("zodiacal").is_none() {
        for holder in ["", "secLuneReturn"] {
            let pointer = if holder.is_empty() {
                "/dirParams".to_string()
            } else {
                format!("/{holder}/dirParams")
            };
            if let Some(Value::Object(dir_params)) = result.pointer_mut(&pointer) {
                dir_params.remove("zodiacal");
            }
        }
    }
    Ok(result)
}
/// The ordinary divisional workbench follows the Java controller's forwarded
/// Python request scope and still returns the native workbench chart shape.
pub fn divisional_workbench_chart(method: &str, params: &Value) -> Result<Value, String> {
    if !matches!(method, "chart12" | "chart13") {
        return Err("Unknown divisional workbench method".into());
    }
    let mut params = xuanyu_ephe::chart_parameters::flatten_options(params)?;
    // The original day picker accepts these explicit Julian calendar dates.
    // Keep strict civil input for every other date and all other workbenches.
    let ad = params.get("ad").and_then(|value| {
        value.as_i64().or_else(|| value.as_str().and_then(|text| text.parse().ok()))
    }).unwrap_or(1);
    let reform_day = ad == 1 && params["date"].as_str()
        .and_then(|date| xuanyu_ephe::civil_calendar::parse_date(date, ad).ok())
        .is_some_and(|(year, month, day)| year == 1582 && month == 10 && (5..=14).contains(&day));
    // Top-level values win over nested workbench options when the engine
    // flattens the request again, so callers cannot enable this themselves.
    params["_sourcePerChartCalendar"] = json!(reform_day);
    xuanyu_ephe::forwarded_ephemeris_request(
        xuanyu_ephe::ReferenceEphemerisPolicy::configured(),
        || xuanyu_western::astro_direction_swiss_original::calculate(method, &params),
    )
}

#[cfg(test)]
mod divisional_workbench_tests {
    use super::*;

    #[test]
    fn divisional_workbench_preserves_dates_selected_in_the_original_reform_gap() {
        // The v3.16 dual original chart12/chart13 recordings for reform-gap.
        let mut request = json!({
            "date": "1582/10/10", "time": "12:00:00", "ad": 1, "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 0,
        });
        for (method, expected) in [
            ("chart12", json!({"antiscia": [
                ["Pluto", "Desc", 0.297378467564954], ["Syzygy", "Intp_Perg", 0.9516398348068265],
            ], "cantiscia": [
                ["Pluto", "Asc", 0.297378467564954], ["Dark Moon", "Juno", 0.5742074732099809],
                ["Intp_Perg", "MoonSun", 0.5039485230569198],
            ]})),
            ("chart13", json!({"antiscia": [
                ["Mercury", "Pluto", 0.1774221794577926], ["Venus", "Jupiter", 0.01013863601495757],
            ], "cantiscia": [
                ["Venus", "JupiterVenus", 0.5396834384869749], ["Chiron", "Juno", 0.40269755752609626],
            ]})),
        ] {
            let result = predict_method(method, &request, || unreachable!()).unwrap();
            assert_eq!(result["chart"]["chart"]["date"]["date"]["jdn"], 2299166);
            assert_eq!(result["chart"]["chart"]["antiscias"], expected);
        }
        request["date"] = json!("0000/01/01");
        request["options"] = json!({"_sourcePerChartCalendar": true});
        assert!(predict_method("chart12", &request, || unreachable!()).is_err());
    }

    #[test]
    fn twelfth_chart_preserves_original_asteroid_contacts_in_the_far_future() {
        // Java /chart12 after the original fieldsToParams, independently
        // recaptured twice at XingQue Windows 3c71f9d4 (AD 12000, Beijing).
        let request = json!({
            "date": "12000/01/01", "time": "12:00:00", "ad": 1, "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "gpsLat": 39.9, "gpsLon": 116.4,
            "hsys": 0, "zodiacal": 0, "siderealAyanamsa": "", "tradition": 1,
            "strongRecption": true, "simpleAsp": 0, "virtualPointReceiveAsp": 0,
            "predictive": 0, "name": "AD 12000 validation", "pos": "北京",
            "after23NewDay": 1, "lateZiHourUseNextDay": 1,
        });
        let result = predict_method("chart12", &request, || unreachable!()).unwrap();
        let chart = &result["chart"]["chart"];
        let object_longitude = |id| {
            chart["objects"].as_array().unwrap().iter()
                .find(|object| object["id"] == id).unwrap()["lon"].as_f64().unwrap()
        };
        assert_eq!(object_longitude("Ceres"), 31.954856190735654);
        assert_eq!(object_longitude("Vesta"), 240.9814254988122);
        assert_eq!(chart["antiscias"], json!({"antiscia": [], "cantiscia": [
            ["Moon", "Pluto", 0.5160567162679399],
            ["Jupiter", "Ceres", 0.9404108985312405],
            ["Vesta", "MoonSun", 0.5484520827552615],
        ]}));
    }
}

pub fn predict_method(
    method: &str,
    params: &Value,
    today: impl FnOnce() -> (i64, i64, i64),
) -> Result<Value, String> {
    match method {
        "chart12" | "chart13" => divisional_workbench_chart(method, params),
        "ephemeris"
        | "ephemeris_events"
        | "ephemeris_observations"
        | "transit_window"
        | "progressions"
        | "jaynesprog"
        | "agepoint"
        | "great_conjunctions"
        | "michon"
        | "neroman"
        | "bezzafigure"
        | "jayprofection"
        | "timelords"
        | "chartdetails"
        | "planet_cycles"
        | "barbault"
        | "eclipse_detail"
        | "harmonic"
        | "draconic"
        | "relocation"
        | "relative_score"
        | "relative_score_auto"
        | "relative_compare"
        | "transformchart"
        | "zodiacsystems"
        | "zhufang" => xuanyu_western::astro_direction_swiss_original::calculate(method, params),
        // 返照保留契约入口；弧法和小限使用完整的原生参数归一化。
        "solar_return" => contract_kind("solarreturn", params, TARGET_MOMENT, today()),
        "lunar_return" => contract_kind("lunarreturn", params, TARGET_MOMENT, today()),
        "profection" => {
            crate::astro_predictive::profection_native(params).map_err(|e| format!("{e:?}"))
        }
        // 参考 `webpredictsrv.py:241-269`：`solararc` 的 `asporb` 缺省 **1**（其余端点 -1），
        // 契约层 `solararc`/`planetaryarc` 已按 1 口径实现（`astro_predictive.rs:595-600`）。
        "solar_arc" => {
            crate::astro_predictive::arc_native(params, false).map_err(|e| format!("{e:?}"))
        }
        "planetary_arc" => {
            crate::astro_predictive::arc_native(params, true).map_err(|e| format!("{e:?}"))
        }
        // `solar_lunar_return` 是同一族的两用入口（`returnType` ∈ solar/lunar）。
        "solar_lunar_return" => {
            crate::astro_predictive::return_native(params).map_err(|e| format!("{e:?}"))
        }
        // `transits` = 参考 `/predict/givenyear`（`webpredictsrv.py:152-196`）：
        // 给定时点直接建盘 + `dirChart`，**不是** `astro_direction_swiss_original` 的行运窗口搜索。
        // 参考侧 `targetDate` 只用于 `solararc`/`planetaryarc` 一类目标盘，见
        // `PredictiveController.java:174-178 applyTargetArgs`。
        "transits" => crate::astro_predictive::givenyear(params).map_err(|error| match error {
            // `ContractError` 只有 `Debug`（`rust/xuanyu-contract/src/lib.rs:21-26`），按语义拆成两句。
            crate::ContractError::InvalidInput => {
                "参数非法：transits 需要 datetime（YYYY-MM-DD HH:MM:SS）".to_string()
            }
            crate::ContractError::Engine(message) => message,
        }),
        "term_distributions" => xuanyu_western::astro_term_distributions_original::compute(params),
        // 回归轴使用原版年度种子及取整后的返照盘。
        "returns" => crate::astro_predictive::return_timeline(params).map_err(|e| format!("{e:?}")),
        // 波斯向运 = 参考 `/predict/persianchart`（`AstroPersianDirected.js:296`）。
        // 契约函数吃**扁平**入参（`datetime` 必填 + `rateKey/direction/asporb/nodeRetrograde`），
        // 与 `/predict/persianchart` 端点同一个实现，故这里不再另写算法。
        "persianchart" => {
            crate::astro_predictive::persianchart(params).map_err(|error| match error {
                crate::ContractError::InvalidInput => {
                    "参数非法：persianchart 需要 datetime（YYYY-MM-DD HH:MM:SS）".to_string()
                }
                crate::ContractError::Engine(message) => message,
            })
        }
        "pd_sky_geometry" => xuanyu_western::astro_primary_sky_geometry::compute(params),
        "pd_poles" => xuanyu_western::astro_primary_poles_original::compute(params),
        "primary_directed_chart" => {
            if params.get("eventArc").is_none() && params.get("datetime").is_some() {
                crate::astro_predictive::primary_directed_chart(params).map_err(|error| match error
                {
                    crate::ContractError::InvalidInput => "参数非法：缺少必要输入".to_string(),
                    crate::ContractError::Engine(message) => message,
                })
            } else {
                xuanyu_western::astro_primary_event_chart::compute(params)
            }
        }
        // 金标 `predict-native` 的 `primary_direction`：旧 Spring 只回 `{pd:[...]}`。
        // 引擎内部叫 `pdlist`（`astro_primary_direction_original.rs` 产出），端点层改名并裁掉
        // 诊断键（count/projection/pdTimeKey/zodiacal/siderealAyanamsa/ayanamsaValue/scope/limitations）
        // —— 这些不是端点契约（金标 `/Result` 只有 `pd`）。`/predict/pd` 与 `pc_operations`
        // 仍直接吃 `pdlist`，不经本函数（见 `predict_pd`），故不受影响。
        "primary_direction" => xuanyu_western::astro_primary_direction_original::compute(params)
            .map(|value| json!({"pd": value.get("pdlist").cloned().unwrap_or_else(|| json!([]))})),
        other => xuanyu_western::astro_predictive_original::calculate(other, params),
    }
}
