//! Windows original astrostudy/perpredict.py::getPrimaryDirectionByZCoreKernel
//! focused Swiss-native subset: genuine 10 planets + true North Node,
//! ASC/MC significators, 0/60/90/120/180 promissor aspect branches,
//! Ptolemy/Naibod fixed annual time keys, source's |raw arc| <107.5
//! display gate and local-anniversary year interpolator. Unsupported
//! projection and optional sources are *explicitly rejected*, not guessed.
//! Original golden: astropy/tests/data/pd_calibration_corpus/
//! golden_alcabitius_ptolemy_v266.ndjson.gz, 5-field source rows.
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::chart_parameters;
use xuanyu_ephe::stable_order::TIE_EPS;
#[path = "astro_primary_projection_engine.rs"]
mod projection_engine;
#[cfg(test)]
#[path = "astro_primary_direct_zodiacal_v313_tests.rs"]
mod direct_zodiacal_v313_tests;
#[cfg(test)]
#[path = "astro_primary_legacy_options_v313_tests.rs"]
mod legacy_options_v313_tests;
#[path = "astro_primary_aspect_latitude.rs"]
mod aspect_latitude;
#[path = "astro_primary_edmund_v313.rs"]
mod edmund_v313;
#[path = "astro_primary_zodiacal_position_circle_v313.rs"]
mod zodiacal_position_circle_v313;
#[path = "astro_primary_field_plane_v313.rs"]
pub(crate) mod field_plane_v313;
#[cfg(test)]
#[path = "astro_primary_field_plane_v313_tests.rs"]
mod field_plane_v313_tests;
#[cfg(test)]
#[path = "astro_primary_field_plane_extra_v313_tests.rs"]
mod field_plane_extra_v313_tests;
#[cfg(test)]
#[path = "astro_primary_new_circles_zodiacal_v313_tests.rs"]
mod new_circles_zodiacal_v313_tests;
#[cfg(test)]
#[path = "astro_primary_new_circles_mundane_v313_tests.rs"]
mod new_circles_mundane_v313_tests;
#[cfg(test)]
#[path = "astro_primary_mundane_baseline_v313_tests.rs"]
mod mundane_baseline_v313_tests;
#[cfg(test)]
#[path = "astro_primary_geometry_v314_tests.rs"]
pub(crate) mod geometry_v314_tests;
#[cfg(test)]
#[path = "astro_primary_mundane_baseline_legacy_v313_tests.rs"]
mod mundane_baseline_legacy_v313_tests;
#[path = "astro_primary_mundane_alcabitius_v313.rs"]
pub(crate) mod mundane_alcabitius_v313;
#[path = "astro_primary_mundane_new_circles_v313.rs"]
mod mundane_new_circles_v313;
#[path = "astro_primary_mundane_position_circle_v313.rs"]
mod mundane_position_circle_v313;
#[cfg(test)]
#[path = "astro_primary_projection_full_validation.rs"]
mod projection_full_validation;
#[cfg(test)]
#[path = "astro_primary_optional_full_validation.rs"]
mod optional_full_validation;
#[cfg(test)]
#[path = "astro_primary_solar_keys.rs"]
mod solar_keys;
#[cfg(test)]
#[path = "astro_primary_sidereal_validation.rs"]
mod sidereal_validation;
#[path = "astro_primary_bounds_original.rs"]
mod bounds_source;
#[path = "astro_primary_release_original.rs"]
mod release_source;
#[path = "astro_primary_legacy_original.rs"]
mod legacy_source;
#[cfg(test)]
#[path = "astro_primary_historical_validation.rs"]
mod historical_validation;
#[path = "astro_primary_term_direction_original.rs"]
pub(crate) mod term_direction_source;
#[path = "astro_primary_terms_source.rs"]
pub mod terms_source;
#[path = "astro_primary_special_points.rs"]
mod special_points;
pub(crate) fn original_significator_pole(projection:&str,ra:f64,dec:f64,ramc:f64,phi:f64)->f64{
 match projection {
  "regiomontanus"|"campanus"=>projection_engine::position_pole_regio(ra,dec,ramc,phi),
  "topocentric"=>projection_engine::position_pole_topo(ra,dec,ramc,phi),
  _=>projection_engine::position_pole_placidus(ra,dec,ramc,phi),
 }
}
/// PerPredict._polarSafeHousesEx retries Whole Sign on a Swiss error.
/// EphemerisSession::houses instead returns a successful Porphyry fallback,
/// so inspect that marker rather than relying only on Result::or_else.
pub(crate) fn original_polar_safe_houses(
 ep:&ephemeris::EphemerisSession,jd:f64,lat:f64,lon:f64,system:u8
)->Result<ephemeris::HousePositions,String>{
 match ep.houses(jd,lat,lon,system,0) {
  Ok(houses) if houses.fallback.is_none()=>Ok(houses),
  _=>ep.houses(jd,lat,lon,b'W',0),
 }
}
/// Keep the selected T_* point identical to the PD kernel's original
/// three-source terms tables; arbitrary equal-house terms are invalid.
pub(crate) fn original_term_marker_lon(
 variant:i64,source_id:&str,request:&Value,is_diurnal:bool
)->Result<Option<f64>,String>{
 Ok(terms_source::event_term_points(variant,request,is_diurnal)?.into_iter()
  .find(|point|point.name==source_id).map(|point|point.lon))
}

/// Share the already validated original PD rosters with the 3D endpoint.
pub(crate) fn original_sky_stars(
 ep:&xuanyu_ephe::EphemerisSession,jd:f64,southchart:bool,sidereal:bool
)->Result<Vec<(String,f64,f64)>,String>{
 Ok(special_points::fixed_stars(ep,jd,"N",southchart,sidereal)?
  .into_iter().map(|p|(p.body,p.lon,p.lat)).collect())
}
pub(crate) fn original_sky_lots(natal:&Value)->Result<Vec<(String,f64,f64)>,String>{
 Ok(special_points::natal_lots(natal,"N")?
  .into_iter().map(|p|(p.body,p.lon,p.lat)).collect())
}
pub(crate) fn original_sky_is_star(name:&str)->bool{
 special_points::STARS.contains(&name)
}

use serde_json::{json, Value};
#[cfg(test)]
#[path = "astro_primary_mundane_alcabitius_v313_tests.rs"]
pub(crate) mod mundane_alcabitius_v313_tests;
#[cfg(test)]
#[path = "astro_primary_mundane_placidus_v313_tests.rs"]
mod mundane_placidus_v313_tests;
#[cfg(test)]
#[path = "astro_primary_mundane_position_circle_v313_tests.rs"]
mod mundane_position_circle_v313_tests;
#[cfg(test)]
#[path = "astro_primary_mundane_hour_v313_tests.rs"]
mod mundane_hour_v313_tests;
#[cfg(test)]
#[path = "astro_primary_mundane_ecliptic_v313_tests.rs"]
mod mundane_ecliptic_v313_tests;
#[cfg(test)]
#[path = "astro_primary_zodiacal_side_v313_tests.rs"]
mod zodiacal_side_v313_tests;
#[cfg(test)]
#[path = "astro_primary_southchart_v313_tests.rs"]
mod southchart_v313_tests;
#[cfg(test)]
#[path = "astro_primary_neo_v313_tests.rs"]
mod neo_v313_tests;
#[cfg(test)]
#[path = "astro_primary_along_neo_v313_tests.rs"]
mod along_neo_v313_tests;
#[cfg(test)]
#[path = "astro_primary_edmund_v313_tests.rs"]
mod edmund_v313_tests;
#[cfg(test)]
#[path = "astro_primary_aspect_latitude_v313_tests.rs"]
mod aspect_latitude_v313_tests;
#[cfg(test)]
#[path = "astro_primary_regio_zodiacal_v313_tests.rs"]
mod regio_zodiacal_v313_tests;
#[cfg(test)]
#[path = "astro_primary_semiarc_zodiacal_v313_tests.rs"]
pub(crate) mod semiarc_zodiacal_v313_tests;
#[cfg(test)]
#[path = "astro_primary_under_pole_zodiacal_v313_tests.rs"]
mod under_pole_zodiacal_v313_tests;
#[cfg(test)]
#[path = "astro_primary_mundane_topocentric_v313_tests.rs"]
pub(crate) mod mundane_topocentric_v313_tests;
#[cfg(test)]
#[path = "astro_primary_polar_cusps_v313_tests.rs"]
mod polar_cusps_v313_tests;
const FLAGS: i32 = ephemeris::SWIEPH | ephemeris::SPEED;
const ID_NAMES: [(&str, i32); 11] = [
    ("Sun", 0),
    ("Moon", 1),
    ("Mercury", 2),
    ("Venus", 3),
    ("Mars", 4),
    ("Jupiter", 5),
    ("Saturn", 6),
    ("Uranus", 7),
    ("Neptune", 8),
    ("Pluto", 9),
    ("North Node", 11),
];
/// Match PerPredict._pdFilterAspectSide after the core has built its rows.
/// Fixed stars are already renamed to their public FS/FSD/FSS IDs here.
fn zodiacal_aspect_side_keeps(prom: &str, sig: &str, side: i64) -> bool {
    if side != 1 && side != 2 { return true; }
    let prefix = prom.split('_').next().unwrap_or("");
    if prefix == "D" || prefix == "FSD" { return side == 1; }
    if prefix == "S" || prefix == "FSS" { return side == 2; }
    let aspect = if prefix == "N" || prefix == "FS" {
        prom.rsplit('_').next().and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.0).abs()
    } else { 0.0 };
    if (aspect - 180.0).abs() < 1e-9 { return true; }
    side == 2 || ["N_Asc_0", "N_MC_0", "N_Desc_0", "N_IC_0", "N_Vertex_0", "N_Antivertex_0"].contains(&sig)
}

#[derive(Clone)]
#[allow(dead_code)]
struct Point {
    name: String,
    body: String,
    lon: f64,
    lat: f64,
    is_angle: bool,
}
use crate::western_primitives::{norm180, norm360 as norm};
// flatlib.angle.closestdistance uses znorm, whose rounding near zero differs
// from the (x + 180) form used to normalize a primary-direction arc.
fn source_closest_delta(from: f64, to: f64) -> f64 {
    let d = norm(to - from);
    if d > 180.0 { d - 360.0 } else { d }
}
pub(crate) fn normalize_parameter_values(q: &mut Value) -> Result<(), String> {
    // Mirror PerChart's request normalization before choosing a framework or
    // projection. In particular CSV rosters are filtered, not rejected.
    for (key, allowed) in [
        (
            "pdSignificators",
            vec!["Desc", "IC", "Spirit", "Syzygy", "Cusps", "Stars", "Lots"],
        ),
        ("pdPromissorTypes", vec!["cusps", "stars", "lots"]),
    ] {
        if let Some(value) = q.get(key) {
            let items: Vec<String> = match value {
                Value::Array(items) => items.iter().filter_map(Value::as_str).map(str::to_string).collect(),
                Value::String(items) => items.split(',').map(str::trim).filter(|s| !s.is_empty()).map(str::to_string).collect(),
                _ => Vec::new(),
            };
            let items: Vec<String> = items.into_iter().filter(|s| allowed.contains(&s.as_str())).collect();
            q[key] = if items.is_empty() { Value::Null } else { json!(items) };
        }
    }
    let method = q["pdMethod"].as_str().unwrap_or("");
    if !["core_alchabitius", "horosa_legacy", "placidus", "regiomontanus", "campanus",
        "topocentric", "meridian", "porphyry", "equal_ecliptic", "equal_hour_circle",
        "morinus", "in_zodiaco_lon", "in_zodiaco_abs"].contains(&method) {
        q["pdMethod"] = json!("core_alchabitius");
    }
    for (key, valid) in [
        ("pdProjection", &["ptolemy", "placidus", "regiomontanus", "campanus", "topocentric",
            "zodiacal", "ra_direct", "in_zodiaco_lon", "in_zodiaco_abs", "horosa_legacy",
            "placidus_under_pole", "morinus", "horizontal", "koch"][..]),
        ("pdFrame", &["alcabitius", "placidus", "regiomontanus", "campanus", "topocentric",
            "meridian", "porphyry", "equal", "wholesign", "morinus", "koch", "equal_hour_circle"][..]),
    ] {
        if !q[key].as_str().is_some_and(|s| valid.contains(&s)) {
            q.as_object_mut().unwrap().remove(key);
        }
    }
    if !q["pdFramework"].as_str().is_some_and(|s| ["aspect", "bounds", "release"].contains(&s)) {
        q["pdFramework"] = json!("aspect");
    }
    if let Some(value) = q.get("pdYears") {
        let parsed = match value {
            Value::Bool(v) => Some(if *v { 1.0 } else { 0.0 }),
            Value::Number(v) => v.as_f64(),
            Value::String(v) => v.trim().parse::<f64>().ok(),
            _ => None,
        };
        let years = match parsed {
            Some(v) if v.is_infinite() => return Err("主限查询年数无穷大".into()),
            Some(v) if v.is_finite() => v.round_ties_even().clamp(1.0, 3000.0),
            _ => 100.0,
        };
        q["pdYears"] = json!(years as i64);
    }
    if let Some(value) = q.get("pdAspectSide") {
        let side = match value {
            Value::Bool(v) => Some(i64::from(*v)),
            Value::Number(v) => v.as_i64().or_else(|| v.as_f64().filter(|v| v.is_finite()).map(|v| v.trunc() as i64)),
            Value::String(v) => v.trim().parse::<i64>().ok(),
            _ => None,
        }.unwrap_or(0);
        q["pdAspectSide"] = json!(if [0,1,2].contains(&side) { side } else { 0 });
    }
    let explicitly_off = |v: &Value| {
        v == &json!(false) || v.as_f64() == Some(0.0) || matches!(v.as_str(), Some("0" | "false"))
    };
    let source_switch = |v: &Value| {
        v == &json!(true) || v.as_f64() == Some(1.0) || matches!(v.as_str(), Some("1" | "true"))
    };
    for key in ["pdDirect", "pdTradConverse"] {
        if let Some(value) = q.get(key) { q[key] = json!(!explicitly_off(value)); }
    }
    for key in ["pdConverse", "pdAntiscia", "pdTerms", "pdParallel", "pdRaptParallel",
        "pdIgnoreSigLat", "pdIgnorePromLat", "pdLunarParallax", "pdTruePosition", "pdSolarArcRegressive"] {
        if let Some(value) = q.get(key) { q[key] = json!(source_switch(value)); }
    }
    // Python bools compare equal to 0/1 and integral floats compare equal to
    // their corresponding integers. Explicit null or other types instead use
    // the original unfiltered two-category Flatlib fallback.
    let kind = match q.get("pdtype") {
        None => Some(0),
        Some(Value::Bool(v)) => Some(i64::from(*v)),
        Some(Value::Number(v)) => v.as_f64().filter(|v| v.is_finite() && v.fract() == 0.0)
            .filter(|v| *v >= 0.0 && *v <= 4.0).map(|v| v as i64),
        _ => None,
    };
    if let Some(kind) = kind { q["pdtype"] = json!(kind); }
    else { q["_pdLegacyBoth"] = json!(true); }
    Ok(())
}
fn normalized_options(p: &Value) -> Result<Value, String> {
    let mut q = chart_parameters::flatten_options(p)?;
    if q["date"].as_str().unwrap_or("").is_empty() {
        return Err("主限法要求真实出生日期".into());
    }
    // The Windows core uses FLG_SIDEREAL for every natal Swiss body
    // and uses the selected natal sidereal Asc/MC. RAMC remains the
    // geographic sidereal time, not an ayanamsa-subtracted angle.
    if !q["zodiacal"].is_null() &&
        !chart_parameters::is_sidereal(&q) &&
        !matches!(q["zodiacal"].as_i64(),Some(0)) &&
        !q["zodiacal"].as_str().is_some_and(|x| x.eq_ignore_ascii_case("tropical")||x=="0") {
        return Err("主限黄道模式无效，必须明确使用 Tropical 或 Sidereal".into());
    }
    // BCE source parity was independently verified by executing Windows
    // PerChart + PerPredict on 44 BCE: 941 Legacy / 668 Ptolemy events.
    if q["zone"].is_null()
        || q["zone"].as_str().is_some_and(|s| s.trim().is_empty())
        || q.get("lat").or_else(|| q.get("latitude")).is_none()
        || q.get("lon").or_else(|| q.get("longitude")).is_none()
    {
        return Err("主限需要真实出生时区及经纬度，不能使用默认坐标".into());
    }
    normalize_parameter_values(&mut q)?;
    Ok(q)
}

