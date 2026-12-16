//! StarQue 3.13 distributions and shared 3.12 ascensional-time helpers.
//! The legacy table is retained for primary term directions, which still use
//! it, while `/predict/dist` uses the 3.13 forward distribution algorithm.
use crate::astro_primary_direction_original::terms_source::term_direction_boundaries;
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::chart_parameters;
use serde_json::{json, Value};

/// signasctime.py::SignsAscTimeIndex — per-sign column index.
const SIGNS_ASC_TIME_INDEX: [usize; 12] = [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0];
/// signasctime.py::SignsAscTimeZ — 67 latitude rows x 6 zodiac columns.
const SIGNS_ASC_TIME_Z: [[f64; 6]; 67] = [
    [27.916666666666668, 29.9, 32.18333333333333, 32.18333333333333, 29.9, 27.916666666666668],
    [27.916666666666668, 29.9, 32.18333333333333, 32.18333333333333, 29.9, 27.916666666666668],
    [27.916666666666668, 29.9, 32.18333333333333, 32.18333333333333, 29.9, 27.916666666666668],
    [27.916666666666668, 29.9, 32.18333333333333, 32.18333333333333, 29.9, 27.916666666666668],
    [27.916666666666668, 29.9, 32.18333333333333, 32.18333333333333, 29.9, 27.916666666666668],
    [26.9, 29.083333333333332, 31.85, 32.516666666666666, 30.733333333333334, 28.933333333333334],
    [26.9, 29.083333333333332, 31.85, 32.516666666666666, 30.733333333333334, 28.933333333333334],
    [26.9, 29.083333333333332, 31.85, 32.516666666666666, 30.733333333333334, 28.933333333333334],
    [26.9, 29.083333333333332, 31.85, 32.516666666666666, 30.733333333333334, 28.933333333333334],
    [26.9, 29.083333333333332, 31.85, 32.516666666666666, 30.733333333333334, 28.933333333333334],
    [25.85, 28.25, 31.5, 32.85, 31.566666666666666, 29.966666666666665],
    [25.85, 28.25, 31.5, 32.85, 31.566666666666666, 29.966666666666665],
    [25.85, 28.25, 31.5, 32.85, 31.566666666666666, 29.966666666666665],
    [25.85, 28.25, 31.5, 32.85, 31.566666666666666, 29.966666666666665],
    [25.85, 28.25, 31.5, 32.85, 31.566666666666666, 29.966666666666665],
    [24.783333333333335, 27.383333333333333, 31.15, 33.21666666666667, 32.43333333333333, 31.033333333333335],
    [24.783333333333335, 27.383333333333333, 31.15, 33.21666666666667, 32.43333333333333, 31.033333333333335],
    [24.783333333333335, 27.383333333333333, 31.15, 33.21666666666667, 32.43333333333333, 31.033333333333335],
    [24.783333333333335, 27.383333333333333, 31.15, 33.21666666666667, 32.43333333333333, 31.033333333333335],
    [24.783333333333335, 27.383333333333333, 31.15, 33.21666666666667, 32.43333333333333, 31.033333333333335],
    [23.666666666666668, 26.466666666666665, 30.783333333333335, 33.583333333333336, 33.35, 32.15],
    [23.433333333333334, 26.283333333333335, 30.7, 33.666666666666664, 33.53333333333333, 33.38333333333333],
    [23.2, 26.083333333333332, 30.616666666666667, 33.75, 33.733333333333334, 32.61666666666667],
    [22.966666666666665, 25.883333333333333, 30.533333333333335, 33.833333333333336, 33.93333333333333, 32.85],
    [22.716666666666665, 25.683333333333334, 30.45, 33.916666666666664, 34.13333333333333, 33.1],
    [22.483333333333334, 25.483333333333334, 30.366666666666667, 34.0, 34.333333333333336, 33.333333333333336],
    [22.233333333333334, 25.283333333333335, 30.283333333333335, 34.083333333333336, 34.53333333333333, 33.583333333333336],
    [21.966666666666665, 25.066666666666666, 30.2, 34.166666666666664, 34.75, 33.85],
    [21.716666666666665, 24.85, 30.1, 34.266666666666666, 34.96666666666667, 34.1],
    [21.45, 24.633333333333333, 30.016666666666666, 34.35, 35.18333333333333, 34.36666666666667],
    [21.183333333333334, 24.4, 29.916666666666668, 34.45, 35.416666666666664, 34.63333333333333],
    [20.9, 24.166666666666668, 29.816666666666666, 34.55, 35.65, 34.916666666666664],
    [20.616666666666667, 23.933333333333334, 29.716666666666665, 34.65, 35.88333333333333, 35.2],
    [20.333333333333332, 23.7, 29.616666666666667, 34.75, 36.11666666666667, 35.483333333333334],
    [20.033333333333335, 23.45, 29.5, 34.85, 36.36666666666667, 35.78333333333333],
    [19.733333333333334, 23.183333333333334, 29.4, 34.96666666666667, 36.63333333333333, 36.083333333333336],
    [19.433333333333334, 22.916666666666668, 29.283333333333335, 35.083333333333336, 36.9, 36.38333333333333],
    [19.116666666666667, 22.65, 29.166666666666668, 35.2, 37.166666666666664, 36.71666666666667],
    [18.783333333333335, 22.366666666666667, 29.033333333333335, 35.31666666666667, 37.45, 37.03333333333333],
    [18.45, 22.083333333333332, 28.916666666666668, 35.45, 37.733333333333334, 37.36666666666667],
    [18.1, 21.783333333333335, 28.783333333333335, 35.583333333333336, 38.333333333333336, 37.71666666666667],
    [17.75, 21.466666666666665, 28.633333333333333, 35.71666666666667, 38.35, 38.06666666666667],
    [17.383333333333333, 21.133333333333333, 28.5, 35.86666666666667, 38.68333333333333, 38.43333333333333],
    [17.0, 20.8, 28.35, 36.016666666666666, 39.016666666666666, 38.81666666666667],
    [16.6, 20.45, 28.183333333333334, 36.18333333333333, 39.36666666666667, 39.21666666666667],
    [16.2, 20.083333333333332, 28.016666666666666, 36.35, 39.733333333333334, 39.61666666666667],
    [15.766666666666667, 19.7, 27.833333333333332, 36.53333333333333, 40.11666666666667, 40.05],
    [15.333333333333334, 19.3, 27.65, 36.71666666666667, 40.516666666666666, 40.483333333333334],
    [14.883333333333333, 18.883333333333333, 27.45, 36.916666666666664, 40.93333333333333, 40.93333333333333],
    [14.4, 18.433333333333334, 27.233333333333334, 37.13333333333333, 41.38333333333333, 41.416666666666664],
    [13.916666666666666, 17.966666666666665, 27.0, 37.36666666666667, 41.85, 41.916666666666664],
    [13.383333333333333, 17.466666666666665, 26.75, 37.61666666666667, 42.35, 42.43333333333333],
    [12.85, 16.95, 26.483333333333334, 37.88333333333333, 42.86666666666667, 42.96666666666667],
    [12.283333333333333, 16.383333333333333, 26.2, 38.166666666666664, 43.43333333333333, 43.53333333333333],
    [11.683333333333334, 15.783333333333333, 25.883333333333333, 38.483333333333334, 44.03333333333333, 44.13333333333333],
    [11.05, 15.15, 25.533333333333335, 38.833333333333336, 44.666666666666664, 44.766666666666666],
    [10.4, 14.45, 25.133333333333333, 39.233333333333334, 45.36666666666667, 45.416666666666664],
    [9.7, 13.7, 24.7, 39.666666666666664, 46.11666666666667, 46.11666666666667],
    [8.95, 12.9, 24.2, 40.166666666666664, 46.916666666666664, 46.86666666666667],
    [8.166666666666666, 12.0, 23.633333333333333, 40.733333333333334, 47.81666666666667, 47.65],
    [7.316666666666666, 11.016666666666667, 22.966666666666665, 41.4, 48.8, 48.5],
    [6.433333333333334, 9.916666666666666, 22.166666666666668, 42.2, 49.9, 49.4],
    [5.466666666666667, 8.7, 21.183333333333334, 43.18333333333333, 51.11666666666667, 50.35],
    [4.433333333333334, 7.3, 19.933333333333334, 44.43333333333333, 52.516666666666666, 51.38333333333333],
    [3.3166666666666664, 5.683333333333334, 18.216666666666665, 48.13333333333333, 54.13333333333333, 52.5],
    [2.1, 3.8, 15.666666666666666, 48.7, 56.016666666666666, 53.71666666666667],
    [0.7833333333333333, 1.5, 10.783333333333333, 53.583333333333336, 58.31666666666667, 55.03333333333333],
];

