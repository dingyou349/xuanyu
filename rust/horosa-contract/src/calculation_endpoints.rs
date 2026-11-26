//! Calculation endpoints shared by the HTTP service and the browser engine.

use serde_json::{json, Value};

pub fn pc_operations(request: &Value, calculated_at: &str) -> (u16, Value) {
    let operation = request
        .get("operation")
        .and_then(Value::as_str)
        .unwrap_or("");
    if !matches!(
        operation,
        "astro.chart"
            | "astro.germany"
            | "astro.relative"
            | "astro.relative.chart"
            | "astro.analysis"
            | "calendar.jdn-date"
            | "calendar.jdn-num"
    ) {
        return (
            400,
            json!({"code":"INVALID_INPUT","message":"operation 不在允许列表"}),
        );
    }
    if request.get("version").and_then(Value::as_u64) != Some(1) {
        return (
            400,
            json!({"code":"INVALID_INPUT","message":"version 必须为 1"}),
        );
    }
    let params = request.get("params").cloned().unwrap_or_else(|| json!({}));
    let result =
        match operation {
            // PC 通道的 `astro.chart` 就是旧 Java `ChartController#chart` 的整段装配（27 键 chart +
            // `LifeMasterDeg74` + `nongli` + `predictives` + `predict.PlanetSign`），契约层已有逐字移植
            // `crate::kinds::c_python_core::astrology::astrology_flat`；旧实现走的是
            // `compute_western_chart`（只 6 键 chart、无 LifeMasterDeg74），26/28 例由此整段判红。
            "astro.chart" => crate::kinds::c_python_core::astrology::astrology_flat(&params)
                .map_err(|error| match error {
                    crate::ContractError::InvalidInput => "INVALID_INPUT".to_string(),
                    crate::ContractError::Engine(message) => message,
                }),
            "astro.germany" => {
                crate::kinds::c_python_core::germany::germany_flat(&params).map_err(|error| {
                    match error {
                        crate::ContractError::InvalidInput => "INVALID_INPUT".to_string(),
                        crate::ContractError::Engine(message) => message,
                    }
                })
            }
            "astro.relative" if params.get("relative").and_then(Value::as_i64) == Some(1) => {
                crate::kinds::c_python_core::composite::composite_flat(&params).map_err(|error| {
                    match error {
                        crate::ContractError::InvalidInput => "INVALID_INPUT".to_string(),
                        crate::ContractError::Engine(message) => message,
                    }
                })
            }
            "astro.relative" if params.get("relative").and_then(Value::as_i64) == Some(2) => {
                crate::kinds::c_python_core::synastry::synastry_flat(&params).map_err(|error| {
                    match error {
                        crate::ContractError::InvalidInput => "INVALID_INPUT".to_string(),
                        crate::ContractError::Engine(message) => message,
                    }
                })
            }
            "astro.relative" => Err("只支持组合盘或影响盘".to_string()),
            "astro.relative.chart" => {
                crate::astro_relative::relative_chart_flat(&params).map_err(|error| match error {
                    crate::ContractError::InvalidInput => "INVALID_INPUT".to_string(),
                    crate::ContractError::Engine(message) => message,
                })
            }
            "astro.analysis" => horosa_western::astroextra_java::analyze_chart(&params),
            "calendar.jdn-date" => horosa_bazi::calendar_engine::compute_jdn_date_pc(&params),
            "calendar.jdn-num" => horosa_bazi::calendar_engine::compute_jdn_num(&params),
            _ => unreachable!(),
        };
    let mut result = match result {
        Ok(value) => value,
        Err(error) => return (400, json!({"code":"INVALID_INPUT","message":error})),
    };
    if operation == "astro.chart" {
        horosa_ephe::java_json::chart_result(&mut result);
    }
    (
        200,
        json!({
            "version": 1,
            "operation": operation,
            "input": params,
            "response": {"ResultCode": 0, "Result": result},
            "coreVersion": "horosa-rust-pc-0.3",
            "receivedAt": calculated_at,
        }),
    )
}