/// Bound expansion before any framework begins generating event rows. Empty
/// or non-list selections retain the reference's major-aspect fallback.
pub(crate) fn validate_aspect_count(q: &Value) -> Result<(), String> {
    if q.get("pdaspects").and_then(Value::as_array).is_some_and(|values| values.len() > 256) {
        Err("主限相位数量不能超过 256".into())
    } else { Ok(()) }
}
fn equatorial(ep: &ephemeris::EphemerisSession, lon: f64, lat: f64, eps: f64) -> (f64, f64) {
    let e = ep.transform_coordinates(lon, lat, -eps);
    (norm(e[0]), e[1])
}
fn pd_body_flags(q: &Value) -> i32 {
    FLAGS | if chart_parameters::is_sidereal(q) {ephemeris::SIDEREAL} else {0}
}
fn pd_anniversary_date(
    ep: &ephemeris::EphemerisSession,
    birth_jd: f64,
    age: f64,
    zone: f64,
    year_days: i64,
) -> (f64, String) {
    let output = ephemeris::civil_calendar::primary_direction_jd(birth_jd, zone, age, year_days);
    // Original flatlib.datetime.toCNString delegates to swe.jdut1_to_utc
    // (which applies leap-second data), not bare swe_revjul(UT1).
    // flatlib.datetime.sweJdnDate uses Julian calendar before
    // 1582-10-15 UTC. Proleptic Gregorian formatting would shift
    // Julius Caesar's 44 BCE events by two calendar days.
    let (year, month, day, hour, minute, second) =
        ep.ut1_to_utc(output, output >= 2299160.5);
    // flatlib Date.toCNString: astronomical year 0 maps to historical -1;
    // Python '%02d' pads positive 1..9 to 2 places, not to four places.
    let historical_year = if year <= 0 { year - 1 } else { year };
    (
        output,
        format!(
            "{historical_year:02}-{month:02}-{day:02} {hour:02}:{minute:02}:{:02}",
            second as u32
        ),
    )
}

#[cfg(test)]
mod v312_solar_anniversary_tests {
    use super::*;
    #[test]
    fn bce_years_use_the_upstream_continuous_anniversary_axis() {
        let ep = ephemeris::EphemerisSession::new(None).unwrap();
        let birth = ephemeris::civil_calendar::julday_display(-300, 5, 10, 12.0);
        let (next, _) = pd_anniversary_date(&ep, birth, 1.0, 0.0, 0);
        assert!(next - birth == 365.0 || next - birth == 366.0,
            "a civil anniversary must be an integer day span, got {}", next-birth);
        let (far, _) = pd_anniversary_date(&ep, birth, 30.0, 0.0, 0);
        assert_eq!(far - birth,
            ephemeris::civil_calendar::solar_anniversary_jdn(birth,30,true)-birth);
    }
}

fn arc_source(
    ep: &ephemeris::EphemerisSession,
    eps: f64,
    lat: f64,
    ramc: f64,
    prom: &Point,
    sig: &Point,
    prom_z_lat: f64,
    years: f64,
) -> Option<(f64, f64)> {
    arc_source_with_core_geometry(ep, eps, lat, lat, ramc, prom, sig, prom_z_lat, years)
}

// Flatlib's natal latitude and PerPredict's core latitude can differ when a
// coordinate includes seconds. ASC uses the former; the remaining core axis
// formulae and RAMC use the latter.
fn arc_source_with_core_geometry(
    ep: &ephemeris::EphemerisSession,
    eps: f64,
    asc_lat: f64,
    core_lat: f64,
    ramc: f64,
    prom: &Point,
    sig: &Point,
    prom_z_lat: f64,
    years: f64,
) -> Option<(f64, f64)> {
    let (ra_p, dec_p) = equatorial(ep, prom.lon, prom_z_lat, eps);
    let (ra_s, _) = equatorial(ep, sig.lon, sig.lat, eps);
    let raw = if sig.name == "N_Asc_0" {
        let term = asc_lat.to_radians().tan() * dec_p.to_radians().tan();
        // Source _coreObliqueAscension delegates to flatlib.utils.ascdiff,
        // which clamps circumpolar ascensional differences to ±90°.
        // Vertex and Desc use separate source paths with a strict domain.
        let prom_oa = norm(ra_p - term.clamp(-1.0,1.0).asin().to_degrees());
        prom_oa - norm(ramc + 90.0)
    } else if sig.name == "N_Vertex_0" {
        let co_lat = 90.0 - core_lat;
        let x = dec_p.to_radians().tan() * co_lat.to_radians().tan();
        if x.abs() >= 1.0 {
            return None;
        }
        ra_p - x.asin().to_degrees() - (ramc + 270.0)
    } else if sig.name == "N_Desc_0" {
        let term = core_lat.to_radians().tan() * dec_p.to_radians().tan();
        if term.abs() >= 1.0 {
            return None;
        }
        ra_p + term.asin().to_degrees() - (ramc - 90.0)
    } else if sig.name == "N_IC_0" {
        ra_p - (ramc + 180.0)
    } else if sig.name == "N_MC_0" {
        let (mc_ra, _) = equatorial(ep, sig.lon, 0.0, eps);
        ra_p - mc_ra
    } else {
        ra_s - ra_p
    };
    let value = norm180(raw);
    if !value.is_finite() || value.abs() <= 1e-12 {
        return None;
    }
    // Original window filters only ten core planets; node, lots and angles
    // never silently acquire the ten-planet threshold.
    let core_planet = |name: &str| ID_NAMES[..10].iter().any(|(n, _)| *n == name);
    if years <= 180.0 && core_planet(&prom.body) && core_planet(&sig.body) && raw.abs() >= 107.5 {
        return None;
    }
    Some((value, raw))
}
fn parse_aspects(q: &Value) -> Result<Vec<(f64, String)>, String> {
    let vals = q["pdaspects"]
        .as_array()
        // PerChart falls back to the major aspects for an empty selection.
        .filter(|values| !values.is_empty())
        .cloned()
        .unwrap_or_else(|| vec![json!(0), json!(60), json!(90), json!(120), json!(180)]);
    // Only `_getPrimaryDirectionByMFrame` converts every requested value
    // through Python float(); core, legacy, term and release use the raw
    // list in arithmetic and reject string elements.
    let projection = q["pdProjection"].as_str().or_else(|| match q["pdMethod"].as_str().unwrap_or("core_alchabitius") {
        "placidus" => Some("placidus"), "regiomontanus" => Some("regiomontanus"),
        "campanus" => Some("campanus"), "topocentric" => Some("topocentric"),
        "morinus" => Some("morinus"), "in_zodiaco_lon" => Some("in_zodiaco_lon"),
        "in_zodiaco_abs" => Some("in_zodiaco_abs"), "horosa_legacy" => Some("horosa_legacy"),
        _ => None,
    }).unwrap_or("ptolemy");
    let frame = q["pdFrame"].as_str().unwrap_or_else(|| match q["pdMethod"].as_str().unwrap_or("core_alchabitius") {
        "meridian" => "meridian", "porphyry" => "porphyry", "equal_ecliptic" => "equal",
        "equal_hour_circle" => "equal_hour_circle", _ => "alcabitius",
    });
    let frame_accepts_strings = q["pdFramework"] != "bounds" && q["pdFramework"] != "release"
        && q["pdtype"].as_i64() == Some(1)
        && (["placidus", "regiomontanus", "campanus", "morinus", "horizontal", "koch"].contains(&projection)
            || (projection == "ptolemy" && ["alcabitius", "meridian", "equal_hour_circle", "porphyry", "equal"].contains(&frame)));
    vals.iter().map(|val| match val {
        Value::Bool(v) => Ok((if *v {1.0} else {0.0}, if *v {"True"} else {"False"}.into())),
        Value::Number(v) => {
            let angle = v.as_f64().filter(|v| v.is_finite()).ok_or("主限相位必须是有限数值")?;
            let encoded = v.to_string();
            let label = if encoded.contains(['.', 'e', 'E']) { python_float_label(angle) } else { encoded };
            Ok((angle, label))
        }
        Value::String(v) if frame_accepts_strings => {
            let angle = v.trim().parse::<f64>().ok().filter(|v| v.is_finite())
                .ok_or("世俗主限相位必须是有限数值")?;
            Ok((angle, python_float_label(angle)))
        }
        _ => Err("主限相位必须是数值".into()),
    }).collect()
}

fn python_float_label(value: f64) -> String {
    let absolute = value.abs();
    if absolute != 0.0 && (absolute < 1e-4 || absolute >= 1e16) {
        let scientific = format!("{value:e}");
        if let Some((mantissa, exponent)) = scientific.split_once('e') {
            if let Ok(exponent) = exponent.parse::<i32>() {
                return format!("{mantissa}e{}{:02}", if exponent < 0 { '-' } else { '+' }, exponent.unsigned_abs());
            }
        }
    }
    format!("{value:?}")
}
fn core_world_longitude(ra: f64, dec: f64, ramc: f64, phi: f64) -> Option<f64> {
    let t = phi.to_radians().tan() * dec.to_radians().tan();
    if t.abs() >= 1.0 {
        return None;
    }
    let ad = t.asin().to_degrees();
    let sda = 90.0 + ad;
    let sna = 90.0 - ad;
    if sda <= 1e-9 || sna <= 1e-9 {
        return None;
    }
    let umd = source_closest_delta(0.0, ra - ramc);
    if umd.abs() <= sda {
        return Some(norm(90.0 * umd / sda));
    }
    let lmd = source_closest_delta(0.0, ra - ramc - 180.0);
    Some(norm(180.0 + 90.0 * lmd / sna))
}