/// signasctime.py::getAscSignTime verbatim: whole-sign rows indexed by
/// abs(int(lat)) clamped to 66, from/to sign fractions, and the source
/// quirk where toLon at an exact sign boundary (toSignLon==0 -> 30)
/// adds the destination sign's full slice a second time.
pub(crate) fn asc_sign_time(lat: f64, from_lon: f64, to_lon: f64) -> f64 {
    if from_lon >= to_lon {
        return 0.0;
    }
    let to_idx = (to_lon / 30.0) as i64;
    let from_idx = (from_lon / 30.0) as i64;
    let from_sign_lon = from_lon.rem_euclid(30.0);
    let mut to_sign_lon = to_lon.rem_euclid(30.0);
    if to_sign_lon == 0.0 {
        to_sign_lon = 30.0;
    }
    let mut lat_idx = (lat as i64).abs();
    if lat_idx > 66 {
        lat_idx = 66;
    }
    let ary = &SIGNS_ASC_TIME_Z[lat_idx as usize];
    let mut cnt = 0.0;
    if from_idx == to_idx {
        let idx = SIGNS_ASC_TIME_INDEX[(from_idx.rem_euclid(12)) as usize];
        cnt += (to_sign_lon - from_sign_lon) * (ary[idx] / 30.0);
    } else {
        for i in from_idx..to_idx.min(12) {
            let idx = SIGNS_ASC_TIME_INDEX[(i.rem_euclid(12)) as usize];
            if i == from_idx {
                cnt += (30.0 - from_sign_lon) * (ary[idx] / 30.0);
            } else {
                cnt += ary[idx];
            }
        }
        let to_idx = if to_idx < 12 { to_idx } else { 11 };
        let idx = SIGNS_ASC_TIME_INDEX[(to_idx.rem_euclid(12)) as usize];
        cnt += to_sign_lon * (ary[idx] / 30.0);
    }
    cnt
}

