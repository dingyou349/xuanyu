//! PerChart's northern-dipper and polar-star lists for natal and derived charts.
use horosa_ephe::{chart_parameters, EphemerisSession, EQUATORIAL, SIDEREAL, SPEED, SWIEPH};
use serde_json::{json, Value};
use std::collections::HashMap;

const BEIDOU: [(&str, &str); 7] = [
    ("Dubhe", "天枢，大熊座α"), ("Merak", "天璇，大熊座β"),
    ("Phecda", "天玑，大熊座γ"), ("Megrez", "天权，大熊座δ"),
    ("Alioth", "玉衡，大熊座ε"), ("Mizar", "开阳，大熊座ζ"),
    ("Alkaid", "摇光，大熊座η"),
];
const BEIJI: [(&str, &str); 7] = [
    ("Polaris", "勾陈一"), ("Edasich", "左枢"), ("Thuban", "右枢"),
    ("Ketu", "天龙座κ"), ("Alrai", "少卫增八"), (",zeUMi", "勾陈四"),
    ("Kochab", "帝星，北极二"),
];

#[derive(Clone, PartialEq)]
struct CachedStar {
    lon: f64,
    lat: f64,
    ra: f64,
    decl: f64,
    sign: String,
    signlon: f64,
    azimuth: f64,
    altitude_true: f64,
    altitude_appa: f64,
    magnitude: f64,
    resolved: String,
}

/// Per-chart source fixed-star values, never stored between requests.
pub struct PolarStarSourceCache {
    jd: f64,
    latitude: f64,
    longitude: f64,
    sidereal: Option<(i32, f64, f64)>,
    south: bool,
    stars: HashMap<String, CachedStar>,
}

fn context(chart: &Value, params: &Value) -> Option<(f64, f64, f64, Option<(i32, f64, f64)>, bool)> {
    let inner = &chart["chart"];
    let jd = inner["date"]["jd"].as_f64()?;
    let lat = inner["geo"]["lat"].as_f64()?;
    let lon = inner["geo"]["lon"].as_f64()?;
    let sidereal = if chart_parameters::is_sidereal(params) {
        let mode = chart_parameters::ayanamsa(params).1;
        Some((mode.mode, mode.t0, mode.ayan_t0))
    } else { None };
    let south = crate::western_objects::source_truthy(params.get("southchart")) && lat < 0.0;
    Some((jd, lat, lon, sidereal, south))
}

impl PolarStarSourceCache {
    /// Build immediately from the current chart's existing fixedStars batch.
    /// Duplicate IDs in the source roster are permitted only when identical.
    pub fn from_fixed_stars(chart: &Value, params: &Value, rows: &Value) -> Option<Self> {
        let (jd, latitude, longitude, sidereal, south) = context(chart, params)?;
        let mut stars = HashMap::new();
        for row in rows.as_array()? {
            let id = row["id"].as_str()?;
            let number = |key: &str| row[key].as_f64().filter(|value| value.is_finite());
            let magnitude = row["mag"][0].as_f64().filter(|value| value.is_finite())?;
            let star = CachedStar {
                lon: number("lon")?, lat: number("lat")?, ra: number("ra")?, decl: number("decl")?,
                sign: row["sign"].as_str()?.to_owned(), signlon: number("signlon")?,
                azimuth: number("azimuth")?, altitude_true: number("altitudeTrue")?,
                altitude_appa: number("altitudeAppa")?, magnitude,
                resolved: row["mag"][1].as_str()?.to_owned(),
            };
            if let Some(previous) = stars.insert(id.to_owned(), star.clone()) {
                if previous != star { return None; }
            }
        }
        if stars.is_empty() { return None; }
        Some(Self { jd, latitude, longitude, sidereal, south, stars })
    }

    fn matches(&self, chart: &Value, params: &Value) -> bool {
        context(chart, params) == Some((self.jd, self.latitude, self.longitude, self.sidereal, self.south))
    }
}

/// Coordinates use the chart's own JD and location. A southern-chart rotation
/// changes longitude/sign only: its horizontal coordinates were calculated
/// before the source rotates the displayed ecliptic position.
pub fn calculate(chart: &Value, params: &Value) -> Result<(Value, Value), String> {
    calculate_with_cache(chart, params, None)
}

/// Reuse the same chart's prior fixed-star computations when the enclosing
/// Fast reference request matches the complete geometry and sidereal context.
pub fn calculate_with_cache(chart: &Value, params: &Value,
    source: Option<&PolarStarSourceCache>) -> Result<(Value, Value), String> {
    let inner = &chart["chart"];
    let jd = inner["date"]["jd"].as_f64().ok_or("北斗缺少儒略日")?;
    let lat = inner["geo"]["lat"].as_f64().ok_or("北斗缺少纬度")?;
    let lon = inner["geo"]["lon"].as_f64().ok_or("北斗缺少经度")?;
    let sidereal = chart_parameters::is_sidereal(params);
    let (_, mode) = chart_parameters::ayanamsa(params);
    let session = EphemerisSession::new(if sidereal { Some(mode) } else { None })?;
    let flags = SWIEPH | SPEED | if sidereal { SIDEREAL } else { 0 };
    let tropical_offset = if sidereal { session.apparent_ayanamsa(jd, flags)? } else { 0.0 };
    let south = crate::western_objects::source_truthy(params.get("southchart")) && lat < 0.0;
    let source = source.filter(|cache| session.reference_fast() && cache.matches(chart, params));
    let one = |(id, name): &(&str, &str)| -> Option<Value> {
        if let Some(star) = source.and_then(|cache| cache.stars.get(*id)) {
            return Some(json!({"id":id,"type":"Fixed Star","lon":star.lon,"lat":star.lat,
                "ra":star.ra,"decl":star.decl,"sign":star.sign,"signlon":star.signlon,
                "azimuth":star.azimuth,"altitudeTrue":star.altitude_true,"altitudeAppa":star.altitude_appa,
                "mag":[star.magnitude,star.resolved],"name":name}));
        }
        let pos = session.fixed_star(jd, id, flags).ok()?;
        let equatorial = session.fixed_star(jd, id, (flags & !SIDEREAL) | EQUATORIAL).ok()?;
        let horizontal = session.horizontal(jd, lon, lat, 150.0, (pos[0] + tropical_offset).rem_euclid(360.0), pos[1]);
        let display_lon = (pos[0] + if south { 180.0 } else { 0.0 }).rem_euclid(360.0);
        let (sign, signlon) = crate::astro_engine::get_sign_name(display_lon);
        let (mag, resolved) = session.fixstar_mag(id).unwrap_or((0.0, (*id).to_string()));
        Some(json!({"id":id,"type":"Fixed Star","lon":display_lon,"lat":pos[1],
            "ra":equatorial[0],"decl":equatorial[1],"sign":sign,"signlon":signlon,
            "azimuth":horizontal[0],"altitudeTrue":horizontal[1],"altitudeAppa":horizontal[2],
            "mag":[mag,resolved],"name":name}))
    };
    let beidou: Vec<Value> = BEIDOU.iter().filter_map(one).collect();
    let mut beiji: Vec<Value> = BEIJI.iter().filter_map(one).collect();
    beiji.sort_by(|a,b| a["decl"].as_f64().unwrap_or(0.0).total_cmp(&b["decl"].as_f64().unwrap_or(0.0)));
    Ok((json!(beidou), json!(beiji)))
}
