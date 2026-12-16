//! Lunation weather conditions from actual sky positions and Egyptian terms.
use super::{
    catalog, date,
    events::{calc, fold, phase_time},
    norm,
};
use xuanyu_ephe::{EphemerisSession, EQUATORIAL, SWIEPH};
use serde_json::{json, Value};

const SYNODIC: f64 = 29.530588853;
const RULERS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
pub(super) fn term(lon: f64) -> &'static str {
    let normalized = norm(lon);
    let sign = (normalized / 30.).floor() as usize;
    for row in catalog()["weatherTerms"][sign].as_array().unwrap() {
        if normalized % 30. < row[0].as_f64().unwrap() {
            return row[1].as_str().unwrap();
        }
    }
    unreachable!("normalized Egyptian term longitude")
}
fn apparition_max(ep: &EphemerisSession, name: &str, jd: f64) -> Result<f64, String> {
    let elong = |t| -> Result<f64, String> {
        Ok(fold(calc(ep, t, name, 0)?[0] - calc(ep, t, "Sun", 0)?[0]))
    };
    let here = elong(jd)?;
    let side = if here >= 0. { 1. } else { -1. };
    let mut best = here.abs();
    let half = if name == "Mercury" { 58. } else { 292. };
    for direction in [1., -1.] {
        let mut t = jd;
        while (t - jd).abs() < half {
            t += direction;
            let e = elong(t)?;
            if e * side < 0. {
                break;
            }
            best = best.max(e.abs());
        }
    }
    Ok(best)
}
pub(super) fn conditions(
    ep: &EphemerisSession,
    planet: &str,
    jd: f64,
    lat: f64,
    _lon: f64,
    armc: f64,
    classic: bool,
) -> Result<Value, String> {
    let pos = calc(ep, jd, planet, 0)?;
    let sun = calc(ep, jd, "Sun", 0)?;
    let elong = fold(pos[0] - sun[0]);
    let mean = match planet {
        "Mercury" | "Venus" => 0.9856,
        "Mars" => 0.5240,
        "Jupiter" => 0.0831,
        "Saturn" => 0.0335,
        _ => return Err("气象主星必须为五星".into()),
    };
    let ratio = pos[3] / mean;
    let station = ratio.abs() <= 0.05;
    let mut conds = vec!["SIGN", if pos[1] >= 0. { "LAT_N" } else { "LAT_S" }];
    if pos[3] < 0. && !station {
        conds.push("RETRO");
    }
    if station {
        conds.push("STATION");
    }
    if elong.abs() <= 15. {
        conds.push("SUB_RADIIS");
    } else if !station {
        conds.push(if elong < 0. { "MORNING" } else { "EVENING" });
    }
    let inner = planet == "Mercury" || planet == "Venus";
    if inner && elong.abs() > 15. {
        let limit = if classic {
            if planet == "Mercury" {
                27.8
            } else {
                47.8
            }
        } else {
            apparition_max(ep, planet, jd)?
        };
        if elong.abs() >= 0.97 * limit {
            conds.push("ELONG");
        }
    }
    let eq = calc(ep, jd, planet, EQUATORIAL)?;
    let sun_eq = calc(ep, jd, "Sun", EQUATORIAL)?;
    let time = super::super::chart_details::solar_time_position;
    let gap = (time(eq[0], eq[1], armc, lat) - time(sun_eq[0], sun_eq[1], armc, lat)).abs() % 24.;
    let hours = if gap > 12. { 24. - gap } else { gap };
    let (phase, phase_name) = super::super::chart_details::solar_phase(inner, elong, ratio, hours);
    Ok(
        json!({"planet":planet,"lon":norm(pos[0]),"lat":pos[1],"sign":(norm(pos[0])/30.).floor() as i64,
        "phase":phase,"phaseName":phase_name,"elongation":elong,"conditions":conds}),
    )
}
fn syzygies(
    ep: &EphemerisSession,
    start: f64,
    months: i64,
) -> Result<Vec<(f64, &'static str)>, String> {
    let end = start + months as f64 * SYNODIC;
    let mut out = Vec::new();
    for (target, kind) in [(0., "new"), (180., "full")] {
        let (moon, sun) = (calc(ep, start, "Moon", 0)?, calc(ep, start, "Sun", 0)?);
        let mut t = phase_time(
            ep,
            target,
            start + norm(target - (moon[0] - sun[0])) / 12.19,
        )?;
        while t < end {
            if t >= start {
                out.push((t, kind));
            }
            t = phase_time(ep, target, t + SYNODIC)?;
        }
    }
    out.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(b.1)));
    Ok(out)
}
fn altitude(ep: &EphemerisSession, jd: f64, name: &str, lat: f64, lon: f64) -> Result<f64, String> {
    let pos = calc(ep, jd, name, 0)?;
    // Index 1 is geometric altitude; the atmosphere affects only index 2.
    Ok(ep.horizontal(jd, lon, lat, 0., pos[0], pos[1])[1])
}
fn star_positions(ep: &EphemerisSession, jd: f64, classic: bool) -> Vec<(String, f64, Value)> {
    let table = &catalog()[if classic {
        "weatherStarsClassic"
    } else {
        "weatherStarsImproved"
    }];
    let mut out = Vec::new();
    for row in table.as_array().unwrap() {
        let star = row[0].as_str().unwrap();
        let lookup = catalog()["weatherStarLookup"][star]
            .as_str()
            .unwrap_or(star);
        if let Ok(position) = ep.fixed_star2(jd, lookup, SWIEPH) {
            out.push((star.to_string(), position[0], row[1].clone()));
        }
    }
    out
}
fn ingress_after(ep: &EphemerisSession, jd: f64) -> Result<(f64, f64), String> {
    let sun = norm(calc(ep, jd, "Sun", 0)?[0]);
    let point = ((sun / 90.).floor() as i64 + 1) * 90 % 360;
    let point = point as f64;
    let mut t = jd + norm(point - sun) / 0.9856;
    for _ in 0..20 {
        let s = calc(ep, t, "Sun", 0)?;
        let step = fold(s[0] - point) / s[3];
        t -= step;
        if step.abs() < 1e-8 {
            break;
        }
    }
    Ok((point, t))
}
pub(super) fn rows(
    ep: &EphemerisSession,
    start: f64,
    months: i64,
    lat: f64,
    lon: f64,
    zone: f64,
    classic: bool,
) -> Result<Value, String> {
    let events = syzygies(ep, start, months)?;
    let mut cache: Option<(f64, Vec<(String, f64, Value)>)> = None;
    let mut rows = Vec::new();
    for (i, (jd, kind)) in events.iter().enumerate() {
        let jd = *jd;
        let (moon, sun) = (calc(ep, jd, "Moon", 0)?, calc(ep, jd, "Sun", 0)?);
        let luminary = if *kind == "new" {
            None
        } else {
            Some(
                if altitude(ep, jd, "Sun", lat, lon)? > altitude(ep, jd, "Moon", lat, lon)? {
                    "Sun"
                } else {
                    "Moon"
                },
            )
        };
        let key = norm(if luminary == Some("Moon") {
            moon[0]
        } else {
            sun[0]
        });
        let houses = ep.houses(jd, lat, lon, b'P', 0)?;
        let (asc, mc) = (norm(houses.angles[0]), norm(houses.angles[1]));
        let angles = [
            ("Asc", asc),
            ("MC", mc),
            ("IC", norm(mc + 180.)),
            ("Desc", norm(asc + 180.)),
        ];
        let angle = angles
            .iter()
            .min_by(|a, b| norm(a.1 - key).total_cmp(&norm(b.1 - key)))
            .unwrap();
        if cache
            .as_ref()
            .is_none_or(|(at, _)| (*at - jd).abs() > 3650.)
        {
            cache = Some((jd, star_positions(ep, jd, classic)));
        }
        let stars = cache
            .as_ref()
            .unwrap()
            .1
            .iter()
            .filter(|(_, lon, _)| {
                fold(*lon - key).abs() <= 1.6 || fold(*lon - angle.1).abs() <= 1.6
            })
            .map(|(star, _, natures)| json!({"star":star,"natures":natures}))
            .collect::<Vec<_>>();
        let mut row = json!({"jd":jd,"date":date(jd,zone),"kind":kind,"lon":key,"luminary":luminary,
            "angle":angle.0,"angleLon":angle.1,"angleRuler":RULERS[(angle.1/30.).floor() as usize],"stars":stars});
        let (point, ingress) = ingress_after(ep, jd)?;
        let next = if let Some((jd, _)) = events.get(i + 1) {
            *jd
        } else {
            phase_time(
                ep,
                if *kind == "full" { 0. } else { 180. },
                jd + SYNODIC / 2.,
            )?
        };
        if ingress < next {
            row["season"] = json!({"point":point,"date":date(ingress,zone)});
        }
        row["lord"] = conditions(ep, term(key), jd, lat, lon, houses.angles[2], classic)?;
        rows.push(row);
    }
    Ok(json!(rows))
}
