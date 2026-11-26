//! Physical 3.14 mundane cycle tables, sharing the directed-figures frame.
use super::{norm, Frame};
use horosa_ephe::{chart_parameters, civil_calendar as civil, EphemerisSession};
use serde_json::{json, Value};
use std::sync::OnceLock;

#[path = "astro_mundane_events_v314.rs"]
mod events;
#[path = "astro_mundane_weather_v314.rs"]
mod weather;

const CHALDEAN: [&str; 7] = [
    "Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon",
];
const NINE: [&str; 9] = [
    "Saturn",
    "Jupiter",
    "Mars",
    "Sun",
    "Venus",
    "Mercury",
    "Moon",
    "North Node",
    "South Node",
];
const FIRDARIA: [&str; 9] = [
    "Sun",
    "Moon",
    "North Node",
    "Jupiter",
    "Mercury",
    "Saturn",
    "South Node",
    "Mars",
    "Venus",
];
const FIRDARIA_YEARS: [i64; 9] = [10, 9, 3, 12, 13, 11, 2, 7, 8];
const QUARTER: [&str; 4] = ["Mars", "Sun", "Mercury", "Saturn"];
const TABLES: [&str; 14] = [
    "conjunctions",
    "meanConjunctions",
    "turns",
    "firdaria",
    "profections",
    "thousands",
    "worldYears",
    "dawr",
    "era",
    "parts",
    "revolution",
    "directions",
    "lunations",
    "weather",
];
const TROPICAL: f64 = 365.242199;

