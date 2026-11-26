//! Original v3.14 Babylon sky tables, calculated from physical tropical positions.
use horosa_ephe::{
    self as ephe, chart_parameters as params, civil_calendar as civil, EphemerisSession,
};
use serde_json::{json, Value};
use std::sync::OnceLock;

const SEVEN: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];
const ATMO: [f64; 4] = [1013.25, 15., 40., 0.];
const OBSERVER: [f64; 6] = [26., 1., 0., 0., 0., 0.];
const FLAGS: i32 = ephe::SWIEPH;

fn catalog() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        serde_json::from_str(include_str!("babylon-tables-v314-data.json")).unwrap()
    })
}
fn norm(degree: f64) -> f64 {
    degree.rem_euclid(360.)
}
fn signed(degree: f64) -> f64 {
    norm(degree + 540.) - 180.
}
fn date(jd: f64, zone: f64) -> Value {
    civil::local_datetime(jd, zone)["datetime"].clone()
}

pub(crate) fn path_of(decl: f64) -> (&'static str, f64) {
    if decl.abs() <= 17. {
        ("Anu", 17. - decl.abs())
    } else if decl > 0. {
        ("Enlil", decl - 17.)
    } else {
        ("Ea", -17. - decl)
    }
}
pub(crate) fn beru(degrees: f64) -> Value {
    // Python round is ties-to-even, including the 0.5 and 2.5 UŠ boundaries.
    let us = (degrees.round_ties_even() as i64).rem_euclid(360);
    let minutes = if norm(degrees) >= 359.5 {
        0.
    } else {
        norm(degrees) * 4.
    };
    json!({"beru":us/30,"us":us%30,"minutes":minutes})
}
pub(crate) fn precess(ra: f64, decl: f64, jd: f64) -> (f64, f64) {
    let t = (jd - 2451545.) / 36525.;
    let zeta = ((2306.2181 * t + 0.30188 * t * t + 0.017998 * t.powi(3)) / 3600.).to_radians();
    let z = ((2306.2181 * t + 1.09468 * t * t + 0.018203 * t.powi(3)) / 3600.).to_radians();
    let theta = ((2004.3109 * t - 0.42665 * t * t - 0.041833 * t.powi(3)) / 3600.).to_radians();
    let (a, d) = (ra.to_radians(), decl.to_radians());
    let aa = d.cos() * (a + zeta).sin();
    let b = theta.cos() * d.cos() * (a + zeta).cos() - theta.sin() * d.sin();
    let c = theta.sin() * d.cos() * (a + zeta).cos() + theta.cos() * d.sin();
    (
        norm((aa.atan2(b) + z).to_degrees()),
        c.clamp(-1., 1.).asin().to_degrees(),
    )
}
fn paths(ep: &EphemerisSession, jd: f64) -> Result<Value, String> {
    let rows = SEVEN
        .iter()
        .enumerate()
        .map(|(body, name)| {
            let decl = ep.planet(jd, body as i32, FLAGS | ephe::EQUATORIAL)?[1];
            let (path, margin) = path_of(decl);
            Ok(json!({"id":name,"decl":decl,"path":path,"margin":margin}))
        })
        .collect::<Result<Vec<_>, String>>()?;
    Ok(json!(rows))
}
fn ziqpu(ep: &EphemerisSession, jd: f64, lat: f64, lon: f64, zone: f64) -> Result<Value, String> {
    let ramc = ep.houses(jd, lat, lon, b'W', 0)?.angles[2];
    let mut rows = Vec::new();
    for (index, entry) in catalog()["ziqpuStars"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
    {
        let (ra, decl) = if let Some(star) = entry[2].as_str() {
            let position = ep.fixed_star2(jd, star, FLAGS | ephe::EQUATORIAL)?;
            (position[0], position[1])
        } else {
            precess(
                entry[3][0].as_f64().unwrap(),
                entry[3][1].as_f64().unwrap(),
                jd,
            )
        };
        let ha = norm(ramc - ra);
        rows.push(
            json!({"no":index+1,"cun":entry[0],"name":entry[1],"star":catalog()["ziqpuIds"][index],
            "ra":ra,"decl":decl,"path":path_of(decl).0,"iv":entry[4],"ha":ha,"ago":beru(ha),
            "in":beru(360.-ha),"next":date(jd+(360.-ha)/360.98564736629,zone)}),
        );
    }
    for i in 0..rows.len() {
        rows[i]["civ"] = json!(norm(
            rows[i]["ra"].as_f64().unwrap()
                - rows[(i + rows.len() - 1) % rows.len()]["ra"]
                    .as_f64()
                    .unwrap()
        ));
    }
    let current = rows
        .iter()
        .enumerate()
        .min_by(|(_, a), (_, b)| {
            a["ha"]
                .as_f64()
                .unwrap()
                .total_cmp(&b["ha"].as_f64().unwrap())
        })
        .unwrap()
        .0;
    let next = rows
        .iter()
        .enumerate()
        .max_by(|(_, a), (_, b)| {
            a["ha"]
                .as_f64()
                .unwrap()
                .total_cmp(&b["ha"].as_f64().unwrap())
        })
        .unwrap()
        .0;
    rows[current]["state"] = json!("now");
    rows[next]["state"] = json!("next");
    Ok(json!({"ramc":ramc,"rows":rows}))
}
fn elong(ep: &EphemerisSession, jd: f64, body: i32) -> Result<(f64, f64), String> {
    let lon = ep.planet(jd, body, FLAGS)?[0];
    let sun = ep.planet(jd, 0, FLAGS)?[0];
    Ok((lon, signed(lon - sun)))
}
fn speed(ep: &EphemerisSession, jd: f64, body: i32) -> Result<f64, String> {
    Ok(ep.planet(jd, body, FLAGS | ephe::SPEED)?[3])
}
fn goal_year(ep: &EphemerisSession, jd: f64, q: &Value, zone: f64) -> Result<Value, String> {
    let ad = q["ad"]
        .as_i64()
        .or_else(|| q["ad"].as_str().and_then(|s| s.parse().ok()))
        .unwrap_or(1);
    let (year, month, day) =
        civil::parse_date(q["date"].as_str().ok_or("Missing Babylon date")?, ad)?;
    let time = params::chart_time(q)?.hour_value;
    let mut targets = vec![("Moon", 1, None, jd - 223. * 29.530594)];
    for entry in catalog()["goalPeriods"].as_array().unwrap() {
        let name = entry[0].as_str().unwrap();
        let body = entry[1].as_i64().unwrap() as i32;
        let years = entry[2].as_i64().unwrap();
        let target = year - years as i32;
        let day =
            if month == 2 && day == 29 && !civil::ymd_valid(civil::display_year(target), 2, 29) {
                28
            } else {
                day
            };
        targets.push((
            name,
            body,
            Some(years),
            civil::julday(target, month, day, time) - zone / 24.,
        ));
    }
    targets.iter().map(|(name,body,years,past)| {
        let (lng0,el0) = elong(ep,*past,*body)?;
        let (lng,el) = elong(ep,jd,*body)?;
        let span = jd-past;
        Ok(json!({"id":name,"years":years,"date":date(*past,zone),"lng0":lng0,"lng":lng,"dl":signed(lng-lng0),
            "el0":el0,"el":el,"de":el-el0,"syn":span/catalog()["synodic"][*name].as_f64().unwrap(),
            "sid":span/catalog()["sidereal"][*name].as_f64().unwrap()}))
    }).collect::<Result<Vec<_>,String>>().map(|rows|json!(rows))
}
fn roots<F: Fn(f64) -> Result<f64, String>>(
    func: F,
    start: f64,
    end: f64,
    step: f64,
) -> Result<Vec<f64>, String> {
    let mut out = Vec::new();
    let (mut t, mut value) = (start, func(start)?);
    while t < end {
        let t2 = (t + step).min(end);
        let v2 = func(t2)?;
        if value * v2 < 0. && value.abs() < 90. && v2.abs() < 90. {
            let (mut lo, mut hi, mut vl) = (t, t2, value);
            for _ in 0..40 {
                let mid = (lo + hi) / 2.;
                let vm = func(mid)?;
                if vm * vl > 0. {
                    lo = mid;
                    vl = vm;
                } else {
                    hi = mid;
                }
            }
            out.push((lo + hi) / 2.);
        }
        t = t2;
        value = v2;
    }
    Ok(out)
}
fn helio_events(
    ep: &EphemerisSession,
    start: f64,
    end: f64,
    geo: [f64; 3],
    name: &str,
) -> Vec<(f64, i32)> {
    let mut out = Vec::new();
    for event in 1..=if name == "Mercury" || name == "Venus" {
        4
    } else {
        2
    } {
        let mut t = start;
        while t < end {
            let Ok(value) = ep.heliacal_event(t, geo, ATMO, OBSERVER, name, event, FLAGS) else {
                break;
            };
            let jd = value[0];
            if jd <= t || jd > end {
                break;
            }
            out.push((jd, event));
            t = jd + 1.;
        }
    }
    out.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
    out
}
fn phenomena(
    ep: &EphemerisSession,
    jd: f64,
    lat: f64,
    lon: f64,
    zone: f64,
) -> Result<Value, String> {
    let polar = lat.abs() > 65.;
    let mut out = Vec::new();
    for (body, name) in SEVEN.iter().enumerate().skip(2) {
        let body = body as i32;
        let inner = *name == "Mercury" || *name == "Venus";
        let period = catalog()["synodic"][*name].as_f64().unwrap();
        let (start, end) = (jd - period, jd + period);
        let step = if inner { 2. } else { 5. };
        let mut rows = Vec::new();
        for t in roots(|t| Ok(elong(ep, t, body)?.1), start, end, step)? {
            let kind = if inner {
                if speed(ep, t, body)? < 0. {
                    "inferiorConjunction"
                } else {
                    "superiorConjunction"
                }
            } else {
                "conjunction"
            };
            rows.push(json!({"jd":t,"kind":kind,"sym":""}));
        }
        if !inner {
            for t in roots(
                |t| Ok(norm(elong(ep, t, body)?.1 + 360.) - 180.),
                start,
                end,
                step,
            )? {
                rows.push(json!({"jd":t,"kind":"opposition","sym":""}));
            }
        }
        for t in roots(|t| speed(ep, t, body), start, end, step)? {
            let retro = speed(ep, t + 0.5, body)? < 0.;
            let (kind, sym) = if inner {
                if retro {
                    ("eveningStation", "Ψ")
                } else {
                    ("morningStation", "Φ")
                }
            } else if retro {
                ("firstStation", "Φ")
            } else {
                ("secondStation", "Ψ")
            };
            rows.push(json!({"jd":t,"kind":kind,"sym":sym,"akk":"UŠ"}));
        }
        let found = if polar {
            vec![]
        } else {
            helio_events(ep, jd - 2. * period, end, [lon, lat, 0.], name)
        };
        let mut twilight = Vec::new();
        for (t, event) in &found {
            let delayed = elong(ep, *t, body)?.1.abs() > 40.;
            if delayed {
                twilight.push((*t, *event));
            }
            if *t < start {
                continue;
            }
            let (sym, akk, kind) = match event {
                1 => ("Γ", "IGI", "morningFirst"),
                2 => ("Ω", "ŠÚ", "eveningLast"),
                3 => ("Ξ", "IGI", "eveningFirst"),
                _ => ("Σ", "ŠÚ", "morningLast"),
            };
            let mut row = json!({"jd":t,"kind":kind,"sym":sym,"akk":akk});
            if delayed {
                row["delayed"] = json!(true);
            }
            rows.push(row);
        }
        rows.sort_by(|a, b| {
            a["jd"]
                .as_f64()
                .unwrap()
                .total_cmp(&b["jd"].as_f64().unwrap())
        });
        let last = rows.iter().rposition(|r| r["jd"].as_f64().unwrap() <= jd);
        let next = rows.iter().position(|r| r["jd"].as_f64().unwrap() > jd);
        if let Some(i) = last {
            rows[i]["state"] = json!("last");
        }
        if let Some(i) = next {
            rows[i]["state"] = json!("next");
        }
        let before_birth = found.iter().rfind(|(t, _)| *t <= jd);
        let visible = before_birth.map(|(_, event)| *event == 1 || *event == 3);
        let since = before_birth.map(|(t, _)| date(*t, zone));
        let by_twilight = before_birth.is_some_and(|pair| twilight.contains(pair));
        for row in &mut rows {
            let t = row["jd"].as_f64().unwrap();
            row["date"] = date(t, zone);
            row["days"] = json!(t - jd);
        }
        out.push(json!({"id":name,"visible":visible,"since":since,"events":rows,"polar":polar,
            "twilight":twilight.iter().filter(|(t,_)|*t>=start && *t<=end).count(),"visibleByTwilight":by_twilight}));
    }
    Ok(json!(out))
}

pub fn calculate(raw: &Value) -> Result<Value, String> {
    let mut q = params::flatten_options(raw)?;
    if q["date"].as_str().unwrap_or("").trim().is_empty() {
        return Err("巴比伦天象表需要真实日期".into());
    }
    let fields = q.as_object_mut().ok_or("巴比伦天象参数必须为对象")?;
    for (key, alias) in [("lat", "latitude"), ("lon", "longitude")] {
        if !fields.contains_key(key) {
            if let Some(v) = fields.get(alias).cloned() {
                fields.insert(key.into(), v);
            }
        }
    }
    for (key, value) in [
        ("time", json!("12:00:00")),
        ("zone", json!("+00:00")),
        ("lat", json!("0n00")),
        ("lon", json!("0e00")),
    ] {
        fields.entry(key).or_insert(value);
    }
    let clock = params::chart_time(&q)?;
    let lat = params::coordinate(q.get("lat"), 0., 90.)?;
    let lon = params::coordinate(q.get("lon"), 0., 180.)?;
    let ep = EphemerisSession::new(None)?;
    // A failed optional sky block stays null, just as in the independent
    // reference. Seven-body declinations are the required foundation.
    Ok(json!({"paths":paths(&ep,clock.jd)?,
        "ziqpu":ziqpu(&ep,clock.jd,lat,lon,clock.zone_offset).ok(),
        "goalYear":goal_year(&ep,clock.jd,&q,clock.zone_offset).ok(),
        "phenomena":phenomena(&ep,clock.jd,lat,lon,clock.zone_offset).ok()}))
}
