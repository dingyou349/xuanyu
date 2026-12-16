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
        | "astroextra/progressions" | "astroextra/babylontables" | "astroextra/mundanecycles" | "jieqi/24-real-swiss" | "jieqi/season-real-swiss"
        | "location/acg" | "location/acgpoint"
        | "qizheng/election/explain-at" | "qizheng/election/scan-partial"
        | "qizheng/election/interval-kernel" | "qizheng/election/snapshot"
        | "qizheng/election/minute-rows" | "qizheng/election/mansion-kernel"
        | "fengshui/three-original-native"
        | "common/gong12" | "common/gong12gods"
        | "mingother/cetian/full-chart" | "mingother/cetian/lunar-core" | "mingother/cetian/natal-core"
        | "mingother/cetian/yiyu"
        | "cnyibu/feigong-original-native" | "cnyibu/guice-full-pan-native"
        | "cnyibu/guice-complete-native" | "cnyibu/interpretation-history"
        | "trad/source-multi"
        | "secondary/source-kernels" | "astro/secondary-source"
        | "india/rectification/scan" | "india/rectification/rule"
        | "india/prashna/full" | "india/prashna/parashari-page"
        | "india/prashna/tajika-page" | "india/prashna/kp-cusps"
        | "india/prashna/segment" | "india/prashna/judge"
        | "india/prashna/timing" | "india/tajaka"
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

    // 吠陀问事/校时/年盘：与 Tauri universal_backend_rpc 同一 xuanyu-india 实现。
    if endpoint.starts_with("india/rectification/") || endpoint.starts_with("india/prashna/")
        || endpoint == "india/tajaka"
    {
        let result = match endpoint {
            "india/rectification/scan" => xuanyu_india::india_rectification_scan::rectify_scan(&params)
                .map(|value| json!({"ResultCode":0,"Result":value,"completeRectificationAvailable":true})),
            "india/rectification/rule" => match params.get("method").and_then(Value::as_str) {
                Some(method) => xuanyu_india::india_rectification_rules::compute_india_rectification_rule(method, &params)
                    .map(|value| json!({"ResultCode":0,"Result":value,"completeRectificationAvailable":false})),
                None => Err("校时纯判据需要 method".to_string()),
            },
            "india/prashna/full" => {
                let natal_owned = if params.get("natal").is_none() {
                    xuanyu_india::india_kernel::compute_india_kernel(&params).ok()
                } else {
                    None
                };
                let natal = params.get("natal").or(natal_owned.as_ref()).unwrap_or(&Value::Null);
                Ok(json!({"ResultCode":0,
                    "Result":xuanyu_india::india_prashna::compute_india_prashna(&params, natal, ""),
                    "completePrashnaAvailable":true}))
            }
            "india/prashna/parashari-page" => {
                let no_natal = params.get("withNatalMoon").and_then(Value::as_bool) == Some(false);
                let natal_owned = if no_natal || params.get("natal").is_some() {
                    None
                } else {
                    xuanyu_india::india_kernel::compute_india_kernel(&params).ok()
                };
                let natal = if no_natal {
                    None
                } else {
                    params.get("natal").filter(|value| !value.is_null()).or(natal_owned.as_ref())
                };
                xuanyu_india::india_prashna_rules::parashari_horary_block(&params, natal)
                    .map(|value| json!({"ResultCode":0,"Result":value,"completePrashnaAvailable":false}))
            }
            "india/prashna/tajika-page" => xuanyu_india::india_prashna_rules::tajika_horary_block(&params)
                .map(|value| json!({"ResultCode":0,"Result":value,"completePrashnaAvailable":false})),
            "india/prashna/kp-cusps" => xuanyu_india::india_prashna_rules::kp_horary_cusps(&params)
                .map(|value| json!({"ResultCode":0,"Result":value,"completePrashnaAvailable":false})),
            "india/prashna/segment" => {
                let number = params.get("number").or_else(|| params.get("prashnaNumber")).unwrap_or(&Value::Null);
                let segment = xuanyu_india::india_prashna_rules::horary_segment(number);
                let target_lon = xuanyu_india::india_prashna_rules::horary_target_lon(number);
                Ok(json!({"ResultCode":0,"Result":{"available":!segment.is_null(),
                    "segment":segment,"targetLon":target_lon}}))
            }
            "india/prashna/judge" => {
                let matter = params.get("matter").and_then(Value::as_str).unwrap_or("general");
                let sig = params.get("primaryCslHouses").or_else(|| params.get("primary_csl_houses")).unwrap_or(&Value::Null);
                let primary = params.get("primaryHouse").and_then(Value::as_i64);
                Ok(json!({"ResultCode":0,
                    "Result":xuanyu_india::india_prashna_rules::judge_matter(matter, sig, primary)}))
            }
            "india/prashna/timing" => {
                let question_dt = params.get("questionTime").and_then(Value::as_str);
                let moon = params.get("moonLon").and_then(Value::as_f64);
                let year_days = params.get("yearDays").and_then(Value::as_f64).unwrap_or(365.25);
                let depth = params.get("depth").and_then(Value::as_u64).unwrap_or(5).min(5) as usize;
                xuanyu_india::india_prashna_rules::horary_vimshottari_path(moon, question_dt, year_days, depth)
                    .map(|path| {
                        let windows = xuanyu_india::india_prashna_rules::timing_windows(
                            &path["levels"],
                            &params["rulingPlanets"],
                            &params["matterHouses"],
                            &params["housesByPlanet"],
                            params.get("topK").and_then(Value::as_u64).unwrap_or(8).min(100) as usize,
                        );
                        json!({"ResultCode":0,"Result":{"path":path,"timingWindows":windows}})
                    })
            }
            _ => match xuanyu_india::india_engine::compute_india_chart(&params) {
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

    // 地图和落点共享 ACGraph 请求解析，世运事件经上面的 Java 控制器入口。
    if endpoint.starts_with("location/acg") {
        return rpc_flag(
            xuanyu_western::acg_engine::source_request(endpoint.trim_start_matches("location/"), &params),
            "completeAcgAvailable",
            false,
        );
    }

    if endpoint == "qizheng/election/explain-at" || endpoint == "qizheng/election/scan-partial" {
        let result = if endpoint == "qizheng/election/explain-at" {
            xuanyu_qizheng::qizheng_election_dynamic::explain_at(&params)
        } else {
            xuanyu_qizheng::qizheng_election_dynamic::scan(&params)
        };
        return rpc_flag(result, "completeQizhengElectionScanAvailable", false);
    }
    // 七政择日区间核/单时刻叶/古法：与 Tauri universal_backend_rpc 同引擎同信封。
    if endpoint == "qizheng/election/interval-kernel" {
        let Some(method) = non_empty(&params, "method") else {
            return bad_input("Election interval method missing");
        };
        return rpc_flag(
            xuanyu_qizheng::qizheng_election_interval::compute(method, &params),
            "completeQizhengElectionScanAvailable",
            false,
        );
    }
    if endpoint == "qizheng/election/snapshot" {
        let Some(method) = non_empty(&params, "method") else {
            return bad_input("Seven-body election leaf method missing");
        };
        return rpc_flag(
            xuanyu_qizheng::qizheng_election_snapshot::compute(method, &params),
            "completeQizhengElectionScanAvailable",
            false,
        );
    }

    if endpoint == "qizheng/election/minute-rows" {
        return rpc_flag(
            xuanyu_qizheng::qizheng_election_rows::compute(&params),
            "completeQizhengElectionScanAvailable",
            false,
        );
    }
    if endpoint == "qizheng/election/mansion-kernel" {
        let Some(op) = non_empty(&params, "op") else {
            return bad_input("Original qizheng mansion op missing");
        };
        return rpc_flag(
            xuanyu_western::qizheng_election_mansion::compute(op, &params),
            "completeQizhengElectionScanAvailable",
            false,
        );
    }

    if endpoint == "fengshui/three-original-native" {
        return rpc_flag(
            xuanyu_western::fengshui_three_native::compute(&params),
            "completeFengshuiModuleAvailable",
            false,
        );
    }

    if endpoint == "common/gong12" {
        let Some(gz) = non_empty(&params, "干支").or_else(|| non_empty(&params, "gz")) else {
            return bad_input("十二串宫查询需要「干支」参数");
        };
        return rpc_ok(xuanyu_bazi::auxiliary_gong12::gong12_query(gz).map(|v| json!({"gong12": v})));
    }
    if endpoint == "common/gong12gods" {
        // 原版控制器只下发 stars/starSu/starTypeSu；gods/ganTongZi 是同源
        // gong12.json / gong12Su.json 的原始表，移植说明页需要展示宫位神煞与
        // 干通支，故作为附加字段一并下发（不改变原版三个字段的内容）。
        return rpc_ok(xuanyu_bazi::auxiliary_gong12::gong12_catalog().map(|catalog| {
            json!({
                "stars": catalog["stars"].clone(),
                "starSu": catalog["starSu"].clone(),
                "starTypeSu": catalog["starTypeSu"].clone(),
                "gods": catalog["gods"].clone(),
                "ganTongZi": catalog["ganTongZi"].clone(),
            })
        }));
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
        return match endpoint {
            "mingother/cetian/full-chart" => {
                match xuanyu_cnyibu::cetian_full_chart::compute(&params) {
                    Ok(value) => {
                        let complete = value
                            .get("completeCetianAvailable")
                            .and_then(Value::as_bool)
                            .unwrap_or(false);
                        ok_flag(value, "completeCetianAvailable", complete)
                    }
                    Err(message) => bad_input(&message),
                }
            }
            "mingother/cetian/lunar-core" => rpc_flag(
                xuanyu_cnyibu::cetian_natal::lunar_core(&params),
                "completeCetianAvailable",
                false,
            ),
            "mingother/cetian/natal-core" => match params
                .get("sourceMethod")
                .and_then(Value::as_str)
                .or_else(|| params.get("method").and_then(Value::as_str))
            {
                Some(method) => rpc_flag(
                    xuanyu_cnyibu::cetian_natal::compute(method, &params),
                    "completeCetianAvailable",
                    false,
                ),
                None => bad_input("Original Cetian natal method missing"),
            },
            "mingother/cetian/yiyu" => match params.get("method").and_then(Value::as_str) {
                Some(method) => rpc_flag(
                    xuanyu_cnyibu::cetian_yiyu::compute(method, &params),
                    "completeCetianAvailable",
                    false,
                ),
                None => bad_input("Original Cetian method missing"),
            },
            "cnyibu/feigong-original-native" => rpc_flag(
                xuanyu_cnyibu::feigong_original_native::compute(&params),
                "completeModuleAvailable",
                false,
            ),
            "cnyibu/guice-full-pan-native" => rpc_flag(
                xuanyu_cnyibu::guice_full_remainder::calculate(&params),
                "completeModuleAvailable",
                false,
            ),
            "cnyibu/guice-complete-native" => rpc_flag(
                xuanyu_cnyibu::guice_source_engine::calculate(&params),
                "completeModuleAvailable",
                false,
            ),
            "cnyibu/interpretation-history" => rpc_flag(
                xuanyu_cnyibu::guice_xiaoliuren_source::calculate(&params),
                "completeModuleAvailable",
                false,
            ),
            "trad/source-multi" => rpc_flag(
                xuanyu_cnyibu::jieqi_cnyibu_original::calculate(&params),
                "completeModuleAvailable",
                false,
            ),
            _ => unreachable!(),
        };
    }

    // 原版次级源码核（太乙/风水/奇门）与天文馆 astrodata 源码核：
    // 与 Tauri universal_backend_rpc 共用 xuanyu-secondary、同信封。
    // 源码核要求 family/method/args；旧天文馆盘面使用日期和经纬度。
    // 参数非法一律 400 INVALID_INPUT，绝不伪造成功。
    if endpoint == "secondary/source-kernels" {
        return rpc_flag(
            xuanyu_secondary::secondary_source_kernels::from_request(&params),
            "completeTechniqueAvailable",
            false,
        );
    }
    if endpoint == "astro/secondary-source" {
        // Legacy desktop sky requests share this endpoint with the
        // explicit family-based pure kernels. Route the actual chart
        // schema through the migrated Java planetarium adapter.
        let value = if params.get("family").is_some() {
            xuanyu_secondary::planetarium_astrodata_original::from_request(&params)
        } else if let Some(source) = params.as_object() {
            let mut map = source.clone();
            if let Some(date) = map.get("date").and_then(Value::as_str) {
                let date = date.replace('-', "/");
                map.insert("date".into(), json!(date));
            }
            for (short, long, lat) in [("lat", "latitude", true), ("lon", "longitude", false)] {
                if let Some(value) = source.get(short).or_else(|| source.get(long)) {
                    if let Some(number) = value.as_f64() {
                        map.insert(short.into(), json!(crate::java_direction(number, lat)));
                    } else if let Some(text) = value.as_str().filter(|text| text.chars().count() <= 20) {
                        map.insert(short.into(), json!(text));
                    }
                }
            }
            map.entry("ad").or_insert(json!(1));
            xuanyu_western::planetarium_state::compute_java(&Value::Object(map))
        } else {
            Err("天文馆参数必须为对象".to_string())
        };
        return rpc_ok(value);
    }

    crate::western_calculation_endpoints::calculate(
        endpoint,
        request.get("method").and_then(Value::as_str),
        &params,
        today,
    )
}

pub(crate) fn non_empty<'a>(params: &'a Value, key: &str) -> Option<&'a str> {
    params.get(key).and_then(Value::as_str).filter(|s| !s.is_empty())
}

pub(crate) fn bad_input(message: &str) -> (u16, Value) {
    (400, json!({"code": "INVALID_INPUT", "message": message}))
}

pub(crate) fn ok_flag(value: Value, flag: &str, flag_val: bool) -> (u16, Value) {
    (200, json!({"ResultCode": 0, "Result": value, flag: flag_val}))
}

pub(crate) fn rpc_ok(res: Result<Value, String>) -> (u16, Value) {
    match res {
        Ok(value) => (200, json!({"ResultCode": 0, "Result": value})),
        Err(message) => bad_input(&message),
    }
}

pub(crate) fn rpc_flag(res: Result<Value, String>, flag: &str, flag_val: bool) -> (u16, Value) {
    match res {
        Ok(value) => ok_flag(value, flag, flag_val),
        Err(message) => bad_input(&message),
    }
}