/// Original `/predict/dice` (flat request body, like the Python CherryPy
/// endpoint). Missing/invalid input → 400 `INVALID_INPUT`; never a sample chart.
pub fn predict_pd(body: &Value) -> (u16, Value) {
    let mut params = body.clone();
    if let (Some(target), Some(pd)) = (
        params.as_object_mut(),
        body.get("pd").and_then(Value::as_object),
    ) {
        for (key, value) in pd {
            target.insert(key.clone(), value.clone());
        }
        target.remove("pd");
    }
    // 经纬度必须先在端点层量化成旧 Java 口径（`PredictiveController.java:58-64`：
    // `coordinate(n,"latitude",90)` 取十进制度后 `ModuleArguments.direction(lat,true)` 转 `39n54`）。
    // 不做这一步时 b08/b09/b10 三例会整体偏：`-33.87` 进引擎是 -33.87，而金标是 `33s52`=-33.86667，
    // 1/60° 的差会把每条主限弧和日期都推偏（实测 8 条/例），且不是 ulp 噪声。
    if let Some(map) = params.as_object_mut() {
        for (long_key, short_key, is_lat) in
            [("latitude", "lat", true), ("longitude", "lon", false)]
        {
            if map.get(short_key).is_none() {
                if let Some(value) = map.get(long_key).and_then(Value::as_f64) {
                    if value.is_finite() {
                        map.insert(
                            short_key.to_string(),
                            json!(crate::java_direction(value, is_lat)),
                        );
                    }
                }
            }
        }
    }
    match horosa_western::astro_primary_direction_original::compute(&params) {
        Ok(value) => {
            let pd = value.get("pdlist").cloned().unwrap_or_else(|| json!([]));
            (200, json!({"ResultCode": 0, "Result": {"pd": pd}}))
        }
        Err(error) => (400, json!({"code":"INVALID_INPUT","message":error})),
    }
}

const LOCAL_OPTIONS: [(&str, [&str; 2]); 4] = [
    ("cangVersion", ["common", "fenye"]),
    ("fenyeVersion", ["common", "fajue"]),
    ("tianyiSchool", ["xieji", "ziping"]),
    ("dayunPrecision", ["precise", "integer"]),
];

fn invalid() -> (u16, Value) {
    (
        400,
        json!({"code":"INVALID_INPUT","message":"请求参数不正确"}),
    )
}

pub fn bazi_workbench(
    body: &Value,
    calculated_at: &str,
    current_year: i32,
    legacy_calculate: impl FnOnce(&Value) -> (u16, Value),
) -> (u16, Value) {
    if body["kind"] != "bazi" {
        return invalid();
    }
    // Validate the shared birth fields and legacy options with the existing contract.
    // The workbench additionally accepts the four local-assembler options.
    let mut legacy = body.clone();
    if let Some(options) = legacy["params"]
        .get_mut("options")
        .and_then(Value::as_object_mut)
    {
        for (key, allowed) in LOCAL_OPTIONS {
            if let Some(value) = options.remove(key) {
                if !value.as_str().is_some_and(|value| allowed.contains(&value)) {
                    return invalid();
                }
            }
        }
    }
    let Ok(validated) = crate::validate(&legacy) else {
        return invalid();
    };
    if validated.options.get("ad").and_then(Value::as_i64) == Some(0) {
        return legacy_calculate(&legacy);
    }
    let original = &body["params"];
    let mut workbench = original.clone();
    if workbench["options"].get("timeAlg").is_none() {
        workbench["options"]["timeAlg"] = json!(0);
    }
    match horosa_bazi::bazi_ui::compute_bazi_workbench_at_year(&workbench, current_year) {
        // The reference frontend also resorts to its legacy calculation for dates
        // outside the lunar assembler's domain.
        Err(_) => legacy_calculate(&legacy),
        Ok(result) => (
            200,
            json!({
                "kind": "bazi",
                "name": body["name"],
                "params": original,
                "coreVersion": "rust-engine",
                "result": result,
                "calculatedAt": calculated_at,
            }),
        ),
    }
}