fn compute_m_core_kernel(
    ep: &ephemeris::EphemerisSession,
    q: &Value,
    promissors: &[Point],
    significators: &[Point],
    ramc: f64,
    phi: f64,
    eps: f64,
    max_arc: f64,
) -> Vec<(f64, String, String, String)> {
    let mut base_eq = std::collections::BTreeMap::<String, (f64, f64)>::new();
    // PerPredict builds this map from N_*_0 rays only. If conjunctions are
    // excluded, it does not invent base coordinates for the aspect rays.
    for p in promissors {
        if (p.name.starts_with("N_") || p.name.starts_with("FS_")) && p.name.ends_with("_0") {
            base_eq.insert(p.body.clone(), equatorial(ep, p.lon, p.lat, eps));
        }
    }

    let mut sig_world = Vec::<(&Point, f64, f64, f64)>::new();
    for sig in significators {
        // Since 3.14 both axes are ecliptic points (beta=0). The reference
        // kernel reads each point's latitude and no longer borrows the
        // observer's transformed latitude for ASC and MC.
        let (ra, dec) = equatorial(ep, sig.lon, sig.lat, eps);
        if let Some(w) = core_world_longitude(ra, dec, ramc, phi) {
            sig_world.push((sig, w, ra, dec));
        }
    }

    let span_m = (max_arc + 10.0).min(179.0);
    let mut pdlist = Vec::<(f64, String, String, String)>::new();

    for prom in promissors {
        let aspect = prom.name.rsplit('_').next().and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0);
        let (p_ra, p_dec, target_off) = if aspect.abs() > 1e-9 {
            let Some(&(ra, dec)) = base_eq.get(&prom.body) else { continue };
            (ra, dec, if prom.name.starts_with("S_") || prom.name.starts_with("FSS_") { -aspect } else { aspect })
        } else {
            let (ra, dec) = equatorial(ep, prom.lon, prom.lat, eps);
            (ra, dec, 0.0)
        };
        for (sig, w_s, _, _) in &sig_world {
            if prom.name == sig.name || prom.body == sig.body { continue; }
            let target = norm(w_s + target_off);
            let f = |a: f64| -> Option<f64> {
                let w = core_world_longitude(p_ra, p_dec, norm(ramc + a), phi)?;
                Some(source_closest_delta(0.0, w - target))
            };
            for arc in projection_engine::numerical_roots(f, span_m, 1.0) {
                if arc.abs() > 1e-12 && arc.abs() <= max_arc {
                    pdlist.push((arc, prom.name.clone(), sig.name.clone(), "M".into()));
                }
            }
        }
    }

    // Core world-parallels use the MER/HOR axes in this world's coordinate
    // system. The rapt branch moves both points, while ordinary parallel
    // keeps the significator's natal world position fixed.
    let flag = |key: &str| q[key].as_bool().unwrap_or(q[key].as_i64().unwrap_or(0) != 0);
    if flag("pdParallel") || flag("pdRaptParallel") {
        for (sig, w_s, s_ra, s_dec) in &sig_world {
            if ["Asc", "MC", "Desc", "IC", "Vertex"].contains(&sig.body.as_str()) { continue; }
            for (body, &(p_ra, p_dec)) in &base_eq {
                if body == &sig.body { continue; }
                for (axis, axis_name) in [(0.0, "MER"), (90.0, "HOR")] {
                    if flag("pdParallel") {
                        let target = norm(2.0 * axis - w_s);
                        let f = |a: f64| -> Option<f64> {
                            let w = core_world_longitude(p_ra, p_dec, norm(ramc + a), phi)?;
                            Some(source_closest_delta(0.0, w - target))
                        };
                        for arc in projection_engine::numerical_roots(f, span_m, 1.0) {
                            if arc.abs() > 1e-12 && arc.abs() <= max_arc {
                                pdlist.push((arc, format!("MP_{body}_{axis_name}"), sig.name.clone(), "M".into()));
                            }
                        }
                    }
                    if flag("pdRaptParallel") {
                        let f = |a: f64| -> Option<f64> {
                            let at = norm(ramc + a);
                            let wp = core_world_longitude(p_ra, p_dec, at, phi)?;
                            let ws = core_world_longitude(*s_ra, *s_dec, at, phi)?;
                            Some(source_closest_delta(0.0, wp + ws - 2.0 * axis))
                        };
                        for arc in projection_engine::numerical_roots(f, span_m, 1.0) {
                            if arc.abs() > 1e-12 && arc.abs() <= max_arc {
                                pdlist.push((arc, format!("RP_{body}_{axis_name}"), sig.name.clone(), "M".into()));
                            }
                        }
                    }
                }
            }
        }
    }
    if max_arc > 180.0 {
        for (arc, prom, sig, cat) in pdlist.clone() {
            for m in 1.. {
                let values = [arc + 360.0 * m as f64, arc - 360.0 * m as f64];
                let mut added = false;
                for next in values {
                    if next.abs() <= max_arc {
                        pdlist.push((next, prom.clone(), sig.clone(), cat.clone()));
                        added = true;
                    }
                }
                if !added { break; }
            }
        }
    }
    let direct = q["pdDirect"].as_bool().unwrap_or(q["pdDirect"].as_i64().unwrap_or(1) != 0);
    let want_converse = q["pdConverse"].as_bool().unwrap_or(q["pdConverse"].as_i64().unwrap_or(1) != 0);
    let want_direct = direct || !want_converse;
    pdlist.retain(|r| (r.0 > 0.0 && want_direct) || (r.0 < 0.0 && want_converse));

    pdlist
}

