//! Pure reference-technique controller shared by the native and browser hosts.
//!
//! Dispatch returns the source result. Envelope preserves the source error and
//! response conventions without depending on either transport.
use serde_json::{json, Map, Value};

pub const INVALID_OBJECT: &str = "参考接口请求必须是 JSON 对象";
const JAVA_JDN_EXCEPTION: &str = "java-jdn-source-exception:";
const JAVA_FINAL_EXCEPTION: &str = "java-final-source-exception:";

mod sky_protocol;

mod eastern_protocol;

mod scan_protocol;

mod india_protocol;
mod acg_protocol;
mod chart_protocol;
mod predictive_protocol;
mod formula;

// Revision emitted by the v3.15.0 Python helper and Java PdWire.
pub const PD_SYNC_REV: &str = "pd_method_sync_v29";

fn java_final_error(code: i64, message: &str) -> String {
    format!("{JAVA_FINAL_EXCEPTION}{}", json!({"ResultCode":code,"Result":message}))
}

// Controller preconditions are part of the Java protocol. TransData's
// containsParam treats a null value like an absent value, before conversion.
fn java_required_error(endpoint: &str, params: &Value) -> Option<String> {
    let fields: &[(&str, i64)] = match endpoint {
        "jieqi/year" => &[("year",600001),("zone",600003),("lat",600004),("lon",600005)],
        "nongli/time" => &[("date",700001),("time",700002),("zone",700003),("lon",700005)],
        "calendar/month" => &[("date",900001),("zone",900003),("lon",900005)],
        _ => &[],
    };
    fields.iter().find(|(field, _)| params.get(*field).is_none_or(Value::is_null))
        .map(|(field, code)| java_final_error(*code, &format!("miss.{field}")))
}