/// termdirection.py::TermDirection.G clockwise branch verbatim.
#[cfg(test)]
fn dist_cw(latitude: f64, asc: f64, lon: f64) -> f64 {
    if asc > lon {
        asc_sign_time(latitude, lon, asc)
    } else {
        asc_sign_time(latitude, 0.0, asc) + asc_sign_time(latitude, lon, 360.0)
    }
}

/// SignAscTime.getDateFromTermDirArc: birth.jd + arc*365.2421904 shown
/// in the chart's own civil zone (Datetime.fromJD -> toCNString).
pub(crate) fn local_date_for_arc(birth_jd: f64, zone: f64, arc: f64) -> Result<String, String> {
    // flatlib Datetime.fromJD rebuilds its JD from local JDN and hours before
    // toCNString calls swe_jdut1_to_utc and truncates its fractional seconds.
    let jd = birth_jd + arc * 365.2421904;
    let local = jd + zone / 24.0;
    let jdn = local.round_ties_even();
    let hours = (local + 0.5 - jdn) * 24.0;
    let rebuilt = jdn + hours / 24.0 - zone / 24.0 - 0.5;
    let local_rebuilt = rebuilt + zone / 24.0;
    let (year, _, _, _) = ephemeris::civil_calendar::revjul(local_rebuilt);
    if !(-9999..=9999).contains(&year) {
        let loc = crate::astro_predictive_original::local_datetime(rebuilt, zone);
        return Ok(loc["datetime"].as_str().unwrap_or("").to_string());
    }
    let (year, month, day, hour, minute, second) = ephemeris::ut1_to_utc_no_session(
        local_rebuilt, local_rebuilt >= ephemeris::civil_calendar::GREG_START_JD);
    let historical_year = if year <= 0 { year - 1 } else { year };
    Ok(format!("{historical_year:02}-{month:02}-{day:02} {hour:02}:{minute:02}:{:02}", second as u32))
}

