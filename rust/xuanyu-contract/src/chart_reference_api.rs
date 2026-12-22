//! Direct WebChartSrv boundaries. Java controller assembly remains separate.
use crate::astro_relative::{perchart_sections, western_params, western_predictives};
use xuanyu_ephe::chart_parameters;
use serde_json::{json, Map, Value};

pub const CLASSICAL_ECHO: &[&str] = &[
    "termsVariant",
    "leoBoundFirst",
    "geminiBoundEmended",
    "triplicity",
    "lotReversal",
    "westNodeType",
    "sectBuffer",
    "sunriseMode",
    "houseCuspAdvance",
    "cazimiOrb",
    "combustOrb",
    "underBeamsOrb",
    "vocMode",
    "vocIncludeOuter",
    "starOrb",
    "starOrbMode",
    "antisciaOrb",
    "viaCombustaVariant",
    "lotsDocReverse",
    "nodeExaltation",
    "combustOwnChariotExempt",
    "westLilithType",
    "topocentricMoon",
    "stationMarking",
    "hermeticLotsReversal",
    "erosConstruction",
    "lotFortuneVariant",
    "lotFatherCombustAlt",
    "lotProjection",
    "dignityDebilities",
    "almutenTripMode",
    "planetaryHourMethod",
    "orbSystem",
    "luminaryOrbBonus",
    "aspectIncludeCusps",
    "aspectIncludeLots",
    "aspectIncludeMidpoints",
    "solarReturnVariant",
    "returnLatitudeMode",
    "vulcanCalc",
    "customTermsDay",
    "customTermsNight",
    "siderealAyanamsa",
    "userAyanT0",
    "userAyanDeg",
    "orbs",
    "orbScale",
];

pub use xuanyu_core::shared_primitives::truthy_py as truthy;

fn number(value: &Value) -> Option<f64> {
    match value {
        Value::Bool(value) => Some(if *value { 1.0 } else { 0.0 }),
        Value::Number(value) => value.as_f64(),
        Value::String(value) => value.trim().parse().ok(),
        _ => None,
    }
}

// GeoPos delegates list inputs to flatlib.angle.toFloat, before range checks.
pub(crate) fn source_coordinate(value: &Value) -> Result<f64, String> {
    if let Some(parts) = value.as_array() {
        // flatlib.angle.slistFloat always treats slot zero as a sign,
        // including when the caller supplied an unsigned numeric list.
        let sign = if parts.first().ok_or("empty coordinate list")? == "-" {
            -1.0
        } else {
            1.0
        };
        let parts = &parts[1..];
        let mut coordinate = 0.0;
        for (index, part) in parts.iter().enumerate() {
            let value = match part {
                Value::Bool(value) => f64::from(u8::from(*value)),
                Value::Number(value) => value.as_f64().ok_or("invalid coordinate component")?,
                _ => return Err("invalid coordinate component".into()),
            };
            coordinate += value / 60_f64.powi(index as i32);
        }
        return Ok(sign * coordinate);
    }
    chart_parameters::coordinate(Some(value), f64::NAN, f64::MAX)
}

fn repr(value: &Value) -> String {
    match value {
        Value::Null => "None".into(),
        Value::Bool(true) => "True".into(),
        Value::Bool(false) => "False".into(),
        Value::String(value) => format!(
            "'{}'",
            value
                .replace('\\', "\\\\")
                .replace('\'', "\\'")
                .replace('\n', "\\n")
                .replace('\r', "\\r")
                .replace('\t', "\\t")
        ),
        Value::Array(values) => format!(
            "[{}]",
            values.iter().map(repr).collect::<Vec<_>>().join(", ")
        ),
        Value::Object(values) => format!(
            "{{{}}}",
            values
                .iter()
                .map(|(key, value)| format!("{}: {}", repr(&json!(key)), repr(value)))
                .collect::<Vec<_>>()
                .join(", ")
        ),
        value => value.to_string(),
    }
}

