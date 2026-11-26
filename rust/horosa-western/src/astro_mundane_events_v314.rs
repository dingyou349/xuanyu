//! Event roots and physical angles used by the v3.14 mundane tables.
use super::{catalog, date, norm, year_of, TROPICAL};
use horosa_ephe::{civil_calendar as civil, EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Value};

const PLANETS: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];
pub(super) fn fold(value: f64) -> f64 {
    (value + 180.).rem_euclid(360.) - 180.
}
pub(super) fn calc(
    ep: &EphemerisSession,
    jd: f64,
    planet: &str,
    extra: i32,
) -> Result<[f64; 6], String> {
    let body = PLANETS
        .iter()
        .position(|name| *name == planet)
        .ok_or_else(|| format!("未知世俗行星: {planet}"))? as i32;
    ep.planet(jd, body, SWIEPH | SPEED | extra)
}
pub(super) fn lon(ep: &EphemerisSession, jd: f64, planet: &str) -> Result<f64, String> {
    let body = PLANETS
        .iter()
        .position(|name| *name == planet)
        .ok_or_else(|| format!("未知世俗行星: {planet}"))? as i32;
    Ok(ep.planet(jd, body, SWIEPH)?[0])
}
fn conjunction_events(
    ep: &EphemerisSession,
    first: &str,
    second: &str,
    start: f64,
    end: f64,
) -> Result<Vec<f64>, String> {
    let gap = |t| -> Result<f64, String> { Ok(fold(lon(ep, t, first)? - lon(ep, t, second)?)) };
    let mut low = start;
    let mut low_gap = gap(low)?;
    let mut events = Vec::new();
    while low < end {
        let high = (low + 4.).min(end);
        let high_gap = gap(high)?;
        if (low_gap < 0.) != (high_gap < 0.) && (low_gap - high_gap).abs() < 180. {
            let (mut a, mut b) = (low, high);
            for _ in 0..50 {
                let mid = (a + b) / 2.;
                if (gap(mid)? < 0.) == (low_gap < 0.) {
                    a = mid;
                } else {
                    b = mid;
                }
            }
            events.push((a + b) / 2.);
        }
        low = high;
        low_gap = high_gap;
    }
    Ok(events)
}
pub(super) fn conjunction_rows(
    ep: &EphemerisSession,
    kind: &str,
    start: i64,
    end: i64,
    classic: bool,
) -> Result<Value, String> {
    let pair = &catalog()["CONJUNCTION_PAIRS"][kind];
    let (first, second) = (pair[0].as_str().unwrap(), pair[1].as_str().unwrap());
    let start = civil::julday_display(start as i32, 1, 1, 0.);
    let end = civil::julday_display(end as i32, 12, 31, 0.);
    let triple_gap = catalog()["TRIPLE_GAP"][kind].as_f64().unwrap();
    let mut previous = None;
    let mut last_jd: Option<f64> = None;
    let mut last_element = None;
    let mut rows = Vec::new();
    for jd in conjunction_events(ep, first, second, start - 8000., end)? {
        let repeat = last_jd.is_some_and(|last| jd - last < triple_gap);
        last_jd = Some(jd);
        let lon = norm(lon(ep, jd, first)?);
        let sign = (lon / 30.).floor() as i64;
        let shift = !repeat && last_element.is_some_and(|last| last != sign % 4);
        if !repeat {
            last_element = Some(sign % 4);
        }
        if jd >= start && !(repeat && classic) {
            rows.push(json!({"id":rows.len()+1,"date":date(jd,0.),"lon":lon,"sign":sign,"previous":previous,"repeat":repeat,"shift":shift}));
        }
        previous = Some(sign);
    }
    Ok(json!(rows))
}
fn aries_ingress(ep: &EphemerisSession, year: i64) -> Result<f64, String> {
    ep.solar_crossing(0., civil::julday_display(year as i32, 1, 1, 0.), SWIEPH)
}
fn first_conjunctions(ep: &EphemerisSession, start: f64, end: f64) -> Result<Vec<f64>, String> {
    let mut out: Vec<f64> = Vec::new();
    for jd in conjunction_events(ep, "Jupiter", "Saturn", start, end)? {
        if out.last().is_none_or(|last| jd - *last >= 400.) {
            out.push(jd);
        }
    }
    Ok(out)
}
fn element(ep: &EphemerisSession, jd: f64) -> Result<i64, String> {
    Ok((norm(lon(ep, jd, "Jupiter")?) / 30.).floor() as i64 % 4)
}
fn anchor_event(
    ep: &EphemerisSession,
    kind: &str,
    target: f64,
    classic: bool,
) -> Result<f64, String> {
    if kind == "change" {
        if classic {
            let events = first_conjunctions(ep, target + TROPICAL, target + 150000.)?;
            let first = *events.first().ok_or("没有找到基准大合")?;
            for jd in events.iter().skip(1) {
                if element(ep, *jd)? != element(ep, first)? {
                    return Ok(*jd);
                }
            }
        } else {
            let events = first_conjunctions(ep, target - 150000., target)?;
            for pair in events.windows(2).rev() {
                if element(ep, pair[0])? != element(ep, pair[1])? {
                    return Ok(pair[1]);
                }
            }
        }
        return Err("没有找到小限元素换组锚点".into());
    }
    let events = if kind == "great" {
        first_conjunctions(ep, target - 30000., target + 30000.)?
    } else {
        let y = year_of(target);
        [y - 1, y, y + 1, y + 2]
            .iter()
            .map(|y| aries_ingress(ep, *y))
            .collect::<Result<Vec<_>, String>>()?
    };
    if classic {
        events.into_iter().find(|jd| *jd >= target + TROPICAL)
    } else {
        events.into_iter().rev().find(|jd| *jd <= target)
    }
    .ok_or_else(|| "没有找到世俗小限锚点".into())
}
fn ingress_angles(
    ep: &EphemerisSession,
    jd: f64,
    lat: f64,
    lon: f64,
) -> Result<(f64, f64), String> {
    let armc = norm(ep.sidereal_time(jd) + lon);
    let eps = ep.planet(jd, -1, SWIEPH)?[0];
    let houses = ep
        .houses_armc(armc, lat, eps, b'P')
        .or_else(|_| ep.houses_armc(armc, lat, eps, b'O'))?;
    Ok((norm(houses.angles[0]), norm(houses.angles[1])))
}
pub(super) fn profections(
    ep: &EphemerisSession,
    rate: &str,
    base: &str,
    target: f64,
    lat: f64,
    geolon: f64,
    classic: bool,
) -> Result<Value, String> {
    let years = catalog()["PROFECTION_YEARS"][rate].as_f64().unwrap();
    let kind = if base.starts_with("change") {
        "change"
    } else if base.starts_with("great") {
        "great"
    } else {
        "ingress"
    };
    let classic = classic && !base.ends_with("Mc");
    let anchor = anchor_event(ep, kind, target, classic)?;
    let lon = norm(if base == "ingress" {
        0.
    } else if base.ends_with("Sign") || classic {
        lon(ep, anchor, "Jupiter")?
    } else {
        let (asc, mc) = ingress_angles(ep, aries_ingress(ep, year_of(anchor))?, lat, geolon)?;
        if base.ends_with("Asc") {
            asc
        } else {
            mc
        }
    });
    let fraction = if base != "ingress" && !base.ends_with("Asc") && !base.ends_with("Mc") {
        (30. - lon % 30.) / 30.
    } else {
        1.
    };
    let sign = (lon / 30.).floor() as i64;
    let rows = (0..29)
        .map(|index| {
            let at = anchor + (index as f64 + fraction) * years * TROPICAL;
            json!({"id":index+1,"date":date(at,0.),"sign":(sign+index+if classic {0} else {1})%12})
        })
        .collect::<Vec<_>>();
    Ok(json!({"anchor":date(anchor,0.),"anchorLon":lon,"rows":rows}))
}
pub(super) fn revolution(ep: &EphemerisSession, year: i64, point: f64) -> Result<Value, String> {
    let jd = ep.solar_crossing(point, civil::julday_display(year as i32, 1, 1, 0.), SWIEPH)?;
    let sun = lon(ep, jd, "Sun")?;
    let mut rows = Vec::new();
    for (name, mean) in [
        ("Mercury", 0.9856),
        ("Venus", 0.9856),
        ("Mars", 0.5240),
        ("Jupiter", 0.0831),
        ("Saturn", 0.0335),
    ] {
        let pos = calc(ep, jd, name, 0)?;
        let elong = fold(pos[0] - sun);
        let ratio = pos[3] / mean;
        let grade = super::super::chart_details::solar_grade(elong.abs());
        let relation = if ratio.abs() <= 0.05 && ["free", "beams"].contains(&grade) {
            "station"
        } else if grade != "free" {
            "beams"
        } else if elong < 0. {
            "morning"
        } else {
            "evening"
        };
        rows.push(
            json!({"planet":name,"lon":norm(pos[0]),"sign":(norm(pos[0])/30.).floor() as i64,
            "north":pos[1]>=0.,"retrograde":ratio<0.,"relation":relation}),
        );
    }
    Ok(json!({"date":date(jd,0.),"rows":rows}))
}
pub(super) fn phase_time(ep: &EphemerisSession, phase: f64, guess: f64) -> Result<f64, String> {
    let mut t = guess;
    for _ in 0..30 {
        let (moon, sun) = (calc(ep, t, "Moon", 0)?, calc(ep, t, "Sun", 0)?);
        let step = fold(moon[0] - sun[0] - phase) / (moon[3] - sun[3]);
        t -= step;
        if step.abs() < 1e-8 {
            break;
        }
    }
    Ok(t)
}
pub(super) fn lunations(ep: &EphemerisSession, target: f64, zone: f64) -> Result<Value, String> {
    const SYNODIC: f64 = 29.530588853;
    let mut center = phase_time(ep, 0., target)?;
    if (center - target).abs() > SYNODIC / 2. {
        center = phase_time(
            ep,
            0.,
            center + if center < target { SYNODIC } else { -SYNODIC },
        )?;
    }
    let mut rows = Vec::new();
    for relative in -2..=2 {
        let new = phase_time(ep, 0., center + relative as f64 * 235. * SYNODIC)?;
        let first = phase_time(ep, 90., new + 90. / 360. * SYNODIC)?;
        let full = phase_time(ep, 180., new + 180. / 360. * SYNODIC)?;
        let last = phase_time(ep, 270., new + 270. / 360. * SYNODIC)?;
        let mut row = json!({"relative":relative,"new":date(new,zone),"firstQuarter":date(first,zone),"full":date(full,zone),
            "lastQuarter":date(last,zone),"jd":new,"sunLon":lon(ep,new,"Sun")?});
        if let Some(previous) = rows.last() {
            let previous: &Value = previous;
            row["gap"] = json!(new - previous["jd"].as_f64().unwrap());
        }
        rows.push(row);
    }
    Ok(json!(rows))
}
