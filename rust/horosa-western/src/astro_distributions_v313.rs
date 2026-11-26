//! Port of StarQue 3.13 `astrostudy/distributions.py` and PerPredict adapter.
use super::*;

const RELEASERS: [&str; 19] = ["Asc", "MC", "Desc", "IC", "Sun", "Moon", "Mercury", "Venus", "Mars",
    "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "North Node", "Vertex", "Pars Fortuna", "Spirit", "Syzygy"];
const PLANETS: [&str; 7] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
const ASPECTS: [(i32, &str); 8] = [(0, ""), (60, "D"), (60, "S"), (90, "D"),
    (90, "S"), (120, "D"), (120, "S"), (180, "")];

struct Path { start: f64, method: String, phi: f64, eps: f64, rate: [f64; 12] }
fn oblique_ascension(lon: f64, phi: f64, eps: f64) -> f64 {
    let (l, p, e) = (lon.to_radians(), phi.to_radians(), eps.to_radians());
    let ra = (l.sin() * e.cos()).atan2(l.cos()).to_degrees().rem_euclid(360.0);
    let decl = (e.sin() * l.sin()).asin();
    let x = (p.tan() * decl.tan()).clamp(-1.0, 1.0);
    ra - x.asin().to_degrees()
}
impl Path {
    fn new(start: f64, method: &str, phi: f64, eps: f64) -> Self {
        let mut rate = [1.0; 12];
        if method != "qisma" {
            for (i, value) in rate.iter_mut().enumerate() {
                let a = oblique_ascension(i as f64 * 30.0, phi, eps);
                let b = oblique_ascension((i + 1) as f64 * 30.0, phi, eps);
                *value = (b - a).rem_euclid(360.0) / 30.0;
            }
        }
        Self { start: start.rem_euclid(360.0), method: method.into(), phi, eps, rate }
    }
    fn years_to(&self, distance: f64) -> f64 {
        let (mut total, mut pos, mut left) = (0.0, self.start, distance);
        while left > 1e-12 {
            let to_end = 30.0 * ((pos / 30.0).floor() + 1.0) - pos;
            let step = left.min(to_end);
            total += if self.method == "exact" {
                (oblique_ascension(pos + step, self.phi, self.eps)
                    - oblique_ascension(pos, self.phi, self.eps)).rem_euclid(360.0)
            } else { step * self.rate[((pos / 30.0).floor() as usize) % 12] };
            pos = (pos + step).rem_euclid(360.0);
            left -= step;
        }
        total
    }
}
fn rounded(value: f64, digits: usize) -> f64 { crate::acg_engine::py_round(value, digits) }
fn object_lon(params: &Value, name: &str) -> Option<f64> {
    params.get("objects").or_else(|| params.get("natalObjects"))?.as_array()?.iter()
        .find(|v| v.get("id").and_then(Value::as_str) == Some(name))?
        .get("lon").and_then(Value::as_f64).filter(|n| n.is_finite())
}
fn required_lon(params: &Value, name: &str) -> Result<f64, String> {
    object_lon(params, name).ok_or_else(|| format!("界推运要求本命 {name} 黄经"))
}

/// The endpoint consumes verified natal longitudes. The generated points use
/// the same birth time and coordinates, never a fabricated fallback chart.
pub fn compute(params: &Value) -> Result<Value, String> {
    let q = chart_parameters::flatten_options(params)?;
    if q["date"].as_str().unwrap_or("").is_empty() { return Err("界推运要求真实出生日期".into()); }
    let td = chart_parameters::chart_time(&q)?;
    let lat_v = q.get("lat").or_else(|| q.get("latitude"));
    let lon_v = q.get("lon").or_else(|| q.get("longitude"));
    if lat_v.is_none() || lon_v.is_none() { return Err("界推运要求真实出生地经纬度".into()); }
    let lat = chart_parameters::coordinate(lat_v, 0.0, 90.0)?;
    let lon = chart_parameters::coordinate(lon_v, 0.0, 180.0)?;
    let turn = if lat < 0.0 && crate::western_objects::source_truthy(q.get("southchart")) { 180.0 } else { 0.0 };
    // The endpoint receives positions from the displayed natal chart. Undo
    // the label rotation for physical-path calculations, then restore it in
    // the returned longitudes. Vertex and Syzygy are calculated separately.
    let physical = |longitude:f64| (longitude - turn).rem_euclid(360.0);
    let asc = q.get("asc").or_else(|| q.get("natalAsc")).and_then(Value::as_f64)
        .or_else(|| object_lon(&q, "Asc")).filter(|v| v.is_finite())
        .map(physical).ok_or("界推运要求本命上升点黄经")?;
    let requested = q["distReleaser"].as_str().unwrap_or("Asc");
    let releaser = if RELEASERS.contains(&requested) { requested } else { "Asc" };
    let requested = q["distMethod"].as_str().unwrap_or("classical");
    let method = if ["classical", "exact", "qisma"].contains(&requested) { requested } else { "classical" };
    let requested = q["distYear"].as_str().unwrap_or("tropical");
    let year = if ["tropical", "egyptian", "julian"].contains(&requested) { requested } else { "tropical" };
    let n = q.get("distYears").and_then(|v| v.as_i64().or_else(|| v.as_str().and_then(|s| s.parse().ok()))
        .or_else(|| v.as_f64().map(|n| n as i64))).unwrap_or(100);
    let span = if [60, 80, 100, 120, 150].contains(&n) { n } else { 100 };
    let year_days = match year { "egyptian" => 365.0, "julian" => 365.25, _ => 365.2422 };
    let variant = q["termsVariant"].as_i64().unwrap_or(0);
    let (eps, day, vertex) = {
        let session = ephemeris::EphemerisSession::new(None)?;
        let flags = ephemeris::SWIEPH | ephemeris::SPEED;
        let eps = session.planet(td.jd, -1, flags)?[1];
        let sun = session.planet(td.jd, 0, flags)?;
        let eq = session.transform_coordinates(sun[0], sun[1], -eps);
        let houses = session.houses(td.jd, lat, lon, b'P', 0)?;
        let hour = (houses.angles[2] - eq[0]).to_radians();
        let phi = lat.to_radians();
        let dec = eq[1].to_radians();
        (eps, phi.sin() * dec.sin() + phi.cos() * dec.cos() * hour.cos() >= 0.0, houses.angles[3])
    };
    let start = match releaser {
        "Asc" => asc,
        "Desc" => object_lon(&q, "Desc").map(physical).unwrap_or((asc + 180.0).rem_euclid(360.0)),
        "Vertex" => vertex,
        "Spirit" => {
            let sun = physical(required_lon(&q, "Sun")?);
            let moon = physical(required_lon(&q, "Moon")?);
            (if day { asc + sun - moon } else { asc + moon - sun }).rem_euclid(360.0)
        }
        "Syzygy" => {
            crate::astro_predictive_original::prenatal_syzygy(&q)?["hylegDegree"].as_f64()
                .ok_or("界推运缺少产前朔望点")?
        },
        _ => physical(required_lon(&q, releaser)?),
    };
    let mut partners = Vec::new();
    for planet in PLANETS {
        if planet != releaser { partners.push((planet, physical(required_lon(&q, planet)?))); }
    }
    let mut boundaries = term_direction_boundaries(variant, &q, day)?;
    if turn != 0.0 {
        for (_,_,longitude) in &mut boundaries { *longitude=physical(*longitude); }
        boundaries.sort_by(|a,b|a.2.total_cmp(&b.2));
    }
    let n = boundaries.len();
    let path = Path::new(start, method, lat, eps);
    let idx = (0..n).find(|&i| boundaries[i].2 <= path.start
        && path.start < boundaries.get(i + 1).map_or(360.0, |next| next.2))
        .ok_or("界推运发放点不在界表内")?;
    let mut dists = Vec::new();
    let mut d0 = 0.0;
    for k in idx..idx + 3 * n {
        let (ruler, sign, _) = boundaries[k % n];
        let hi = boundaries.get(k % n + 1).map_or(360.0, |next| next.2);
        let d1 = hi + 360.0 * (k / n) as f64 - path.start;
        let (y0, y1) = (path.years_to(d0), path.years_to(d1));
        if y0 >= span as f64 { break; }
        dists.push((ruler, sign, y0, y1));
        d0 = d1;
    }
    let mut points = Vec::new();
    for (planet, longitude) in partners {
        for (aspect, side) in ASPECTS {
            let point_lon = longitude + if side == "S" || aspect == 180 { aspect as f64 }
                else if side == "D" { -(aspect as f64) } else { 0.0 };
            let distance = (point_lon - path.start).rem_euclid(360.0);
            if distance >= 1e-9 { points.push((planet, aspect, side, point_lon.rem_euclid(360.0), distance)); }
        }
    }
    points.sort_by(|a, b| a.4.total_cmp(&b.4));
    let stamp = |years: f64| -> String {
        ephemeris::civil_calendar::local_datetime(td.jd + years * year_days, td.zone_offset)["datetime"]
            .as_str().unwrap_or("").to_string()
    };
    let mut partner_rows = Vec::new();
    for (index, &(planet, aspect, side, point_lon, distance)) in points.iter().enumerate() {
        let y0 = path.years_to(distance);
        if y0 >= span as f64 { break; }
        let next = points.get(index + 1).map_or(360.0, |p| p.4);
        let y1 = path.years_to(next);
        partner_rows.push(json!({"planet":planet,"aspect":aspect,"side":side,"lon":rounded((point_lon+turn).rem_euclid(360.0),4),
            "startYears":rounded(y0,4),"years":rounded(y1-y0,4),"startDate":stamp(y0),"endDate":stamp(y1)}));
    }
    let rows: Vec<Value> = dists.into_iter().map(|(ruler, sign, y0, y1)| {
        let inside: Vec<&Value> = partner_rows.iter().filter(|p| {
            let y = p["startYears"].as_f64().unwrap(); y0 <= y && y < y1
        }).collect();
        json!({"startArc":rounded(y0,2),"endArc":rounded(y1,2),"startYears":rounded(y0,4),
            "years":rounded(y1-y0,4),"distributor":ruler,"sign":sign,"startDate":stamp(y0),"endDate":stamp(y1),
            "participants":inside.iter().map(|p| p["planet"].clone()).collect::<Vec<_>>(),
            "partnerDetail":inside.iter().map(|p| json!({"planet":p["planet"],"aspect":p["aspect"],"side":p["side"]})).collect::<Vec<_>>()})
    }).collect();
    Ok(json!({"dist":rows,"distPartners":partner_rows,"distSettings":{
        "distReleaser":releaser,"distMethod":method,"distYear":year,"distYears":span,"releaserLon":rounded((start+turn).rem_euclid(360.0),4)}}))
}