pub fn chart_rpc(body: &Value) -> (u16, Value) {
    let Some(object) = body.as_object() else {
        return (
            400,
            json!({"code":"INVALID_INPUT","message":"chart_rpc 请求必须是 JSON 对象"}),
        );
    };
    let action = object
        .get("action")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let Some(action) = action else {
        return (
            400,
            json!({"code":"INVALID_INPUT","message":"chart_rpc 请求缺少 action"}),
        );
    };
    if !horosa_shusuan::supports_chart_rpc(action) {
        return (
            400,
            json!({"code":"INVALID_INPUT","message":format!("未知 chart_rpc action：{action}")}),
        );
    }
    let payload = object.get("payload").cloned().unwrap_or(Value::Null);
    match horosa_shusuan::chart_rpc(action, Some(payload)) {
        Ok(value) => (200, value),
        Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
    }
}

/// Calculation-only prediction routes with no native runtime dependency.
pub fn predict_local(
    endpoint: &str,
    params: &Value,
    local_today: impl FnOnce() -> (i64, i64, i64),
    now_utc: impl FnOnce() -> chrono::NaiveDateTime,
) -> Option<(u16, Value)> {
    if endpoint.starts_with("tarot/") {
        return Some(tarot(endpoint, params));
    }
    if endpoint.starts_with("dunjia/") {
        return Some(qimen(endpoint, params));
    }
    Some(match endpoint {
        "chart3d" => chart3d(params),
        "liuyao/pan" => {
            let yaos_arr = params.get("yaos").and_then(Value::as_array);
            let mut yaos = [1u8; 6];
            if let Some(arr) = yaos_arr {
                for (i, v) in arr.iter().take(6).enumerate() {
                    yaos[i] = v.as_u64().unwrap_or(1) as u8;
                }
            }
            let moving_arr = params.get("moving").and_then(Value::as_array);
            let moving: Vec<usize> = moving_arr
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_u64)
                        .map(|x| x as usize)
                        .collect()
                })
                .unwrap_or_default();
            let day_gan = params.get("dayGan").and_then(Value::as_str).unwrap_or("甲");
            let pan =
                crate::domains::divination::liuyao::compute_liuyao_pan(yaos, &moving, day_gan);
            (200, json!({"ResultCode": 0, "Result": pan}))
        }
        "liuren/full" => {
            let day_gan = params.get("dayGan").and_then(Value::as_str).unwrap_or("甲");
            let day_zhi = params.get("dayZhi").and_then(Value::as_str).unwrap_or("子");
            let yue_jiang = params
                .get("yueJiang")
                .and_then(Value::as_str)
                .unwrap_or("寅");
            let shi_zhi = params.get("shiZhi").and_then(Value::as_str).unwrap_or("申");
            let is_diurnal = params
                .get("isDiurnal")
                .and_then(Value::as_bool)
                .unwrap_or(true);
            let engine = crate::domains::divination::liuren::LiuRenEngine::new(
                day_gan, day_zhi, yue_jiang, shi_zhi, is_diurnal,
            );
            let pan = engine.compute();
            (200, json!({"ResultCode": 0, "Result": pan}))
        }
        "fengshui/xuankong" => {
            let yun = params.get("yun").and_then(Value::as_u64).unwrap_or(9) as usize;
            let zuo_shan = params
                .get("zuoShan")
                .and_then(Value::as_str)
                .unwrap_or("子");
            let xiang_shan = params
                .get("xiangShan")
                .and_then(Value::as_str)
                .unwrap_or("午");
            match crate::domains::divination::fengshui::calculate_xuankong_feixing(
                yun, zuo_shan, xiang_shan,
            ) {
                Ok(pan) => (200, json!({"ResultCode": 0, "Result": pan})),
                Err(msg) => (400, json!({"code": "INVALID_INPUT", "message": msg})),
            }
        }
        "fengshui/name-position" => {
            let benming = params
                .get("benmingGua")
                .and_then(Value::as_str)
                .unwrap_or("乾");
            let room = params
                .get("roomGua")
                .and_then(Value::as_str)
                .unwrap_or("乾");
            let res = crate::domains::divination::fengshui::evaluate_name_position(benming, room);
            (200, json!({"ResultCode": 0, "Result": res}))
        }
        "sanshi/united" => {
            let day_gan = params.get("dayGan").and_then(Value::as_str).unwrap_or("");
            let day_zhi = params.get("dayZhi").and_then(Value::as_str).unwrap_or("");
            let yue_jiang = params.get("yueJiang").and_then(Value::as_str).unwrap_or("");
            let shi_zhi = params.get("shiZhi").and_then(Value::as_str).unwrap_or("");
            let is_diurnal = params.get("isDiurnal").and_then(Value::as_bool);
            let default_req = json!({
                "kind": "qimen",
                "name": "sanshi",
                "params": {
                    "date": params.get("date").and_then(Value::as_str).unwrap_or("2024-04-10"),
                    "time": params.get("time").and_then(Value::as_str).unwrap_or("12:00:00"),
                    "zone": params.get("zone").and_then(Value::as_str).unwrap_or("+08:00"),
                    "latitude": params.get("latitude").and_then(Value::as_f64).unwrap_or(39.9),
                    "longitude": params.get("longitude").and_then(Value::as_f64).unwrap_or(116.4),
                    "gender": params.get("gender").and_then(Value::as_str).unwrap_or("male"),
                    "hsys": 0,
                    "zodiacal": 0
                }
            });
            let req_obj = params.get("qimenRequest").unwrap_or(&default_req);
            let validated = match crate::validate(req_obj) {
                Ok(v) => v,
                Err(e) => {
                    return Some((
                        400,
                        json!({"code":"INVALID_INPUT","message":format!("{e:?}")}),
                    ))
                }
            };
            match crate::domains::divination::sanshi::calculate_sanshi_united(
                &validated,
                local_today(),
                day_gan,
                day_zhi,
                yue_jiang,
                shi_zhi,
                is_diurnal,
            ) {
                Ok(pan) => (200, json!({"ResultCode": 0, "Result": pan})),
                Err(crate::ContractError::InvalidInput) => (
                    400,
                    json!({"code":"INVALID_INPUT","message":"三式四柱或月将参数无效"}),
                ),
                Err(e) => (
                    500,
                    json!({"code": "ENGINE_ERROR", "message": format!("{e:?}")}),
                ),
            }
        }
        "lingqijing/pan" => match horosa_qimen::lingqi_engine::compute_lingqi(params) {
            Ok(value) => (
                200,
                json!({"ResultCode":0,"Result":value,"completeLingqiAvailable":false}),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        },
        "western/timing/compute" => {
            let method = match params.get("method").and_then(Value::as_str) {
                Some(method) if !method.is_empty() => method,
                _ => {
                    return Some((
                        400,
                        json!({"code":"INVALID_INPUT","message":"Western time lord technique method missing"}),
                    ))
                }
            };
            match horosa_western::western_time_lords::compute_western_time_lord(method, params) {
                Ok(value) => (
                    200,
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeWesternTimingAvailable": false,
                    }),
                ),
                Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
            }
        }
        "qizheng/natal" => {
            match horosa_qizheng::qizheng_natal::compute(params) {
                Ok(result) => {
                    // 与引擎自报一致：完整命盘仍缺庙旺/化曜/格局/大限时为 false；
                    // 神煞与四柱已真实交付，不能再在信封层写死 false。
                    let complete = result
                        .get("completeQizhengNatalAvailable")
                        .and_then(Value::as_bool)
                        .unwrap_or(false);
                    (
                        200,
                        json!({
                            "ResultCode": 0,
                            "Result": result,
                            "completeQizhengNatalAvailable": complete,
                        }),
                    )
                }
                Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
            }
        }
        "india/chart" => {
            match horosa_india::india_engine::compute_india_chart_from_utc(params, now_utc()) {
                Ok(value) => (200, json!({"ResultCode":0,"Result":value})),
                Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
            }
        }
        "mingother/cetian/ai-mount" => match crate::cetian_mount::compute(params) {
            Ok(value) => (200, json!({"ResultCode":0,"Result":value})),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        },
        "mingother/xianqin/main" => {
            match crate::kinds::b_vendor_python::xianqin::xianqin_native(params) {
                Ok(value) => (200, json!({"ResultCode":0,"Result":value})),
                Err(crate::ContractError::InvalidInput) => (
                    400,
                    json!({"code":"INVALID_INPUT","message":"演禽主命盘需要有效的日期、时间、时区和性别"}),
                ),
                Err(crate::ContractError::Engine(message)) => {
                    (500, json!({"code":"ENGINE_ERROR","message":message}))
                }
            }
        }
        "mingother/tieban/main" => {
            match crate::kinds::b_vendor_python::tieban::tieban_native(params) {
                Ok(value) => (200, json!({"ResultCode":0,"Result":value})),
                Err(crate::ContractError::InvalidInput) => (
                    400,
                    json!({"code":"INVALID_INPUT","message":"铁板主盘的出生资料、四柱或亲属年份无效"}),
                ),
                Err(crate::ContractError::Engine(message)) => {
                    (500, json!({"code":"ENGINE_ERROR","message":message}))
                }
            }
        }
        "western/classical/compute" => {
            let method = match params.get("method").and_then(Value::as_str) {
                Some(method) if !method.is_empty() => method,
                _ => {
                    return Some((
                        400,
                        json!({"code":"INVALID_INPUT","message":"Western classical method missing"}),
                    ))
                }
            };
            let result = if method == "all" {
                horosa_western::western_classical_degrees::compute_all(params)
            } else {
                horosa_western::western_classical_degrees::compute(method, params)
            };
            match result {
                Ok(value) => (
                    200,
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeWesternClassicalAvailable": false,
                    }),
                ),
                Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
            }
        }
        "western/derived/compute" => {
            let method = match params.get("method").and_then(Value::as_str) {
                Some(method) if !method.is_empty() => method,
                _ => {
                    return Some((
                        400,
                        json!({"code":"INVALID_INPUT","message":"Western derived method missing"}),
                    ))
                }
            };
            match horosa_western::western_six_techniques::compute(method, params) {
                Ok(value) => (
                    200,
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeWesternDerivedAvailable": false,
                    }),
                ),
                Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
            }
        }
        "qizheng/guolao/compute" => {
            let method = match params.get("method").and_then(Value::as_str) {
                Some(method) if !method.is_empty() => method,
                _ => {
                    return Some((
                        400,
                        json!({"code":"INVALID_INPUT","message":"Guolao method missing"}),
                    ))
                }
            };
            match horosa_qizheng::qizheng_guolao_ancient::compute(method, params) {
                Ok(value) => (
                    200,
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeQizhengAvailable": false,
                    }),
                ),
                Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
            }
        }
        "astroextra/transitevents" => {
            match horosa_india::india_transit_events_v314::compute_transit_events(params) {
                Ok(value) => (200, json!({"ResultCode":0,"Result":value})),
                Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
            }
        }
        _ => return None,
    })
}