pub fn compute(params: &Value) -> Result<Value, String> {
    let mut q = normalized_options(params)?;
    validate_aspect_count(&q)?;
    let time = chart_parameters::chart_time(&q)?;
    let lat = chart_parameters::coordinate(q.get("lat").or_else(|| q.get("latitude")), 0.0, 90.0)?;
    let lon =
        chart_parameters::coordinate(q.get("lon").or_else(|| q.get("longitude")), 0.0, 180.0)?;
    let years = q["pdYears"]
        .as_f64()
        .or_else(|| q["pdYears"].as_i64().map(|x| x as f64))
        .unwrap_or(100.0);
    if !years.is_finite() || years < 0.1 {
        return Err("主限查询年数必须为正值".into());
    }
    // perpredict.py source clamps long-tail to 3000 years.
    let years = years.min(3000.0);
    if q["pdFramework"]=="bounds" {
        return bounds_source::compute_bounds(&q);
    }
    if q["pdFramework"]=="release" {
        return release_source::compute_release(&q);
    }
    if q["_pdLegacyBoth"] == true {
        return legacy_source::compute_flatlib_both(&q);
    }
    if [2,3].contains(&q["pdtype"].as_i64().unwrap_or(0)){
        return term_direction_source::compute_terms(&q);
    }
    let implicit_legacy_mundo = q["pdtype"].as_i64().unwrap_or(0) == 1
        && q["pdProjection"].as_str().filter(|value| !value.is_empty()).is_none()
        && ["in_zodiaco_lon", "in_zodiaco_abs", "horosa_legacy"]
            .contains(&q["pdMethod"].as_str().unwrap_or(""));
    if implicit_legacy_mundo
        || (q["pdProjection"]=="horosa_legacy" && q["pdtype"].as_i64().unwrap_or(0) == 0) {
        return legacy_source::compute_legacy(&q);
    }
    // Since 3.14 a southern half-turn is a reading of the same sky, not a
    // rotation of the bodies used for directions. Term signs remain labels.
    if lat < 0.0 && crate::western_objects::source_truthy(q.get("southchart")) {
        q["southchart"] = json!(false);
        q["_pdLabelTurn"] = json!(180.0);
    } else {
        q["_pdLabelTurn"] = json!(0.0);
    }
    let projection = q["pdProjection"].as_str().or_else(|| {
        match q["pdMethod"].as_str().unwrap_or("core_alchabitius") {
            "placidus" => Some("placidus"),
            "regiomontanus" => Some("regiomontanus"),
            "campanus" => Some("campanus"),
            "topocentric" => Some("topocentric"),
            "morinus" => Some("morinus"),
            "in_zodiaco_lon" => Some("in_zodiaco_lon"),
            "in_zodiaco_abs" => Some("in_zodiaco_abs"),
            "horosa_legacy" => Some("horosa_legacy"),
            _ => None,
        }
    }).unwrap_or("ptolemy");
    let in_mundo = q["pdtype"].as_i64().unwrap_or(0) == 1;
    let field_plane = q["pdtype"].as_i64() == Some(4);
    let field_core = field_plane && projection != "in_zodiaco_lon";
    let method_frame = match q["pdMethod"].as_str().unwrap_or("core_alchabitius") {
        "placidus" => "placidus", "regiomontanus" => "regiomontanus", "campanus" => "campanus",
        "topocentric" => "topocentric", "meridian" => "meridian", "porphyry" => "porphyry",
        "equal_ecliptic" => "equal", "equal_hour_circle" => "equal_hour_circle", "morinus" => "morinus",
        "in_zodiaco_lon" | "in_zodiaco_abs" | "horosa_legacy" => "",
        _ => "alcabitius",
    };
    let frame = q["pdFrame"].as_str().filter(|s| !s.is_empty()).unwrap_or(method_frame);
    let v313_mundane_alcabitius = in_mundo && projection == "ptolemy" && frame == "alcabitius";
    let v313_mundane_placidus = in_mundo && projection == "placidus";
    let v313_mundane_position_circle = in_mundo && ["regiomontanus", "campanus"].contains(&projection);
    let v313_mundane_new_circles = in_mundo && ["morinus", "horizontal", "koch"].contains(&projection);
    let v313_zodiacal_position_circle = !in_mundo && q["pdtype"].as_i64().unwrap_or(0) == 0
        && ["regiomontanus", "campanus", "placidus", "topocentric", "placidus_under_pole", "morinus", "horizontal", "koch"].contains(&projection);
    let v313_zodiacal_direct = !in_mundo && q["pdtype"].as_i64().unwrap_or(0) == 0
        && ["zodiacal", "ra_direct"].contains(&projection);
    let v313_mundane_frame = in_mundo && projection == "ptolemy" && ["meridian", "equal_hour_circle", "porphyry", "equal"].contains(&frame);
    // Remaining core projections dispatch according to the frame.
    let core_mundo = in_mundo
        && !["placidus", "regiomontanus", "campanus", "topocentric"].contains(&projection);
    let mundane_baseline = core_mundo && !v313_mundane_alcabitius
        && !v313_mundane_frame && !v313_mundane_new_circles;
    let asp = parse_aspects(&q)?;
    // Compute prenatal syzygy in its own Swiss session to avoid reentrance:
    // EphemerisSession has a non-reentrant global mutex.
    let wants_syzygy = q["pdSignificators"]
        .as_array()
        .is_some_and(|items| items.iter().any(|x| x.as_str() == Some("Syzygy")));
    let syzygy_lon = if wants_syzygy {
        let result = crate::astro_predictive_original::calculate("prenatal_syzygy", &q)?;
        Some(
            result["hylegDegree"]
                .as_f64()
                .ok_or("无法求得原版产前朔望黄经")?,
        )
    } else {
        None
    };
    // Source _pdLotPoints obtains ALL additional Pars from natal
    // PerChart.getPars(chart). Chart must run outside EphemerisSession lock.
    let wants_lots = special_points::requested(&q,"pdSignificators","Lots")
        || special_points::requested(&q,"pdPromissorTypes","lots");
    let v313_mundane_topocentric = in_mundo && projection == "topocentric";
    let wants_sect = (field_core || mundane_baseline || v313_mundane_alcabitius || v313_mundane_topocentric || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles || v313_zodiacal_position_circle || (!in_mundo && ["ptolemy", "in_zodiaco_lon", "in_zodiaco_abs"].contains(&projection))) && crate::western_objects::source_truthy(q.get("pdTruePosition"))
        && ["ptolemy5", "apparent"].contains(&q["sectBuffer"].as_str().unwrap_or(""));
    let southern = lat < 0.0 && crate::western_objects::source_truthy(q.get("southchart"));
    // The installed PerChart relocates natal objects and angles before the
    // direction point roster is built. Its true-node reconstruction and the
    // calculated auxiliary axes remain separate, unrotated source paths.
    let station_moon = crate::western_objects::source_truthy(q.get("topocentricMoon"));
    let natal = if wants_lots || wants_sect || southern || v313_zodiacal_direct || station_moon { Some(crate::astro_engine::compute_western_chart(&q)?) } else { None };
    let natal_object = |name: &str| natal.as_ref().and_then(|chart| chart["chart"]["objects"].as_array())
        .and_then(|objects| objects.iter().find(|object| object["id"] == name));
    let lots_roster = if wants_lots {
        Some(special_points::natal_lots(natal.as_ref().unwrap(), "N")?)
    } else { None };
    let natal_sect = natal.as_ref().and_then(|chart| chart["isDiurnal"].as_bool());
    let sidereal=chart_parameters::is_sidereal(&q);
    let (_,sidereal_mode)=chart_parameters::ayanamsa(&q);
    let ep = ephemeris::EphemerisSession::new(if sidereal{Some(sidereal_mode)}else{None})?;
    let flags=pd_body_flags(&q);
    let eps = ep.planet(time.jd, -1, FLAGS)?[1];
    // Original _core_ascmc is tropical (true RAMC), while the natal
    // significators' Asc/MC are returned in the requested zodiacal frame.
    let terrestrial=ep.houses(time.jd,lat,lon,b'P',0)?.angles;
    let mut angle=if sidereal{
        ep.houses(time.jd,lat,lon,b'P',ephemeris::SIDEREAL)?.angles
    }else{terrestrial};
    if southern {
        angle[0] = norm(angle[0] + 180.0);
        angle[1] = norm(angle[1] + 180.0);
    }
    let ramc=norm(terrestrial[2]);
    let source_lat = ephemeris::primary_time_key::source_core_coord(q.get("lat").or_else(||q.get("latitude")), lat);
    let source_lon = ephemeris::primary_time_key::source_core_coord(q.get("lon").or_else(||q.get("longitude")), lon);
    let source_terrestrial = if (field_core || mundane_baseline || v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles || v313_zodiacal_position_circle) && (source_lat != lat || source_lon != lon) {
        ep.houses(time.jd,source_lat,source_lon,b'P',0)?.angles
    } else { terrestrial };
    // PC perpredict.py::_corePdDeltaTPointMap (2018+ future-calibration).
    // The original adjusts all planet longitudes/latitudes uniformly with
    // their *own* Swiss speed at jd+delta, leaving ASC/MC and RAMC in UT.
    let (y, m, d, _) = ephemeris::reverse_julian_day(time.jd, true);
    let year = y as f64 + (m as f64 - 1.0) / 12.0 + (d as f64 - 1.0) / 365.25;
    let delta = if year >= 2018.0 {
        let t = year - 2000.0;
        let dt_ref = 42.33232 + 1.390136 * t + 0.0036433 * t * t;
        (dt_ref - ep.delta_t_days(time.jd) * 86400.0) / 86400.0
    } else {
        0.0
    };
    let mut points = Vec::new();
    // The reference relocates each aspect ray first and only then applies
    // the body's Delta-T displacement. Preserve that order for the core
    // family; the explicit pd_engine projections move their bodies first.
    let mut along_bases = std::collections::BTreeMap::<String, (f64, f64)>::new();
    // Windows perpredict._coreTrueNodeBaseLons force-resets
    // swe.SEDEFAULT_SIDM__MODE (Lahiri=1) before TRUE_NODE calculation;
    // the other bodies retain the selected natal ayanamsa. This is a
    // source-specific rule, NOT permission to switch the whole natal.
    let node_mode=ephemeris::SiderealMode{mode:1,t0:0.0,ayan_t0:0.0};
    for (name, id) in ID_NAMES {
        let node_override=sidereal && id==11;
        let body = if node_override {
            ep.planet_in_sidereal_mode(time.jd,id,flags,node_mode)?
        } else {ep.planet(time.jd,id,flags)?};
        let shifted = if delta.abs() >= 1e-9 {
            if node_override {
                ep.planet_in_sidereal_mode(time.jd+delta,id,flags,node_mode)?
            } else {ep.planet(time.jd + delta, id, flags)?}
        } else {
            body
        };
        // Original true Node: dlon retained, dlat deliberately set 0.
        let along_delta = if delta.abs() >= 1e-9 {
            source_closest_delta(body[0], shifted[0])
        } else { 0.0 };
        let (natal_lon, natal_lat) = if (southern && id != 11) || (station_moon && id == 1) {
            let object = natal_object(name).ok_or_else(|| format!("南半球主限缺少本命点 {name}"))?;
            (object["lon"].as_f64().ok_or_else(|| format!("本命点 {name} 缺少黄经"))?,
             object["lat"].as_f64().ok_or_else(|| format!("本命点 {name} 缺少黄纬"))?)
        } else { (body[0], body[1]) };
        along_bases.insert(name.to_owned(), (norm(natal_lon), along_delta));
        // Both the core and explicit projection engines apply flatlib's
        // closestdistance displacement to the natal longitude. The
        // (delta + 180) normalization loses low bits near zero and can
        // reverse the order of physically simultaneous timeline events.
        let lon = norm(norm(natal_lon) + along_delta);
        let latitude = natal_lat + if id == 11 { 0.0 } else { shifted[1] - body[1] };
        points.push(Point {
            name: format!("N_{name}_0"),
            body: name.to_owned(),
            lon,
            lat: latitude,
            is_angle: false,
        });
    }
    // Original chart.get(const.PARS_FORTUNA) from day/night Fortune formula,
    // with source dmoon-dsun DeltaT displacement inherited from moved bodies.
    // Day/night classification is local physical altitude: never derive
    // it from an ayanamsa-shifted sidereal ecliptic longitude.
    let natal_sun = ep.planet(time.jd, 0, FLAGS)?;
    let (sun_ra, sun_decl) = equatorial(&ep, natal_sun[0], natal_sun[1], eps);
    let ha = (ramc - sun_ra).to_radians();
    let phi = lat.to_radians();
    let dec = sun_decl.to_radians();
    let physical_sun_above = phi.sin() * dec.sin() + phi.cos() * dec.cos() * ha.cos() >= 0.0;
    let chart_sun_above = if southern {
        let sun = natal_object("Sun").ok_or("南半球主限缺少本命太阳")?;
        let (sun_ra, sun_dec) = equatorial(&ep, sun["lon"].as_f64().unwrap(), sun["lat"].as_f64().unwrap(), 23.44);
        let (mc_ra, _) = equatorial(&ep, angle[1], 0.0, 23.44);
        let hour = (mc_ra-sun_ra).to_radians();
        let decl = sun_dec.to_radians();
        phi.sin()*decl.sin() + phi.cos()*decl.cos()*hour.cos() >= 0.0
    } else { physical_sun_above };
    let sun_above = if southern { natal_sect.unwrap_or(chart_sun_above) } else { physical_sun_above };
    let (base_sun, shift_sun) = along_bases["Sun"];
    let (base_moon, shift_moon) = along_bases["Moon"];
    let fortune_base = if southern {
        natal_object("Pars Fortuna").and_then(|point| point["lon"].as_f64())
            .ok_or("南半球主限缺少本命福点")?
    } else { norm(if sun_above {
        angle[0] + base_moon - base_sun
    } else {
        angle[0] + base_sun - base_moon
    }) };
    let fortune_shift = if sun_above { shift_moon - shift_sun } else { shift_sun - shift_moon };
    along_bases.insert("Pars Fortuna".into(), (fortune_base, fortune_shift));
    // _coreShiftPointByDeltaT displaces the natal lot once, using the
    // difference of the two shifts. Rebuilding it from the moved luminaries
    // changes the low bits before the right ascension projection.
    let fortune_lon = norm(fortune_base + fortune_shift);
    points.push(Point {
        name: "N_Pars Fortuna_0".into(),
        body: "Pars Fortuna".into(),
        lon: fortune_lon,
        lat: 0.0,
        is_angle: false,
    });
    let mut significators = points.clone();
    significators.push(Point {
        name: "N_Asc_0".into(),
        body: "Asc".into(),
        lon: norm(angle[0]),
        lat: 0.0,
        is_angle: true,
    });
    significators.push(Point {
        name: "N_MC_0".into(),
        body: "MC".into(),
        lon: norm(angle[1]),
        lat: 0.0,
        is_angle: true,
    });
    // Source _coreVertexArc: co-latitude oblique ascension onto the
    // first-vertical plane; only for core projection, not a fake fixed axis.
    if field_core || core_mundo || v313_zodiacal_position_circle || ["ptolemy", "in_zodiaco_abs", "in_zodiaco_lon"].contains(&projection) {
        significators.push(Point {
            name: "N_Vertex_0".into(),
            body: "Vertex".into(),
            // _core_ascmc uses tropical houses_ex even for sidereal charts.
            lon: norm(if v313_zodiacal_position_circle || mundane_baseline { source_terrestrial[3] } else { terrestrial[3] }),
            lat: 0.0,
            is_angle: true,
        });
    }
    // Windows original source _pdExtraSignificatorPoints. Explicitly chosen
    // roster entries append; the default empty list preserves byte-perfect
    // original 540-chart corpus ordering and total count.
    let requested = q["pdSignificators"].as_array().cloned().unwrap_or_default();
    let include = |name: &str| requested.iter().any(|v| v.as_str() == Some(name));
    let cusp_requested = include("Cusps")
        || q["pdPromissorTypes"]
            .as_array()
            .is_some_and(|v| v.iter().any(|x| x == "cusps"));
    let mut frame_cusps: Vec<Point> = Vec::new();
    if cusp_requested {
        let frame = q["pdFrame"].as_str().unwrap_or("alcabitius");
        let hsys = match frame {
            "alcabitius" => b'B',
            "placidus" => b'P',
            "regiomontanus" => b'R',
            "campanus" => b'C',
            "topocentric" => b'T',
            "meridian" | "equal_hour_circle" => b'X',
            "porphyry" => b'O',
            "equal" => b'E',
            "wholesign" => b'W',
            "morinus" => b'M',
            "koch" => b'K',
            other => return Err(format!("主限定局 {other} 的宫始点位置尚未实现")),
        };
        // Windows _pdIntermediateCuspPoints calls _polarSafeHousesEx,
        // which invokes swe.houses_ex without FLG_SIDEREAL even if the
        // chart itself is sidereal. The PD intermediate-cusp roster must
        // therefore keep TROPICAL longitudes; main Asc/MC remain in the
        // selected natal zodiacal frame (a separate source code path).
        let houses = original_polar_safe_houses(&ep,time.jd,lat,lon,hsys)?;
        for n in [2, 3, 5, 6, 8, 9, 11, 12] {
            frame_cusps.push(Point {
                name: format!("N_Cusp{n}_0"),
                body: format!("Cusp{n}"),
                lon: norm(houses.cusps[n - 1]),
                lat: 0.0,
                is_angle: false,
            });
        }
    }
    if include("Desc") {
        significators.push(Point {
            name: "N_Desc_0".into(),
            body: "Desc".into(),
            lon: norm(angle[0] + 180.0),
            lat: 0.0,
            is_angle: true,
        });
    }
    if include("IC") {
        significators.push(Point {
            name: "N_IC_0".into(),
            body: "IC".into(),
            lon: norm(angle[1] + 180.0),
            lat: 0.0,
            is_angle: true,
        });
    }
    if include("Syzygy") {
        let d = syzygy_lon.ok_or("无法求得原版产前朔望黄经")?;
        significators.push(Point {
            name: "N_Syzygy_0".into(),
            body: "Syzygy".into(),
            lon: norm(d),
            lat: 0.0,
            is_angle: false,
        });
    }
    if include("Spirit") {
        // Original _pdExtraSignificatorPoints uses natal chart.get Sun/Moon,
        // BEFORE _corePdDeltaTPointMap future-epoch displacement. The
        // Fortune receives a Delta-T shift, while Spirit is an appended
        // natal significator and keeps the original luminary positions.
        let natal_spirit_sun = if southern { natal_object("Sun").and_then(|x|x["lon"].as_f64()).ok_or("缺少太阳")? }
            else { ep.planet(time.jd,0,flags)?[0] };
        let natal_spirit_moon = if southern { natal_object("Moon").and_then(|x|x["lon"].as_f64()).ok_or("缺少月亮")? }
            else { ep.planet(time.jd,1,flags)?[0] };
        significators.push(Point {
            name: "N_Spirit_0".into(),
            body: "Spirit".into(),
            lon: norm(if chart_sun_above {
                angle[0] + natal_spirit_sun - natal_spirit_moon
            } else {
                angle[0] + natal_spirit_moon - natal_spirit_sun
            }),
            lat: 0.0,
            is_angle: false,
        });
    }
    if include("Cusps") {
        significators.extend(frame_cusps.iter().cloned());
    }
    if let Some(ref items)=lots_roster {
        if include("Lots"){significators.extend(items.iter().cloned());}
    }
    // Original 15-star roster with Swiss fixstar_ut of the actual birth JD.
    // The optional role is separate: N_ signifies, FS_ promises.
    let stars=if include("Stars")
        || special_points::requested(&q,"pdPromissorTypes","stars"){
        Some(special_points::fixed_stars(&ep,time.jd,"N",southern,sidereal)?)
    }else{None};
    if include("Stars"){
        significators.extend(stars.as_ref().into_iter().flatten().cloned());
    }
    let mut promissors = Vec::new();
    for (aspect, label) in &asp {
        for p in &points {
            let relocated_lon = |offset: f64| {
                if field_core || core_mundo || v313_zodiacal_position_circle || ["ptolemy", "in_zodiaco_abs", "in_zodiaco_lon"].contains(&projection) {
                    if let Some((base, shift)) = along_bases.get(&p.body) {
                        return norm(norm(*base + offset) + *shift);
                    }
                }
                norm(p.lon + offset)
            };
            if *aspect == 0.0 || *aspect == 180.0 {
                let mut x = p.clone();
                x.name = format!("N_{}_{label}", p.body);
                x.lon = relocated_lon(*aspect);
                promissors.push(x);
            } else {
                for (side, signed) in [("D", -1.0), ("S", 1.0)] {
                    let mut x = p.clone();
                    x.name = format!("{side}_{}_{label}", p.body);
                    // Source `_rebuildCoreNodePoint` treats D rays as
                    // -abs(aspect), even when the incoming angle is negative;
                    // S and all non-node rays preserve the signed value.
                    let offset = if side == "D" && p.body == "North Node" && *aspect < 0.0
                        && (field_core || core_mundo || v313_zodiacal_position_circle
                            || ["ptolemy", "in_zodiaco_abs", "in_zodiaco_lon"].contains(&projection)) {
                        -aspect.abs()
                    } else { signed * *aspect };
                    x.lon = relocated_lon(offset);
                    promissors.push(x);
                }
            }
        }
    }
    if field_core || mundane_baseline || v313_zodiacal_position_circle || (!in_mundo && ["ptolemy", "in_zodiaco_lon", "in_zodiaco_abs"].contains(&projection)) {
        // Core source applies these options to the base roster before
        // adding mirrors and the independent cusp/star/lot catalogues.
        let mut adjustment_options = q.clone();
        if field_core && q["pdGeometry"] == "classic" { adjustment_options["pdIgnorePromLat"] = json!(false); }
        let adjustments = mundane_alcabitius_v313::PositionAdjustments::new(
            &ep, &adjustment_options, if field_core || mundane_baseline || v313_zodiacal_position_circle { source_lat } else { lat },
            if field_core || mundane_baseline || v313_zodiacal_position_circle { source_lon } else { lon }, time.jd, natal_sect.unwrap_or(sun_above))?;
        for point in &mut significators {
            if ID_NAMES.iter().any(|(name,_)| *name == point.body) || point.body == "Pars Fortuna" {
                (point.lon, point.lat) = adjustments.apply(&point.body, point.lon, point.lat, false);
            }
        }
        for point in &mut promissors {
            (point.lon, point.lat) = adjustments.apply(&point.body, point.lon, point.lat, true);
        }
    }
    // Source _pdExtraCuspPromissorPoints: the eight non-angular cusps as
    // additional HC_ promissors (no fake extra aspect rays).
    if q["pdPromissorTypes"]
        .as_array()
        .is_some_and(|v| v.iter().any(|x| x == "cusps"))
    {
        promissors.extend(frame_cusps.iter().map(|point| {
            let mut p = point.clone();
            p.name = point.name.replacen("N_", "HC_", 1);
            p
        }));
    }
    if special_points::requested(&q,"pdPromissorTypes","lots"){
        if let Some(ref items)=lots_roster {
            promissors.extend(items.iter().map(|point|{
                let mut p=point.clone();
                p.name=p.name.replacen("N_","LT_",1);
                p
            }));
        }
    }
    if special_points::requested(&q,"pdPromissorTypes","stars"){
        if let Some(ref items)=stars{
            if field_core || mundane_baseline || v313_zodiacal_position_circle || (!in_mundo && ["ptolemy", "in_zodiaco_lon", "in_zodiaco_abs"].contains(&projection)) {
                // 3.13 _pdStarPromissorPoints gives every selected aspect to
                // fixed stars, then exposes their N/D/S IDs as FS/FSD/FSS.
                for point in items {
                    for (aspect, label) in &asp {
                        let variants: &[(&str, f64)] = if *aspect == 0.0 || *aspect == 180.0 {
                            &[("FS", 1.0)]
                        } else { &[("FSD", -1.0), ("FSS", 1.0)] };
                        for (prefix, sign) in variants {
                            let mut p=point.clone();
                            p.name=format!("{prefix}_{}_{label}", point.body);
                            p.lon=norm(point.lon + sign * *aspect);
                            promissors.push(p);
                        }
                    }
                }
            } else {
                promissors.extend(items.iter().map(|point|{
                    let mut p=point.clone();
                    p.name=p.name.replacen("N_","FS_",1);
                    p
                }));
            }
        }
    }
    // pd_engine's in-mundo branch uses MP_/RP_ only. The separate core
    // world's original also constructs PD_/PC_ mirror points when the
    // parallel switch is enabled, in addition to its world-parallel rows.
    let core_projection = field_core || core_mundo || v313_zodiacal_position_circle
        || ["ptolemy", "in_zodiaco_abs", "in_zodiaco_lon"].contains(&projection);
    let declination_parallels = (!in_mundo || core_mundo)
        && (q["pdParallel"].as_bool() == Some(true)
            || q["pdParallel"].as_i64().unwrap_or(0) != 0);
    for (enabled, prefix_a, prefix_c) in [
        (
            q["pdAntiscia"].as_bool() == Some(true)
                || q["pdAntiscia"].as_i64().unwrap_or(0) != 0,
            "A",
            "C",
        ),
        (declination_parallels, "PD", "PC"),
    ] {
        // The core derives mirrored points from N_*_0 promissors; without
        // conjunction in the selected aspects, that source list is empty.
        // Explicit pd_engine projections build their own independent roster.
        if enabled && (v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || !core_projection || asp.iter().any(|(angle,_)| *angle == 0.0)) {
            let mirror_sources: Vec<Point> = if field_core || mundane_baseline || v313_zodiacal_position_circle || (!in_mundo && ["ptolemy", "in_zodiaco_lon", "in_zodiaco_abs"].contains(&projection)) {
                promissors.iter().filter(|p| p.name == format!("N_{}_0", p.body)).cloned().collect()
            } else { points.clone() };
            for source in mirror_sources {
                for (prefix, longitude) in [
                    (prefix_a, norm(180.0 - source.lon)),
                    (prefix_c, norm(360.0 - source.lon)),
                ] {
                    promissors.push(Point {
                        name: format!("{prefix}_{}_0", source.body),
                        body: source.body.clone(),
                        lon: longitude,
                        lat: 0.0,
                        is_angle: false,
                    });
                }
            }
        }
    }
    if q["pdTerms"].as_bool() == Some(true) || q["pdTerms"].as_i64().unwrap_or(0) != 0 {
        let variant = q["termsVariant"].as_i64().unwrap_or(0);
        let mut terms=terms_source::event_term_points(variant,&q,sun_above)?;
        let turn=q["_pdLabelTurn"].as_f64().unwrap_or(0.0);
        if turn != 0.0 {
            for point in &mut terms { point.lon=norm(point.lon-turn); }
            terms.sort_by(|a,b|a.lon.total_cmp(&b.lon));
        }
        promissors.extend(terms);
    }
    let direction =
        q["pdDirect"].as_i64().unwrap_or(1) != 0 && q["pdDirect"].as_bool() != Some(false);
    let converse =
        q["pdConverse"].as_i64().unwrap_or(1) != 0 && q["pdConverse"].as_bool() != Some(false);
    let allow_direct = direction || (!direction && !converse);
    // PerChart defaults to traditional converse; explicit false selects
    // the source's nontraditional convention.
    let neo_zodiacal = !in_mundo && !field_plane && ["ptolemy", "in_zodiaco_lon", "zodiacal", "ra_direct"].contains(&projection) && match q.get("pdTradConverse") {
        Some(Value::Bool(false)) => true,
        Some(Value::Number(n)) => n.as_f64() == Some(0.0),
        Some(Value::String(s)) => s == "0" || s == "false",
        _ => false,
    };
    let time_key = ephemeris::primary_time_key::PrimaryTimeKey::from_options(&ep, time.jd, lat, lon, &q)?;
    let needs_house_angles = !in_mundo && (projection == "ptolemy" || v313_zodiacal_position_circle)
        && (q["pdPromAspectLat"].as_i64() == Some(4) || q["pdPromAspectLat"].as_str() == Some("4"));
    let aspect_house_angles = if needs_house_angles && (source_lat != lat || source_lon != lon) {
        ep.houses(time.jd,source_lat,source_lon,b'P',0)?.angles
    } else { terrestrial };
    let aspect_latitude = aspect_latitude::AspectLatitude::new(&ep,&q,eps,source_lat,
        norm(aspect_house_angles[2]),aspect_house_angles[0],aspect_house_angles[1],projection,frame);
    let mut rows = if field_core {
        field_plane_v313::compute(&ep, &q, &promissors, &significators, time.jd, flags,
            eps, source_lat, norm(source_terrestrial[2]), years, projection)?
    } else if v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles {
        let frame = match (projection,frame) {
            ("placidus",_) => mundane_alcabitius_v313::Frame::Placidus,
            ("regiomontanus",_) => mundane_alcabitius_v313::Frame::Position(mundane_position_circle_v313::Kind::Regiomontanus),
            ("campanus",_) => mundane_alcabitius_v313::Frame::Position(mundane_position_circle_v313::Kind::Campanus),
            ("morinus",_) => mundane_alcabitius_v313::Frame::Morinus,
            ("horizontal",_) => mundane_alcabitius_v313::Frame::Horizontal,
            ("koch",_) => mundane_alcabitius_v313::Frame::Koch,
            ("ptolemy","meridian") => mundane_alcabitius_v313::Frame::Meridian,
            ("ptolemy","equal_hour_circle") => mundane_alcabitius_v313::Frame::EqualHour,
            ("ptolemy","porphyry") => mundane_alcabitius_v313::Frame::Porphyry,
            ("ptolemy","equal") => mundane_alcabitius_v313::Frame::EqualEcliptic,
            _ => mundane_alcabitius_v313::Frame::Alcabitius,
        };
        mundane_alcabitius_v313::compute(&ep, &q, &points, &promissors, &significators,
            source_terrestrial[0], source_terrestrial[1], norm(source_terrestrial[2]), source_lat, source_lon, time.jd,
            natal_sect.unwrap_or(sun_above), eps, years, &asp, frame)?
    } else if !in_mundo && projection=="in_zodiaco_abs" {
        edmund_v313::compute(&ep,&q,&promissors,&significators,&aspect_latitude,eps,lat,ramc,years)
    } else if v313_zodiacal_position_circle {
        zodiacal_position_circle_v313::compute(&ep,&q,&promissors,&significators,&aspect_latitude,
            eps,lat,source_lat,norm(source_terrestrial[2]),years,projection)
    } else if core_mundo {
        let neo = !crate::western_objects::source_truthy(q.get("pdTradConverse").or(Some(&json!(true))));
        let mut kernel_options = q.clone();
        if neo {
            kernel_options["pdDirect"] = json!(true);
            kernel_options["pdConverse"] = json!(true);
        }
        let mut rows = compute_m_core_kernel(
            &ep,
            &kernel_options,
            &promissors,
            &significators,
            norm(source_terrestrial[2]),
            source_lat,
            eps,
            years,
        );
        if neo {
            for row in &mut rows {
                if !["N_MC_0", "N_IC_0"].contains(&row.2.as_str()) { row.0 = -row.0; }
            }
        }
        let side = q["pdAspectSide"].as_i64().unwrap_or(0);
        rows.retain(|r| ((r.0 > 0.0 && allow_direct) || (r.0 < 0.0 && converse))
            && zodiacal_aspect_side_keeps(&r.1, &r.2, side));
        rows
    } else if ["ptolemy", "in_zodiaco_lon"].contains(&projection) {
        let mut rows = Vec::<(f64, String, String, String)>::new();
        // Along Ecliptic mirrors the aspect point around the promissor's
        // conjunction longitude for body significators.  The source keeps
        // that target unnormalized for its ten-planet display window; it
        // uses the nearest of the two raw opposition targets.
        let along_base: std::collections::BTreeMap<&str, f64> = promissors.iter()
            .filter(|p| (p.name.starts_with("N_") || p.name.starts_with("FS_")) && p.name.ends_with("_0"))
            .map(|p| (p.body.as_str(), p.lon)).collect();
        for prom in &promissors {
            let prom_z_lat = aspect_latitude.latitude(prom);
            for sig in &significators {
                if prom.body == sig.body {
                    continue;
                }
                let arc = if projection == "in_zodiaco_lon" && !sig.is_angle {
                    let mut targets = [prom.lon, prom.lon];
                    let mut count = 1;
                    let prefix = prom.name.split('_').next().unwrap_or("");
                    let aspect = prom.name.rsplit('_').next().and_then(|s| s.parse::<f64>().ok()).map(f64::abs);
                    if let (Some(base), Some(a)) = (along_base.get(prom.body.as_str()), aspect) {
                        match prefix {
                            "D" | "FSD" => targets[0] = base + a,
                            "S" | "FSS" => targets[0] = base - a,
                            "N" | "FS" if (a - 180.0).abs() < 1e-9 => {
                                targets = [base + 180.0, base - 180.0];
                                count = 2;
                            }
                            _ => {}
                        }
                    }
                    let mut raw = sig.lon - targets[0];
                    if count == 2 && (sig.lon - targets[1]).abs() < raw.abs() {
                        raw = sig.lon - targets[1];
                    }
                    let value = norm180(raw);
                    let core_planet = |name: &str| ID_NAMES[..10].iter().any(|(n, _)| *n == name);
                    if !value.is_finite() || value.abs() <= 1e-12
                        || (years <= 180.0 && core_planet(&prom.body) && core_planet(&sig.body) && raw.abs() >= 107.5) {
                        continue;
                    }
                    value
                } else {
                    // Axes in Along Ecliptic are exactly the core-kernel
                    // rows, including their own right ascension geometry.
                    let Some((value, _)) = arc_source(&ep, eps, lat, ramc, prom, sig, prom_z_lat, years)
                    else { continue; };
                    value
                };
                if arc.abs() > years {
                    continue;
                }
                rows.push((arc, prom.name.clone(), sig.name.clone(), "Z".into()));
            }
        }
        if years > 180.0 {
            let initial = rows.clone();
            for (arc, prom, sig, cat) in initial {
                let mut m = 1;
                loop {
                    let mut added = false;
                    for next in [arc + 360.0 * m as f64, arc - 360.0 * m as f64] {
                        if next.abs() <= years {
                            rows.push((next, prom.clone(), sig.clone(), cat.clone()));
                            added = true;
                        }
                    }
                    if !added {
                        break;
                    }
                    m += 1;
                }
            }
        }
        if neo_zodiacal {
            // Body significators reverse; axes already follow the promissor.
            for row in &mut rows {
                if !mundane_alcabitius_v313::axis_name(&row.2) { row.0 = -row.0; }
            }
        }
        rows.retain(|r| (r.0 > 0.0 && allow_direct) || (r.0 < 0.0 && converse));
        if ["ptolemy", "in_zodiaco_lon"].contains(&projection) {
            let side = q["pdAspectSide"].as_i64().unwrap_or(0);
            rows.retain(|r| zodiacal_aspect_side_keeps(&r.1, &r.2, side));
        }
        rows
    } else {
        // The 3.13 Topocentric engine reads North Node directly from the
        // natal chart (mean node), then applies the true-node Delta-T shift.
        // The core geometries instead explicitly rebuild a true node.
        let mut engine_points = points.clone();
        let mut engine_sigs = significators.clone();
        let mut engine_promissors = promissors.clone();
        if v313_mundane_topocentric || v313_zodiacal_direct {
            if v313_zodiacal_direct {
                // _pdEngineChartData reads the actual natal chart: its true
                // or mean node, relocated southern points, station Moon and
                // configured Fortune are inputs, then Delta-T is applied.
                for point in engine_points.iter_mut().chain(engine_sigs.iter_mut()) {
                    if let Some((_, body_shift)) = along_bases.get(&point.body) {
                        let object = natal_object(&point.body)
                            .ok_or_else(|| format!("主限引擎缺少本命点 {}", point.body))?;
                        let mut shift = *body_shift;
                        if point.body == "Pars Fortuna" {
                            let sun_shift = along_bases["Sun"].1;
                            let moon_shift = along_bases["Moon"].1;
                            shift = if natal_sect.unwrap_or(sun_above) { moon_shift-sun_shift }
                                else { sun_shift-moon_shift };
                        }
                        let lat_shift = if point.body == "North Node" || point.body == "Pars Fortuna" || delta.abs() < 1e-9 {
                            0.0
                        } else if let Some((_, id)) = ID_NAMES.iter().find(|(name, _)| *name == point.body) {
                            ep.planet(time.jd + delta, *id, flags)?[1] - ep.planet(time.jd, *id, flags)?[1]
                        } else { 0.0 };
                        point.lon = norm(object["lon"].as_f64().ok_or("本命主限点缺少黄经")? + shift);
                        point.lat = object["lat"].as_f64().unwrap_or(0.0) + lat_shift;
                    }
                }
            } else {
                let mean_node = ep.planet(time.jd, 10, flags)?;
                let shift = along_bases["North Node"].1;
                for point in engine_points.iter_mut().chain(engine_sigs.iter_mut()) {
                    if point.body == "North Node" {
                        point.lon = norm(mean_node[0] + shift);
                        point.lat = mean_node[1];
                    }
                }
            }
            let adjustments = mundane_alcabitius_v313::PositionAdjustments::new(
                &ep, &q, lat, lon, time.jd, natal_sect.unwrap_or(sun_above))?;
            for point in &mut engine_points {
                (point.lon,point.lat) = adjustments.apply(&point.body,point.lon,point.lat,true);
            }
            for point in &mut engine_sigs {
                if !point.is_angle {
                    (point.lon,point.lat) = adjustments.apply(&point.body,point.lon,point.lat,false);
                }
            }
            for point in &mut engine_promissors {
                if ["HC_", "FS_", "LT_"].iter().any(|prefix| point.name.starts_with(prefix)) {
                    (point.lon,point.lat) = adjustments.apply(&point.body,point.lon,point.lat,true);
                }
            }
        }
        projection_engine::compute_projection(
            &ep,
            &q,
            &engine_points,
            &engine_sigs,
            &engine_promissors,
            ramc,
            lat,
            eps,
            projection,
            years,
            &asp,
        )?
    };
    if v313_mundane_placidus
        && (crate::western_objects::source_truthy(q.get("pdParallel"))
            || crate::western_objects::source_truthy(q.get("pdRaptParallel"))) {
        // The source appends pd_engine's HOR/RP family to the closed-form
        // Placidus table. It is a separate roster: natal mean Node, optional
        // points, self-pairs and its own requested point adjustments.
        let mut engine_points=points.clone();
        let mut engine_sigs=significators.clone();
        let mut engine_promissors=promissors.clone();
        let mean_node=ep.planet(time.jd,10,flags)?;
        let shift=along_bases["North Node"].1;
        for point in engine_points.iter_mut().chain(engine_sigs.iter_mut()) {
            if point.body=="North Node" {point.lon=norm(mean_node[0]+shift);point.lat=mean_node[1];}
        }
        let adjustments=mundane_alcabitius_v313::PositionAdjustments::new(
            &ep,&q,source_lat,source_lon,time.jd,natal_sect.unwrap_or(sun_above))?;
        for point in &mut engine_points {
            (point.lon,point.lat)=adjustments.apply(&point.body,point.lon,point.lat,true);
        }
        for point in &mut engine_sigs {
            if !point.is_angle {(point.lon,point.lat)=adjustments.apply(&point.body,point.lon,point.lat,false);}
        }
        for point in &mut engine_promissors {
            if ["HC_","FS_","LT_"].iter().any(|prefix|point.name.starts_with(prefix)) {
                (point.lon,point.lat)=adjustments.apply(&point.body,point.lon,point.lat,true);
            }
        }
        rows.extend(projection_engine::placidus_engine_parallels(
            &ep,&q,&engine_points,&engine_sigs,&engine_promissors,ramc,lat,eps,years));
    }
    // The 3.13 table and date-chart use the same converter.
    let output = sort_primary_rows(rows)
        .map(|(arc, prom, sig, cat)| -> Result<Value, String> {
            let date_arc = if mundane_baseline || v313_mundane_alcabitius || v313_mundane_topocentric || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles {
                mundane_alcabitius_v313::source_date_arc(&q,arc,&sig,mundane_baseline || v313_mundane_frame || (v313_mundane_new_circles && projection=="morinus"))
            } else if neo_zodiacal && !mundane_alcabitius_v313::axis_name(&sig) {
                // Original appends dates before flipping nontraditional arcs.
                -arc
            } else { arc };
            let age = time_key.years_of_arc(date_arc)?;
            let (_, when) = pd_anniversary_date(&ep, time.jd, age, time.zone_offset,
                ephemeris::civil_calendar::primary_year_days_option(q.get("pdYearDays")));
            Ok(json!([arc, prom, sig, cat, when]))
        })
        .collect::<Result<Vec<_>, String>>()?;
    Ok(
        json!({"pdlist":output,"count":output.len(),"projection":projection,"pdTimeKey":q["pdTimeKey"].as_str().unwrap_or("Ptolemy"),
  "zodiacal":if sidereal{"Sidereal"}else{"Tropical"},
  "siderealAyanamsa":if sidereal{Some(chart_parameters::ayanamsa(&q).0)}else{None},
  "ayanamsaValue":if sidereal{Some(ep.ayanamsa(time.jd))}else{None},
  "scope":if projection=="ptolemy"{"original Ptolemy core+extensions; selected 1990 source cases and historical corpora"}else if projection=="in_zodiaco_lon"{"installed 3.13 Along Ecliptic: verified source cases include axes, aspect targets, extensions and direction options"}else{"source original Swiss geometry; 1990 full-birth source verified for selected aspect/mundane combinations"},
  "limitations":["Source comparisons cover selected birth charts and option combinations; other combinations remain pending", "Full 3D sphere remains incomplete"]}),
    )
}
type PrimaryRow = (f64, String, String, String);