/// Restrict aliases to named endpoints; unrelated routes retain the existing
/// HTTP 404 / native gateway 403 behaviour.
pub fn canonical(endpoint: &str) -> Option<&'static str> {
    Some(match endpoint.trim_start_matches('/') {
        "reference/python/location/acg" => "reference/python/location/acg",
        "reference/python/location/acgpoint" => "reference/python/location/acgpoint",
        "reference/python/location/acgevent" => "reference/python/location/acgevent",
        // The ACG workbench calls the signed AcgController, which selects the
        // three event parameters before forwarding them to the Python engine.
        "location/acgevent" => "reference/java/location/acgevent",
        "reference/java/location/acg" => "reference/java/location/acg",
        "reference/java/location/acgpoint" => "reference/java/location/acgpoint",
        "reference/java/location/acgevent" => "reference/java/location/acgevent",
        "reference/python/chart" => "reference/python/chart",
        "reference/python/chart13" => "reference/python/chart13",
        "reference/python/chart12" => "reference/python/chart12",
        "reference/java/chart" => "reference/java/chart",
        "reference/java/chart13" => "reference/java/chart13",
        "reference/java/chart12" => "reference/java/chart12",
        "reference/python/predict/solarreturn" => "reference/python/predict/solarreturn",
        "reference/python/predict/lunarreturn" => "reference/python/predict/lunarreturn",
        "reference/python/predict/givenyear" => "reference/python/predict/givenyear",
        "reference/python/predict/profection" => "reference/python/predict/profection",
        "reference/python/predict/solararc" => "reference/python/predict/solararc",
        "reference/python/predict/planetaryarc" => "reference/python/predict/planetaryarc",
        "reference/python/predict/persianchart" => "reference/python/predict/persianchart",
        "reference/python/predict/pd" => "reference/python/predict/pd",
        "reference/python/predict/pdchart" => "reference/python/predict/pdchart",
        "reference/python/predict/pd3d" => "reference/python/predict/pd3d",
        "reference/python/predict/pdpoles" => "reference/python/predict/pdpoles",
        "reference/python/predict/zr" => "reference/python/predict/zr",
        "reference/python/predict/dice" => "reference/python/predict/dice",
        "reference/python/predict/dist" => "reference/python/predict/dist",
        "reference/python/predict/agepoint" => "reference/python/predict/agepoint",
        "reference/python/predict/td" => "reference/python/predict/td",
        "reference/java/predict/solarreturn" => "reference/java/predict/solarreturn",
        "reference/java/predict/lunarreturn" => "reference/java/predict/lunarreturn",
        "reference/java/predict/givenyear" => "reference/java/predict/givenyear",
        "reference/java/predict/profection" => "reference/java/predict/profection",
        "reference/java/predict/solararc" => "reference/java/predict/solararc",
        "reference/java/predict/planetaryarc" => "reference/java/predict/planetaryarc",
        "reference/java/predict/persianchart" => "reference/java/predict/persianchart",
        "reference/java/predict/pd" => "reference/java/predict/pd",
        "reference/java/predict/pdchart" => "reference/java/predict/pdchart",
        "reference/java/predict/pd3d" => "reference/java/predict/pd3d",
        "reference/java/predict/pdpoles" => "reference/java/predict/pdpoles",
        "reference/java/predict/zr" => "reference/java/predict/zr",
        "reference/java/predict/dice" => "reference/java/predict/dice",
        "reference/java/predict/dist" => "reference/java/predict/dist",
        "reference/java/predict/agepoint" => "reference/java/predict/agepoint",
        "reference/python/india/chart" => "reference/python/india/chart",
        "reference/python/india/rectify" => "reference/python/india/rectify",
        "reference/java/india/chart" => "reference/java/india/chart",
        "reference/java/india/rectify" => "reference/java/india/rectify",
        "reference/python/electionscan/scan" => "reference/python/electionscan/scan",
        "reference/python/electionscan/explain" => "reference/python/electionscan/explain",
        "reference/python/electionscan/conditiontypes" => "reference/python/electionscan/conditiontypes",
        "reference/python/indiaelectionscan/scan" => "reference/python/indiaelectionscan/scan",
        "reference/python/indiaelectionscan/explain" => "reference/python/indiaelectionscan/explain",
        "reference/python/indiaelectionscan/conditiontypes" => "reference/python/indiaelectionscan/conditiontypes",
        "reference/python/qizhengelectionscan/scan" | "qizhengelectionscan/scan"
        | "qizheng/election/scan" => "reference/python/qizhengelectionscan/scan",
        "reference/python/qizhengelectionscan/explain" | "qizhengelectionscan/explain"
        | "qizheng/election/explain" => "reference/python/qizhengelectionscan/explain",
        "reference/python/qizhengelectionscan/conditiontypes" | "qizhengelectionscan/conditiontypes"
        | "qizheng/election/conditiontypes" => "reference/python/qizhengelectionscan/conditiontypes",
        "reference/python/beiji/pan" => "reference/python/beiji/pan",
        "reference/python/chunzi/pan" => "reference/python/chunzi/pan",
        "reference/python/fendjing/pan" => "reference/python/fendjing/pan",
        "reference/python/geomancy/reading" => "reference/python/geomancy/reading",
        "reference/python/jingjue/pan" => "reference/python/jingjue/pan",
        "reference/python/jinkou/pan" => "reference/python/jinkou/pan",
        "reference/python/nanji/pan" => "reference/python/nanji/pan",
        "reference/python/shaozi/pan" => "reference/python/shaozi/pan",
        "reference/python/shenyishu/pan" => "reference/python/shenyishu/pan",
        "reference/python/taixuan/pan" => "reference/python/taixuan/pan",
        "reference/python/taiyi/pan" => "reference/python/taiyi/pan",
        "reference/python/tieban/pan" => "reference/python/tieban/pan",
        "reference/python/wangji/pan" => "reference/python/wangji/pan",
        "reference/python/wuzhao/pan" => "reference/python/wuzhao/pan",
        "reference/python/xianqin/pan" => "reference/python/xianqin/pan",
        "reference/python/qizhengkin/pan" => "reference/python/qizhengkin/pan",
        "reference/python/qimen/pan" => "reference/python/qimen/pan",
        "reference/python/cetian/pan" => "reference/python/cetian/pan",
        "reference/python/qizhengelection/pan" => "reference/python/qizhengelection/pan",
        "reference/python/qizhengelection/eclipses" => "reference/python/qizhengelection/eclipses",
        "reference/python/qizhengelection/azimuthsearch" => "reference/python/qizhengelection/azimuthsearch",
        "reference/python/cetian/texts" => "reference/python/cetian/texts",
        "reference/java/common/inversebazi" => "reference/java/common/inversebazi",
        "reference/java/bazi/birth" => "reference/java/bazi/birth",
        "reference/java/bazi/direct" => "reference/java/bazi/direct",
        "reference/java/ziwei/luck" => "reference/java/ziwei/luck",
        "reference/java/liureng/gods" => "reference/java/liureng/gods",
        "reference/java/liureng/runyear" => "reference/java/liureng/runyear",
        "reference/java/qizheng/moira" => "reference/java/qizheng/moira",
        "reference/java/common/gong12" => "reference/java/common/gong12",
        "reference/java/common/gong12gods" => "reference/java/common/gong12gods",
        "reference/java/ziwei/rules" => "reference/java/ziwei/rules",
        "reference/java/ziwei/birth" => "reference/java/ziwei/birth",
        "reference/python/jdn/date" => "reference/python/jdn/date",
        "reference/python/jdn/num" => "reference/python/jdn/num",
        "reference/python/germany/midpoint" => "reference/python/germany/midpoint",
        "reference/python/modern/relative" => "reference/python/modern/relative",
        "reference/python/chart3d/state" => "reference/python/chart3d/state",
        "reference/python/planetarium" | "reference/python/planetarium/"
        | "reference/python/planetarium/index" | "reference/python/planetarium/index/"
        | "reference/python/planetarium/state" | "reference/python/planetarium/state/" => "reference/python/planetarium/state",
        "reference/java/jdn/date" => "reference/java/jdn/date",
        "reference/java/jdn/num" => "reference/java/jdn/num",
        "reference/java/germany/midpoint" => "reference/java/germany/midpoint",
        "reference/java/modern/relative" => "reference/java/modern/relative",
        "reference/java/chart3d/state" => "reference/java/chart3d/state",
        "reference/java/planetarium/state" => "reference/java/planetarium/state",
        "jdn/date" => "jdn/date",
        "jdn/python/date" => "jdn/python/date",
        "jdn/num" => "jdn/num",
        "predict/profection" => "predict/profection",
        "predict/solararc" => "predict/solararc",
        "predict/java/pd" => "predict/java/pd",
        "predict/python/pd" => "predict/python/pd",
        "predict/python/zr" => "predict/python/zr",
        "modern/python/relative" => "modern/python/relative",
        "calc/python/azimuth" => "calc/python/azimuth",
        "calc/python/cotrans" => "calc/python/cotrans",
        "planetarium/python/state" => "planetarium/python/state",
        "germany/midpoint" => "germany/midpoint",
        "germany/python/midpoint" => "germany/python/midpoint",
        "cetian/pan" => "cetian/pan",
        "predict/python/profection" => "predict/python/profection",
        "predict/python/solararc" => "predict/python/solararc",
        "predict/python/planetaryarc" => "predict/python/planetaryarc",
        "modern/relative" => "modern/relative",
        "liureng/gods" => "liureng/gods",
        "predict/zr" => "predict/zr",
        "predict/pd" => "predict/pd",
        "qimen/pan" => "qimen/pan",
        "liureng/runyear" => "liureng/runyear",
        "qizheng/moira" => "qizheng/moira",
        "chart3d/state" => "chart3d/state",
        "chart3d/python/state" => "chart3d/python/state",
        "calc/azimuth" => "calc/azimuth",
        "calc/cotrans" => "calc/cotrans",
        "reference/java/calc/formula" => "reference/java/calc/formula",
        "reference/java/calc/calculate" => "reference/java/calc/calculate",
        "ziwei/luck" => "ziwei/luck",
        "ziwei/rules" => "ziwei/rules",
        "bazi/birth" => "bazi/birth",
        "common/inversebazi" => "common/inversebazi",
        "common/pithy" => "common/pithy",
        "common/naying" => "common/naying",
        "gua/desc" => "gua/desc",
        "gua/meiyi" => "gua/meiyi",
        "wangji/classic" => "wangji/classic",
        "wangji/xinyi" => "wangji/xinyi",
        "geomancy/catalog" => "geomancy/catalog",
        "jieqi/year" => "jieqi/year",
        "jieqi/python/year" => "jieqi/python/year",
        "jieqi/birth" | "jieqi/python/birth" => "jieqi/birth",
        "jieqi/nongli" | "jieqi/python/nongli" => "jieqi/nongli",
        "nongli/time" => "nongli/time",
        "calendar/month" => "calendar/month",
        "astroextra/ashtakoota" => "astroextra/ashtakoota",
        "astroextra/java/analysis" => "astroextra/java/analysis",
        "astroextra/java/ashtakoota" => "astroextra/java/ashtakoota",
        "astroextra/java/babylontables" => "astroextra/java/babylontables",
        "astroextra/java/barbault" => "astroextra/java/barbault",
        "astroextra/java/bezzafigure" => "astroextra/java/bezzafigure",
        "astroextra/java/chartdetails" => "astroextra/java/chartdetails",
        "astroextra/java/draconic" => "astroextra/java/draconic",
        "astroextra/java/eclipsedetail" => "astroextra/java/eclipsedetail",
        "astroextra/java/ephemeris" => "astroextra/java/ephemeris",
        "astroextra/java/greatconj" => "astroextra/java/greatconj",
        "astroextra/java/harmonic" => "astroextra/java/harmonic",
        "astroextra/java/jaynesprog" => "astroextra/java/jaynesprog",
        "astroextra/java/jayprofection" => "astroextra/java/jayprofection",
        "astroextra/java/michon" => "astroextra/java/michon",
        "astroextra/java/mundanecycles" => "astroextra/java/mundanecycles",
        "astroextra/java/neroman" => "astroextra/java/neroman",
        "astroextra/java/planetcycles" => "astroextra/java/planetcycles",
        "astroextra/java/planetreturn" => "astroextra/java/planetreturn",
        "astroextra/java/prenatal_syzygy" => "astroextra/java/prenatal_syzygy",
        "astroextra/java/progressions" => "astroextra/java/progressions",
        "astroextra/java/relative" => "astroextra/java/relative",
        "astroextra/java/relocation" => "astroextra/java/relocation",
        "astroextra/java/returns" => "astroextra/java/returns",
        "astroextra/java/timelords" => "astroextra/java/timelords",
        "astroextra/java/transformchart" => "astroextra/java/transformchart",
        "astroextra/java/transitevents" => "astroextra/java/transitevents",
        "astroextra/java/zhufang" => "astroextra/java/zhufang",
        "astroextra/java/zodiacsystems" => "astroextra/java/zodiacsystems",
        "astroextra/python/analysis" => "astroextra/python/analysis",
        "astroextra/python/ashtakoota" => "astroextra/python/ashtakoota",
        "astroextra/python/babylontables" => "astroextra/python/babylontables",
        "astroextra/python/barbault" => "astroextra/python/barbault",
        "astroextra/python/bezzafigure" => "astroextra/python/bezzafigure",
        "astroextra/python/chartdetails" => "astroextra/python/chartdetails",
        "astroextra/python/draconic" => "astroextra/python/draconic",
        "astroextra/python/eclipsedetail" => "astroextra/python/eclipsedetail",
        "astroextra/python/ephemeris" => "astroextra/python/ephemeris",
        "astroextra/python/greatconj" => "astroextra/python/greatconj",
        "astroextra/python/harmonic" => "astroextra/python/harmonic",
        "astroextra/python/jaynesprog" => "astroextra/python/jaynesprog",
        "astroextra/python/jayprofection" => "astroextra/python/jayprofection",
        "astroextra/python/michon" => "astroextra/python/michon",
        "astroextra/python/mundanecycles" => "astroextra/python/mundanecycles",
        "astroextra/python/neroman" => "astroextra/python/neroman",
        "astroextra/python/planetcycles" => "astroextra/python/planetcycles",
        "astroextra/python/planetreturn" => "astroextra/python/planetreturn",
        "astroextra/python/prenatal_syzygy" => "astroextra/python/prenatal_syzygy",
        "astroextra/python/progressions" => "astroextra/python/progressions",
        "astroextra/python/relative" => "astroextra/python/relative",
        "astroextra/python/relocation" => "astroextra/python/relocation",
        "astroextra/python/returns" => "astroextra/python/returns",
        "astroextra/python/timelords" => "astroextra/python/timelords",
        "astroextra/python/transformchart" => "astroextra/python/transformchart",
        "astroextra/python/transitevents" => "astroextra/python/transitevents",
        "astroextra/python/zhufang" => "astroextra/python/zhufang",
        "astroextra/python/zodiacsystems" => "astroextra/python/zodiacsystems",
        "predict/td" => "predict/td",
        "planetarium/state" => "planetarium/state",
        "cetian/texts" => "cetian/texts",
        "qizhengelection/pan" | "qizheng/election/pan" => "qizhengelection/pan",
        "qizhengelection/eclipses" | "qizheng/election/eclipses" => "qizhengelection/eclipses",
        "qizhengelection/azimuthsearch" | "qizheng/election/azimuth-search" => {
            "qizhengelection/azimuthsearch"
        }
        _ => return None,
    })
}