/// websrv._guards.validate_geo: optional GPS is one try-block; a bad GPS
/// value skips the rest of that block, then lat/lon are checked independently.
pub fn geography_error(params: &Value) -> Option<Value> {
    for (key, limit) in [("gpsLat", 90.0), ("gpsLon", 180.0)] {
        if let Some(value) = params.get(key).filter(|value| !value.is_null()) {
            let Some(value) = number(value) else {
                break;
            };
            if value < -limit || value > limit {
                return Some(json!({"err":"invalid_coordinates", "detail":format!(
                    "{key} must be within [-{}, {}], got {value:?}", limit as i32, limit as i32)}));
            }
        }
    }
    for (key, limit) in [("lat", 90.0), ("lon", 180.0)] {
        let Some(raw) = params
            .get(key)
            .filter(|value| !value.is_null() && value.as_str() != Some(""))
        else {
            continue;
        };
        let value = match source_coordinate(raw) {
            Ok(value) => value,
            Err(_) => {
                return Some(json!({"err":"invalid_coordinates", "detail":format!(
                "{key} is not a parsable coordinate: {}", repr(raw))}))
            }
        };
        if value < -limit || value > limit {
            // geopos keeps JSON integers as integers and parses strings to floats.
            let value = if raw.is_i64() || raw.is_u64() {
                raw.to_string()
            } else {
                format!("{value:?}")
            };
            return Some(json!({"err":"invalid_coordinates", "detail":format!(
                "{key} must be within [-{limit:.1}, {limit:.1}], got {value}")}));
        }
    }
    None
}

/// Flat Python data must not acquire workbench aliases, nested options, or
/// the Java BFF's arcminute quantization. Retain the original map for echoes.
pub(crate) fn source_input(params: &Value, require_hsys: bool) -> Result<Value, String> {
    let object = params.as_object().ok_or("request must be an object")?;
    for key in ["date", "time", "zone", "lat", "lon"] {
        let value = object.get(key).ok_or_else(|| format!("missing {key}"))?;
        if value.is_null() {
            return Err(format!("invalid {key}"));
        }
    }
    if require_hsys && !object.contains_key("hsys") {
        return Err("missing hsys".into());
    }
    let mut input = params.clone();
    chart_parameters::normalize_perchart_ad(&mut input)?;
    chart_parameters::normalize_perchart_zodiacal(&mut input);
    let object = input.as_object_mut().unwrap();
    for key in [
        "options",
        "latitude",
        "longitude",
        "_sourcePerChartLat",
        "_sourcePerChartLon",
    ] {
        object.remove(key);
    }
    // Source Date accepts year zero and the civil reform gap. Workbench
    // validation remains strict; only these raw source adapters select it.
    object.insert("_sourcePerChartCalendar".into(), json!(true));
    // PerChart.__init__ fixes this property to False, regardless of data.
    object.insert("tradition".into(), json!(false));
    object.entry("strongRecption").or_insert(json!(true));
    for key in ["lat", "lon"] {
        if object.get(key).is_some_and(Value::is_array) {
            // Geometry parses Flatlib's DMS list, but PerChart retains the raw
            // request value for its independent planetary-hours calculation.
            let raw = object[key].clone();
            let value = source_coordinate(&raw)?;
            object.insert(
                if key == "lat" {
                    "_sourcePerChartLat"
                } else {
                    "_sourcePerChartLon"
                }
                .into(),
                raw,
            );
            object.insert(key.into(), json!(value));
        }
        if let Some(Value::Number(value)) = object.get(key) {
            let value = value.as_f64().ok_or("invalid coordinate")?;
            let text = if value.is_sign_negative() {
                format!("{}{}0", value.abs(), if key == "lat" { 's' } else { 'w' })
            } else {
                value.to_string()
            };
            object.insert(key.into(), json!(text));
        }
    }
    Ok(input)
}

