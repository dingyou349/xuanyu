//! Period tables introduced by StarQue 3.14.0.  All longitude-based
//! calculations use the tropical physical positions in the natal frame.
use super::{ecl_to_eq, flag, number, norm, Frame};
use horosa_ephe as ephemeris;
use serde_json::{json, Value};

const SIGN_RULERS: [&str; 12] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
    "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const SEVEN: [&str; 7] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
const CHALDEAN: [&str; 7] = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];

fn zodiac_ring(frame: &Frame, start: &str) -> Vec<&'static str> {
    let mut ring = SEVEN.to_vec();
    ring.sort_by(|a, b| frame.point(a).lon.total_cmp(&frame.point(b).lon));
    let index = ring.iter().position(|name| *name == start).unwrap();
    ring.rotate_left(index);
    ring
}
fn lesser_years(name: &str) -> f64 {
    match name {"Sun"=>19.0,"Moon"=>25.0,"Mercury"=>20.0,"Venus"=>8.0,
        "Mars"=>15.0,"Jupiter"=>12.0,"Saturn"=>30.0,_=>unreachable!()}
}
fn chaldean_rank(name: &str) -> f64 {
    (7 - CHALDEAN.iter().position(|v| *v == name).unwrap()) as f64
}
fn fortune(natal: &Value) -> Option<f64> {
    natal["chart"]["objects"].as_array()?.iter().find(|v| v["id"] == "Pars Fortuna")?["lon"].as_f64()
}

fn house_ring(asc_sign: usize, start: &str) -> Vec<&'static str> {
    let mut ring: Vec<_> = (0..12).map(|i| SIGN_RULERS[(asc_sign + i) % 12]).collect();
    let first = ring.iter().position(|name| *name == start).unwrap();
    ring.rotate_left(first); ring
}