fn truthy(value: Option<&Value>) -> bool {
    value.is_some_and(xuanyu_core::shared_primitives::truthy_py)
}

fn contract_message(error: crate::ContractError) -> String {
    match error {
        crate::ContractError::InvalidInput => "INVALID_INPUT".to_owned(),
        crate::ContractError::Engine(message) => message,
    }
}

fn java_jdn_message(error: xuanyu_bazi::calendar_engine::JavaJdnError) -> String {
    use xuanyu_bazi::calendar_engine::JavaJdnError;
    match error {
        JavaJdnError::Invalid(message) => message,
        JavaJdnError::SourceException(message) => format!("{JAVA_JDN_EXCEPTION}{message}"),
    }
}

/// Dispatch a supported reference endpoint. Protocol adapters can normalize
/// inputs and return their own response envelope.
pub fn dispatch(endpoint: &str, params: &Value) -> Option<Result<Value, String>> {
    let endpoint = canonical(endpoint)?;
    let workers = xuanyu_ephe::ReferenceWorkerPool::current();
    let calculate = || dispatch_canonical(endpoint, params);
    if matches!(endpoint,
        "reference/java/chart" | "reference/java/chart12" | "reference/java/chart13"
        | "reference/java/modern/relative" | "modern/relative" | "calendar/month"
    ) {
        workers.controller(calculate)
    } else {
        workers.run(calculate)
    }
}

