//! Shared technique RPC for the native service and the standalone browser.
use crate::calculation_endpoints::{liureng_runyear, predict_persianchart, qizheng_moira};
use crate::{fenzhi_season, reference_techniques};
use serde_json::{json, Value};

pub fn calculate(
    request: &Value,
    today: impl Fn() -> (i64, i64, i64),
    now_utc: impl FnOnce() -> chrono::NaiveDateTime,
) -> (u16, Value) {
    let endpoint = request
        .get("endpoint")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim_start_matches('/');
    // 网页短路由和带来源的端点使用同一套择日请求归一化与回包。
    let endpoint = match endpoint {
        "electionscan/scan" => "reference/python/electionscan/scan",
        "electionscan/explain" => "reference/python/electionscan/explain",
        "electionscan/conditiontypes" => "reference/python/electionscan/conditiontypes",
        "indiaelectionscan/scan" => "reference/python/indiaelectionscan/scan",
        "indiaelectionscan/explain" => "reference/python/indiaelectionscan/explain",
        "indiaelectionscan/conditiontypes" => "reference/python/indiaelectionscan/conditiontypes",
        _ => endpoint,
    };
    let params = request.get("params").cloned().unwrap_or_else(|| json!({}));
    if let Some(result) = reference_techniques::dispatch(endpoint, &params) {
        return reference_techniques::envelope(endpoint, result);
    }
    if let Some(result) = crate::calculation_endpoints::predict_local(
        endpoint, &params, &today, now_utc,
    ) {
        return result;
    }
    if !matches!(
        endpoint,
        "astro_predictive_native" | "astroextra/ephemeris" | "astroextra/analysis"
        | "astroextra/progressions" | "astroextra/transitevents" | "astroextra/babylontables" | "astroextra/mundanecycles" | "jieqi/24-real-swiss" | "jieqi/season-real-swiss"
        | "chart3d"
        | "location/acg" | "location/acgpoint" | "location/acgevent"
        | "qizheng/natal" | "qizheng/election/explain-at" | "qizheng/election/scan-partial"
        | "qizheng/election/interval-kernel" | "qizheng/election/snapshot"
        | "qizheng/election/minute-rows" | "qizheng/election/mansion-kernel"
        | "qizheng/guolao/compute"
        | "western/classical/compute" | "western/derived/compute"
        | "dunjia/native-five-families-from-birth" | "dunjia/native-five-families-composed"
        | "dunjia/native-nine-planes" | "dunjia/settings-source-native"
        | "dunjia/fa-p1-original-native"
        | "fengshui/three-original-native"
        | "tarot/etteilla-reading" | "tarot/oracle52-reading" | "tarot/oracle36-reading"
        | "tarot/marseille-pairs" | "tarot/timing" | "tarot/opening-of-key"
        | "tarot/card-meaning" | "tarot/verdict" | "tarot/reading-core"
        | "tarot/spread-draw"
        | "common/gong12" | "common/gong12gods"
        | "india/chart"
        | "tarot/complete-core-reading" | "tarot/bota-full-report"
        | "tarot/etteilla-full-report" | "tarot/oracle36-full-report"
        | "tarot/oracle52-full-report" | "tarot/historical-reading"
        | "tarot/continental-reading" | "tarot/historical-full-report"
        | "lingqijing/pan"
        | "mingother/cetian/full-chart" | "mingother/cetian/ai-mount" | "mingother/xianqin/main" | "mingother/tieban/main"
        | "mingother/cetian/lunar-core" | "mingother/cetian/natal-core"
        | "mingother/cetian/yiyu"
        | "cnyibu/feigong-original-native" | "cnyibu/guice-full-pan-native"
        | "cnyibu/guice-complete-native" | "cnyibu/interpretation-history"
        | "trad/source-multi"
        | "secondary/source-kernels" | "astro/secondary-source"
        | "western/timing/compute"
        | "india/rectification/scan" | "india/rectification/rule"
        | "india/prashna/full" | "india/prashna/parashari-page"
        | "india/prashna/tajika-page" | "india/prashna/kp-cusps"
        | "india/prashna/segment" | "india/prashna/judge"
        | "india/prashna/timing" | "india/tajaka"
        | "liuyao/pan" | "liuren/full"
        | "fengshui/xuankong" | "fengshui/name-position"
        | "sanshi/united"
        | "predict/persianchart" | "persianchart"
        | "liureng/runyear" | "liureng_runyear"
        | "qizheng/moira" | "qizheng_moira"
    ) {
        return (403, json!({"code":"FORBIDDEN","message":"endpoint 不在预测白名单"}));
    }

    if endpoint == "predict/persianchart" || endpoint == "persianchart" {
        return predict_persianchart(&params);
    }
    if endpoint == "liureng/runyear" || endpoint == "liureng_runyear" {
        return liureng_runyear(&params);
    }
    if endpoint == "qizheng/moira" || endpoint == "qizheng_moira" {
        return qizheng_moira(&params);
    }

    if endpoint == "jieqi/season-real-swiss" {
        return fenzhi_season::calculate(&params);
    }

    // 吠陀问事/校时/年盘：与 Tauri universal_backend_rpc 同一 horosa-india 实现。
    if endpoint.starts_with("india/rectification/") || endpoint.starts_with("india/prashna/")
        || endpoint == "india/tajaka"
    {
        let result = match endpoint {
            "india/rectification/scan" => horosa_india::india_rectification_scan::rectify_scan(&params)
                .map(|value| json!({"ResultCode":0,"Result":value,"completeRectificationAvailable":true})),
            "india/rectification/rule" => match params.get("method").and_then(Value::as_str) {
                Some(method) => horosa_india::india_rectification_rules::compute_india_rectification_rule(method, &params)
                    .map(|value| json!({"ResultCode":0,"Result":value,"completeRectificationAvailable":false})),
                None => Err("校时纯判据需要 method".to_string()),
            },
            "india/prashna/full" => {
                let natal_owned = if params.get("natal").is_none() {
                    horosa_india::india_kernel::compute_india_kernel(&params).ok()
                } else {
                    None
                };
                let natal = params.get("natal").or(natal_owned.as_ref()).unwrap_or(&Value::Null);
                Ok(json!({"ResultCode":0,
                    "Result":horosa_india::india_prashna::compute_india_prashna(&params, natal, ""),
                    "completePrashnaAvailable":true}))
            }
            "india/prashna/parashari-page" => {
                let no_natal = params.get("withNatalMoon").and_then(Value::as_bool) == Some(false);
                let natal_owned = if no_natal || params.get("natal").is_some() {
                    None
                } else {
                    horosa_india::india_kernel::compute_india_kernel(&params).ok()
                };
                let natal = if no_natal {
                    None
                } else {
                    params.get("natal").filter(|value| !value.is_null()).or(natal_owned.as_ref())
                };
                horosa_india::india_prashna_rules::parashari_horary_block(&params, natal)
                    .map(|value| json!({"ResultCode":0,"Result":value,"completePrashnaAvailable":false}))
            }
            "india/prashna/tajika-page" => horosa_india::india_prashna_rules::tajika_horary_block(&params)
                .map(|value| json!({"ResultCode":0,"Result":value,"completePrashnaAvailable":false})),
            "india/prashna/kp-cusps" => horosa_india::india_prashna_rules::kp_horary_cusps(&params)
                .map(|value| json!({"ResultCode":0,"Result":value,"completePrashnaAvailable":false})),
            "india/prashna/segment" => {
                let number = params.get("number").or_else(|| params.get("prashnaNumber")).unwrap_or(&Value::Null);
                let segment = horosa_india::india_prashna_rules::horary_segment(number);
                let target_lon = horosa_india::india_prashna_rules::horary_target_lon(number);
                Ok(json!({"ResultCode":0,"Result":{"available":!segment.is_null(),
                    "segment":segment,"targetLon":target_lon}}))
            }
            "india/prashna/judge" => {
                let matter = params.get("matter").and_then(Value::as_str).unwrap_or("general");
                let sig = params.get("primaryCslHouses").or_else(|| params.get("primary_csl_houses")).unwrap_or(&Value::Null);
                let primary = params.get("primaryHouse").and_then(Value::as_i64);
                Ok(json!({"ResultCode":0,
                    "Result":horosa_india::india_prashna_rules::judge_matter(matter, sig, primary)}))
            }
            "india/prashna/timing" => {
                let question_dt = params.get("questionTime").and_then(Value::as_str);
                let moon = params.get("moonLon").and_then(Value::as_f64);
                let year_days = params.get("yearDays").and_then(Value::as_f64).unwrap_or(365.25);
                let depth = params.get("depth").and_then(Value::as_u64).unwrap_or(5).min(5) as usize;
                horosa_india::india_prashna_rules::horary_vimshottari_path(moon, question_dt, year_days, depth)
                    .map(|path| {
                        let windows = horosa_india::india_prashna_rules::timing_windows(
                            &path["levels"],
                            &params["rulingPlanets"],
                            &params["matterHouses"],
                            &params["housesByPlanet"],
                            params.get("topK").and_then(Value::as_u64).unwrap_or(8).min(100) as usize,
                        );
                        json!({"ResultCode":0,"Result":{"path":path,"timingWindows":windows}})
                    })
            }
            _ => match horosa_india::india_engine::compute_india_chart(&params) {
                Ok(chart) => {
                    let annual = chart["jyotish"]["tajaka"].clone();
                    if annual.is_null() {
                        Err(chart["jyotish"]["tajakaError"].as_str()
                            .unwrap_or("Native Tajaka is unavailable for this request").to_string())
                    } else {
                        Ok(json!({"ResultCode":0,"Result":annual}))
                    }
                }
                Err(message) => Err(message),
            },
        };
        return match result {
            Ok(value) => (200, value),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }

    // ACG：原版 /location/acg、/location/acgpoint、/location/acgevent 三个端点。
    // 与 Tauri universal_backend_rpc 同一 Rust 实现（ACGraph.py 逐函数移植 + Swiss 真算）。
    if endpoint.starts_with("location/acg") {
        let result = match endpoint {
            "location/acg" => horosa_western::acg_engine::compute(&params),
            "location/acgpoint" => {
                let click_lat = match horosa_western::acg_engine::float_arg(&params, "clickLat") {
                    Some(value) => value,
                    None => return (400, json!({"code":"INVALID_INPUT","message":"acgpoint 需要 clickLat"})),
                };
                let click_lon = match horosa_western::acg_engine::float_arg(&params, "clickLon") {
                    Some(value) => value,
                    None => return (400, json!({"code":"INVALID_INPUT","message":"acgpoint 需要 clickLon"})),
                };
                let orb = horosa_western::acg_engine::float_arg(&params, "orb").unwrap_or(2.0);
                let hsys = params.get("hsys").and_then(Value::as_str).unwrap_or("whole");
                horosa_western::acg_engine::point_report(&params, click_lat, click_lon, orb, hsys)
            }
            _ => {
                let kind = params.get("kind").and_then(Value::as_str).unwrap_or("solar_eclipse");
                let direction = params.get("direction").and_then(Value::as_str).unwrap_or("next");
                let from_date = params
                    .get("fromDate")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .replace('-', "/");
                let parts: Vec<i64> = from_date
                    .split('/')
                    .filter_map(|part| part.trim().parse().ok())
                    .collect();
                let jd0 = if parts.len() == 3 {
                    horosa_ephe::julian_day(parts[0] as i32, parts[1] as u32, parts[2] as u32, 12.0, true)
                } else {
                    horosa_ephe::julian_day(2026, 1, 1, 0.0, true)
                };
                (|| -> Result<Value, String> {
                    let session = horosa_ephe::EphemerisSession::new(None)?;
                    let Some(jd) =
                        horosa_western::acg_engine::find_mundane_event(&session, kind, jd0, direction)
                    else {
                        return Ok(json!({"err":"not found"}));
                    };
                    // 原版 `AcgSrv.acgevent`：回本命时区钟面（T-49），日期 `YYYY/MM/DD`，
                    // jd round 6 位；不带 zone 时回 UT。
                    let zone_hours = horosa_western::acg_engine::zone_to_hours(params.get("zone"));
                    let (y, m, d, h) = horosa_ephe::reverse_julian_day(jd + zone_hours / 24.0, true);
                    let mut hh = h as i64;
                    let mut mi = ((h - hh as f64) * 60.0) as i64;
                    let mut ss = (((h - hh as f64) * 60.0 - mi as f64) * 60.0).round() as i64;
                    if ss >= 60 { ss -= 60; mi += 1; }
                    if mi >= 60 { mi -= 60; hh += 1; }
                    let zone_out = if zone_hours != 0.0 {
                        params.get("zone").cloned().unwrap_or(json!("+00:00"))
                    } else {
                        json!("+00:00")
                    };
                    Ok(json!({
                        "kind": kind,
                        "jd": (jd * 1e6).round() / 1e6,
                        "date": format!("{y:04}/{m:02}/{d:02}"),
                        "time": format!("{hh:02}:{mi:02}:{ss:02}"),
                        "zone": zone_out,
                    }))
                })()
            }
        };
        return match result {
            Ok(value) => (
                200,
                json!({"ResultCode": 0, "Result": value, "completeAcgAvailable": false}),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }

    if endpoint == "qizheng/election/explain-at" || endpoint == "qizheng/election/scan-partial" {
        let result = if endpoint == "qizheng/election/explain-at" {
            horosa_qizheng::qizheng_election_dynamic::explain_at(&params)
        } else {
            horosa_qizheng::qizheng_election_dynamic::scan(&params)
        };
        return match result {
            Ok(result) => (
                200,
                json!({
                    "ResultCode": 0,
                    "Result": result,
                    "completeQizhengElectionScanAvailable": false,
                }),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }
    // 七政择日区间核/单时刻叶/古法：与 Tauri universal_backend_rpc 同引擎同信封。
    if endpoint == "qizheng/election/interval-kernel" {
        let method = match params.get("method").and_then(Value::as_str) {
            Some(method) if !method.is_empty() => method,
            _ => return (400, json!({"code":"INVALID_INPUT","message":"Election interval method missing"})),
        };
        return match horosa_qizheng::qizheng_election_interval::compute(method, &params) {
            Ok(value) => (
                200,
                json!({
                    "ResultCode": 0,
                    "Result": value,
                    "completeQizhengElectionScanAvailable": false,
                }),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }
    if endpoint == "qizheng/election/snapshot" {
        let method = match params.get("method").and_then(Value::as_str) {
            Some(method) if !method.is_empty() => method,
            _ => return (400, json!({"code":"INVALID_INPUT","message":"Seven-body election leaf method missing"})),
        };
        return match horosa_qizheng::qizheng_election_snapshot::compute(method, &params) {
            Ok(value) => (
                200,
                json!({
                    "ResultCode": 0,
                    "Result": value,
                    "completeQizhengElectionScanAvailable": false,
                }),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }

    if endpoint == "qizheng/election/minute-rows" {
        return match horosa_qizheng::qizheng_election_rows::compute(&params) {
            Ok(value) => (
                200,
                json!({
                    "ResultCode": 0,
                    "Result": value,
                    "completeQizhengElectionScanAvailable": false,
                }),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }
    if endpoint == "qizheng/election/mansion-kernel" {
        let op = match params.get("op").and_then(Value::as_str) {
            Some(op) if !op.is_empty() => op,
            _ => return (400, json!({"code":"INVALID_INPUT","message":"Original qizheng mansion op missing"})),
        };
        return match horosa_western::qizheng_election_mansion::compute(op, &params) {
            Ok(value) => (
                200,
                json!({
                    "ResultCode": 0,
                    "Result": value,
                    "completeQizhengElectionScanAvailable": false,
                }),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }


    if endpoint == "fengshui/three-original-native" {
        return match horosa_western::fengshui_three_native::compute(&params) {
            Ok(value) => (
                200,
                json!({
                    "ResultCode": 0,
                    "Result": value,
                    "completeFengshuiModuleAvailable": false,
                }),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }

    if endpoint == "common/gong12" {
        let gz = match params
            .get("干支")
            .and_then(Value::as_str)
            .or_else(|| params.get("gz").and_then(Value::as_str))
        {
            Some(gz) if !gz.is_empty() => gz,
            _ => return (400, json!({"code":"INVALID_INPUT","message":"十二串宫查询需要「干支」参数"})),
        };
        return match horosa_bazi::auxiliary_gong12::gong12_query(gz) {
            Ok(value) => (200, json!({"ResultCode":0,"Result":{"gong12":value}})),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }
    if endpoint == "common/gong12gods" {
        // 原版控制器只下发 stars/starSu/starTypeSu；gods/ganTongZi 是同源
        // gong12.json / gong12Su.json 的原始表，移植说明页需要展示宫位神煞与
        // 干通支，故作为附加字段一并下发（不改变原版三个字段的内容）。
        return match horosa_bazi::auxiliary_gong12::gong12_catalog() {
            Ok(catalog) => (
                200,
                json!({"ResultCode":0,"Result":{
                    "stars":catalog["stars"].clone(),
                    "starSu":catalog["starSu"].clone(),
                    "starTypeSu":catalog["starTypeSu"].clone(),
                    "gods":catalog["gods"].clone(),
                    "ganTongZi":catalog["ganTongZi"].clone(),
                }}),
            ),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }

    // 策天/飞宫/皇极/节气卜术：与 Tauri universal_backend_rpc 同引擎、同信封。
    // 缺 family/method/args 或参数越界一律 400 INVALID_INPUT，绝不伪造成功。
    // 例外：策天完整命盘缺农历时返回 200 + 结构化 missing_sections（不建盘），
    // 参数越界仍为 400。
    if matches!(
        endpoint,
        "mingother/cetian/full-chart"
            | "mingother/cetian/lunar-core"
            | "mingother/cetian/natal-core"
            | "mingother/cetian/yiyu"
            | "cnyibu/feigong-original-native"
            | "cnyibu/guice-full-pan-native"
            | "cnyibu/guice-complete-native"
            | "cnyibu/interpretation-history"
            | "trad/source-multi"
    ) {
        let result = match endpoint {
            "mingother/cetian/full-chart" => {
                horosa_cnyibu::cetian_full_chart::compute(&params).map(|value| {
                    let complete = value
                        .get("completeCetianAvailable")
                        .and_then(Value::as_bool)
                        .unwrap_or(false);
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeCetianAvailable": complete,
                    })
                })
            }
            "mingother/cetian/lunar-core" => {
                horosa_cnyibu::cetian_natal::lunar_core(&params).map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeCetianAvailable": false,
                    })
                })
            }
            "mingother/cetian/natal-core" => match params
                .get("sourceMethod")
                .and_then(Value::as_str)
                .or_else(|| params.get("method").and_then(Value::as_str))
            {
                Some(method) => {
                    horosa_cnyibu::cetian_natal::compute(method, &params).map(|value| {
                        json!({
                            "ResultCode": 0,
                            "Result": value,
                            "completeCetianAvailable": false,
                        })
                    })
                }
                None => Err("Original Cetian natal method missing".to_string()),
            },
            "mingother/cetian/yiyu" => match params.get("method").and_then(Value::as_str) {
                Some(method) => horosa_cnyibu::cetian_yiyu::compute(method, &params).map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeCetianAvailable": false,
                    })
                }),
                None => Err("Original Cetian method missing".to_string()),
            },
            "cnyibu/feigong-original-native" => {
                horosa_cnyibu::feigong_original_native::compute(&params).map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeModuleAvailable": false,
                    })
                })
            }
            "cnyibu/guice-full-pan-native" => {
                horosa_cnyibu::guice_full_remainder::calculate(&params).map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeModuleAvailable": false,
                    })
                })
            }
            "cnyibu/guice-complete-native" => {
                horosa_cnyibu::guice_source_engine::calculate(&params).map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeModuleAvailable": false,
                    })
                })
            }
            "cnyibu/interpretation-history" => {
                horosa_cnyibu::guice_xiaoliuren_source::calculate(&params).map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeModuleAvailable": false,
                    })
                })
            }
            "trad/source-multi" => {
                horosa_cnyibu::jieqi_cnyibu_original::calculate(&params).map(|value| {
                    json!({
                        "ResultCode": 0,
                        "Result": value,
                        "completeModuleAvailable": false,
                    })
                })
            }
            _ => unreachable!(),
        };
        return match result {
            Ok(value) => (200, value),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }

    // 原版次级源码核（太乙/风水/奇门）与天文馆 astrodata 源码核：
    // 与 Tauri universal_backend_rpc 共用 horosa-secondary、同信封。
    // 源码核要求 family/method/args；旧天文馆盘面使用日期和经纬度。
    // 参数非法一律 400 INVALID_INPUT，绝不伪造成功。
    if matches!(
        endpoint,
        "secondary/source-kernels" | "astro/secondary-source"
    ) {
        let result = if endpoint == "secondary/source-kernels" {
            horosa_secondary::secondary_source_kernels::from_request(&params).map(|value| {
                json!({
                    "ResultCode": 0,
                    "Result": value,
                    "completeTechniqueAvailable": false,
                })
            })
        } else {
            // Legacy desktop sky requests share this endpoint with the
            // explicit family-based pure kernels. Route the actual chart
            // schema through the migrated Java planetarium adapter.
            let value=if params.get("family").is_some() {
                horosa_secondary::planetarium_astrodata_original::from_request(&params)
            } else if let Some(source)=params.as_object() {
                let mut map=source.clone();
                if let Some(date)=map.get("date").and_then(Value::as_str) {
                    let date=date.replace('-',"/");map.insert("date".into(),json!(date));
                }
                for (short,long,lat) in [("lat","latitude",true),("lon","longitude",false)] {
                    if let Some(value)=source.get(short).or_else(||source.get(long)) {
                        if let Some(number)=value.as_f64() {
                            map.insert(short.into(),json!(crate::java_direction(number,lat)));
                        } else if let Some(text)=value.as_str().filter(|text|text.chars().count()<=20) {
                            map.insert(short.into(),json!(text));
                        }
                    }
                }
                map.entry("ad").or_insert(json!(1));
                horosa_western::planetarium_state::compute_java(&Value::Object(map))
            } else {
                Err("天文馆参数必须为对象".to_string())
            };
            value.map(|value|json!({"ResultCode":0,"Result":value}))
        };
        return match result {
            Ok(value) => (200, value),
            Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
        };
    }

    crate::western_calculation_endpoints::calculate(
        endpoint,
        request.get("method").and_then(Value::as_str),
        &params,
        today,
    )
}
