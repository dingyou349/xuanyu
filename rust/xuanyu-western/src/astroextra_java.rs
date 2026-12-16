//! Java AstroExtraController analysis projection for the PC operation.
//!
//! Source: 1f86099610876ae7a4ba6d8c36840a483d57c916, controller SHA256
//! eb04f231d654098be13a3a3b16af45e3c364f5970a8b4bfdeaa412252b939149.
//! Keep the direct Python analysis handler's independent parameter semantics.
use serde_json::{json, Map, Value};

const OPTIONAL_KEYS: &[&str] = &[
    "ad", "gpsLat", "gpsLon", "southchart", "strongRecption", "virtualPointReceiveAsp",
    "simpleAsp", "predictive", "tradition", "zodiacal", "fixedStarOrb", "startDate",
    "endDate", "startTime", "endTime", "includeTransits", "planets", "natalPoints",
    "aspects", "targetDate", "targetTime", "datetime", "orb", "startYear",
    "endYear", "count", "harmonic", "inner", "outer", "relative",
    "altitude", "body", "p1", "p2", "aspect", "eclipseKind",
    "minorVariant", "relocLat", "relocLon", "termsVariant", "voidClassical", "transformKind",
    "transformPlanet", "transformShift", "transformHouse", "transformVariant", "zodiacVersion", "hdTrueNode",
    "spiritQuadrant", "orbs", "orbScale", "draconicHouses", "eclipseTimeMode", "geminiBoundEmended",
    "leoBoundFirst", "triplicity", "dignityDebilities", "almutenTripMode", "planetaryHourMethod", "sectBuffer",
    "sunriseMode", "westNodeType", "nodeExaltation", "cazimiOrb", "combustOrb", "combustOwnChariotExempt",
    "underBeamsOrb", "vocMode", "vocIncludeOuter", "westLilithType", "topocentricMoon", "viaCombustaVariant",
    "lotReversal", "lotsDocReverse", "hermeticLotsReversal", "erosConstruction", "lotFortuneVariant", "lotFatherCombustAlt",
    "lotProjection", "orbSystem", "luminaryOrbBonus", "aspectIncludeCusps", "aspectIncludeLots", "aspectIncludeMidpoints",
    "antisciaOrb", "starOrb", "starOrbMode", "stationMarking", "solarReturnVariant", "returnLatitudeMode",
    "houseCuspAdvance", "vulcanCalc", "customTermsDay", "customTermsNight", "siderealAyanamsa", "userAyanT0",
    "userAyanDeg", "nerK", "nerT0", "nerKeepDec", "maxAge", "jayFrom",
    "mzSwap", "mzEqual", "transitStart", "transitDays", "transitPlanet", "transitKind",
    "method", "yearType", "turnStart", "turnOrder", "orbMode", "annualDays",
    "annualOrder", "releaser", "variant", "nineTime", "nineReverse", "rateKind",
    "movingStart", "devBasis", "diurnalMode", "detailFaces", "table", "conjKind",
    "meanTable", "flood", "cycleYear", "firdariaLevel", "firdariaYears", "profRate",
    "profBase", "dawrStart", "eraKind", "ingressPoint", "lunarMethod", "mundoSystem",
    "midpointCoord", "mpdKey", "weatherMonths",
];

// TransData keeps each submitted name and its lowercase name; get prefers
// an exact non-null value, then the lowercase spelling. The final scan also
// supports a single submitted spelling with different casing.
fn lookup<'a>(params: &'a Map<String, Value>, key: &str) -> Option<&'a Value> {
    params.get(key).filter(|value| !value.is_null())
        .or_else(|| params.get(&key.to_ascii_lowercase()).filter(|value| !value.is_null()))
        .or_else(|| params.iter().rev().find_map(|(name, value)| {
            (name.eq_ignore_ascii_case(key) && !value.is_null()).then_some(value)
        }))
}

/// AstroExtraController's four parameter projections. Java null is absent;
/// cycle years and house/zodiac selectors use TransData's integer conversion.
pub fn project_params(action: &str, params: &Value) -> Result<Value, (i64, String)> {
    let source = params.as_object().ok_or_else(|| (9999, "params.error".to_owned()))?;
    let mut forwarded = Map::new();
    let get = |key| lookup(source, key);
    let relative = matches!(action, "relative" | "ashtakoota");
    if matches!(action, "greatconj" | "planetcycles" | "barbault") {
        for (key, default) in [("startYear", 1900), ("endYear", if action == "barbault" {2050} else {2100})] {
            forwarded.insert(key.into(), json!(xuanyu_ephe::java_parameters::integer(get(key), default)));
        }
        let optional: &[&str] = match action {
            "planetcycles" => &["p1", "p2", "aspect", "center"],
            "barbault" => &["stepMonths", "planets", "center", "harm"],
            _ => &[],
        };
        for key in optional {
            if let Some(value) = get(key) { forwarded.insert((*key).into(), value.clone()); }
        }
    } else {
        let required: &[(&str, i64)] = if relative { &[("inner",391001),("outer",391002)] }
            else { &[("date",390001),("time",390002),("zone",390003),("lat",390004),("lon",390005)] };
        for (key, code) in required {
            forwarded.insert((*key).into(), get(key).ok_or_else(|| (*code, format!("miss.{key}")))?.clone());
        }
        forwarded.insert("hsys".into(), json!(xuanyu_ephe::java_parameters::integer(get("hsys"), 0)));
        if relative {
            forwarded.insert("zodiacal".into(), json!(xuanyu_ephe::java_parameters::integer(get("zodiacal"), 0)));
        }
        let optional: &[&str] = if relative { &["siderealAyanamsa", "relative", "orbs", "orbScale"] } else { OPTIONAL_KEYS };
        for key in optional {
            if let Some(value) = get(key) { forwarded.insert((*key).into(), value.clone()); }
        }
        if action == "ashtakoota" {
            if let Some(value) = get("maleSide") { forwarded.insert("maleSide".into(), value.clone()); }
        }
    }
    if action == "analysis" { forwarded.insert("_v".into(), json!("cls1")); }
    Ok(Value::Object(forwarded))
}

/// Apply the Java controller whitelist and analysis helper's cache salt.
/// The outer PC envelope continues to echo the caller's original request.
pub fn analyze_chart(params: &Value) -> Result<Value, String> {
    let params = params.as_object().ok_or("PC analysis params must be an object")?;
    let mut forwarded = Map::new();
    for key in ["date", "time", "zone", "lat", "lon"] {
        forwarded.insert(key.to_owned(), lookup(params, key)
            .ok_or_else(|| format!("PC analysis missing {key}"))?.clone());
    }
    forwarded.insert("hsys".to_owned(), json!(
        xuanyu_ephe::java_parameters::integer(lookup(params, "hsys"), 0)
    ));
    for key in OPTIONAL_KEYS {
        if let Some(value) = lookup(params, key) {
            forwarded.insert((*key).to_owned(), value.clone());
        }
    }
    // AstroHelper.getAstroExtraAnalysis forces this value after forwarding.
    forwarded.insert("_v".to_owned(), json!("cls1"));
    xuanyu_ephe::forwarded_ephemeris_request(xuanyu_ephe::ReferenceEphemerisPolicy::configured(), || {
        crate::astroextra_engine::analyze_chart(&Value::Object(forwarded))
    })
}