fn sort_primary_rows(rows: Vec<PrimaryRow>) -> impl Iterator<Item = PrimaryRow> {
    let mut indexed: Vec<_> = rows.into_iter().enumerate().collect();
    let arc = |(_, row): &(usize, PrimaryRow)| row.0;
    let magnitude = |row: &(usize, PrimaryRow)| arc(row).abs();
    indexed.sort_by(|a, b| magnitude(a).total_cmp(&magnitude(b)));
    // v3.15 pd_engine.sort_pd_rows groups adjacent near-identical magnitudes,
    // then applies the same tie rule to the signed arc.
    for tied_magnitudes in indexed.chunk_by_mut(|a, b| (magnitude(a) - magnitude(b)).abs() <= TIE_EPS) {
        tied_magnitudes.sort_by(|a, b| arc(a).total_cmp(&arc(b)));
        for tied_arcs in tied_magnitudes.chunk_by_mut(|a, b| (arc(a) - arc(b)).abs() <= TIE_EPS) {
            tied_arcs.sort_by(|(ai, a), (bi, b)| a.1.cmp(&b.1).then(a.2.cmp(&b.2)).then(ai.cmp(bi)));
        }
    }
    indexed.into_iter().map(|(_, row)| row)
}

#[cfg(test)]
mod tests {
    #[test]
    fn v315_fortune_delta_t_matches_complete_primary_direction_tables() {
        use flate2::read::GzDecoder;
        use serde_json::Value;
        use sha2::{Digest, Sha256};

        let bytes = include_bytes!("../test-data/primary-fortune-deltat-v315.json.gz");
        let reader = std::io::BufReader::new(GzDecoder::new(&bytes[..]));
        let fixture: Value = serde_json::from_reader(reader).unwrap();
        assert_eq!(fixture["referenceRevision"], "b4c252f0d8aa7844c2983baf4bc727f72e2670fc");
        assert_eq!(fixture["referenceEndpoint"], "/predict/pd");
        let cases = fixture["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 7);
        let mut differences = Vec::new();
        for case in cases {
            for (field, sum) in [("requestText", "requestSha256"), ("decodedText", "decodedSha256")] {
                let hash = format!("{:x}", Sha256::digest(case[field].as_str().unwrap().as_bytes()));
                assert_eq!(case[sum], hash, "{} {field}", case["id"]);
            }
            let input = serde_json::from_str(case["requestText"].as_str().unwrap()).unwrap();
            let recorded: Value = serde_json::from_str(case["decodedText"].as_str().unwrap()).unwrap();
            let actual = super::compute(&input).unwrap();
            let expected = recorded["Result"]["pd"].as_array().unwrap();
            let rows = actual["pdlist"].as_array().unwrap();
            assert_eq!(rows.len(), expected.len(), "{}", case["id"]);
            if let Some((row, (want, got))) = expected.iter().zip(rows).enumerate().find(|(_, (want, got))| {
                want[0].as_f64() != got[0].as_f64() || want.as_array().unwrap()[1..] != got.as_array().unwrap()[1..]
            }) {
                differences.push(format!("{} row {row}: expected {want}, got {got}", case["id"]));
            }
        }
        assert!(differences.is_empty(), "{}", differences.join("\n"));
    }

    #[test]
    fn v315_primary_rows_place_the_converse_first_when_arc_magnitudes_tie() {
        let params = serde_json::json!({
            "date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": 30, "lon": 120, "hsys": 1, "pdMethod": "core_alchabitius",
            "pdTimeKey": "Ptolemy", "pdDirect": 1, "pdConverse": 1, "pdYears": 100,
            "pdaspects": [0, 60, 90, 120, 180],
        });
        let actual = super::compute(&params).unwrap();
        let pairs: Vec<_> = actual["pdlist"].as_array().unwrap().iter()
            .filter(|row| row[4] == "2067-10-14 03:13:57").collect();
        // v3.15 /chart capture: the two raw arcs differ in magnitude by 5e-14 degrees.
        assert_eq!(pairs.len(), 2);
        assert_eq!(pairs[0][1], "N_North Node_180");
        assert_eq!(pairs[0][2], "N_Pars Fortuna_0");
        assert!((pairs[0][0].as_f64().unwrap() - -77.78347403730395).abs() < 1e-9);
        assert_eq!(pairs[1][1], "N_Pars Fortuna_180");
        assert_eq!(pairs[1][2], "N_North Node_0");
        assert!((pairs[1][0].as_f64().unwrap() - 77.7834740373039).abs() < 1e-9);
    }

    #[test]
    fn captured_sky_arcs_use_original_v313_date_converter() {
        // These source arcs predate the 3.13 geometry change. Their dates
        // remain an independent converter regression, not a current roster.
        let fixture: serde_json::Value = serde_json::from_str(include_str!(
            "../test-data/primary-timekeys-sky-dates-v313.json"
        )).unwrap();
        assert_eq!(fixture["cases"].as_array().unwrap().len(), 16);
        for case in fixture["cases"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let q = super::normalized_options(&case["params"]).unwrap();
            let time = super::chart_parameters::chart_time(&q).unwrap();
            let lat = super::chart_parameters::coordinate(q.get("lat").or_else(|| q.get("latitude")), 0.0, 90.0).unwrap();
            let lon = super::chart_parameters::coordinate(q.get("lon").or_else(|| q.get("longitude")), 0.0, 180.0).unwrap();
            let (_, mode) = super::chart_parameters::ayanamsa(&q);
            let ep = super::ephemeris::EphemerisSession::new(
                if super::chart_parameters::is_sidereal(&q) { Some(mode) } else { None }).unwrap();
            let key = super::ephemeris::primary_time_key::PrimaryTimeKey::from_options(&ep, time.jd, lat, lon, &q).unwrap();
            let rows = case["rows"].as_array().unwrap();
            assert_eq!(rows.len(), 50, "{name}");
            for row in rows {
                let arc = row[0].as_f64().unwrap();
                let age = key.years_of_arc(arc).unwrap();
                let (_, date) = super::pd_anniversary_date(&ep, time.jd, age, time.zone_offset,
                    super::ephemeris::civil_calendar::primary_year_days_option(q.get("pdYearDays")));
                assert_eq!(date, row[4].as_str().unwrap(), "{name} arc {arc}");
            }
        }
    }
    #[test]
    fn time_keys_tables_match_v313_reference() {
        let fixture=super::geometry_v314_tests::upgraded_fixture("primary-timekeys-table",
            include_str!("../test-data/primary-timekeys-table-v313.json"));
        for case in fixture["cases"].as_array().unwrap() {
            if case["name"].as_str().unwrap().starts_with("sky-") { continue; }
            let name = case["name"].as_str().unwrap();
            let actual = super::compute(&case["params"]).expect(name);
            let rows = actual["pdlist"].as_array().unwrap();
            let expected = case["rows"].as_array().unwrap();
            assert_eq!(rows.len(), expected.len(), "{name} count");
            for (i, (got, want)) in rows.iter().zip(expected).enumerate() {
                assert!((got[0].as_f64().unwrap() - want[0].as_f64().unwrap()).abs() < 1e-7,
                    "{name} row {i} arc: {} vs {}", got[0], want[0]);
                for field in 1..5 { assert_eq!(got[field], want[field], "{name} row {i} field {field}"); }
            }
        }
    }
    #[test]
    fn year_days_tables_match_v313_reference() {
        let fixture=super::geometry_v314_tests::upgraded_fixture("primary-year-days-table",
            include_str!("../test-data/primary-year-days-table-v313.json"));
        for case in fixture["cases"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let actual = super::compute(&case["params"]).expect(name);
            let rows = actual["pdlist"].as_array().unwrap();
            let expected = case["rows"].as_array().unwrap();
            assert_eq!(rows.len(), expected.len(), "{name} count");
            for (i, (got, want)) in rows.iter().zip(expected).enumerate() {
                assert!((got[0].as_f64().unwrap() - want[0].as_f64().unwrap()).abs() < 1e-7,
                    "{name} row {i} arc: {} vs {}", got[0], want[0]);
                for field in 1..5 { assert_eq!(got[field], want[field], "{name} row {i} field {field}"); }
            }
        }
    }
    #[test]
    fn bounds_term_options_match_v312() {
        let cases: serde_json::Value = serde_json::from_str(include_str!(
            "../test-data/bounds-options-v312.json"
        )).unwrap();
        for case in cases.as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let actual = super::compute(&case["params"]).expect(name);
            let rows = actual["pdlist"].as_array().unwrap();
            let expected = case["rows"].as_array().unwrap();
            assert_eq!(rows.len(), expected.len(), "{name} event count");
            for (index, (got, want)) in rows.iter().zip(expected).enumerate() {
                for field in 1..5 { assert_eq!(got[field], want[field], "{name} row {index} field {field}"); }
                assert!((got[0].as_f64().unwrap()-want[0].as_f64().unwrap()).abs()<1e-7,
                    "{name} row {index} arc");
            }
        }
    }
    #[test]
    fn sidereal_bounds_and_release_timekeys_match_v312() {
        let cases: serde_json::Value = serde_json::from_str(include_str!(
            "../test-data/framework-sidereal-timekeys-v312.json"
        )).unwrap();
        for case in cases.as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let mut params = case["params"].clone();
            let key = params["pdTimeKey"].as_str().unwrap_or("");
            let changed_constant = ["Brahe","Simmonite","Kepler"].contains(&key);
            // The historical backward-sun rule remains selectable in 3.13;
            // changed per-chart constant dates use the separate 3.13 corpus.
            if ["TrueSolarArc","VanDam"].contains(&key) { params["pdSolarArcRegressive"] = serde_json::json!(1); }
            let actual = super::compute(&params).expect(name);
            let rows = actual["pdlist"].as_array().unwrap();
            let expected = case["rows"].as_array().unwrap();
            assert_eq!(rows.len(), expected.len(), "{name} event count");
            for (index, (got, want)) in rows.iter().zip(expected).enumerate() {
                for field in 1..5 { if field != 4 || !changed_constant { assert_eq!(got[field], want[field], "{name} row {index} field {field}"); } }
                assert!((got[0].as_f64().unwrap()-want[0].as_f64().unwrap()).abs()<1e-7,
                    "{name} row {index} arc");
            }
        }
    }
    fn strict_historical_rows(rows: &[serde_json::Value]) -> Vec<&serde_json::Value> {
        let mut rows: Vec<_> = rows.iter().collect();
        rows.sort_by(|a, b| {
            let (left, right) = (a[0].as_f64().unwrap(), b[0].as_f64().unwrap());
            left.abs().total_cmp(&right.abs()).then(left.total_cmp(&right))
                .then(a[1].as_str().cmp(&b[1].as_str())).then(a[2].as_str().cmp(&b[2].as_str()))
        });
        rows
    }

    fn original_fnv_6dp(rows: &[serde_json::Value], minute_only: bool) -> String {
        // Each source row includes all 5 fields. Minutes mode tolerates
        // exactly the Windows second-floor boundary drift on four records
        // (see corpus case_0001, not a global invented time correction).
        let mut hash: u64 = 0xcbf29ce484222325;
        for item in strict_historical_rows(rows) {
            let date = item[4].as_str().unwrap();
            let time = if minute_only { &date[..16] } else { date };
            let text = format!(
                "{:.6}|{}|{}|{}|{}\n",
                item[0].as_f64().unwrap(),
                item[1].as_str().unwrap(),
                item[2].as_str().unwrap(),
                item[3].as_str().unwrap(),
                time
            );
            for b in text.bytes() {
                hash = (hash ^ (b as u64)).wrapping_mul(0x100000001b3);
            }
        }
        format!("{hash:016x}")
    }

    use super::*;

    #[test]
    fn along_ecliptic_installed_v313_rows_preserve_order() {
        // The v3.12 longitude-only fixture was replaced after 3.13 changed
        // both aspect targets and axis geometry. Verify current source order.
        let data: Value = serde_json::from_str(include_str!(
            "../test-data/primary-along-neo-v313.json"
        )).unwrap();
        for name in ["neo", "sydney", "future"] {
            let case = data["cases"].as_array().unwrap().iter()
                .find(|c| c["name"] == name).unwrap();
            let case=super::geometry_v314_tests::upgraded_case("primary-along-neo",case);
            let actual = compute(&case["params"]).unwrap();
            let rows = actual["pdlist"].as_array().unwrap();
            let source = case["rows"].as_array().unwrap();
            assert_eq!(rows.len(), source.len(), "{name}");
            for (i, (got, want)) in rows.iter().zip(source).enumerate() {
                assert_eq!(&got.as_array().unwrap()[1..], &want.as_array().unwrap()[1..], "{name} row {i}");
                assert!((got[0].as_f64().unwrap()-want[0].as_f64().unwrap()).abs() < 1e-7,
                    "{name} row {i}: {got} versus {want}");
            }
        }
    }
    #[test]
    fn mundane_core_advanced_switches_match_reference_rows() {
        // The same 1990 Hangzhou inputs, recaptured from 3.13 after its
        // In Mundo geometry changed. Each extension is still checked.
        let corpus: Value = serde_json::from_str(include_str!(
            "../test-data/primary-mundane-alcabitius-regression-v313.json"
        )).unwrap();
        for case in corpus["cases"].as_array().unwrap().iter().filter(|c| c["group"] == "core") {
            let rows = compute(&case["params"]).unwrap()["pdlist"].as_array().unwrap().clone();
            let source: Vec<Value> = case["rows"].as_array().unwrap().iter().map(|r|
                json!([r["arc"],r["prom"],r["sig"],r["cat"],r["date"]])).collect();
            super::mundane_alcabitius_v313_tests::assert_rows(case["name"].as_str().unwrap(), &rows, &source);
        }
    }
    #[test]
    fn mundane_southern_projection_rows_keep_original_order() {
        let cases: Value = serde_json::from_str(include_str!("../test-data/mundane-southern-v312.json")).unwrap();
        for case in cases.as_array().unwrap() {
            let name = case["method"].as_str().unwrap();
            if name == "placidus" {
                // Re-execute the identical southern request against 3.13.
                super::mundane_placidus_v313_tests::assert_prior_case("prior-southern", &case["params"]);
                continue;
            }
            if name == "topocentric" {
                // This same request was recaptured from 3.13 after its
                // default point roster changed.
                super::mundane_topocentric_v313_tests::assert_prior_case("prior-southern", &case["params"]);
                continue;
            }
            if ["regiomontanus", "campanus"].contains(&name) {
                super::mundane_position_circle_v313_tests::assert_prior_case(
                    &format!("{name}-prior-southern"), &case["params"]);
                continue;
            }
            let result = compute(&case["params"]).unwrap();
            let rows = result["pdlist"].as_array().unwrap();
            let expected = case["rows"].as_array().unwrap();
            assert_eq!(rows.len(), expected.len(), "{name} event count");
            for (index, (got, want)) in rows.iter().zip(expected).enumerate() {
                for (position, field) in [(1, "prom"), (2, "sig"), (3, "cat"), (4, "date")] {
                    assert_eq!(got[position], want[field], "{name} row {index} {field}");
                }
                assert!((got[0].as_f64().unwrap() - want["arc"].as_f64().unwrap()).abs() < 1e-7,
                    "{name} row {index} arc: {got} versus {want}");
            }
        }
    }
    #[test]
    fn time_key_and_calendar_anniversary() {
        let ep = ephemeris::EphemerisSession::new(None).unwrap();
        let jd = ephemeris::julian_day(2024, 2, 29, 12.0, true);
        let (_, str1) = pd_anniversary_date(&ep, jd, 1.0, 0.0, 0);
        assert!(str1.starts_with("2025-02-28"), "{str1}");
        assert_eq!(
            ephemeris::primary_time_key::PrimaryTimeKey::from_options(&ep, jd, 0., 0., &json!({"pdTimeKey":"Naibod"})).unwrap().arc_of_years(1., false).unwrap(),
            0.9856473354
        );
    }
    #[test]
    fn original_2024_pd_corpus_non_fabricated_planet_pairs() {
        let source = json!({"date":"2024/04/05","time":"05:06:00","zone":"-08:00",
    "lat":"57S52","lon":"124W46","pdProjection":"ptolemy",
    "pdTimeKey":"Ptolemy","pdYears":100,"pdtype":0,"pdaspects":[0,60,90,120,180]});
        let result = compute(&source).unwrap();
        let rows = result["pdlist"].as_array().unwrap();
        let get = |prom: &str, sig: &str| rows.iter().find(|x| x[1] == prom && x[2] == sig);
        let first = get("N_Sun_0", "N_Mercury_0").expect("Sun → Mercury original case_0001");
        // Original astropy/tests/data/pd_calibration_corpus/golden_alcabitius_ptolemy_v266.ndjson.gz
        println!("GOLDEN 2024 source [8.423594058688536, N_Sun_0, N_Mercury_0, Z, 2032-09-07 03:47:02] Rust output {first:?}");
        let want = 8.423594058688536;
        assert!(
            (first[0].as_f64().unwrap() - want).abs() < 1e-9,
            "actual {first:?} vs original {want}"
        );
        let second = get("N_Mercury_0", "N_Sun_0").expect("Mercury → Sun original");
        assert!((second[0].as_f64().unwrap() + 9.611153258212141).abs() < 1e-9);
        assert_eq!(first[4], "2032-09-07 03:47:02");
        let fortune = get("N_Sun_0", "N_Pars Fortuna_0").expect("Source Fortune significator");
        println!("ORIGINAL SUN FORTUNE ARC 25.12887291745716 actual {fortune:?}");
        assert!((fortune[0].as_f64().unwrap() - 25.12887291745716).abs() < 1e-8);
        assert_eq!(fortune[4], "2049-05-22 14:01:36");
        assert_eq!(second[4], "2033-11-14 14:48:09");
        println!("ORIGINAL CASE1 COUNT 591, native count {}", result["count"]);
        assert_eq!(result["count"], 591);
        println!(
            "Full 591 row golden hash: {}",
            original_fnv_6dp(rows, false)
        );
        assert_eq!(original_fnv_6dp(rows, true), "5c7241464fd8b7ad");
        assert_eq!(first.as_array().unwrap().len(), 5);
    }
    #[test]
    fn independent_original_case_0002_and_projection_frame_orthogonality() {
        let p = json!({"date":"2024/10/19","time":"16:54:00","zone":"-08:00",
       "lat":"57S39","lon":"130E36","pdProjection":"ptolemy",
       "pdTimeKey":"Ptolemy","pdYears":100,"pdtype":0,
       "pdaspects":[0,60,90,120,180]});
        let base = compute(&p).unwrap();
        let rows = base["pdlist"].as_array().unwrap();
        println!("ORIGINAL CASE2 COUNT 685, native count {}", base["count"]);
        assert_eq!(base["count"], 685);
        println!(
            "Full 685 row golden hash: {}",
            original_fnv_6dp(rows, false)
        );
        assert_eq!(original_fnv_6dp(rows, false), "176b034b6ca574de");
        let get =
            |prom: &str, sig: &str| rows.iter().find(|r| r[1] == prom && r[2] == sig).unwrap();
        let sun_mer = get("N_Sun_0", "N_Mercury_0");
        println!(
            "SECOND_ORACLE original [11.949751122973623,2036-10-01 15:30:49], actual {sun_mer:?}"
        );
        assert!((sun_mer[0].as_f64().unwrap() - 11.949751122973623).abs() < 1e-9);
        assert_eq!(sun_mer[4], "2036-10-01 15:30:49");
        let sun_mc = get("N_Sun_0", "N_MC_0");
        assert!((sun_mc[0].as_f64().unwrap() - 32.09243175830659).abs() < 1e-9);
        assert_eq!(sun_mc[4], "2056-11-22 18:36:07");
        let mut variant = p.clone();
        variant["pdFrame"] = json!("campanus");
        assert_eq!(compute(&variant).unwrap()["pdlist"], base["pdlist"]);
    }
    #[test]
    fn independent_historical_and_future_original_corpus_cases() {
        // Natal inputs from the 540-chart corpus. The hashes were regenerated
        // from the v3.12 endpoint, including its strict floating-point sort;
        // full ordered source rows and points are also retained by the 3D test.
        for (date, time, lat, lon, expected_count, minute_hash) in [
            (
                "2025/07/15",
                "17:06:00",
                "57S20",
                "21W56",
                642,
                "d2a29c377c2ef8f3",
            ),
            (
                "1946/11/08",
                "19:04:00",
                "57S19",
                "130E02",
                726,
                "445fb7224eb52350",
            ),
        ] {
            let p = json!({"date":date,"time":time,"zone":"-08:00",
          "lat":lat,"lon":lon,"pdProjection":"ptolemy",
          "pdTimeKey":"Ptolemy","pdYears":100,"pdtype":0,
          "pdaspects":[0,60,90,120,180]});
            let result = compute(&p).unwrap();
            let rows = result["pdlist"].as_array().unwrap();
            println!(
                "CASE {date} COUNT {} HASH {}",
                rows.len(),
                original_fnv_6dp(rows, true)
            );
            assert_eq!(rows.len(), expected_count);
            assert_eq!(original_fnv_6dp(rows, true), minute_hash);
        }
    }
    #[test]
    fn original_extend_significator_and_promissor_rosters_real_swiss() {
        let base = json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
         "lat":"39N54","lon":"116E28","ad":1,"hsys":"PLACIDUS",
         "pdProjection":"ptolemy","pdFrame":"alcabitius","pdTimeKey":"Ptolemy",
         "pdYears":100,"pdtype":0,"pdaspects":[0,60,90,120,180]});
        let default = compute(&base).unwrap();
        let old = default["pdlist"].as_array().unwrap();
        let mut extended = base.clone();
        extended["pdSignificators"] = json!(["Desc", "IC", "Spirit", "Cusps"]);
        extended["pdPromissorTypes"] = json!(["cusps"]);
        let result = compute(&extended).unwrap();
        let rows = result["pdlist"].as_array().unwrap();
        assert!(rows.len() > old.len());
        for sig in [
            "N_Desc_0",
            "N_IC_0",
            "N_Spirit_0",
            "N_Cusp2_0",
            "N_Cusp12_0",
        ] {
            assert!(rows.iter().any(|r| r[2] == sig), "{sig}");
        }
        assert!(rows.iter().any(|r| r[1] == "HC_Cusp2_0"));
        // Frame is orthogonal to core planet arcs, but changes Cusp S/P rows.
        let mut changed = extended.clone();
        changed["pdFrame"] = json!("campanus");
        let alternate = compute(&changed).unwrap();
        let rows2 = alternate["pdlist"].as_array().unwrap();
        assert_ne!(rows, rows2);
        let core = |a: &Vec<Value>| {
            a.iter()
                .filter(|v| {
                    !v[1].as_str().unwrap().starts_with("HC_")
                        && !v[2].as_str().unwrap().contains("Cusp")
                })
                .cloned()
                .collect::<Vec<_>>()
        };
        assert_eq!(core(rows), core(rows2));
        // Original only appends extra roster rows; default rows remain unchanged.
        assert!(old.iter().all(|x| rows.contains(x)));
    }
    #[test]
    fn original_antiscia_declination_parallel_and_three_term_tables() {
        let base = json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
         "lat":"39N54","lon":"116E28","pdProjection":"ptolemy","pdYears":100});
        let mut with = base.clone();
        with["pdAntiscia"] = json!(true);
        with["pdParallel"] = json!(true);
        let out = compute(&with).unwrap();
        let rows = out["pdlist"].as_array().unwrap();
        for prefix in ["A_", "C_", "PD_", "PC_"] {
            assert!(
                rows.iter()
                    .any(|x| x[1].as_str().unwrap().starts_with(prefix)),
                "{prefix}"
            );
        }
        let get = |prefix: &str, body: &str, sig: &str| {
            rows.iter()
                .filter(|v| v[1] == format!("{prefix}_{body}_0") && v[2] == sig)
                .map(|v| v[0].as_f64().unwrap())
                .collect::<Vec<_>>()
        };
        assert_eq!(get("A", "Sun", "N_Moon_0"), get("PD", "Sun", "N_Moon_0"));
        assert_eq!(get("C", "Sun", "N_Moon_0"), get("PC", "Sun", "N_Moon_0"));
        let mut hashes = std::collections::HashSet::new();
        for variant in 0..=2 {
            with["pdAntiscia"] = json!(false);
            with["pdParallel"] = json!(false);
            with["pdTerms"] = json!(true);
            with["termsVariant"] = json!(variant);
            let out = compute(&with).unwrap();
            let rows = out["pdlist"].as_array().unwrap();
            let distinct = rows
                .iter()
                .filter_map(|r| {
                    let id = r[1].as_str().unwrap();
                    if id.starts_with("T_") {
                        Some(id.to_string())
                    } else {
                        None
                    }
                })
                .collect::<std::collections::HashSet<_>>();
            assert_eq!(distinct.len(), 60);
            hashes.insert(original_fnv_6dp(rows, true));
        }
        assert_eq!(hashes.len(), 3);
        with["termsVariant"] = json!(3);
        let source = compute(&with).unwrap();
        assert!(source["pdlist"].as_array().unwrap().iter()
            .any(|v|v[1].as_str().unwrap_or("").starts_with("T_")));
    }
    #[test]
    fn exact_source_recurring_long_tail_and_direction_filters() {
        let base = json!({"date":"2024/04/05","time":"05:06:00","zone":"-08:00",
       "lat":"57S52","lon":"124W46","pdProjection":"ptolemy",
       "pdYears":100,"pdtype":0});
        let baseline = compute(&base).unwrap();
        let old = baseline["pdlist"].as_array().unwrap();
        let mut long = base.clone();
        long["pdYears"] = json!(800);
        let many = compute(&long).unwrap();
        let rows = many["pdlist"].as_array().unwrap();
        assert!(rows.len() > old.len() * 2);
        assert!(old.iter().all(|v| rows.contains(v)));
        assert!(rows.iter().any(|v| v[0].as_f64().unwrap().abs() > 360.0));
        let base_arc = old[0][0].as_f64().unwrap();
        let recurred = rows.iter().any(|r| {
            (r[0].as_f64().unwrap() - base_arc - 360.0).abs() < 1e-9
                && r[1] == old[0][1]
                && r[2] == old[0][2]
        });
        assert!(recurred, "original arc +360*1 recurrence missing");
        long["pdDirect"] = json!(1);
        long["pdConverse"] = json!(0);
        let direct = compute(&long).unwrap();
        assert!(direct["pdlist"]
            .as_array()
            .unwrap()
            .iter()
            .all(|x| x[0].as_f64().unwrap() > 0.0));
        long["pdDirect"] = json!(0);
        long["pdConverse"] = json!(1);
        let converse = compute(&long).unwrap();
        assert!(converse["pdlist"]
            .as_array()
            .unwrap()
            .iter()
            .all(|x| x[0].as_f64().unwrap() < 0.0));
        assert_eq!(
            direct["count"].as_u64().unwrap() + converse["count"].as_u64().unwrap(),
            many["count"].as_u64().unwrap()
        );
        // Long tail max must clamp 3000 according to original /predict/pd source.
        long["pdYears"] = json!(9999);
        let huge = compute(&long).unwrap();
        assert!(huge["pdlist"]
            .as_array()
            .unwrap()
            .iter()
            .all(|x| x[0].as_f64().unwrap().abs() <= 3000.0));
    }
    #[test]
    fn original_syzygy_switch_reuses_real_prenatal_swiss_engine() {
        let base = json!({"date":"2000/01/01","time":"12:00:00","zone":"+08:00",
        "lat":"39N54","lon":"116E28","pdProjection":"ptolemy","pdYears":100});
        let mut extra = base.clone();
        extra["pdSignificators"] = json!(["Syzygy"]);
        let data = compute(&extra).unwrap();
        assert!(data["pdlist"]
            .as_array()
            .unwrap()
            .iter()
            .any(|r| r[2] == "N_Syzygy_0"));
        // Must not acquire a recursive ephemeris mutex; this call completes.
    }
    #[test]
    fn original_time_keys_kepler_brahe_naibod_and_user() {
        let ep = ephemeris::EphemerisSession::new(None).unwrap();
        let jd = ephemeris::julian_day(2000, 1, 1, 12.0, true);
        let scale = |q: Value| ephemeris::primary_time_key::PrimaryTimeKey::from_options(&ep, jd, 0., 0., &q).unwrap().arc_of_years(1., false).unwrap();
        let kepler = scale(json!({"pdTimeKey":"Kepler"}));
        let brahe = scale(json!({"pdTimeKey":"Brahe"}));
        assert!((kepler - brahe).abs() < 1e-15);
        assert!(
            (scale(json!({"pdTimeKey":"Simmonite"}))
                - (ep.planet((jd - 0.5).floor() + 1.5, 0, FLAGS | ephemeris::EQUATORIAL).unwrap()[0]
                   - ep.planet((jd - 0.5).floor() + 0.5, 0, FLAGS | ephemeris::EQUATORIAL).unwrap()[0]).rem_euclid(360.0))
                .abs()
                < 1e-10
        );
        assert_eq!(
            scale(json!({"pdTimeKey":"NaibodRA"})),
            0.9856473354
        );
        assert_eq!(
            scale(json!({"pdTimeKey":"User","pdTimeKeyCustom":2.5})),
            2.5
        );
        assert_eq!(
            scale(json!({"pdTimeKey":"User","pdTimeKeyCustom":999})),
            1.0
        );
        assert_eq!(
            scale(json!({"pdTimeKey":"UnknownKey"})),
            1.0
        );
    }
    #[test]
    fn original_edmund_jones_southern_future_matches_installed_313() {
        let q = json!({"date":"2024/04/05","time":"05:06:00","zone":"-08:00",
       "lat":"57S52","lon":"124W46","pdProjection":"in_zodiaco_abs","pdYears":100});
        super::edmund_v313_tests::assert_prior_case("prior-southern-future", &q);
    }
    #[test]
    fn real_swiss_four_projection_engines_zodiacal_and_mundane() {
        let mut input = json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
       "lat":"39N54","lon":"116E28","pdYears":35,
       "pdProjection":"placidus","pdaspects":[0,60,90]});
        let mut zodiacal = std::collections::HashMap::new();
        let mut mundane = std::collections::HashMap::new();
        for method in ["placidus", "regiomontanus", "campanus", "topocentric"] {
            input["pdProjection"] = json!(method);
            input["pdtype"] = json!(0);
            let result = compute(&input).unwrap();
            let entries = result["pdlist"].as_array().unwrap();
            assert!(
                !entries.is_empty(),
                "{method} zodiacal: no true Swiss events"
            );
            assert!(entries
                .iter()
                .all(|row| row[3] == "Z" && row.as_array().unwrap().len() == 5));
            zodiacal.insert(method, entries.to_vec());
            input["pdtype"] = json!(1);
            let result = compute(&input).unwrap();
            let entries = result["pdlist"].as_array().unwrap();
            assert!(
                !entries.is_empty(),
                "{method} mundane: no true Swiss events"
            );
            assert!(entries
                .iter()
                .all(|row| row[3] == "M" && row.as_array().unwrap().len() == 5));
            mundane.insert(method, entries.to_vec());
        }
        // Source Regio / Campanus use identical body-to-body position-circle
        // geometry in the zodiacal mode; their worldly-house aspect space differs.
        assert_eq!(zodiacal["regiomontanus"], zodiacal["campanus"]);
        assert_ne!(mundane["regiomontanus"], mundane["campanus"]);
        assert_ne!(zodiacal["placidus"], zodiacal["topocentric"]);
        assert_ne!(zodiacal["placidus"], mundane["placidus"]);
        // Stale historical assertion expected a '世俗平行未实现' error.
        // This now uses source pd_engine's real MP_HOR/MP_MER roots; the
        // zodiacal PD_/PC_ labels MUST NOT leak into mundane projections.
        input["pdtype"] = json!(1);
        input["pdParallel"] = json!(true);
        let mp = compute(&input).expect("original mundane parallels supported");
        let mp_rows = mp["pdlist"].as_array().unwrap();
        assert!(mp_rows.iter().any(|r| r[1].as_str().unwrap_or("").starts_with("MP_")));
        assert!(mp_rows.iter().all(|r| !r[1].as_str().unwrap_or("").starts_with("PD_")
            && !r[1].as_str().unwrap_or("").starts_with("PC_")));
        assert!(mp_rows.iter().all(|r| r[3] == "M"));
    }

    #[test]
    fn original_windows_placidus_pd_parallel_scope_and_self_pair_swiss_regression() {
        // Zodiacal rows must not contain the engine's MP/RP families.
        // In Mundo 3.13 merges core PD/PC mirrors with engine MP/RP rows;
        // compare the full real-source table, including eligible self-pairs.
        let mut input = json!({"date":"1990/03/15","time":"12:30:00",
            "zone":"+08:00","lat":"39N54","lon":"116E28",
            "pdProjection":"placidus","pdYears":100,"pdaspects":[0],
            "pdParallel":true,"pdRaptParallel":true});
        input["pdtype"] = json!(0);
        let zodiacal = compute(&input).unwrap();
        let z = zodiacal["pdlist"].as_array().unwrap();
        assert!(z.iter().all(|r| r[3] == "Z"));
        for prefix in ["PD_", "PC_"] {
            assert!(z.iter().any(|r| r[1].as_str().unwrap().starts_with(prefix)),
                "zodiacal original missing {prefix}");
        }
        assert!(z.iter().all(|r| {
            let id = r[1].as_str().unwrap();
            !id.starts_with("MP_") && !id.starts_with("RP_")
        }));
        input["pdtype"] = json!(1);
        let mundane = compute(&input).unwrap();
        let m = mundane["pdlist"].as_array().unwrap();
        assert!(m.iter().all(|r| r[3] == "M" && r.as_array().unwrap().len() == 5));
        for prefix in ["MP_", "RP_"] {
            assert!(m.iter().any(|r| r[1].as_str().unwrap().starts_with(prefix)),
                "mundane original missing {prefix}");
        }
        // 3.13's In Mundo core also includes PD/PC mirror rows in this
        // configuration. Compare the entire original response rather than
        // retaining the 3.12 engine-only assumption.
        super::mundane_placidus_v313_tests::assert_prior_rows("prior-parallel", &input, m);
        // Self-pairs are eligible in the original pd_engine, unlike
        // ordinary conjunctions. Their actual Swiss roots can fall outside
        // the configured pdYears: do NOT assert that one must always occur.
    }
    #[test]
    fn source_pure_oblique_ascension_and_direct_ra_with_source_sextiles() {
        let mut q = json!({"date":"2024/04/05","time":"05:06:00","zone":"-08:00",
         "lat":"57S52","lon":"124W46","pdYears":100,"pdaspects":[0]});
        for method in ["zodiacal", "ra_direct", "placidus_under_pole"] {
            q["pdProjection"] = json!(method);
            let data = compute(&q).unwrap();
            assert!(
                data["count"].as_u64().unwrap() > 10,
                "{method} source closed conjunction"
            );
            assert!(data["pdlist"]
                .as_array()
                .unwrap()
                .iter()
                .all(|r| r[3] == "Z"));
        }
        // Windows pd_engine._direction_arc sends zodiacal sextile
        // promissors through the same closed-form source as conjunctions;
        // never regress these three real supported branches to an error.
        q["pdaspects"] = json!([0, 60]);
        for method in ["zodiacal", "ra_direct", "placidus_under_pole"] {
            q["pdProjection"] = json!(method);
            let data=compute(&q).unwrap();
            let rows=data["pdlist"].as_array().unwrap();
            assert!(rows.iter().any(|r| r[1].as_str().is_some_and(|x|x.starts_with("D_")||x.starts_with("S_"))),
                "{method} must emit true non-conjunction directions");
            assert!(rows.iter().all(|r| r[3]=="Z"));
        }
    }
    #[test]
    fn unsupported_projection_returns_error_instead_of_approximation() {
        for over in [
            json!({"pdProjection":"placidus"}),
            json!({"pdProjection":"in_zodiaco_lon"}),
            json!({"zodiacal":"SIDEREAL"}),
            json!({"pdtype":1}),
            json!({"pdTerms":1}),
            json!({"pdParallel":1}),
        ] {
            let mut p = json!({"date":"2000/01/01","time":"12:00:00"});
            for (k, v) in over.as_object().unwrap() {
                p[k] = v.clone();
            }
            assert!(compute(&p).is_err());
        }
    }
}