fn dispatch_canonical(endpoint: &str, params: &Value) -> Option<Result<Value, String>> {
    if chart_protocol::supported(endpoint) { return Some(chart_protocol::calculate(endpoint, params)); }
    if predictive_protocol::supported(endpoint) { return Some(predictive_protocol::calculate(endpoint, params)); }
    if acg_protocol::supported(endpoint) {
        return Some(acg_protocol::calculate(endpoint, params));
    }
    if india_protocol::supported(endpoint) {
        return Some(india_protocol::calculate(endpoint, params));
    }
    if scan_protocol::supported(endpoint) {
        return Some(Ok(scan_protocol::calculate(endpoint, params)));
    }
    if sky_protocol::supported(endpoint) {
        return Some(sky_protocol::calculate(endpoint, params));
    }
    if eastern_protocol::supported(endpoint) {
        return Some(eastern_protocol::calculate(endpoint, params));
    }
    if !params.is_object() {
        return Some(Err(INVALID_OBJECT.to_owned()));
    }
    if let Some(action) = endpoint.strip_prefix("astroextra/python/") {
        return Some(Ok(crate::astroextra_reference_api::calculate_python(action, params)));
    }
    if let Some(action) = endpoint.strip_prefix("astroextra/java/") {
        return Some(crate::astroextra_reference_api::calculate_java(action, params)
            .map_err(|message| message.strip_prefix(crate::astroextra_reference_api::JAVA_ERROR)
                .map(|body| format!("{JAVA_FINAL_EXCEPTION}{body}")).unwrap_or(message)));
    }
    if let Err(error) = bound_expansion(endpoint, params) {
        return Some(Err(error));
    }
    if let Some(error) = java_required_error(endpoint, params) {
        return Some(Err(error));
    }
    if matches!(
        endpoint,
        "common/pithy"
            | "common/naying"
            | "reference/java/calc/formula"
            | "gua/desc"
            | "gua/meiyi"
            | "wangji/classic"
            | "wangji/xinyi"
            | "geomancy/catalog"
    ) {
        return crate::reference_catalogues::dispatch(endpoint, params).map(|result| {
            if matches!(endpoint, "gua/desc" | "gua/meiyi") {
                result.map_err(|message| java_final_error(if message == "miss.guanames" { 810001 } else { 9999 }, &message))
            } else { result }
        });
    }
    Some(match endpoint {
        "reference/java/calc/calculate" => formula::calculate(params)
            .map_err(|message| java_final_error(9999, &message)),
        "jdn/date" => xuanyu_bazi::calendar_engine::compute_jdn_date_java(params).map_err(java_jdn_message),
        "jdn/python/date" => xuanyu_bazi::calendar_engine::compute_jdn_date(params),
        "jdn/num" => xuanyu_bazi::calendar_engine::compute_jdn_num_java(params).map_err(java_jdn_message),
        "predict/profection" => crate::predictive_reference_api::calculate_java("profection", params),
        "predict/solararc" => crate::predictive_reference_api::calculate_java("solararc", params),
        "predict/java/pd" => xuanyu_western::primary_direction_reference_api::calculate_java(params),
        "predict/python/pd" => xuanyu_western::primary_direction_reference_api::calculate_python(params),
        "predict/python/zr" => crate::zodiacal_release_api::calculate(params),
        "modern/python/relative" => crate::modern_relative_api::calculate(params),
        "calc/python/azimuth" => xuanyu_western::calc_coordinates::azimuth_python(params),
        "calc/python/cotrans" => xuanyu_western::calc_coordinates::cotrans_python(params),
        "planetarium/python/state" => xuanyu_western::planetarium_state::compute(params),
        "germany/midpoint" => crate::kinds::c_python_core::germany::germany_java_flat(params).map_err(contract_message),
        "germany/python/midpoint" => crate::kinds::c_python_core::germany::germany_python_flat(params).map_err(contract_message),
        "cetian/pan" => crate::cetian_reference_api::calculate(params),
        "predict/python/profection" => crate::predictive_reference_api::calculate("profection", params),
        "predict/python/solararc" => crate::predictive_reference_api::calculate("solararc", params),
        "predict/python/planetaryarc" => crate::predictive_reference_api::calculate("planetaryarc", params),
        "modern/relative" => crate::modern_relative_api::calculate_java(params),
        "liureng/gods" => crate::liureng_gods_reference_api::calculate(params),
        "predict/zr" => crate::zodiacal_release_api::calculate_java(params),
        "predict/pd" => response_result(crate::calculation_endpoints::predict_pd(params)),
        "qimen/pan" => crate::qimen_reference_api::calculate(params),
        "liureng/runyear" => response_result(crate::calculation_endpoints::liureng_runyear(params)),
        "qizheng/moira" => response_result(crate::calculation_endpoints::qizheng_moira(params)),
        "chart3d/state" => xuanyu_western::chart3d_legacy::compute_java(params),
        "chart3d/python/state" => xuanyu_western::chart3d_legacy::compute_python(params),
        "calc/azimuth" => xuanyu_western::calc_coordinates::azimuth(params)
            .map_err(|_| java_final_error(320001, "params.error")),
        "calc/cotrans" => xuanyu_western::calc_coordinates::cotrans(params)
            .map_err(|_| java_final_error(320002, "params.error")),
        "ziwei/luck" => astrostudycn::ziwei_luck::legacy(params, params.get("target")),
        "ziwei/rules" => astrostudycn::ziwei_rules::rules(),
        "bazi/birth" => astrostudycn::bazi_birth::legacy(params),
        "common/inversebazi" => xuanyu_bazi::inverse_bazi::inverse_bazi(params),
        "jieqi/year" => crate::calendar_reference_api::compute("java_year", params),
        "jieqi/python/year" => {
            Ok(crate::calendar_reference_api::compute("python_year", params)
                .unwrap_or_else(|_| json!({"err":"param error"})))
        }
        "jieqi/birth" => Ok(crate::calendar_reference_api::compute("python_birth", params)
            .unwrap_or_else(|_| json!({"err":"param error"}))),
        "jieqi/nongli" => Ok(crate::calendar_reference_api::compute("python_nongli", params)
            .unwrap_or_else(|_| json!({"err":"param error"}))),
        "nongli/time" => crate::calendar_reference_api::compute("java_nongli", params),
        "calendar/month" => {
            crate::calendar_reference_api::compute("java_calendar", params)
        }
        "astroextra/ashtakoota" => xuanyu_india::ashtakoota::build_ashtakoota(params),
        "predict/td" => xuanyu_western::term_direction_api::calculate(params),
        "planetarium/state" => xuanyu_western::planetarium_state::compute_java(params),
        "cetian/texts" => xuanyu_cnyibu::cetian_texts::texts(),
        "qizhengelection/pan" => xuanyu_qizheng::qizheng_election_state::pan(params),
        "qizhengelection/eclipses" => xuanyu_qizheng::qizheng_election_state::eclipses(params),
        "qizhengelection/azimuthsearch" => {
            xuanyu_qizheng::qizheng_election_state::azimuth_search(params)
        }
        _ => unreachable!("canonical endpoint table and dispatch agree"),
    })
}