/// PerChart's normalized PD metadata, before ChartController overlays its
/// explicit request values. The ten extra settings are always present.
pub fn primary_metadata(params: &Value) -> Map<String, Value> {
    let mut out = Map::new();
    for (key, default) in [
        ("showPdBounds", json!(1)),
        ("pdtype", json!(0)),
        ("pdTimeKey", json!("Ptolemy")),
    ] {
        out.insert(key.into(), params.get(key).cloned().unwrap_or(default));
    }
    let method = params["pdMethod"]
        .as_str()
        .filter(|value| {
            [
                "core_alchabitius",
                "horosa_legacy",
                "placidus",
                "regiomontanus",
                "campanus",
                "topocentric",
                "meridian",
                "porphyry",
                "equal_ecliptic",
                "equal_hour_circle",
                "morinus",
                "in_zodiaco_lon",
                "in_zodiaco_abs",
            ]
            .contains(value)
        })
        .unwrap_or("core_alchabitius");
    out.insert("pdMethod".into(), json!(method));
    let enabled = |value: &Value| {
        value == &json!(true)
            || value.as_f64() == Some(1.0)
            || matches!(value.as_str(), Some("1" | "true"))
    };
    let off = |value: &Value| {
        value == &json!(false)
            || value.as_f64() == Some(0.0)
            || matches!(value.as_str(), Some("0" | "false"))
    };
    for key in ["pdDirect", "pdTradConverse"] {
        out.insert(
            key.into(),
            json!(i32::from(!params.get(key).is_some_and(off))),
        );
    }
    for (key, default) in [
        ("pdConverse", true),
        ("pdAntiscia", false),
        ("pdTerms", false),
        ("pdIgnoreSigLat", false),
        ("pdIgnorePromLat", false),
        ("pdLunarParallax", false),
        ("pdTruePosition", false),
        ("pdSolarArcRegressive", false),
    ] {
        out.insert(
            key.into(),
            json!(i32::from(params.get(key).map(enabled).unwrap_or(default))),
        );
    }
    for (key, maximum) in [
        ("pdAspectSide", 2),
        ("pdYearDays", 1),
        ("pdPromAspectLat", 4),
    ] {
        let value = params
            .get(key)
            .and_then(|value| match value {
                Value::String(value) => value.trim().parse::<i64>().ok(),
                _ => number(value)
                    .filter(|value| value.is_finite())
                    .map(|value| value as i64),
            })
            .unwrap_or(0);
        out.insert(
            key.into(),
            json!(if (0..=maximum).contains(&value) {
                value
            } else {
                0
            }),
        );
    }
    let geometry = params["pdGeometry"]
        .as_str()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    out.insert(
        "pdGeometry".into(),
        json!(if geometry == "classic" {
            "classic"
        } else {
            "improved"
        }),
    );
    out.insert("pdSyncRev".into(), json!(crate::reference_techniques::PD_SYNC_REV));
    out
}

fn source_params(computed: &Value, chart: &Value, params: &Value, derived: bool) -> Value {
    let raw = computed.get("params").unwrap_or(&Value::Null);
    let mut out = western_params(raw, params, false)
        .as_object()
        .cloned()
        .unwrap();
    out.retain(|key, _| {
        matches!(
            key.as_str(),
            "birth" | "ad" | "lat" | "lon" | "hsys" | "zone" | "tradition" | "zodiacal"
        ) || (!derived && matches!(key.as_str(), "siderealAyanamsa" | "doubingSu28"))
    });
    out.insert("tradition".into(), json!(false));
    for key in ["lat", "lon", "hsys", "zone"] {
        out.insert(key.into(), params[key].clone());
    }
    if !derived {
        out.insert("siderealAyanamsa".into(), chart["siderealAyanamsa"].clone());
        out.insert("doubingSu28".into(), json!(kinperchart::su28_mode(params)));
    }
    out.extend(primary_metadata(params));
    out.insert(
        "termsVariant".into(),
        json!(crate::astro_derived::terms_variant_of(
            params.get("termsVariant")
        )),
    );
    for key in CLASSICAL_ECHO {
        if let Some(value) = params.get(*key).filter(|value| !value.is_null()) {
            out.insert((*key).into(), value.clone());
        }
    }
    Value::Object(out)
}