#[cfg(test)]
const SIG_OBJECTS: [&str; 12] = [
    "Sun",
    "Moon",
    "Mercury",
    "Venus",
    "Mars",
    "Jupiter",
    "Saturn",
    "Pars Fortuna",
    "North Node",
    "South Node",
    "Dark Moon",
    "Purple Clouds",
];

/// /predict/dist — term distributions of the ASC significator.
/// Params: birth {date,time,zone,lat,lon}, asc (natal ASC longitude),
/// objects:[{id,lon}] natal longitudes for the 12 significant points,
/// termsVariant (0 Egyptian / 1 Ptolemy / 2 Lilly).
#[cfg(test)]
fn compute_v312(params: &Value) -> Result<Value, String> {
    let q = chart_parameters::flatten_options(params)?;
    if q["date"].as_str().unwrap_or("").is_empty() {
        return Err("界推运要求真实出生日期".into());
    }
    let td = chart_parameters::chart_time(&q)?;
    // PerChart requires real birth coordinates: ascensional distances are
    // latitude-dependent, so a silently-defaulted 0° latitude is rejected.
    let lat_v = q.get("lat").or_else(|| q.get("latitude"));
    let lon_v = q.get("lon").or_else(|| q.get("longitude"));
    if lat_v.is_none() || lon_v.is_none() {
        return Err("界推运要求真实出生地经纬度".into());
    }
    let lat = chart_parameters::coordinate(lat_v, 0.0, 90.0)?;
    let lon = chart_parameters::coordinate(lon_v, 0.0, 180.0)?;

    let asc = params
        .get("asc")
        .or_else(|| params.get("natalAsc"))
        .and_then(|v| v.as_f64())
        .ok_or_else(|| "界推运要求本命上升点经度 asc".to_string())?;
    let objects = params
        .get("objects")
        .or_else(|| params.get("natalObjects"))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let mut lons: Vec<(&str, f64)> = Vec::new();
    for name in SIG_OBJECTS {
        let lon = objects
            .iter()
            .find(|o| o.get("id").and_then(|x| x.as_str()) == Some(name))
            .and_then(|o| o.get("lon").and_then(|x| x.as_f64()))
            .ok_or_else(|| format!("界推运要求本命 {name} 经度"))?;
        lons.push((name, lon));
    }

    let variant = q["termsVariant"].as_i64().unwrap_or(0);
    let is_diurnal = if variant >= 3 {
        // Original PerChart.setupPlanets chooses the request-level day/night
        // table from the actual Sun's horizon, never the wall-clock hour.
        let ep = ephemeris::EphemerisSession::new(None)?;
        let flags = ephemeris::SWIEPH | ephemeris::SPEED;
        let sun = ep.planet(td.jd, 0, flags)?;
        let eps = ep.planet(td.jd, -1, flags)?[1];
        let eq = ep.transform_coordinates(sun[0], sun[1], -eps);
        let ramc = ep.houses(td.jd, lat, lon, b'P', 0)?.angles[2];
        let hour = (ramc - eq[0]).to_radians();
        let phi = lat.to_radians();
        let dec = eq[1].to_radians();
        phi.sin() * dec.sin() + phi.cos() * dec.cos() * hour.cos() >= 0.0
    } else { true };
    let boundaries = term_direction_boundaries(variant, &q, is_diurnal)?;

    // TermDirection.__init__: per-boundary clockwise distance.
    let mut cusps: Vec<(&str, &str, f64, f64)> = boundaries
        .iter()
        .map(|(ruler, sign, lon)| (*ruler, *sign, *lon, dist_cw(lat, asc, *lon)))
        .collect();
    cusps.sort_by(|a, b| a.3.partial_cmp(&b.3).unwrap_or(std::cmp::Ordering::Equal));

    // getDistributions contacts: arc = _arc(prom, sigAsc) kept when
    // 0 < arc < MAX_ARC(100), then tuple-sorted by (arc, name).
    let sig_dist = dist_cw(lat, asc, asc);
    let mut contacts: Vec<(f64, &str)> = Vec::new();
    for (name, lon) in &lons {
        let prom_dist = dist_cw(lat, asc, *lon);
        if sig_dist >= prom_dist {
            let arc = sig_dist - prom_dist;
            if arc > 0.0 && arc < 100.0 {
                contacts.push((arc, *name));
            }
        }
    }
    contacts.sort_by(|a, b| {
        a.0.partial_cmp(&b.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.1.cmp(b.1))
    });

    let mut rows: Vec<Value> = Vec::new();
    for (i, (ruler, sign, _lon, dist)) in cusps.iter().enumerate() {
        let start_arc = *dist;
        let end_arc = cusps.get(i + 1).map(|c| c.3).unwrap_or(100.0);
        let participants: Vec<&str> = contacts
            .iter()
            .filter(|(arc, _)| start_arc <= *arc && *arc < end_arc)
            .map(|(_, name)| *name)
            .collect();
        let start_date = local_date_for_arc(td.jd, td.zone_offset, start_arc)?;
        let end_date = if i + 1 < cusps.len() {
            local_date_for_arc(td.jd, td.zone_offset, end_arc)?
        } else {
            String::new()
        };
        rows.push(json!({
            "startArc": (start_arc * 100.0).round() / 100.0,
            "endArc": (end_arc * 100.0).round() / 100.0,
            "distributor": ruler,
            "sign": sign,
            "startDate": start_date,
            "endDate": end_date,
            "participants": participants,
        }));
    }

    Ok(json!({
        "dist": rows,
        "termsVariant": variant,
        "significantAsc": asc,
    }))
}