fn bound_expansion(endpoint: &str, params: &Value) -> Result<(), String> {
    // Repeated angles are meaningful to the source. Reject excessive work
    // explicitly instead of deduplicating or silently truncating its result.
    fn angle_count(value: &Value) -> usize {
        match value {
            Value::Array(values) => values.len(),
            Value::Object(values) => values.len(),
            Value::String(value) => value.chars().count(),
            _ => 0,
        }
    }
    let excessive = match endpoint {
        "predict/pd" => params.get("pdaspects").and_then(Value::as_array).is_some_and(|values| values.len() > 256)
            || params.get("pd").and_then(|value| value.get("pdaspects"))
                .and_then(Value::as_array).is_some_and(|values| values.len() > 256),
        "chart3d/state" => params.get("aspects").is_some_and(|value| {
            match value.as_str().and_then(|value| serde_json::from_str::<Value>(value).ok()) {
                Some(decoded) => angle_count(&decoded) > 256,
                None => angle_count(value) > 256,
            }
        }),
        "chart3d/python/state" => params.get("aspects").is_some_and(|value| angle_count(value) > 256),
        _ => false,
    };
    if excessive { Err("相位数量超过本机单次计算上限 256".to_owned()) } else { Ok(()) }
}

fn response_result((status, body): (u16, Value)) -> Result<Value, String> {
    if status < 400 { Ok(body["Result"].clone()) } else {
        Err(body.get("message").and_then(Value::as_str).unwrap_or("参考计算未能完成").to_owned())
    }
}