/// `helper.getChartObj`, shared by dice and newly constructed return charts.
/// Unlike the main-chart handler it echoes only the four original PD settings.
pub(crate) fn helper_result(pc: &kinperchart::PerChart, params: &Value) -> Result<Value, String> {
    let computed = pc.chart();
    let chart = pc.chart_obj()?;
    let mut out = perchart_sections(pc, computed).map_err(|error| format!("{error:?}"))?;
    let mut metadata = source_params(computed, &chart, params, false);
    metadata.as_object_mut().unwrap().retain(|key, _| {
        ![
            "pdDirect",
            "pdConverse",
            "pdAntiscia",
            "pdTerms",
            "pdGeometry",
            "pdAspectSide",
            "pdTradConverse",
            "pdIgnoreSigLat",
            "pdIgnorePromLat",
            "pdLunarParallax",
            "pdTruePosition",
            "pdSolarArcRegressive",
            "pdYearDays",
            "pdPromAspectLat",
            "termsVariant",
        ]
        .contains(&key.as_str())
    });
    if let Some(value) = params.get("name") {
        metadata["name"] = value.clone();
    }
    for key in CLASSICAL_ECHO {
        if let Some(value) = params.get(*key).filter(|value| !value.is_null()) {
            metadata[*key] = value.clone();
        }
    }
    out.insert("params".into(), metadata);
    out.insert("chart".into(), chart);
    if let Some(Value::Object(surround)) = out.get_mut("surround") {
        surround.retain(|key, _| ["planets", "attacks", "houses"].contains(&key.as_str()));
    }
    if params.get("predictive").is_some_and(truthy) {
        out.insert(
            "predictives".into(),
            western_predictives(computed, params).map_err(|error| format!("{error:?}"))?,
        );
    }
    Ok(Value::Object(out))
}

fn main_chart(params: &Value) -> Result<Value, String> {
    let input = source_input(params, true)?;
    xuanyu_ephe::with_reference_ephemeris_request(
        xuanyu_ephe::ReferenceEphemerisPolicy::configured(),
        || {
            let pc = kinperchart::PerChart::new(&input)?;
            let computed = pc.chart();
            let mut chart = pc.chart_obj()?;
            if let Ok(alm) = xuanyu_western::astroextra_engine::chart_almuten_figuris(computed, &input) {
                chart["almutenFiguris"] = alm;
            }
            let mut out = perchart_sections(&pc, computed).map_err(|error| format!("{error:?}"))?;
            out.insert(
                "params".into(),
                source_params(computed, &chart, params, false),
            );
            out.insert("chart".into(), chart);
            if let Some(value) = pc.extra_aspects()? {
                out.insert("extraAspects".into(), value);
            }
            if let Some(value) = pc.vulcan()? {
                out.insert("vulcan".into(), value);
            }
            if params["guolaoLifeMode"] == "yumao" {
                out["params"]["guolaoLifeMode"] = json!("yumao");
                out["params"]["guolaoSunRiseTime"] = out["chart"]["sunRiseTime"].clone();
            }
            if params.get("predictive").is_some_and(truthy) {
                let mut predictive_input = input.clone();
                if let Some(value) = params.get("includePrimaryDirection") {
                    let enabled = value
                        .as_str()
                        .map(|value| {
                            ["1", "true", "yes", "y", "on"]
                                .contains(&value.trim().to_ascii_lowercase().as_str())
                        })
                        .unwrap_or_else(|| truthy(value));
                    predictive_input["includePrimaryDirection"] = json!(enabled);
                }
                out.insert(
                    "predictives".into(),
                    western_predictives(computed, &predictive_input)
                        .map_err(|error| format!("{error:?}"))?,
                );
            }
            Ok(Value::Object(out))
        },
    )
}

fn derived_chart(action: &str, params: &Value) -> Result<Value, String> {
    let mut input = source_input(params, true)?;
    input["predictive"] = json!(false);
    let raw = xuanyu_ephe::forwarded_ephemeris_request(
        xuanyu_ephe::ReferenceEphemerisPolicy::configured(),
        || {
            xuanyu_western::astro_direction_swiss_original::calculate(
                if action == "chart13" {
                    "chart13"
                } else {
                    "chart12"
                },
                &input,
            )
        },
    )?;
    let mut out = raw["chart"].clone();
    out.as_object_mut()
        .ok_or("missing derived chart")?
        .retain(|key, _| {
            [
                "params",
                "chart",
                "receptions",
                "mutuals",
                "declParallel",
                "aspects",
                "lots",
                "surround",
                "guoStarSect",
            ]
            .contains(&key.as_str())
        });
    let metadata = source_params(&out, &out["chart"], params, true);
    out["params"] = metadata;
    let chart = out["chart"]
        .as_object_mut()
        .ok_or("missing derived chart fields")?;
    chart.retain(|key, _| kinperchart::CHART_OBJ_KEYS.contains(&key.as_str()));
    if let Some(objects) = chart.get_mut("objects").and_then(Value::as_array_mut) {
        for object in objects {
            if matches!(object["id"].as_str(), Some("Asc" | "Desc" | "MC" | "IC")) {
                object.as_object_mut().unwrap().remove("lonspeed");
            }
        }
    }
    if let Some(houses) = chart.get_mut("houses").and_then(Value::as_array_mut) {
        for house in houses {
            for key in ["antisciaPoint", "cantisciaPoint", "mansion"] {
                house.as_object_mut().unwrap().remove(key);
            }
        }
    }
    if let Some(lots) = out.get_mut("lots").and_then(Value::as_array_mut) {
        for lot in lots {
            for key in ["antisciaPoint", "cantisciaPoint", "mansion"] {
                lot.as_object_mut().unwrap().remove(key);
            }
        }
    }
    Ok(out)
}