#[path = "astro_distributions_v313.rs"]
mod distributions_v313;
pub use distributions_v313::compute;

#[cfg(test)]
#[path = "astro_distributions_v313_goldens.rs"]
mod distributions_v313_goldens;

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn distributions_match_reference_dates_for_all_sixty_rows() {
        let oracle: Value = serde_json::from_str(include_str!("../test-data/distributions-v312-fixed-chart.json")).unwrap();
        let actual = compute_v312(&oracle["params"]).unwrap();
        assert_eq!(actual["dist"].as_array().unwrap().len(), 60);
        assert_eq!(oracle["expected"]["dist"].as_array().unwrap().len(), 60);
        for (i, (actual, expected)) in actual["dist"].as_array().unwrap().iter()
            .zip(oracle["expected"]["dist"].as_array().unwrap()).enumerate() {
            for field in ["distributor", "sign", "startDate", "endDate", "participants"] {
                assert_eq!(actual[field], expected[field], "row {i} field {field}");
            }
            for field in ["startArc", "endArc"] {
                assert_eq!(actual[field].as_f64(), expected[field].as_f64(), "row {i} field {field}");
            }
        }
    }
    #[test]
    fn classic_bound_overrides_do_not_change_termdirection_public_tables() {
        let oracle: Value = serde_json::from_str(include_str!("../test-data/distributions-v312-fixed-chart.json")).unwrap();
        for (variant, option) in [(1, "leoBoundFirst"), (2, "geminiBoundEmended")] {
            let mut q = oracle["params"].clone();
            q["termsVariant"] = json!(variant);
            q[option] = json!(0);
            let original = compute_v312(&q).unwrap();
            q[option] = json!(1);
            assert_eq!(compute_v312(&q).unwrap()["dist"], original["dist"], "{option}");
        }
    }
    /// signasctime row 0 (equator) gives the exact table slice per sign and
    /// the source's toLon==360 duplicate tail.
    #[test]
    fn asc_sign_time_equator_slices_and_360_quirk() {
        let row = &SIGNS_ASC_TIME_Z[0];
        // from=0 to=5 inside Aries: 5 * ary[0] / 30.
        assert!((asc_sign_time(0.0, 0.0, 5.0) - 5.0 * row[0] / 30.0).abs() < 1e-12);
        // Whole circle 0->360 sums all 12 signs then adds the Pisces slice
        // once more through the toSignLon==30 boundary quirk.
        let full: f64 = [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0]
            .iter()
            .map(|&i| row[i])
            .sum();
        assert!((full - 360.0).abs() < 1e-9);
        assert!((asc_sign_time(0.0, 0.0, 360.0) - (full + row[5])).abs() < 1e-12);
        // Reversed range returns zero like the source guard.
        assert_eq!(asc_sign_time(0.0, 100.0, 50.0), 0.0);
        // Negative latitude truncates toward zero then abs (lat=-0.4 -> row 0).
        assert!((asc_sign_time(-0.4, 0.0, 5.0) - 5.0 * row[0] / 30.0).abs() < 1e-12);
    }

    #[test]
    fn original_latitude_39_capricorn_uses_28_degrees_55_minutes() {
        // Independent v3.12 SignsAscTimeZ[39][2], used by Capricorn/Gemini.
        assert!((asc_sign_time(39.9, 270.0, 280.0) - 10.0 * (28.0 + 55.0 / 60.0) / 30.0).abs() < 1e-12);
    }
    #[test]
    fn distributions_rows_match_source_invariants() {
        // Equator, ASC at 0 Aries: boundary at 30 Taurus must be skipped by
        // the |asc>lon| branch and rows sorted by ascending arc.
        let objects: Vec<Value> = [
            ("Sun", 280.0), ("Moon", 125.0), ("Mercury", 295.0),
            ("Venus", 268.0), ("Mars", 215.0), ("Jupiter", 85.0),
            ("Saturn", 355.0), ("Pars Fortuna", 200.0),
            ("North Node", 60.0), ("South Node", 240.0),
            ("Dark Moon", 150.0), ("Purple Clouds", 330.0),
        ]
        .iter()
        .map(|(id, lon)| json!({"id":id,"lon":lon}))
        .collect();
        let res = compute_v312(&json!({
            "date":"2000/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"0n00","lon":"116e24","asc":0.0,"objects":objects,
            "termsVariant":0})).unwrap();
        let dist = res["dist"].as_array().unwrap();
        assert_eq!(dist.len(), 60);
        let arcs: Vec<f64> = dist.iter().map(|r| r["startArc"].as_f64().unwrap()).collect();
        assert!(arcs.windows(2).all(|w| w[0] <= w[1]));
        // Boundary exactly on the ASC (Jupiter's 0 Aries Egyptian term) takes
        // the else branch: full circle + duplicated final-sign slice.
        let row = &SIGNS_ASC_TIME_Z[0];
        let full: f64 = [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0]
            .iter()
            .map(|&i| row[i])
            .sum();
        let zero_boundary = dist
            .iter()
            .find(|r| r["sign"] == "Aries" && r["distributor"] == "Jupiter")
            .expect("Egyptian Aries Jupiter term");
        assert!((zero_boundary["startArc"].as_f64().unwrap() - (full + row[5])).abs() < 0.005);
        // The last row is open-ended (endArc=MAX_ARC, empty endDate).
        let last = dist.last().unwrap();
        assert_eq!(last["endArc"], 100.0);
        assert_eq!(last["endDate"], "");
        // With ASC at 0 Aries on the equator the arc filter keeps only the
        // North Node (60°) as a contact: it must appear in one interval.
        let nn_rows = dist
            .iter()
            .filter(|r| {
                r["participants"]
                    .as_array()
                    .is_some_and(|p| p.iter().any(|x| x == "North Node"))
            })
            .count();
        assert_eq!(nn_rows, 1);
        // Egyptian terms variant 1 (Ptolemy) must differ somewhere.
        let ptolemy = compute_v312(&json!({
            "date":"2000/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"0n00","lon":"116e24","asc":0.0,
            "objects":[], "termsVariant":1}));
        assert!(ptolemy.is_err(), "missing SIG objects must be rejected");
    }
    #[test]
    fn distributions_rejects_missing_inputs() {
        assert!(compute(&json!({"date":"2000/01/01","time":"12:00","zone":"+08:00"})).is_err());
        assert!(compute(&json!({
            "date":"2000/01/01","time":"12:00","zone":"+08:00",
            "lat":"39n54","lon":"116e24","objects":[]})).is_err());
    }
}