fn catalog() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        serde_json::from_str(include_str!("mundane-cycles-v314-data.json")).unwrap()
    })
}
fn date(jd: f64, zone: f64) -> Value {
    civil::local_datetime(jd, zone)["datetime"].clone()
}
fn year_of(jd: f64) -> i64 {
    civil::parts_from_jd(jd)["year"].as_i64().unwrap()
}
fn integer(p: &Value, key: &str, fallback: i64) -> i64 {
    chart_parameters::number(p.get(key))
        .map(|n| n.trunc() as i64)
        .unwrap_or(fallback)
}
fn choice<'a>(p: &'a Value, key: &str, allowed: &[&str], fallback: &'a str) -> &'a str {
    p[key]
        .as_str()
        .filter(|s| allowed.contains(s))
        .unwrap_or(fallback)
}
pub(super) fn table(p: &Value) -> &str {
    choice(p, "table", &TABLES, "conjunctions")
}
pub(super) fn validate_request(p: &Value) -> Result<(), String> {
    for key in ["startYear", "endYear"] {
        if chart_parameters::number(p.get(key)).is_some_and(|n| n.abs() > 1_000_000.) {
            return Err("世俗周期年份超出计算范围".into());
        }
    }
    if let Some(value) = p
        .get("targetDate")
        .filter(|v| !v.is_null() && v.as_str() != Some(""))
    {
        let text = value.as_str().ok_or("世俗周期目标日期必须是日期字符串")?;
        let (year, month, day) = civil::parse_date(text, 1)?;
        if year.abs() > 1_000_000 || !civil::ymd_valid(civil::display_year(year), month, day) {
            return Err("世俗周期目标日期无效或超出计算范围".into());
        }
    }
    Ok(())
}
fn direction_key(p: &Value) -> &str {
    choice(
        p,
        "mpdKey",
        &["Ptolemy", "Naibod", "Cardano", "Umar"],
        "Ptolemy",
    )
}
pub(super) fn direction_scale(p: &Value) -> f64 {
    catalog()["directionKeys"][direction_key(p)]
        .as_f64()
        .unwrap()
}
pub(super) fn primary_options(p: &Value) -> Value {
    let mut q = p.clone();
    // PerChart filters these optional additions before PerPredict sees them.
    // Core luminaries/axes are intrinsic and cannot be selected by this list.
    for (key, allowed) in [
        (
            "pdSignificators",
            vec!["Desc", "IC", "Syzygy", "Spirit", "Cusps", "Stars", "Lots"],
        ),
        ("pdPromissorTypes", vec!["cusps", "stars", "lots"]),
    ] {
        let values = if let Some(items) = p[key].as_array() {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(str::trim)
                .map(str::to_string)
                .collect::<Vec<_>>()
        } else if let Some(text) = p[key].as_str() {
            text.split(',')
                .map(str::trim)
                .map(str::to_string)
                .collect::<Vec<_>>()
        } else {
            continue;
        };
        q[key] = json!(values
            .into_iter()
            .filter(|v| allowed.contains(&v.as_str()))
            .collect::<Vec<_>>());
    }
    q
}
fn year_range(p: &Value, target: i64) -> (i64, i64) {
    let (a, b) = (
        integer(p, "startYear", target - 120),
        integer(p, "endYear", target + 120),
    );
    (a.min(b), a.max(b).min(a.min(b).saturating_add(3400)))
}
fn lesser_lord(year: i64, base: i64) -> &'static str {
    let mut index = (year - base).div_euclid(75).rem_euclid(9) as usize;
    let mut left = (year - base).rem_euclid(75);
    loop {
        if left <= FIRDARIA_YEARS[index] {
            return FIRDARIA[index];
        }
        left -= FIRDARIA_YEARS[index];
        index = (index + 1) % 9;
    }
}
fn big_progress(year: i64, base: i64) -> f64 {
    let (mut left, mut length, mut lon) = ((year - base).rem_euclid(78), 12, 0.);
    while left >= length {
        left -= length;
        length -= 1;
        lon += 30.;
    }
    lon + left as f64 * 30. / length as f64
}
fn arithmetic(kind: &str, year: i64) -> Value {
    match kind {
        "thousands" => {
            let y = year + 3392;
            json!({"year":year,"floodYear":y,"thousandLord":CHALDEAN[(3+(y-5101).div_euclid(1000)).rem_euclid(7) as usize],
                "division":norm(30.*(y-10).div_euclid(30) as f64+0.1*(y-10).rem_euclid(30) as f64),
                "turn":norm(90.+30.*y.div_euclid(360) as f64),"turnLord":CHALDEAN[y.div_euclid(360).rem_euclid(7) as usize],
                "quarterYear":y.rem_euclid(90),"quarterLord":QUARTER[(1+(y-5130).div_euclid(90)).rem_euclid(4) as usize]})
        }
        "world" => {
            let w = year + 183101;
            json!({"year":year,"worldYear":w,"dirMillennium":(w as f64/1000.).rem_euclid(360.),
                "dirCentury":(w as f64/100.).rem_euclid(360.),"dirDecade":(w as f64/10.).rem_euclid(360.),"dirYear":w.rem_euclid(360),
                "profMillennium":(w as f64*0.03).rem_euclid(360.),"profCentury":(w as f64*0.3).rem_euclid(360.),
                "profDecade":(w*3).rem_euclid(360),"profYear":(w*30).rem_euclid(360),
                "firdariaLord":CHALDEAN[(3+(year-1939).div_euclid(360)).rem_euclid(7) as usize],
                "firdariaLon":norm(300.+(year-1939) as f64/12.),"firdariaBig":big_progress(year,1759),
                "firdariaMiddle":FIRDARIA[(year-1849).div_euclid(75).rem_euclid(9) as usize],"firdariaLesser":lesser_lord(year,1849),
                "greatYear":(year-1961).rem_euclid(1461)+1,"governor":CHALDEAN[w.div_euclid(1000).rem_euclid(7) as usize],
                "governorNine":NINE[w.div_euclid(1000).rem_euclid(9) as usize],"quarterYear":w.rem_euclid(90),
                "quarterLord":QUARTER[(2+(year-1759).div_euclid(90)).rem_euclid(4) as usize],"trepidation":(year-1745).rem_euclid(640) as f64/80.})
        }
        "dawrA" | "dawrB" => {
            let step = (year - if kind == "dawrA" { 1648 } else { 1660 }).rem_euclid(360);
            json!({"year":year,"sign":(6+step).rem_euclid(12),"lord":CHALDEAN[(5+step).rem_euclid(7) as usize],
                "lon":norm((year+2160) as f64/12.),"quarterLord":QUARTER[(step-1).max(0).div_euclid(90).rem_euclid(4) as usize]})
        }
        _ => {
            let b = if kind == "hijra" {
                [330., 90., 240., 342.]
            } else {
                [0., 30., 60., 342.]
            };
            let step = (year - 2000) as f64;
            json!({"year":year,"asc":norm(b[0]+30.*step),"turn":norm(b[1]+30.*step),"conj":norm(b[2]+30.*step),"flood":norm(b[3]+step)})
        }
    }
}
fn mean_rows(mean: &str, start: i64, end: i64) -> Value {
    let values = &catalog()["MEAN_TABLES"][mean];
    let (first, period, lon, step) = (
        values[0].as_f64().unwrap(),
        values[1].as_f64().unwrap(),
        values[2].as_f64().unwrap(),
        values[3].as_f64().unwrap(),
    );
    let a = civil::julday_display(start as i32, 1, 1, 0.);
    let b = civil::julday_display(end as i32, 12, 31, 0.);
    let mut index = ((a - first) / period).ceil() as i64;
    let mut rows = Vec::new();
    while first + index as f64 * period <= b {
        let lon = norm(lon + index as f64 * step);
        rows.push(json!({"id":163+index,"date":date(first+index as f64*period,0.),"lon":lon,"sign":(lon/30.).floor() as i64}));
        index += 1;
    }
    json!(rows)
}
fn turn_rows(flood: &str, year_days: f64, end: i64) -> Value {
    let first = catalog()["FLOODS"][flood].as_f64().unwrap();
    let length = 360. * year_days;
    let end = civil::julday_display(end as i32, 12, 31, 0.);
    let mut rows = Vec::new();
    let mut index = 0;
    while first + index as f64 * length <= end {
        rows.push(json!({"id":index+1,"date":date(first+index as f64*length,0.),"sign":(3+index)%12,"lord":CHALDEAN[index%7]}));
        index += 1;
    }
    json!(rows)
}
fn firdaria_rows(level: &str, start: f64, year_days: f64, years: i64, classic: bool) -> Value {
    let (mut rows, mut total, mut index, mut at) = (Vec::new(), 0, 0, start);
    while if level == "middle" {
        index <= years as usize / 75
    } else {
        total < years
    } {
        let length = if level == "big" {
            12 - (index + 1) % 12
        } else if level == "middle" {
            75
        } else if classic {
            catalog()["LESSER_CLASSIC"][FIRDARIA[index % 9]]
                .as_u64()
                .unwrap() as usize
        } else {
            FIRDARIA_YEARS[index % 9] as usize
        };
        let mut row = json!({"years":length,"date":date(at,0.)});
        if level == "big" {
            row["sign"] = json!(index % 12);
        } else {
            row["lord"] = json!(FIRDARIA[index % 9]);
        }
        rows.push(row);
        at += length as f64 * year_days;
        total += length as i64;
        index += 1;
    }
    json!(rows)
}
fn parts(frame: &Frame, natal: &Value) -> Result<Value, String> {
    let lon = |name| frame.point(name).lon;
    let (sun, moon, mercury, venus, mars, jupiter, saturn, asc, mc) = (
        lon("Sun"),
        lon("Moon"),
        lon("Mercury"),
        lon("Venus"),
        lon("Mars"),
        lon("Jupiter"),
        lon("Saturn"),
        lon("Asc"),
        lon("MC"),
    );
    let fortune = natal["chart"]["objects"]
        .as_array()
        .and_then(|a| a.iter().find(|r| r["id"] == "Pars Fortuna"))
        .and_then(|r| r["lon"].as_f64())
        .ok_or("世俗希腊点缺少福点")?;
    let spirit = norm(2. * asc - fortune);
    let k = catalog()["MERCURY_TERM"][(norm(mercury) / 30.).floor() as usize]
        .as_f64()
        .unwrap();
    let values = [
        sun + moon - venus,
        mercury + asc - k,
        sun + moon - saturn,
        moon + asc - mars,
        sun + jupiter - mc,
        sun + asc - saturn,
        sun + asc - 135.,
        moon + asc - 105.,
        jupiter + asc - saturn,
        jupiter + asc - mc,
        sun + 180.,
        sun + mars - moon,
        spirit + asc - jupiter,
        saturn + jupiter - sun,
    ];
    Ok(json!(values.iter().enumerate().map(|(i,v)|json!({"id":i+1,"formula":catalog()["MUNDANE_PART_FORMULAS"][(i+1).to_string()],"lon":norm(*v),"sign":(norm(*v)/30.).floor() as i64})).collect::<Vec<_>>()))
}
fn directions(frame: &Frame, primary: &Value, key: &str) -> Result<Value, String> {
    let scale = catalog()["directionKeys"][key].as_f64().unwrap();
    let mut rows = Vec::new();
    for item in primary["pdlist"]
        .as_array()
        .ok_or("世俗主限缺少真实主限弧")?
    {
        let Some(value) = item[0].as_f64() else {
            continue;
        };
        let arc = value.abs();
        let days = arc / scale;
        if days > 365.25 || arc >= 360. {
            continue;
        }
        let prom = item[1]
            .as_str()
            .unwrap_or("")
            .split('_')
            .collect::<Vec<_>>();
        let sig = item[2]
            .as_str()
            .unwrap_or("")
            .split('_')
            .collect::<Vec<_>>();
        let aspect = prom.get(2).and_then(|s| s.parse::<i64>().ok()).unwrap_or(0);
        rows.push(json!({"arc":arc,"days":days,"date":date(frame.jd+days,frame.zone),
            "promissor":prom.get(1).unwrap_or(&prom[0]),"aspect":aspect,"side":if prom.len()>1 {prom[0]} else {""},
            "significator":sig.get(1).unwrap_or(&sig[0]),"converse":value<0.}));
    }
    rows.sort_by(|a, b| {
        a["days"]
            .as_f64()
            .unwrap()
            .total_cmp(&b["days"].as_f64().unwrap())
    });
    Ok(json!(rows))
}