pub fn guard_error(action: &str, params: &Value) -> Option<Value> {
    if action == "chart" && params.is_object() {
        let probe = |key| {
            params
                .get(key)
                .map(|value| {
                    value
                        .as_str()
                        .map(str::to_owned)
                        .unwrap_or_else(|| repr(value))
                })
                .unwrap_or_default()
        };
        if probe("date").contains("NaN")
            || probe("time").contains("NaN")
            || probe("date").trim().is_empty()
        {
            return Some(json!({"err":"invalid_date"}));
        }
        if let Some(error) = geography_error(params) {
            return Some(error);
        }
    }
    None
}

pub fn calculate_python(action: &str, params: &Value) -> Value {
    if let Some(error) = guard_error(action, params) {
        return error;
    }
    match action {
        "chart" => main_chart(params),
        "chart13" | "chart12" => derived_chart(action, params),
        _ => Err("unknown chart action".into()),
    }
    .unwrap_or_else(|_| json!({"err":"param error"}))
}

/// QueryChartController uses the raw Python chart, then appends lunar/four
/// columns and request GPS fields. Main ChartController enrichments are separate.
pub fn calculate_archive_chart(params: &Value) -> Result<Value, String> {
    use crate::kinds::c_python_core::astrology::project_only_four_columns;
    let mut result = main_chart(params)?;
    for key in ["gpsLat", "gpsLon", "pdtype", "pdMethod", "pdTimeKey"] {
        if let Some(value) = params.get(key) {
            result["params"][key] = value.clone();
        }
    }

    if params["predictive"] == true && params["includePrimaryDirection"] == true {
        let directions = xuanyu_western::primary_direction_reference_api::calculate_python(params)?;
        result["predictives"]["primaryDirection"] = directions["pd"].clone();
    }

    let mut lunar = source_input(params, true)?;
    lunar["gender"] = json!(true);
    lunar["adjustJieqi"] = json!(false);
    lunar["timeAlg"] = json!(0);
    for key in ["after23NewDay", "lateZiHourUseNextDay"] {
        lunar[key] = json!(xuanyu_ephe::java_parameters::integer(params.get(key), 1) == 1);
    }
    let core = xuanyu_bazi::metaphysics::compute_java_bazi(&lunar)?;
    result["chart"]["nongli"] =
        project_only_four_columns(&lunar, &core).map_err(|error| format!("{error:?}"))?;
    xuanyu_ephe::java_json::chart_result(&mut result);
    Ok(result)
}