pub fn predict_dice(request: &Value) -> (u16, Value) {
    match horosa_western::dice_chart::compute(request) {
        Ok(result) => (200, result),
        // `dice_chart` prefixes request/validation failures with "dice: ";
        // anything else is a real engine failure and must not masquerade as 400.
        Err(message) if message.starts_with("dice: ") => {
            (400, json!({"code":"INVALID_INPUT","message":message}))
        }
        Err(message) => (500, json!({"code":"ENGINE_ERROR","message":message})),
    }
}

pub fn predict_persianchart(body: &Value) -> (u16, Value) {
    match crate::astro_predictive::persianchart(body) {
        Ok(result) => (200, json!({"ResultCode": 0, "Result": result})),
        Err(error) => {
            let msg = match error {
                crate::ContractError::InvalidInput => "INVALID_INPUT".to_string(),
                crate::ContractError::Engine(m) => m,
            };
            (400, json!({"code": "INVALID_INPUT", "message": msg}))
        }
    }
}

pub fn liureng_runyear(body: &Value) -> (u16, Value) {
    match horosa_cnyibu::liureng_runyear::compute(body) {
        Ok(result) => {
            let age = result.get("age").cloned().unwrap_or(Value::Null);
            let age_cycle = result.get("ageCycle").cloned().unwrap_or(Value::Null);
            let year = result.get("year").cloned().unwrap_or(Value::Null);
            (
                200,
                json!({
                    "ResultCode": 0,
                    "Result": result,
                    "age": age,
                    "ageCycle": age_cycle,
                    "year": year,
                }),
            )
        }
        Err(error) => (400, json!({"code": "INVALID_INPUT", "message": error})),
    }
}