fn rotate_ring(mut ring: Vec<&'static str>, start: &str) -> Vec<&'static str> {
    let first = ring.iter().position(|name| *name == start).unwrap();
    ring.rotate_left(first); ring
}

fn turn_or_orb(frame: &Frame, p: &Value, year: f64, method: &str, hour: &str) -> Value {
    let sign = (norm(frame.point("Asc").lon) / 30.0).floor() as usize;
    let start = if method == "orb" || p["turnStart"] == "hour" { hour } else { SIGN_RULERS[sign] };
    let order = p["turnOrder"].as_str().filter(|v| !v.is_empty()).unwrap_or("zodiac");
    let mode = if p["orbMode"] == "cycle" { "cycle" } else { "single" };
    let ring = if method == "orb" {
        if mode == "cycle" { rotate_ring(CHALDEAN.to_vec(), start) } else { house_ring(sign, start) }
    } else { match order {
        "chaldean" => rotate_ring(CHALDEAN.to_vec(), start),
        "astronomical" => rotate_ring(SEVEN.to_vec(), start),
        "house" => house_ring(sign, start),
        _ => zodiac_ring(frame, start),
    }};
    let count = number(p, "maxAge", 100.0).clamp(1.0, 120.0) as usize;
    let rows: Vec<_> = (0..count).map(|i| {
        let idx = if method == "orb" && mode == "cycle" { (i % 24) % 7 } else { i % ring.len() };
        json!({"lord":ring[idx],"startAge":i as f64,"endAge":(i+1) as f64,
            "start":frame.date_of(frame.jd+i as f64*year),"end":frame.date_of(frame.jd+(i+1) as f64*year)})
    }).collect();
    if method == "orb" { json!({"kind":"periods","mode":mode,"startLord":start,"rows":rows}) }
    else { json!({"kind":"periods","order":order,"startLord":start,"rows":rows}) }
}

fn year(key: &str) -> Option<f64> {
    match key {
        "solar" => Some(365.242199), "sidereal" => Some(365.256363),
        "hellenistic" => Some(360.0), "abumashar" => Some(365.25833),
        "mashaallah" => Some(365.259028), "bija" => Some(365.258756),
        "bijaClassic" => Some(366.256399), _ => None,
    }
}

fn period(frame: &Frame, year: f64, mut row: Value, start: f64, days: f64) -> Value {
    let end = start + days / 360.0;
    row["startAge"] = json!(start);
    row["endAge"] = json!(end);
    row["start"] = json!(frame.date_of(frame.jd + start * year));
    row["end"] = json!(frame.date_of(frame.jd + end * year));
    row
}

fn moon_nine(frame: &Frame, p: &Value, year: f64) -> Value {
    let classic = p["variant"] == "classic";
    let lon = norm(frame.point("Moon").lon);
    let sign = (lon / 30.0).floor() as usize;
    let within = lon - sign as f64 * 30.0;
    let first = if classic { within } else { 30.0 - within } * 108.0;
    let max_age = number(p, "maxAge", 100.0).clamp(1.0, 120.0);
    let mut rows = Vec::new();
    let mut age = 0.0;
    for i in 0..16 {
        let days = if i == 0 { first } else { 3240.0 };
        if days <= 1e-9 { continue; }
        if age >= max_age { break; }
        let s = (sign + i) % 12;
        let mut children = Vec::new();
        let mut sub_age = age;
        for j in 0..9 {
            let sub_sign = (s + j) % 12;
            children.push(period(frame, year, json!({"sign":sub_sign,"lord":SIGN_RULERS[sub_sign],"days":days/9.0}), sub_age, days/9.0));
            sub_age += days / 9.0 / 360.0;
        }
        let mut row = period(frame, year, json!({"sign":s,"lord":SIGN_RULERS[s],"days":days}), age, days);
        row["children"] = json!(children);
        rows.push(row);
        age += days / 360.0;
    }
    json!({"kind":"periods","variant":if classic {"classic"} else {"improved"},"rows":rows})
}

fn quarters(frame: &Frame, p: &Value, year: f64, natal: &Value, syzygy: Option<f64>) -> Result<Value, String> {
    let mut releaser = p["releaser"].as_str().unwrap_or("Moon");
    if !SEVEN.contains(&releaser) && !["Pars Fortuna", "Pars Spirit", "Syzygy"].contains(&releaser) { releaser = "Moon"; }
    let longitude = match releaser {
        "Pars Fortuna" => Some(fortune(natal).ok_or("时主轮转缺少福点")?),
        "Pars Spirit" => Some(norm(2.0 * frame.point("Asc").lon - fortune(natal).ok_or("时主轮转缺少福点")?)),
        "Syzygy" => syzygy,
        _ => None,
    };
    if releaser == "Syzygy" && longitude.is_none() { releaser = "Moon"; }
    let start = if let Some(lon) = longitude {
        *SEVEN.iter().min_by(|a, b| norm(frame.point(a).lon - lon).total_cmp(&norm(frame.point(b).lon - lon))).unwrap()
    } else { SEVEN.iter().copied().find(|v| *v == releaser).unwrap() };
    let order = zodiac_ring(frame, start);
    let max_age = number(p, "maxAge", 100.0).clamp(1.0, 120.0);
    let mut rows = Vec::new(); let mut age = 0.0;
    for i in 0..140 {
        if age >= max_age { break; }
        let lord = order[(i % 7 + (i / 7) * 3) % 7];
        let days = lesser_years(lord) * 90.0;
        let mut sub_age = age;
        let children: Vec<_> = zodiac_ring(frame, lord).into_iter().map(|name| {
            let sub_days = days * lesser_years(name) / 129.0;
            let result = period(frame, year, json!({"lord":name,"days":sub_days}), sub_age, sub_days);
            sub_age += sub_days / 360.0;
            result
        }).collect();
        let mut row = period(frame, year, json!({"lord":lord,"days":days,"cycle":i/7+1}), age, days);
        row["children"] = json!(children);
        rows.push(row); age += days / 360.0;
    }
    Ok(json!({"kind":"periods","releaser":releaser,"startLord":start,"rows":rows}))
}

fn monomoiria(frame: &Frame, p: &Value, year: f64) -> Value {
    let moon = norm(frame.point("Moon").lon);
    let sign = (moon / 30.0).floor() as usize;
    let degree = (moon - sign as f64 * 30.0).floor() as usize;
    let base = CHALDEAN.iter().position(|name| *name == SIGN_RULERS[sign]).unwrap();
    let start = CHALDEAN[(base + degree) % 7];
    let order = zodiac_ring(frame, start);
    let max_age = number(p, "maxAge", 100.0).clamp(1.0, 120.0);
    let mut rows = Vec::new(); let mut age = 0.0;
    for i in 0..60 {
        if age >= max_age { break; }
        let lord = order[(i % 7 + i / 7) % 7];
        let days = chaldean_rank(lord) * 360.0;
        let sub_order = zodiac_ring(frame, lord);
        let mut left = days; let mut sub_age = age; let mut children = Vec::new(); let mut j = 0;
        while left > 1e-9 {
            let name = sub_order[(j / 7 + j % 7) % 7];
            let sub_days = (chaldean_rank(name) * 30.0).min(left);
            children.push(period(frame, year, json!({"lord":name,"days":sub_days}), sub_age, sub_days));
            sub_age += sub_days / 360.0; left -= sub_days; j += 1;
        }
        let mut row = period(frame, year, json!({"lord":lord,"days":days,"cycle":i/7+1}), age, days);
        row["children"] = json!(children);
        rows.push(row); age += days / 360.0;
    }
    json!({"kind":"periods","startLord":start,"rows":rows})
}

const NINE_STEP: f64 = 10.0 / 9.0;
fn nine_part(lon: f64) -> (&'static str, &'static str) {
    let v = norm(lon); let sign = (v / 30.0).floor() as usize;
    let index = (((v - sign as f64 * 30.0) / NINE_STEP * 1e6).round() / 1e6).floor() as usize;
    let starts = [0, 9, 6, 3];
    let trip = [["Mars", "Sun", "Jupiter"], ["Saturn", "Venus", "Mercury"],
        ["Venus", "Saturn", "Mercury"], ["Moon", "Mars", "Jupiter"]];
    (SIGN_RULERS[(starts[sign % 4] + index / 3) % 12], trip[sign % 4][index % 3])
}
fn nine_parts(frame: &Frame, p: &Value, year: f64) -> Value {
    let polar = frame.phi.abs() >= 90.0 - frame.eps_true;
    let ascension = p["nineTime"] == "ascension" && !polar;
    let reverse = flag(p, "nineReverse");
    let classic = p["variant"] == "classic";
    let asc = norm(frame.point("Asc").lon);
    let max_age = number(p, "maxAge", 100.0).clamp(1.0, 120.0);
    let oblique = |lon: f64| {
        let (ra, dec) = ecl_to_eq(lon, 0.0, frame.eps_true);
        let ad = (frame.phi.to_radians().tan() * dec.to_radians().tan()).clamp(-1.0, 1.0).asin().to_degrees();
        ra - ad
    };
    let span = |a: f64, b: f64| if ascension {norm(oblique(b) - oblique(a))} else {b - a};
    let k = (asc / NINE_STEP + 1e-9).floor() as i32;
    let mut rows = Vec::new();
    if classic {
        let s = k.rem_euclid(3); let walk_back = reverse && s > 0;
        let mut marks = vec![(0.0, k)]; let mut age = 0.0; let mut cell = k;
        if walk_back {
            let first = k - s; let mut point = k + 1;
            age += span(asc, point as f64 * NINE_STEP); marks.push((age, k));
            while point + 1 <= first + 3 {
                age += span(point as f64 * NINE_STEP, (point + 1) as f64 * NINE_STEP);
                point += 1; marks.push((age, k));
            }
            cell = first - (3 - s);
        }
        while age <= max_age && marks.len() < 2000 {
            if walk_back {
                age += span((cell + 1) as f64 * NINE_STEP, (cell + 2) as f64 * NINE_STEP);
                marks.push((age, cell));
            } else {
                age += span((cell + 2) as f64 * NINE_STEP, (cell + 3) as f64 * NINE_STEP);
                marks.push((age, cell + 1));
            }
            cell += 1;
        }
        for pair in marks.windows(2) {
            let (start, index) = pair[0]; let end = pair[1].0;
            if start >= max_age { break; }
            let (lord, sub) = nine_part((index as f64 + 0.5) * NINE_STEP);
            rows.push(json!({"startAge":start,"endAge":end,"lord":lord,"sub":sub,
                "start":frame.date_of(frame.jd+start*year),"end":frame.date_of(frame.jd+end*year)}));
        }
    } else {
        let mut age = 0.0; let mut position = asc;
        for i in 0..2000 {
            if age >= max_age { break; }
            let end = (k + i + 1) as f64 * NINE_STEP;
            let length = span(position, end);
            let cell = if reverse && k.rem_euclid(3) == 1 && i == 1 { k - 1 } else { k + i };
            let (lord, sub) = nine_part((cell as f64 + 0.5) * NINE_STEP);
            rows.push(json!({"startAge":age,"endAge":age+length,"lord":lord,"sub":sub,"from":norm(position),
                "start":frame.date_of(frame.jd+age*year),"end":frame.date_of(frame.jd+(age+length)*year)}));
            age += length; position = end;
        }
    }
    json!({"kind":"periods","time":if ascension {"ascension"} else {"degree"},"reverse":reverse,"polar":polar,
        "variant":if classic {"classic"} else {"improved"},"rows":rows})
}

fn target_points(frame: &Frame, natal: &Value) -> Result<Vec<(&'static str, f64)>, String> {
    let node = natal["chart"]["objects"].as_array().and_then(|objects|
        objects.iter().find(|v| v["id"] == "North Node")).and_then(|v| v["lon"].as_f64())
        .unwrap_or(frame.point("North Node").lon);
    let mut points: Vec<_> = frame.points.iter().map(|v| (v.id, if v.id == "North Node" {node} else {v.lon})).collect();
    points.push(("South Node", norm(node + 180.0)));
    points.push(("Pars Fortuna", fortune(natal).ok_or("时主轮转缺少福点")?));
    Ok(points)
}
fn house_position(lon: f64, cusps: &[f64; 12]) -> (usize, f64, f64) {
    for i in 0..12 {
        let width = norm(cusps[(i + 1) % 12] - cusps[i]);
        let arc = norm(lon - cusps[i]);
        if arc < width {return (i, arc, width);}
    }
    (0, 0.0, norm(cusps[1] - cusps[0]))
}
fn developmental_age(lon: f64, cusps: Option<&[f64; 12]>, classic: bool) -> f64 {
    let (index, arc, width) = if let Some(c) = cusps {house_position(lon, c)} else {
        let position=norm(lon); let index=(position / 30.0).floor() as usize;
        (index, position - index as f64 * 30.0, 30.0)
    };
    let base: f64 = (0..index).map(|i| (i + 2) as f64).sum();
    let length = (index + 2) as f64;
    if classic && cusps.is_some() {base + (arc * 30.0 / width) * length / width}
    else {base + length * arc / width}
}
fn quadrant_age(lon: f64, asc: f64, mc: f64, classic: bool) -> f64 {
    let arc = match norm(asc-lon) {0.0 => 360.0, value => value};
    let first = norm(asc-mc);
    let marks = [0.0, first, 180.0, 180.0+first, 360.0];
    let starts = [0.0, 22.0, 42.0, 61.0, 90.0];
    let rates = [21.0, 19.0, 18.0, 29.0];
    let i = (0..4).find(|i| arc <= marks[i+1]).unwrap_or(3);
    let within = arc-marks[i];
    if classic {starts[i] + within*rates[i]/90.0}
    else {starts[i] + (starts[i+1]-starts[i])*within/(marks[i+1]-marks[i])}
}
fn diurnal_age(lon: f64, cusps: &[f64; 12], mode: &str, classic: bool) -> f64 {
    let per = if mode == "seven" {7.0} else {5.0};
    let (index, arc, width) = house_position(lon, cusps);
    let finished = ((11-index)%12+1) as f64 * per;
    if classic {finished-(arc*30.0/width)*per/width} else {finished-per*arc/width}
}
fn age_events(frame: &Frame, p: &Value, year: f64, natal: &Value, method: &str) -> Result<Value, String> {
    let classic = p["variant"] == "classic";
    let basis = if p["devBasis"] == "house" {"house"} else {"sign"};
    let mode = match p["diurnalMode"].as_str().unwrap_or("five") {"seven"=>"seven","quadrant"=>"quadrant",_=>"five"};
    let age_of = |lon| if method == "devages" {
        developmental_age(lon, if basis == "house" {Some(&frame.cusps)} else {None}, classic)
    } else if mode == "quadrant" {
        quadrant_age(lon, frame.point("Asc").lon, frame.point("MC").lon, classic)
    } else {diurnal_age(lon, &frame.cusps, mode, classic)};
    let mut rows: Vec<_> = target_points(frame, natal)?.into_iter().map(|(name,lon)|
        json!({"age":age_of(lon),"point":name,"at":lon})).collect();
    if method == "diurnal" {
        for i in 0..12 {let lon=i as f64*30.0; rows.push(json!({"age":age_of(lon),"point":format!("sign:{i}"),"at":lon}));}
    }
    rows.sort_by(|a,b|a["age"].as_f64().unwrap().total_cmp(&b["age"].as_f64().unwrap()));
    for row in &mut rows {row["date"]=json!(frame.date_of(frame.jd+row["age"].as_f64().unwrap()*year));}
    let variant=if classic {"classic"} else {"improved"};
    if method == "devages" {Ok(json!({"kind":"events","basis":basis,"variant":variant,"rows":rows}))}
    else {Ok(json!({"kind":"events","mode":mode,"variant":variant,"rows":rows}))}
}

fn aspect_points(points: &[(String, f64)]) -> Vec<(String, i32, Option<&'static str>, f64)> {
    let mut out = Vec::new();
    for (name, lon) in points {
        let first = name == "North Node" || matches!(name.as_str(), "House1"|"House2"|"House3"|"House4"|"House5"|"House6");
        let second = name == "South Node" || matches!(name.as_str(), "House7"|"House8"|"House9"|"House10"|"House11"|"House12");
        for angle in [0, 60, 90, 120, 180] {
            if (first && angle != 0) || (second && angle == 180) {continue;}
            let signs: &[f64] = if angle == 0 || angle == 180 {&[1.0]} else {&[1.0, -1.0]};
            for sign in signs {
                let side = if angle == 0 || angle == 180 {None} else if *sign == 1.0 {Some("S")} else {Some("D")};
                out.push((name.clone(), angle, side, norm(lon-sign*angle as f64)));
            }
        }
    }
    out
}
fn moving(frame: &Frame, p: &Value, year: f64, natal: &Value, syzygy: Option<f64>) -> Result<Value, String> {
    let kind = p["rateKind"].as_str().filter(|s| !s.is_empty()).unwrap_or("condition");
    let rate = match kind {"quadrant28"=>90.0/7.0,"age72"=>5.0,_=>30.0};
    let points = target_points(frame, natal)?;
    let mut name = p["movingStart"].as_str().filter(|s| !s.is_empty()).unwrap_or("Asc");
    let start = if name == "Syzygy" {syzygy} else {points.iter().find(|(n,_)| *n==name).map(|(_,lon)|*lon)};
    let start = start.unwrap_or_else(|| {name="Asc"; frame.point("Asc").lon});
    let points: Vec<_> = points.into_iter().map(|(n,lon)|(n.to_owned(),lon)).collect();
    let max = number(p, "maxAge", 99.0).clamp(1.0, 120.0);
    let mut rows = Vec::new();
    for (point,aspect,side,at) in aspect_points(&points) {
        let offset = norm(at-start); let mut turn = 0;
        while (offset+360.0*turn as f64)/rate <= max {
            let age = (offset+360.0*turn as f64)/rate;
            rows.push(json!({"age":age,"point":point,"aspect":aspect,"side":side,"at":at,
                "date":frame.date_of(frame.jd+age*year)}));
            turn += 1;
        }
    }
    rows.sort_by(|a,b|a["age"].as_f64().unwrap().total_cmp(&b["age"].as_f64().unwrap()));
    Ok(json!({"kind":"events","rateKind":kind,"rate":rate,"startPoint":name,"rows":rows}))
}
fn lifetime_ages(theta: f64) -> Vec<f64> {
    let c = 279.7755;
    let mut out = vec![c * (10.0_f64.powf(theta/120.0)-1.0)];
    if theta >= 240.0-1e-9 {out.push(c * (10.0_f64.powf((theta-360.0)/120.0)-1.0));}
    out
}
fn lifetime(frame: &Frame, p: &Value, natal: &Value) -> Result<Value, String> {
    use std::collections::HashSet;
    let asc = frame.point("Asc").lon;
    let mut points: Vec<_> = target_points(frame,natal)?.into_iter().filter(|(name,_)| *name!="Asc" && *name!="MC")
        .map(|(name,lon)|(name.to_owned(),lon)).collect();
    points.push(("MC".into(), frame.point("MC").lon));
    for (i,cusp) in frame.cusps.iter().enumerate() {points.push((format!("House{}",i+1),*cusp));}
    let max_days = number(p,"maxAge",100.0).clamp(1.0,120.0)*365.242199;
    let mut candidates = Vec::new();
    for (name,aspect,side,at) in aspect_points(&points) {
        for days in lifetime_ages(norm(at-asc)) {
            if days <= max_days {
                let rank = if !name.starts_with("House") {2} else if aspect==0 {3} else {5};
                candidates.push((rank, json!({"age":days/365.242199,"point":name,"aspect":aspect,"side":side,
                    "at":at,"date":frame.date_of(frame.jd+days)})));
            }
        }
    }
    for i in 0..12 {let at = i as f64*30.0;
        for days in lifetime_ages(norm(at-asc)) {if days<=max_days {
            candidates.push((4,json!({"age":days/365.242199,"point":format!("sign:{i}"),"at":at,
                "date":frame.date_of(frame.jd+days)})));
        }}
    }
    candidates.sort_by_key(|(rank,_)|*rank);
    let mut rows = Vec::new(); let mut taken = HashSet::new();
    for (rank,row) in candidates {
        let key = (((row["at"].as_f64().unwrap()*1e6).round_ties_even() as i64).rem_euclid(360_000_000),
            (row["age"].as_f64().unwrap()*1e6).round_ties_even() as i64);
        if rank > 2 && taken.contains(&key) {continue;}
        taken.insert(key); rows.push(row);
    }
    rows.sort_by(|a,b|a["age"].as_f64().unwrap().total_cmp(&b["age"].as_f64().unwrap()));
    Ok(json!({"kind":"events","rows":rows}))
}

fn next_crossing(ep: &ephemeris::EphemerisSession, body: i32, start: f64, target: f64, step: f64, limit: f64) -> Result<f64, String> {
    let gap = |jd: f64| -> Result<f64, String> {
        Ok((ep.planet(jd, body, ephemeris::SWIEPH)?[0] - target + 180.0).rem_euclid(360.0) - 180.0)
    };
    let mut low = start; let mut high = start + step;
    while !(gap(low)? < 0.0 && gap(high)? >= 0.0) && high < start + limit {low=high;high+=step;}
    if high >= start+limit && !(gap(low)? < 0.0 && gap(high)? >= 0.0) {return Err("未找到天体到达时刻".into());}
    for _ in 0..50 {
        let mid=(low+high)/2.0;
        if gap(mid)? < 0.0 {low=mid} else {high=mid}
    }
    Ok(high)
}
fn annual(frame: &Frame, p: &Value, ep: &ephemeris::EphemerisSession) -> Result<Value, String> {
    let table_b=p["annualDays"]=="tableB";
    let use_return=p["annualOrder"]=="return";
    let count=number(p,"maxAge",100.0).clamp(1.0,120.0) as usize;
    let sign=(norm(frame.point("Asc").lon)/30.0).floor() as usize;
    let sun=frame.point("Sun").lon;
    let mut returns=vec![frame.jd]; let mut when=frame.jd;
    for _ in 0..count {when=next_crossing(ep,0,when+300.0,sun,1.0,100.0)?;returns.push(when);}
    let day_count=|name: &str| -> i32 {match name {
        "Sun"=>53,"Moon"=>70,"Mercury"=>22,"Venus"=>if table_b {33} else {22},
        "Mars"=>if table_b {36} else {42},"Jupiter"=>if table_b {30} else {34},"Saturn"=>85,_=>unreachable!()
    }};
    let mut rows=Vec::new();
    for i in 0..count {
        let when=returns[i]; let lord=SIGN_RULERS[(sign+i)%12];
        let mut order=if use_return {
            let mut positions=Vec::new();
            for (body,name) in SEVEN.iter().enumerate() {
                positions.push((*name,ep.planet(when,body as i32,ephemeris::SWIEPH)?[0]));
            }
            positions.sort_by(|a,b|a.1.total_cmp(&b.1));
            positions.into_iter().map(|(name,_)|name).collect::<Vec<_>>()
        } else {zodiac_ring(frame,lord)};
        if use_return {let start=order.iter().position(|v|*v==lord).unwrap();order.rotate_left(start);}
        let mut offset=0.0; let mut children=Vec::new();
        for name in order {let days=day_count(name);children.push(json!({"lord":name,"days":days,
            "start":frame.date_of(when+offset),"end":frame.date_of(when+offset+days as f64)}));offset+=days as f64;}
        rows.push(json!({"lord":lord,"startAge":(when-frame.jd)/365.242199,"endAge":(returns[i+1]-frame.jd)/365.242199,
            "start":frame.date_of(when),"end":frame.date_of(returns[i+1]),"children":children}));
    }
    Ok(json!({"kind":"periods","dayTable":if table_b {"tableB"} else {"tableA"},
        "order":if use_return {"return"} else {"natal"},"rows":rows}))
}
fn moon_days(frame: &Frame, p: &Value, ep: &ephemeris::EphemerisSession) -> Result<Value, String> {
    let classic=p["variant"]=="classic"; let natal=frame.point("Moon").lon;
    let mut rows=Vec::new();
    for (day,arc) in [(3,30.0),(7,90.0),(40,180.0)] {
        let target=norm(natal+arc);
        let mut when=next_crossing(ep,1,frame.jd,target,0.25,40.0)?;
        if !classic {
            let mut arrivals=vec![when];
            while *arrivals.last().unwrap()-frame.jd < day as f64 {
                arrivals.push(next_crossing(ep,1,arrivals.last().unwrap()+1.0,target,0.25,40.0)?);
            }
            when=*arrivals.iter().min_by(|a,b|((*a-frame.jd)-day as f64).abs().total_cmp(&((*b-frame.jd)-day as f64).abs())).unwrap();
        }
        rows.push(json!({"day":day,"arc":arc,"at":target,"age":(when-frame.jd)/365.242199,
            "afterDays":when-frame.jd,"date":frame.date_of(when)}));
    }
    Ok(json!({"kind":"events","variant":if classic {"classic"} else {"improved"},"rows":rows}))
}

pub(super) fn calculate(frame: &Frame, p: &Value, natal: &Value, syzygy: Option<f64>, hour: Option<&str>, ep: &ephemeris::EphemerisSession) -> Result<Value, String> {
    let method = p["method"].as_str().unwrap_or("turn");
    let fallback = if method=="moving" {"sidereal"} else {"solar"};
    let requested = if ["annual","lifetime","moondays"].contains(&method) {"solar"}
        else {p["yearType"].as_str().filter(|s| !s.is_empty()).unwrap_or(fallback)};
    let (year_key, year_days) = year(requested).map(|v| (requested, v)).unwrap_or((fallback, year(fallback).unwrap()));
    let mut body = match method {
        "turn" | "orb" => turn_or_orb(frame, p, year_days, method, hour.ok_or("时主轮转缺少出生行星时主")?),
        "moonnine" => moon_nine(frame, p, year_days),
        "quarters" => quarters(frame, p, year_days, natal, syzygy)?,
        "monomoiria" => monomoiria(frame, p, year_days),
        "nineparts" => nine_parts(frame, p, year_days),
        "devages" | "diurnal" => age_events(frame, p, year_days, natal, method)?,
        "moving" => moving(frame, p, year_days, natal, syzygy)?,
        "lifetime" => lifetime(frame, p, natal)?,
        "annual" => annual(frame, p, ep)?,
        "moondays" => moon_days(frame, p, ep)?,
        _ => return Err(format!("时主轮转方法尚未接入: {method}")),
    };
    let target_age = (frame.target_jd - frame.jd) / year_days;
    let rows = body["rows"].as_array().unwrap();
    let current = if body["kind"] == "periods" {
        rows.iter().position(|row| row["startAge"].as_f64().unwrap() <= target_age && target_age < row["endAge"].as_f64().unwrap())
    } else {rows.iter().position(|row| row["age"].as_f64().unwrap() >= target_age)};
    let past_end = rows.last().is_some_and(|row| target_age >= row["endAge"].as_f64().or_else(||row["age"].as_f64()).unwrap());
    body.as_object_mut().unwrap().extend(frame.head().as_object().unwrap().clone());
    body["technique"] = json!("timelords");
    body["method"] = json!(method);
    body["yearType"] = json!(year_key);
    body["hourLord"] = json!(hour);
    body["ascSign"] = json!((norm(frame.point("Asc").lon) / 30.0).floor() as usize);
    body["currentIndex"] = json!(current.map_or(-1, |i| i as i64));
    body["pastEnd"] = json!(past_end);
    Ok(body)
}