/// The already projected ChartController arguments. Its main chart adds
/// life-master, four-columns and planet-sign sections; divisional charts use
/// NongliHelper's scalar-only lunar record and keep the derived geometry.
pub fn calculate_java(action: &str, params: &Value) -> Result<Value, String> {
    let mut result = if action == "chart" {
        let input = source_input(params, true)?;
        let mut result = crate::kinds::c_python_core::astrology::astrology_flat(&input)
            .map_err(|error| format!("{error:?}"))?;
        let metadata = source_params(&result, &result["chart"], params, false);
        result["params"] = metadata;
        if !params.get("predictive").is_some_and(truthy) {
            result.as_object_mut().unwrap().remove("predictives");
        }
        if let Some(mode) = params.get("guolaoLifeMode") {
            result["params"]["guolaoLifeMode"] = mode.clone();
            result["params"]["_guolaoLifeRev"] = json!("life_cotrans_v5_gumao_custom");
            if mode == "yumao" {
                result["params"]["guolaoSunRiseTime"] = result["chart"]["sunRiseTime"].clone();
            }
        }
        if params["doubingSu28"] == 4 {
            result["params"]["doubingSu28"] = json!(4);
            result["params"]["zodiacal"] = json!(1);
            result["params"]["guolaoZhengSidereal"] = json!(1);
        }
        result
    } else {
        let mut result = derived_chart(action, params)?;
        let mut args = params.clone();
        args["lat"] = json!("0n00");
        args["timeAlg"] = json!(0);
        args["_sourcePerChartCalendar"] = json!(true);
        let ad = xuanyu_ephe::java_parameters::integer(params.get("ad"), 1);
        if ["lon", "zone", "date", "time"]
            .iter()
            .all(|key| params[*key].is_string())
        {
            // fillNongli appends ':00' whenever time.length() < 19.
            // DateTimeUtility.getTimeNum only includes seconds with exactly
            // three segments, so a normal HH:MM:SS loses its seconds here.
            args["date"] = json!(params["date"].as_str().unwrap().replace('/', "-"));
            let mut time = params["time"].as_str().unwrap().to_string();
            if time.encode_utf16().count() < 19 {
                time.push_str(":00");
            }
            let parts: Vec<_> = time.split(':').collect();
            if parts.len() >= 2 {
                args["time"] = json!(format!(
                    "{}:{}:{}",
                    parts[0],
                    parts[1],
                    if parts.len() == 3 { parts[2] } else { "00" }
                ));
            }
            args["after23NewDay"] =
                json!(xuanyu_ephe::java_parameters::integer(params.get("after23NewDay"), 1) == 1);
            args["lateZiHourUseNextDay"] = json!(true);
            // Its string casts are handled separately at the Java boundary.
            result["chart"]["nongli"] = crate::nongli_calendar::nongli_record_with_calendar(
                &args,
                ad,
                &crate::nongli_calendar::chef_table(),
                true,
                false,
                false,
                crate::calendar_reference_api::derived_chart_calendar,
            )
            .unwrap_or_else(|_| empty_source_nongli());
        }
        if params.get("predictive").is_some_and(truthy)
            && params.get("includePrimaryDirection").is_some_and(truthy)
        {
            let pd = xuanyu_ephe::on_reference_python_worker(|| {
                xuanyu_western::primary_direction_reference_api::calculate_python(params)
            })?;
            result["predictives"] = json!({"primaryDirection":pd["pd"]});
        }
        result
    };
    result["params"]["showPdBounds"] = json!(1);
    for key in [
        "pdtype",
        "pdMethod",
        "pdTimeKey",
        "pdProjection",
        "pdFrame",
        "pdParallel",
        "pdRaptParallel",
        "pdFramework",
        "pdTimeKeyCustom",
        "pdSignificators",
        "pdPromissorTypes",
        "pdYears",
        "pdDirect",
        "pdConverse",
        "pdAntiscia",
        "pdTerms",
        "pdGeometry",
        "pdAspectSide",
        "pdTradConverse",
        "pdIgnoreSigLat",
        "pdIgnorePromLat",
        "pdLunarParallax",
        "pdTruePosition",
        "pdSolarArcRegressive",
        "pdYearDays",
        "pdPromAspectLat",
    ] {
        if let Some(value) = params.get(key) {
            result["params"][key] = value.clone();
        }
    }
    xuanyu_ephe::java_json::chart_result(&mut result);
    Ok(result)
}

/// NongLi.emptyNongLi().toMap(), used only by fillNongli's caught failures.
fn empty_source_nongli() -> Value {
    json!({"birth":"  ","year":"  ","yearJieqi":"  ","month":"  ","day":"  ",
        "dayInt":0,"monthInt":0,"time":"  ","leap":false,"monthGanZi":"  ","dayGanZi":"  ",
        "yearNaying":"  ","yearNayingElement":"  ","jieqiYearNaying":"  ","jieqiYearNayingElement":"  ",
        "ad":1,"dayOfWeek":0,"jdn":0.0,"jieqi":null,"jieqiTime":null,"jieqiJdn":0.0,
        "moonJdn":0.0,"moonTime":null,"date":null,"jiedelta":null,"jieord":0,"chef":null,
        "jieqiAtDayStart":null,"jieqiAtDayStartTime":null,"qimengYearGua":null})
}