// The pure rule engine retains historical source fallback semantics. Public
// requests require real anchor coordinates before reporting a successful chart.
fn validate_moira_chart(chart_obj: &Value) -> Result<(), String> {
    let chart = chart_obj.get("chart").unwrap_or(chart_obj);
    let points = chart
        .get("objects")
        .and_then(Value::as_array)
        .ok_or("七政 Moira 需要真实命盘星位")?;
    let mut selected = std::collections::HashMap::new();
    for point in points {
        if let Some(id) = point.get("id").and_then(Value::as_str) {
            selected.insert(id, point);
        }
    }
    if !(selected.contains_key("Asc") || selected.contains_key("LifeMasterDeg74"))
        || !selected.contains_key("Moon")
    {
        return Err("七政 Moira 缺少真实命度或身度星位".to_owned());
    }
    let ecliptic = chart.get("displayCoord").and_then(Value::as_str) == Some("ecliptic");
    const IDS: [&str; 13] = [
        "Asc",
        "LifeMasterDeg74",
        "Sun",
        "Moon",
        "Mercury",
        "Venus",
        "Mars",
        "Jupiter",
        "Saturn",
        "North Node",
        "South Node",
        "Purple Clouds",
        "Dark Moon",
    ];
    fn finite(value: Option<&Value>) -> bool {
        value
            .and_then(|value| match value {
                Value::Number(number) => number.as_f64(),
                Value::String(text) => text.trim().parse::<f64>().ok(),
                _ => None,
            })
            .is_some_and(f64::is_finite)
    }
    const SIGNS: [&str; 12] = [
        "Aries",
        "Taurus",
        "Gemini",
        "Cancer",
        "Leo",
        "Virgo",
        "Libra",
        "Scorpio",
        "Sagittarius",
        "Capricorn",
        "Aquarius",
        "Pisces",
    ];
    for id in IDS {
        let Some(point) = selected.get(id) else {
            continue;
        };
        let coordinate = if ecliptic && point.get("lon").is_some() {
            point.get("lon")
        } else {
            point.get("ra").or_else(|| point.get("lon"))
        };
        let valid = match coordinate {
            Some(value) => finite(Some(value)),
            None => {
                point
                    .get("sign")
                    .and_then(Value::as_str)
                    .is_some_and(|sign| SIGNS.contains(&sign))
                    && finite(point.get("signlon"))
            }
        };
        if !valid {
            return Err(format!("七政 Moira 星位坐标无效：{id}"));
        }
    }
    Ok(())
}