/// Map a dispatched result to the native envelope and HTTP status. Qizheng
/// source errors intentionally remain HTTP 200 with ResultCode -1.
pub fn envelope(endpoint: &str, result: Result<Value, String>) -> (u16, Value) {
    let workbench_event = endpoint.trim_start_matches('/') == "location/acgevent";
    let endpoint = canonical(endpoint).unwrap_or("");
    match result {
        Err(message) if message == INVALID_OBJECT => {
            (400, json!({"code":"INVALID_INPUT", "message":message}))
        }
        Err(message) if message.starts_with(JAVA_FINAL_EXCEPTION) => (
            500,
            serde_json::from_str(&message[JAVA_FINAL_EXCEPTION.len()..])
                .expect("Java protocol error is internally serialized JSON"),
        ),
        Err(message) if matches!(endpoint, "jdn/date" | "jdn/num")
            && message.starts_with(JAVA_JDN_EXCEPTION) => (
                500,
                json!({"ResultCode":9999,"Result":&message[JAVA_JDN_EXCEPTION.len()..]}),
            ),
        Err(_) if endpoint == "qizhengelection/pan" => (
            200,
            json!({"ResultCode":-1,"Result":"qizheng election calculation failed"}),
        ),
        Err(_) if endpoint == "qizhengelection/eclipses" => (
            200,
            json!({"ResultCode":-1,"Result":"eclipse search failed"}),
        ),
        Err(_) if endpoint == "qizhengelection/azimuthsearch" => (
            200,
            json!({"ResultCode":-1,"Result":"azimuth search failed"}),
        ),
        Err(_) if endpoint == "qimen/pan" => (
            200,
            json!({"ResultCode":-1,"Result":"qimen calculation failed"}),
        ),
        Err(_) if endpoint == "wangji/xinyi" => (
            200,
            json!({"ResultCode":-1,"Result":"xinyi calculation failed"}),
        ),
        Err(message) => (400, json!({"code":"INVALID_INPUT", "message":message})),
        Ok(mut value) if workbench_event => {
            value["completeAcgAvailable"] = Value::Bool(false);
            (200, value)
        }
        Ok(value) if eastern_protocol::supported(endpoint) || scan_protocol::supported(endpoint)
            || india_protocol::supported(endpoint) || acg_protocol::supported(endpoint)
            || chart_protocol::supported(endpoint) || predictive_protocol::supported(endpoint) => (200, value),
        Ok(value) if endpoint == "liureng/runyear" => (200, json!({
            "ResultCode":0,"Result":value,"age":value["age"],
            "ageCycle":value["ageCycle"],"year":value["year"]
        })),
        Ok(value) => (200, json!({"ResultCode":0,"Result":value})),
    }
}

/// Source election scans treat non-object bodies as an empty set of inputs.
pub fn is_scan(endpoint: &str) -> bool {
    canonical(endpoint).is_some_and(scan_protocol::supported)
}

/// A few reference controllers interpret null, lists and scalar bodies themselves.
pub fn accepts_non_object(endpoint: &str) -> bool {
    canonical(endpoint).is_some_and(|endpoint| {
        scan_protocol::supported(endpoint)
            || sky_protocol::supported(endpoint)
            || eastern_protocol::supported(endpoint)
            || india_protocol::supported(endpoint)
            || acg_protocol::supported(endpoint)
            || chart_protocol::supported(endpoint)
            || predictive_protocol::supported(endpoint)
    })
}

/// Resolve query values with the same precedence as the upstream controllers.
pub fn merge_query(
    endpoint: &str,
    mut body: Map<String, Value>,
    query: impl IntoIterator<Item = (String, String)>,
) -> Value {
    let endpoint = canonical(endpoint).unwrap_or("");
    let override_body = scan_protocol::supported(endpoint) || endpoint == "astroextra/ashtakoota";
    for (key, value) in query {
        if override_body || !body.contains_key(&key) {
            body.insert(key, Value::String(value));
        }
    }
    Value::Object(body)
}