pub(super) fn calculate(
    p: &Value,
    frame: Option<&Frame>,
    natal: Option<&Value>,
    primary: Option<&Value>,
    ep: &EphemerisSession,
) -> Result<Value, String> {
    let table = table(p);
    let classic = p["variant"] == "classic";
    let target = if let Some(f) = frame {
        f.target_jd
    } else if let Some(text) = p["targetDate"].as_str().filter(|s| !s.is_empty()) {
        let (y, m, d) = civil::parse_date(text, 1)?;
        if !civil::ymd_valid(civil::display_year(y), m, d) {
            return Err("世俗周期目标日期无效".into());
        }
        civil::julday(y, m, d, 12.)
    } else {
        civil::julday(2000, 1, 1, 12.)
    };
    let target_year = year_of(target);
    for key in ["startYear", "endYear"] {
        if chart_parameters::number(p.get(key)).is_some_and(|n| n.abs() > 1_000_000.) {
            return Err("世俗周期年份超出计算范围".into());
        }
    }
    let mut out = json!({"table":table,"variant":if classic {"classic"} else {"improved"},"targetYear":target_year});
    let year_days = match choice(p, "cycleYear", &["sidereal", "solar", "world"], "sidereal") {
        "solar" => TROPICAL,
        "world" => 365.25833,
        _ => 365.25636,
    };
    match table {
        "conjunctions" => {
            let (start, end) = year_range(p, target_year);
            let kind = choice(p, "conjKind", &["great", "middle", "lesser"], "great");
            out["kind"] = json!(kind);
            out["rows"] =
                events::conjunction_rows(ep, kind, start, end, classic && kind == "great")?;
        }
        "meanConjunctions" => {
            let (start, end) = year_range(p, target_year);
            let mean = choice(
                p,
                "meanTable",
                &[
                    "table1", "table2", "table3", "table4", "table5", "table6", "table7", "table8",
                ],
                "table1",
            );
            out["meanTable"] = json!(mean);
            out["rows"] = mean_rows(mean, start, end);
        }
        "turns" => {
            let flood = choice(p, "flood", &["a", "b"], "a");
            out["flood"] = json!(flood);
            out["rows"] = turn_rows(flood, year_days, target_year + 360);
        }
        "firdaria" => {
            let years = integer(p, "firdariaYears", 200).clamp(1, 1000);
            let level = choice(p, "firdariaLevel", &["big", "middle", "lesser"], "big");
            out["level"] = json!(level);
            out["rows"] = firdaria_rows(level, target, year_days, years, classic);
        }
        "profections" => {
            let rate = choice(
                p,
                "profRate",
                &[
                    "big", "middle", "lesser", "great", "middle20", "lesser20", "monarchy",
                    "malefic", "qisma", "solar", "annual", "degree",
                ],
                "great",
            );
            let base = choice(
                p,
                "profBase",
                &[
                    "changeAsc",
                    "changeMc",
                    "changeSign",
                    "greatAsc",
                    "greatMc",
                    "greatSign",
                    "ingress",
                ],
                "greatSign",
            );
            let (lat, lon) = if let Some(f) = frame {
                (f.phi, chart_parameters::coordinate(p.get("lon"), 0., 180.)?)
            } else {
                (0., 0.)
            };
            let result = events::profections(ep, rate, base, target, lat, lon, classic)?;
            out["rate"] = json!(rate);
            out["base"] = json!(base);
            out.as_object_mut()
                .unwrap()
                .extend(result.as_object().unwrap().clone());
        }
        "parts" => {
            out["rows"] = if let Some((f, n)) = frame.zip(natal) {
                parts(f, n)?
            } else {
                json!([])
            };
        }
        "weather" => {
            let months = integer(p, "weatherMonths", 3);
            let months = if [3, 6, 12].contains(&months) {
                months
            } else {
                3
            };
            out["weatherMonths"] = json!(months);
            out["rows"] = if let Some(f) = frame {
                weather::rows(
                    ep,
                    target,
                    months,
                    f.phi,
                    chart_parameters::coordinate(p.get("lon"), 0., 180.)?,
                    f.zone,
                    classic,
                )?
            } else {
                json!([])
            };
        }
        "lunations" => {
            out["rows"] = events::lunations(ep, target, frame.map_or(0., |f| f.zone))?;
        }
        "directions" => {
            out["mpdKey"] = json!(direction_key(p));
            out["rows"] = if let Some((f, pd)) = frame.zip(primary) {
                directions(f, pd, direction_key(p))?
            } else {
                json!([])
            };
        }
        "revolution" => {
            let point = integer(p, "ingressPoint", 0);
            let point = if [0, 90, 180, 270].contains(&point) {
                point
            } else {
                0
            };
            out["ingressPoint"] = json!(point);
            let result =
                events::revolution(ep, integer(p, "startYear", target_year), point as f64)?;
            out.as_object_mut()
                .unwrap()
                .extend(result.as_object().unwrap().clone());
        }
        _ => {
            let start = integer(p, "startYear", target_year);
            let kind = match table {
                "thousands" => "thousands",
                "worldYears" => "world",
                "dawr" => {
                    if choice(p, "dawrStart", &["a", "b"], "a") == "a" {
                        "dawrA"
                    } else {
                        "dawrB"
                    }
                }
                _ => choice(p, "eraKind", &["hijra", "change"], "hijra"),
            };
            if table == "era" {
                out["eraKind"] = json!(kind);
            }
            out["rows"] = json!((start..start + 40)
                .map(|y| arithmetic(kind, y))
                .collect::<Vec<_>>());
        }
    }
    Ok(out)
}

#[cfg(test)]
#[path = "astro_mundane_cycles_v314_tests.rs"]
mod tests;