pub fn qizheng_moira(body: &Value) -> (u16, Value) {
    let chart_obj = body.get("chartObj").unwrap_or(body);
    if let Err(message) = validate_moira_chart(chart_obj) {
        return (400, json!({"code":"INVALID_INPUT","message":message}));
    }
    let default_params = json!({});
    let params = body
        .get("params")
        .filter(|value| value.is_object())
        .unwrap_or(&default_params);
    let transit_chart_obj = body
        .get("transitChartObj")
        .filter(|value| value.is_object());
    let transit_params = body.get("transitParams").filter(|value| value.is_object());
    match horosa_qizheng::qizheng_moira::analyze(
        chart_obj,
        params,
        transit_chart_obj,
        transit_params,
    ) {
        Ok(result) => (200, json!({"ResultCode": 0, "Result": result})),
        Err(error) => (400, json!({"code": "INVALID_INPUT", "message": error})),
    }
}

// 3D 星盘/天文馆：同一 endpoint 有两条真实形状，按入参形状分派（不许混出键集）。
//
// ① Spring 旧口径（端点金标 b01-geo24 / b01-helio96 / b08-geo24）：扁平入参
//    `{date,time,zone,lat,lon,center,includeMoon,orbitSamples}`，回包恒为 7 键
//    `{center,jd,eps,includeMoon,bodies,aspects,orbits}`（`chart3d_legacy::compute`，
//    与 `/calculate` kind=chart3d 同一实现）。
// ② 移动端天文馆（frontend `platform/planetarium/planetariumState.ts` 传
//    `options:{center,includeMoon}`，浏览器 `POST /api/v1/predict/native` 同一通道）：
//    需要南北交点与北斗七星，只有 `chart3d_state::compute` 出（legacy 7 键不含）。
//
// 判据只用「有没有 options 段」这一个入参形状事实，不猜调用方；两条分支都不增删对方键。
fn chart3d(params: &Value) -> (u16, Value) {
    if params.get("options").map(Value::is_object).unwrap_or(false) {
        return match horosa_western::chart3d_state::compute(params) {
            Ok(value) => (
                200,
                json!({"ResultCode":0,"Result":value,"completeModuleAvailable":false}),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }
    // 信封只出 {ResultCode, Result}：Spring 旧口径回包没有 completeModuleAvailable，
    // 多一个键在端点回放里就是 unexpected key（增键=改契约）。
    match horosa_western::chart3d_legacy::compute_java(params) {
        Ok(value) => (200, json!({"ResultCode":0,"Result":value})),
        Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
    }
}

// 塔罗：与 Tauri `universal_backend_rpc` 的 tarot/* 分支共用 horosa-tarot
// 引擎与同一信封（ResultCode/Result/fullReadingAvailable）。前端消费的
// 7 个端点与 10 个 internal 端点（调试/金标用）均由本服务真实产出；
// internal 仅表示前端尚未接线，不代表能力缺失。
fn tarot(endpoint: &str, params: &Value) -> (u16, Value) {
    // 原版 StarQue `tarot/verdict.js` 分支自身已是 {ResultCode, Result, source}
    // 信封，与 Tauri 一样直接返回，不再二次包裹。
    if endpoint == "tarot/verdict" {
        return match horosa_tarot::tarot_verdict_engine::compute_tarot_verdict(params) {
            Ok(value) => (200, value),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }
    let result = match endpoint {
        "tarot/complete-core-reading" => {
            horosa_tarot::tarot_reading_envelope::native_full_envelope(params)
        }
        "tarot/bota-full-report" => {
            horosa_tarot::tarot_bota_report::native_bota_full_report(params)
        }
        "tarot/etteilla-full-report" => {
            horosa_tarot::tarot_etteilla_report::native_etteilla_full_report(params)
        }
        "tarot/oracle36-full-report" => {
            horosa_tarot::tarot_oracle36_report::native_oracle36_full_report(params)
        }
        "tarot/oracle52-full-report" => {
            horosa_tarot::tarot_oracle52_report::native_oracle52_full_report(params)
        }
        "tarot/historical-full-report" => {
            horosa_tarot::tarot_historical_report::native_historical_full_report(params)
        }
        "tarot/historical-reading" => {
            horosa_tarot::tarot_historical_engine::historical_reading(params)
        }
        "tarot/continental-reading" => {
            horosa_tarot::tarot_continental_engine::continental_reading(params)
        }
        // internal：有真实引擎与金标、前端零消费者的 10 个端点（除 verdict 外
        // 统一 ResultCode/Result/fullReadingAvailable:false 信封，与 Tauri 一致）。
        "tarot/etteilla-reading" => horosa_tarot::tarot_etteilla_engine::etteilla_reading(params),
        "tarot/oracle52-reading" => {
            horosa_tarot::tarot_oracle52_engine::compute_oracle52_reading(params)
        }
        "tarot/oracle36-reading" => {
            horosa_tarot::tarot_oracle36_engine::compute_oracle36_reading(params)
        }
        "tarot/marseille-pairs" => {
            horosa_tarot::tarot_pair_engine::compute_native_pair_reading(params)
        }
        "tarot/timing" => horosa_tarot::tarot_timing_engine::compute_native_timing(params),
        "tarot/opening-of-key" => {
            horosa_tarot::tarot_opening_engine::compute_opening_of_key(params)
        }
        "tarot/card-meaning" => horosa_tarot::tarot_meaning_engine::compute_card_meaning(params),
        "tarot/reading-core" => horosa_tarot::tarot_draw_engine::compute_tarot_reading_core(params),
        "tarot/spread-draw" => horosa_tarot::tarot_draw_engine::compute_tarot_spread_draw(params),
        _ => {
            return (
                403,
                json!({"code":"FORBIDDEN","message":"endpoint 不在预测白名单"}),
            );
        }
    };
    match result {
        Ok(value) => (
            200,
            json!({
                "ResultCode": 0,
                "Result": value,
                "fullReadingAvailable": matches!(endpoint, "tarot/bota-full-report" | "tarot/historical-full-report"),
            }),
        ),
        // 引擎目前所有 tarot 失败均为输入/牌组/牌阵校验失败，按 400 返回；
        // 真正的内部故障由 axum 捕获为 500，不会被伪装成 200。
        Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
    }
}

// 奇门：原版 dunjia/* native 分支，与 Tauri universal_backend_rpc 同引擎同信封。
fn qimen(endpoint: &str, params: &Value) -> (u16, Value) {
    let result =
        match endpoint {
            "dunjia/native-five-families-from-birth" => {
                horosa_qimen::qimen_native_birth::calculate_birth(params).map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "nativeFiveFamiliesBirthToJuAndNinePalaces": true,
                        "fullQimenModuleAvailable": false,
                    })
                })
            }
            "dunjia/native-five-families-composed" => {
                horosa_qimen::qimen_native_planes::from_source_calendar(params).map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "nativeFivePublicFamiliesYuanJuAndNinePalacesAvailable": true,
                        "fullQimenModuleAvailable": false,
                    })
                })
            }
            "dunjia/native-nine-planes" => horosa_qimen::qimen_native_planes::calculate(params)
                .map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "nativeNinePalaceCoreAvailable": true,
                        "fullQimenModuleAvailable": false,
                    })
                }),
            "dunjia/settings-source-native" => horosa_qimen::qimen_settings_source::rpc(params)
                .map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "fullQimenModuleAvailable": false,
                    })
                }),
            "dunjia/fa-p1-original-native" => horosa_qimen::qimen_fa_p1_original::compute(params)
                .map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "fullQimenModuleAvailable": false,
                    })
                }),
            _ => {
                return (
                    403,
                    json!({"code":"FORBIDDEN","message":"endpoint 不在预测白名单"}),
                )
            }
        };
    match result {
        Ok(value) => (200, value),
        Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
    }
}
