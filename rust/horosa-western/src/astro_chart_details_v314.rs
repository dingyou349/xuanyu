//! Selected 3.14 `chart_details` tables, computed from the same tropical
//! physical frame as the reference. Additional tables can be added here.
use super::{distance, house_of, norm, Frame};
use serde_json::{json, Value};
#[path="astro_chart_detail_degrees_v314.rs"]
mod degrees;
#[path="astro_chart_detail_midpoints_v314.rs"]
mod midpoints;
#[path="astro_chart_detail_hours_v314.rs"]
mod hours;
#[path="astro_chart_detail_mundo_v314.rs"]
mod mundo;
#[path="astro_chart_detail_accidental_v314.rs"]
mod accidental;
#[path="astro_chart_detail_sun_phases_v314.rs"]
mod sun_phases;
#[path="astro_chart_detail_planets_v314.rs"]
mod planets;
#[path="astro_chart_detail_temperament_v314.rs"]
mod temperament;
#[path="astro_chart_detail_lunar_dates_v314.rs"]
mod lunar_dates;
#[path="astro_chart_detail_lunar_days_v314.rs"]
mod lunar_days;
#[path="astro_chart_detail_hyleg_v314.rs"]
mod hyleg;
#[path="astro_chart_detail_perfections_v314.rs"]
mod perfections;
#[path="astro_chart_detail_astrodynes_v314.rs"]
mod astrodynes;

// Shared classifications for the mundane weather/revolution tables; no
// independent station search or a second natal chart is needed by these users.
pub(super) fn solar_phase(inner: bool, elongation: f64, ratio: f64, hours: f64) -> (usize,&'static str) {
    sun_phases::classify(inner,elongation,ratio,hours)
}
pub(super) fn solar_time_position(ra: f64, dec: f64, armc: f64, latitude: f64) -> f64 {
    sun_phases::time_position(ra,dec,armc,latitude)
}
pub(super) fn solar_grade(gap: f64) -> &'static str { sun_phases::grade(gap) }

const SEVEN: [&str; 7] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
const SIGN_RULERS: [&str; 12] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
    "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const REGIONS: [&str; 12] = ["头、面", "颈、喉", "肩、臂、手", "胸、胃", "心、背", "腹、肠",
    "腰、肾、臀", "生殖、膀胱", "股、髋", "膝", "小腿、踝", "足"];
const ORGANS: [&str; 7] = ["视觉、脑、心、筋腱、身体右侧", "味觉与饮食、胃、腹、子宫、身体左侧",
    "言语、思维、舌、胆汁、臀部", "嗅觉、肝、肌肉", "左耳、肾、静脉、生殖器",
    "触觉、肺、动脉、精液", "右耳、脾、膀胱、痰液、骨骼"];
const SIGN_NAMES: [&str; 12] = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];

fn sign(lon: f64) -> usize { (norm(lon) / 30.0).floor() as usize }
fn lord(lon: f64) -> &'static str { SIGN_RULERS[sign(lon)] }

fn dignity_at(dignity: &crate::astroextra_engine::DignitySet, params: &Value, lon: f64) -> serde_json::Map<String, Value> {
    let mut info = dignity.info(SIGN_NAMES[sign(lon)], norm(lon)%30.0);
    if params["detailFaces"] == "element" {
        let faces = [["Mars", "Sun", "Jupiter"], ["Venus", "Mercury", "Saturn"],
            ["Mercury", "Venus", "Saturn"], ["Moon", "Mars", "Jupiter"]];
        let decan = ((norm(lon)%30.0)/10.0).floor() as usize;
        info.insert("face".into(), json!(faces[sign(lon)%4][decan]));
    }
    info
}

fn persian(frame: &Frame, params: &Value, natal: &Value) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let house_scores = [12,3,5,7,8,1,9,4,6,11,10,2];
    let rows: Vec<_> = SEVEN.into_iter().map(|name| {
        let lon = frame.point(name).lon;
        let info = dignity_at(&dignity, params, lon);
        let ruler = if info["ruler"] == name { 5 } else { 0 };
        let exalt = if info["exalt"] == name { 4 } else { 0 };
        let term = if info["term"] == name { 3 } else { 0 };
        let triplicity = if ["dayTrip", "nightTrip", "partTrip"].iter().any(|key| info[*key] == name) { 2 } else { 0 };
        let face = if info["face"] == name { 1 } else { 0 };
        let place = house_scores[house_of(lon, &frame.cusps)-1];
        json!({"planet":name,"ruler":ruler,"exalt":exalt,"term":term,"triplicity":triplicity,"face":face,"place":place,
            "sum":ruler+exalt+term+triplicity+face+place})
    }).collect();
    Ok(json!(rows))
}

fn receptions(frame: &Frame, params: &Value, natal: &Value) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let info: Vec<_> = SEVEN.iter().map(|name|
        dignity_at(&dignity, params, frame.point(name).lon)).collect();
    let types = [(1, "守护互容", "ruler"), (2, "擢升互容", "exalt"),
        (3, "三分互容", if day { "dayTrip" } else { "nightTrip" }),
        (4, "界互容", "term"), (5, "面互容", "face"), (6, "陷互容", "exile"),
        (7, "落互容", "fall"), (8, "同主", "ruler"), (9, "同光", ""), (10, "同升", "")];
    let mut rows = Vec::new();
    for (kind, name, key) in types {
        for (i, a) in SEVEN.iter().enumerate() {
            for (j, b) in SEVEN.iter().enumerate().skip(i + 1) {
                let signs = sign(frame.point(a).lon) + sign(frame.point(b).lon);
                let hit = match kind {
                    8 => info[i][key] == info[j][key],
                    9 => signs % 12 == 5,
                    10 => signs % 12 == 11,
                    _ => info[i][key] == *b && info[j][key] == *a,
                };
                if hit { rows.push(json!({"type":kind,"name":name,"a":a,"b":b})); }
            }
        }
    }
    Ok(json!(rows))
}

fn relations(frame: &Frame, params: &Value, natal: &Value) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let info: Vec<_> = SEVEN.iter().map(|name|
        dignity_at(&dignity, params, frame.point(name).lon)).collect();
    let sect_rows = sect(frame, params, natal)?;
    let mut groups: Vec<Vec<Value>> = vec![Vec::new(); 10];
    for (i, name) in SEVEN.iter().enumerate() {
        if sect_rows[i]["hayz"] == true { groups[0].push(json!(name)); }
        let house = house_of(frame.point(name).lon, &frame.cusps);
        let advance_a = [1, 2, 4, 5, 7, 8, 10, 11].contains(&house);
        let advance_b = [1, 4, 5, 7, 9, 10, 11].contains(&house);
        groups[if advance_a { 1 } else { 2 }].push(json!(name));
        groups[if advance_b { 3 } else { 4 }].push(json!(name));
    }
    let all_dignities = ["ruler", "exalt", "term", "face", "dayTrip", "nightTrip", "partTrip"];
    let current_dignities = ["ruler", "exalt", "term", "face", if day { "dayTrip" } else { "nightTrip" }];
    let radii = [7.5, 6.0, 3.5, 4.0, 3.5, 4.5, 4.5];
    let closest = |a: &str, b: &str| {
        let gap = distance(frame.point(a).lon, frame.point(b).lon);
        let mut best = (0.0_f64, gap);
        for angle in [60.0_f64, 90.0, 120.0, 180.0] {
            let orb = (gap - angle).abs();
            if orb < best.1 { best = (angle, orb); }
        }
        best
    };
    let approaching = |a: &str, b: &str, angle: f64, perfect: f64| {
        let a = frame.point(a);
        let b = frame.point(b);
        let signed = norm(a.lon - b.lon + 180.0) - 180.0;
        let offset = signed.abs() - angle;
        let rate = (a.speed - b.speed) * if signed >= 0.0 { 1.0 } else { -1.0 };
        offset.abs() >= perfect && offset * rate < 0.0
    };
    for (i, a) in SEVEN.iter().enumerate() {
        let own = all_dignities.iter().any(|key| info[i][*key] == *a);
        for (j, b) in SEVEN.iter().enumerate() {
            if i == j || !all_dignities.iter().any(|key| info[i][*key] == *b) { continue; }
            let (angle, orb) = closest(a, b);
            let limit = match angle as i32 { 0 | 180 => 10.0, 60 => 5.5, 90 => 7.0, 120 => 8.0, _ => 0.0 };
            if orb > limit { continue; }
            if approaching(a, b, angle, 3.0 / 60.0) && !(i < j && own) {
                groups[5].push(json!([a,b]));
            }
            break;
        }
        if !current_dignities.iter().any(|key| info[i][*key] == *a) { continue; }
        for (j, b) in SEVEN.iter().enumerate().skip(i + 1) {
            let (angle, orb) = closest(a, b);
            if orb <= radii[i] + radii[j] && approaching(a, b, angle, 0.0) {
                groups[6].push(json!([a,b]));
            }
        }
    }
    for (i, a) in SEVEN.iter().enumerate() {
        for b in SEVEN.iter().skip(i + 1) {
            let a_lon = frame.point(a).lon;
            let b_lon = frame.point(b).lon;
            if lord(a_lon) != *b || lord(b_lon) != *a { continue; }
            let difference = sign(a_lon).abs_diff(sign(b_lon));
            let apart = difference.min(12 - difference);
            let index = if apart == 2 || apart == 4 {
                let angle = if apart == 2 { 60.0 } else { 120.0 };
                let j = SEVEN.iter().position(|p| p == b).unwrap();
                if (distance(a_lon,b_lon) - angle).abs() <= radii[i] + radii[j] { 7 } else { 8 }
            } else { 9 };
            groups[index].push(json!([a,b]));
        }
    }
    let names = ["喜乐之位", "前进(甲说)", "后退(甲说)", "前进(乙说)", "后退(乙说)",
        "推进本性", "推进力量", "相位互容", "整座互容", "慷慨"];
    Ok(json!(groups.into_iter().enumerate().map(|(i,items)|
        json!({"id":i+1,"name":names[i],"items":items})).collect::<Vec<_>>()))
}

fn dispositors(frame: &Frame) -> Value {
    let mut rows = Vec::new();
    let mut final_star = None;
    let mut same_final = true;
    for start in SEVEN {
        let mut chain = vec![start];
        let mut current = start;
        let mut end = "loop";
        for _ in 0..8 {
            let following = lord(frame.point(current).lon);
            if following == current { end = "self"; break; }
            let repeated = chain.contains(&following);
            chain.push(following);
            if repeated { break; }
            current = following;
        }
        if end != "self" { same_final = false; }
        let terminal = *chain.last().unwrap();
        if let Some(previous) = final_star {
            if previous != terminal { same_final = false; }
        } else { final_star = Some(terminal); }
        rows.push(json!({"planet": start, "chain": chain, "end": end}));
    }
    json!({"rows": rows, "final": if same_final { final_star } else { None }})
}

fn eminence(frame: &Frame, natal: &Value) -> Result<Value, String> {
    let fortune = natal["chart"]["objects"].as_array().and_then(|objects| objects.iter()
        .find(|p| p["id"] == "Pars Fortuna")).and_then(|p| p["lon"].as_f64())
        .ok_or("盘面细节缺少福点")?;
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let asc = frame.point("Asc").lon;
    let spirit = norm(2.0 * asc - fortune);
    let exalted = norm(if day { asc + 19.0 - frame.point("Sun").lon }
                       else { asc + 33.0 - frame.point("Moon").lon });
    let gap = (fortune - spirit).abs();
    let basis = norm(asc + gap.min(360.0 - gap));
    let points = [("福点", fortune), ("灵点", spirit), ("旺点", exalted), ("基点", basis)];
    let tenth = (sign(fortune) + 9) % 12;
    let mut rows = Vec::new();
    for (label, lon) in points {
        let ruler = lord(lon);
        rows.push(json!({"id":rows.len()+1,"test":format!("{label}主落福点起第十座"),"lord":ruler,
            "hit":sign(frame.point(ruler).lon)==tenth}));
    }
    for (index, (label, lon)) in points.iter().enumerate() {
        let ruler = lord(*lon);
        let ruler_lon = frame.point(ruler).lon;
        rows.push(json!({"id":rows.len()+1,"test":format!("{label}主入本座"),"lord":ruler,
            "hit":lord(ruler_lon)==ruler}));
        for (other_index, (other_label, other_lon)) in points.iter().enumerate() {
            if index != other_index {
                rows.push(json!({"id":rows.len()+1,"test":format!("{label}主落{other_label}所在座"),
                    "lord":ruler,"hit":sign(ruler_lon)==sign(*other_lon)}));
            }
        }
    }
    Ok(json!(rows))
}

fn anatomy(frame: &Frame) -> Value {
    let rows: Vec<_> = SEVEN.into_iter().chain(["Asc"]).enumerate().map(|(i, name)| {
        let lon = frame.point(name).lon;
        let sign = sign(lon);
        json!({"point":name,"sign":sign,"region":REGIONS[sign],
            "organs":ORGANS.get(i).copied().unwrap_or(""),"house":house_of(lon,&frame.cusps)})
    }).collect();
    let sixth = sign(frame.cusps[5]);
    let signs: Vec<_> = REGIONS.iter().enumerate().map(|(i, region)|json!({"sign":i,"region":region})).collect();
    json!({"rows":rows,"sixthCusp":{"sign":sixth,"region":REGIONS[sixth]},"signs":signs})
}

fn bindhu(frame: &Frame, params: &Value, natal: &Value) -> Result<Value, String> {
    let object_lon = |name: &str| natal["chart"]["objects"].as_array()
        .and_then(|objects| objects.iter().find(|point| point["id"] == name))
        .and_then(|point| point["lon"].as_f64());
    // The reference uses the chart's configured node in the improved variant;
    // the classic variant always uses the physical true node.
    let node = if params["variant"] == "classic" { frame.point("North Node").lon }
        else { object_lon("North Node").ok_or("盘面细节缺少北交点")? };
    let fortune = object_lon("Pars Fortuna").ok_or("盘面细节缺少福点")?;
    let mut points: Vec<_> = frame.points.iter()
        .filter(|p| p.id != "North Node" && p.id != "Asc" && p.id != "MC")
        .map(|p| (p.id, p.lon)).collect();
    points.extend([("North Node", node), ("South Node", norm(node + 180.0)),
        ("Asc", frame.point("Asc").lon), ("MC", frame.point("MC").lon), ("Pars Fortuna", fortune)]);
    let rows: Vec<_> = points.into_iter().map(|(point, lon)| {
        let lon = norm(lon);
        let sign = sign(lon);
        let signs = |steps: &[usize]| -> Vec<_> { steps.iter().map(|step| (sign + step) % 12).collect() };
        json!({"point":point, "lon":lon, "sign":sign, "degree":(lon % 30.0).floor() as usize + 1,
            "a60":signs(&[2,10]), "a90":signs(&[3,9]), "a120":signs(&[4,8]), "a180":signs(&[6])})
    }).collect();
    Ok(json!(rows))
}

fn stats(frame: &Frame, points: &Value) -> Value {
    let groups = ["element", "mode", "polarity", "quadrant", "hemisphereNS", "hemisphereEW", "houseType", "sign", "house", "decan"];
    let mut counts = serde_json::Map::new();
    for group in groups { counts.insert(group.into(), json!({})); }
    let mut add = |group: &str, key: String, name: &str| {
        let map = counts.get_mut(group).unwrap().as_object_mut().unwrap();
        map.entry(key).or_insert_with(|| json!([])).as_array_mut().unwrap().push(json!(name));
    };
    let elements = ["fire", "earth", "air", "water"];
    let modes = ["cardinal", "fixed", "mutable"];
    for row in points.as_array().unwrap() {
        let name = row["point"].as_str().unwrap();
        let lon = row["lon"].as_f64().unwrap();
        let s = sign(lon);
        add("element", elements[s % 4].into(), name);
        add("mode", modes[s % 3].into(), name);
        add("polarity", if s % 2 == 0 { "masculine" } else { "feminine" }.into(), name);
        add("sign", s.to_string(), name);
        add("decan", format!("{}-{}", s, ((lon % 30.0) / 10.0).floor() as usize + 1), name);
        if matches!(name, "Asc" | "MC") { continue; }
        let house = house_of(lon, &frame.cusps);
        let kind = if [1,4,7,10].contains(&house) { "angular" }
            else if [2,5,8,11].contains(&house) { "succedent" } else { "cadent" };
        add("house", house.to_string(), name);
        add("houseType", kind.into(), name);
        add("quadrant", ((house - 1) / 3 + 1).to_string(), name);
        add("hemisphereNS", if house >= 7 { "above" } else { "below" }.into(), name);
        add("hemisphereEW", if [10,11,12,1,2,3].contains(&house) { "east" } else { "west" }.into(), name);
    }
    let exalts = ["Sun","Moon","","Jupiter","","Mercury","Saturn","","","Mars","","Venus"];
    let mut dignity = json!({"ruler":[],"exalt":[],"detriment":[],"fall":[]});
    for name in SEVEN {
        let s = sign(frame.point(name).lon);
        for (key, star) in [("ruler", SIGN_RULERS[s]), ("exalt", exalts[s]),
            ("detriment", SIGN_RULERS[(s+6)%12]), ("fall", exalts[(s+6)%12])] {
            if star == name { dignity[key].as_array_mut().unwrap().push(json!(name)); }
        }
    }
    counts.insert("dignity".into(), dignity);
    Value::Object(counts)
}

fn cusp_aspects(frame: &Frame, points: &Value) -> Value {
    let angles = [(0, 10.0), (60, 5.5), (90, 7.0), (120, 8.0), (180, 10.0)];
    let mut rows = Vec::new();
    for point in points.as_array().unwrap() {
        let name = point["point"].as_str().unwrap();
        let lon = point["lon"].as_f64().unwrap();
        let speed = match name {
            "Asc" | "MC" | "Pars Fortuna" => None,
            "North Node" | "South Node" => Some(frame.point("North Node").speed),
            _ => Some(frame.point(name).speed),
        };
        for (i, cusp) in frame.cusps.iter().enumerate() {
            let separation = distance(lon, *cusp);
            for (angle, limit) in angles {
                let orb = (separation - angle as f64).abs();
                if orb <= limit {
                    let applying = speed.map(|speed| (distance(lon + speed * 0.01, *cusp) - angle as f64).abs() < orb);
                    rows.push(json!({"planet":name,"house":i+1,"aspect":angle,"orb":orb,"applying":applying}));
                    break;
                }
            }
        }
    }
    json!(rows)
}

fn star_aspects(frame: &Frame, points: &Value, ep: &horosa_ephe::EphemerisSession) -> Value {
    const STARS: [&str; 25] = ["Achernar", "Alcyone", "Aldebaran", "Algol", "Algorab", "Alphecca", "Altair", "Antares", "Arcturus", "Betelgeuse",
        "Bungula", "Canopus", "Capella", "Castor", "Deneb", "Deneb Algedi", "Denebola", "Fomalhaut", "Pollux", "Procyon",
        "Regulus", "Rigel", "Sirius", "Spica", "Vega"];
    let stars: Vec<_> = STARS.into_iter().filter_map(|name|
        ep.fixed_star2(frame.jd, name, horosa_ephe::SWIEPH).ok().map(|pos| (name, pos[0]))).collect();
    star_aspect_rows(points, &stars)
}

fn star_aspect_rows(points: &Value, stars: &[(&str, f64)]) -> Value {
    let mut rows = Vec::new();
    for point in points.as_array().unwrap() {
        let name = point["point"].as_str().unwrap();
        let lon = point["lon"].as_f64().unwrap();
        for (star, star_lon) in stars {
            let separation = distance(lon, *star_lon);
            for angle in [0, 60, 90, 120, 180] {
                let orb = (separation - angle as f64).abs();
                if orb <= 1.0 {
                    rows.push(json!({"planet":name,"star":star,"aspect":angle,"orb":orb,"starLon":star_lon}));
                }
            }
        }
    }
    json!(rows)
}

#[cfg(test)]
mod star_aspect_tests {
    use super::*;

    #[test]
    fn includes_one_degree_boundary_across_zero_and_excludes_outside() {
        let points = json!([{"point":"Sun","lon":359.5}]);
        let rows = star_aspect_rows(&points, &[("boundary", 0.5), ("outside", 0.5001), ("sextile", 58.5)]);
        assert_eq!(rows, json!([
            {"planet":"Sun","star":"boundary","aspect":0,"orb":1.0,"starLon":0.5},
            {"planet":"Sun","star":"sextile","aspect":60,"orb":1.0,"starLon":58.5}
        ]));
    }
}

fn sect(frame: &Frame, params: &Value, natal: &Value) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let sun = frame.point("Sun").lon;
    let moon = frame.point("Moon").lon;
    let asc = frame.point("Asc").lon;
    let moon_house = house_of(moon, &frame.cusps);
    let classic = params["variant"] == "classic";
    let rows: Vec<_> = SEVEN.into_iter().map(|name| {
        let lon = frame.point(name).lon;
        let house = house_of(lon, &frame.cusps);
        let oriental = norm(lon - sun) > 180.0;
        let diurnal = matches!(name, "Sun" | "Jupiter" | "Saturn") || (name == "Mercury" && oriental);
        let masculine = matches!(name, "Sun" | "Mars" | "Jupiter" | "Saturn") || (name == "Mercury" && oriental);
        let above = norm(lon - asc) > 180.0;
        let horizon = if name == "Sun" { day && above } else if diurnal { above == day } else { above != day };
        let in_sign = (sign(lon) % 2 == 0) == masculine;
        let quadrant = if masculine { [4,5,6,10,11,12].contains(&house) } else { [1,2,3,7,8,9].contains(&house) };
        let steps = match name { "Mercury"=>1, "Venus"=>2, "Mars"=>3, "Jupiter"=>4, "Saturn"=>5, _=>0 };
        let apart = |a:usize,b:usize| {
            let diff = a.abs_diff(b);
            if classic { diff } else { diff.min(12-diff) }
        };
        let almugea = if steps == 0 { false } else if apart(sign(lon),sign(sun)) == steps {
            norm(lon-moon) > 180.0
        } else if apart(sign(lon),sign(moon)) == steps {
            norm(lon-sun) < 180.0
        } else { false };
        let dustoria = !day && name != "Moon" && [1,4,7].contains(&house) && moon_house == house + 4;
        let info = dignity.info(SIGN_NAMES[sign(lon)], norm(lon)%30.0);
        let keys = if day { ["dayTrip", "nightTrip", "partTrip"] } else { ["nightTrip", "dayTrip", "partTrip"] };
        let triplicity: Vec<_> = keys.into_iter().filter_map(|key| info[key].as_str().filter(|s| !s.is_empty())).collect();
        json!({"planet":name,"east":name=="Sun"||oriental,"horizon":horizon,"sign":in_sign,"quadrant":quadrant,
            "hayz":horizon&&in_sign&&quadrant,"ex":!(horizon||in_sign||quadrant),"almugea":almugea,
            "dustoria":dustoria,"triplicity":triplicity})
    }).collect();
    Ok(json!(rows))
}

fn hellenistic(frame: &Frame, params: &Value, natal: &Value) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let (sect_light, other_light) = if day { ("Sun", "Moon") } else { ("Moon", "Sun") };
    let bad_houses = [3, 6, 8, 12];
    let predominator = if !bad_houses.contains(&house_of(frame.point(sect_light).lon, &frame.cusps)) {
        sect_light
    } else if !bad_houses.contains(&house_of(frame.point(other_light).lon, &frame.cusps)) {
        other_light
    } else { "Asc" };
    let info_at = |lon: f64| dignity.info(SIGN_NAMES[sign(lon)], norm(lon) % 30.0);
    let info = info_at(frame.point(predominator).lon);
    let sect_info = info_at(frame.point(sect_light).lon);
    let keys = if day { ["dayTrip", "nightTrip", "partTrip"] } else { ["nightTrip", "dayTrip", "partTrip"] };
    let triplicity: Vec<_> = keys.into_iter().filter_map(|key| info[key].as_str().filter(|s| !s.is_empty())).collect();
    Ok(json!({"predominator":predominator,"triplicity":triplicity,"oversight":info["term"],
        "domicile":info["ruler"],"nextMoon":lord(frame.point("Moon").lon + 30.0),"sectTerm":sect_info["term"]}))
}

fn slavery(frame: &Frame, params: &Value, natal: &Value) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let cadent = [3, 6, 9, 12];
    let house = |name: &str| house_of(frame.point(name).lon, &frame.cusps);
    let info_at = |name: &str| dignity_at(&dignity, params, frame.point(name).lon);
    let debilitated = |name: &str| {
        let info = info_at(name);
        ["exile", "fall"].iter().any(|key| info[*key] == name)
    };
    let essential = |name: &str| {
        let info = info_at(name);
        ["ruler", "exalt", "term", "face", "dayTrip", "nightTrip", "partTrip"].iter()
            .any(|key| info[*key] == name)
    };
    let rulers = [lord(frame.point("Sun").lon), lord(frame.point("Moon").lon)];
    let listing = |names: &[&str], pred: &dyn Fn(&str) -> bool| -> Vec<String> {
        names.iter().filter(|name| pred(name)).map(|name| (*name).to_string()).collect()
    };
    let applying = |light: &str| ["Mars", "Saturn"].iter().any(|malefic| {
        let a = frame.point(light);
        let b = frame.point(malefic);
        let signed = norm(a.lon - b.lon + 180.0) - 180.0;
        let rate = (a.speed - b.speed) * if signed >= 0.0 { 1.0 } else { -1.0 };
        [(0.0, 10.0), (90.0, 7.0), (180.0, 10.0)].iter().any(|(angle, orb)| {
            let offset = signed.abs() - angle;
            offset.abs() <= *orb && offset * rate < 0.0
        })
    });
    Ok(json!([
        {"id":1,"test":"太阳在果宫","planets":listing(&["Sun"], &|p| cadent.contains(&house(p)))},
        {"id":2,"test":"月亮在果宫","planets":listing(&["Moon"], &|p| cadent.contains(&house(p)))},
        {"id":3,"test":"日、月、金、木在地平线下","planets":listing(&["Sun","Moon","Venus","Jupiter"], &|p| (2..=6).contains(&house(p)))},
        {"id":4,"test":"火、土在角宫或续宫","planets":listing(&["Mars","Saturn"], &|p| [1,2,4,5,7,8,10,11].contains(&house(p)))},
        {"id":5,"test":"金、木在果宫","planets":listing(&["Venus","Jupiter"], &|p| cadent.contains(&house(p)))},
        {"id":6,"test":"日月定位星在果宫","planets":listing(&rulers, &|p| cadent.contains(&house(p)))},
        {"id":7,"test":"日月定位星落或陷","planets":listing(&rulers, &debilitated)},
        {"id":8,"test":"日月定位星游走","planets":listing(&rulers, &|p| !essential(p) && !debilitated(p))},
        {"id":9,"test":"日或月入相位火、土","planets":listing(&["Sun","Moon"], &applying)}
    ]))
}

fn considerations(frame: &Frame, params: &Value, natal: &Value, hour: &str) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let asc = frame.point("Asc").lon;
    let moon = frame.point("Moon");
    let lord1 = lord(asc);
    let lord7 = lord(frame.cusps[6]);
    let info = dignity.info(SIGN_NAMES[sign(asc)], norm(asc) % 30.0);
    let related = hour == lord1 || ["dayTrip", "nightTrip", "partTrip"].iter().any(|key| info[*key] == hour)
        || hour == "Mercury" || lord1 == "Mercury"
        || ((hour == "Sun" && lord1 == "Mars") || (hour == "Mars" && lord1 == "Sun"))
        || ((hour == "Venus" && lord1 == "Jupiter") || (hour == "Jupiter" && lord1 == "Venus"));
    let left = 30.0 - norm(moon.lon) % 30.0;
    let days = left / moon.speed.max(1e-6);
    let void = SEVEN.into_iter().filter(|name| *name != "Moon").all(|name| {
        let other = frame.point(name);
        let start = norm(moon.lon - other.lon + 180.0) - 180.0;
        let moved = left - other.speed * days;
        [0.0, 60.0, 90.0, 120.0, 180.0].into_iter().all(|angle| {
            let target_found = |target| { let gap = norm(target - start); gap > 1e-9 && gap <= moved };
            !target_found(angle) && !(angle > 0.0 && angle < 180.0 && target_found(-angle))
        })
    });
    let hsys = horosa_ephe::chart_parameters::house_system(params.get("hsys"));
    let ahead = if hsys == 0 || hsys == 24 { 0.0 } else { 5.0 };
    let saturn_house = house_of(norm(frame.point("Saturn").lon + ahead), &frame.cusps);
    let sun_gap = distance(frame.point(lord1).lon, frame.point("Sun").lon);
    let radii = |name: &str| match name { "Sun"=>7.5, "Moon"=>6.0, "Mercury"=>3.5,
        "Venus"=>4.0, "Mars"=>3.5, "Jupiter"=>4.5, "Saturn"=>4.5, _=>0.0 };
    let afflicted = ["Mars", "Saturn"].into_iter().any(|malefic| {
        if lord7 == malefic { return false; }
        let orb = 8.5_f64.max(radii(lord7) + radii(malefic));
        let gap = distance(frame.point(lord7).lon, frame.point(malefic).lon);
        [0.0_f64, 90.0, 180.0].into_iter().any(|angle| (gap - angle).abs() <= orb)
    });
    let mars_gap = distance(frame.point("Mars").lon, frame.cusps[6]);
    let hits = [!related, norm(asc)%30.0 < 3.0, norm(asc)%30.0 > 27.0, norm(moon.lon)%30.0 > 27.0,
        (195.0..225.0).contains(&norm(moon.lon)), void, saturn_house == 1, saturn_house == 7,
        lord1 != "Sun" && sun_gap > 17.0/60.0 && sun_gap < 8.5,
        [3,6,9,12].contains(&house_of(frame.point(lord7).lon, &frame.cusps)), afflicted,
        frame.point(lord7).speed < 0.0,
        [0.0_f64,90.0,180.0].into_iter().any(|angle| (mars_gap-angle).abs() <= 1.5)];
    let labels = ["行星时主与上升无关联", "上升不足 3°", "上升过 27°", "月亮过 27°", "月亮在燃烧之路", "月亮空亡",
        "土星在第 1 宫", "土星在第 7 宫", "上升主在日旁", "七宫主在果宫", "七宫主受火土", "七宫主逆行",
        "火星临七宫头(合、刑、冲 1.5° 内)"];
    Ok(json!(labels.into_iter().zip(hits).enumerate().map(|(i, (test, hit))|
        json!({"id":i+1,"test":test,"hit":hit})).collect::<Vec<_>>()))
}

fn topics(frame: &Frame, params: &Value, natal: &Value, day_lord: &str, hour_lord: &str, syzygy: Option<&Value>) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let fortune = natal["chart"]["objects"].as_array().and_then(|objects| objects.iter()
        .find(|p| p["id"] == "Pars Fortuna")).and_then(|p| p["lon"].as_f64())
        .ok_or("盘面细节缺少福点")?;
    let index = |name: &str| SEVEN.iter().position(|candidate| *candidate == name);
    let day_index = index(day_lord).ok_or("盘面细节日主星无效")?;
    let hour_index = index(hour_lord).ok_or("盘面细节时主星无效")?;
    let lon = |name: &str| frame.point(name).lon;
    let asc = lon("Asc");
    let mc = lon("MC");
    let info = |value: f64| dignity_at(&dignity, params, value);
    let score = |points: &[f64], with_face: bool, counted: bool| {
        let mut scores = [0i32; 7];
        for &point in points {
            let dignities = info(point);
            for (key, weight) in [("ruler",5), ("exalt",4), ("term",2),
                ("dayTrip",3), ("nightTrip",3), ("partTrip",3)] {
                if let Some(i) = dignities[key].as_str().and_then(index) {
                    scores[i] += if counted { 1 } else { weight };
                }
            }
            if with_face && !counted {
                if let Some(i) = dignities["face"].as_str().and_then(index) { scores[i] += 1; }
            }
        }
        scores
    };
    let lord_at = |value: f64| lon(lord(value));
    let house_lord = |house: usize| lord_at(frame.cusps[house-1]);
    let lot = |first: f64, second: f64, flip: bool| {
        if flip && !day { norm(asc + second - first) } else { norm(asc + first - second) }
    };
    let classic = params["variant"] == "classic";
    let (children, travel, work, friends, enemies, siblings, mother, union, fortune, spirit) = if classic {
        (0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0)
    } else {
        (lot(lon("Jupiter"),lon("Saturn"),true), lot(frame.cusps[8],house_lord(9),false),
         lot(mc,lon("Sun"),false), lot(lon("Moon"),lon("Mercury"),false),
         lot(frame.cusps[11],house_lord(12),false), lot(lon("Saturn"),lon("Jupiter"),true),
         lot(lon("Venus"),lon("Moon"),true), lot(lon("Venus"),lon("Saturn"),false),
         fortune,norm(2.0*asc-fortune))
    };
    let syzygy_sun = syzygy.and_then(|v| v["sunLon"].as_f64()).unwrap_or_else(|| lon("Sun"));
    let syzygy_moon = syzygy.and_then(|v| v["moonLon"].as_f64()).unwrap_or_else(|| lon("Moon"));
    let chart_points = [lon("Sun"),lon("Moon"),asc,syzygy_moon];
    let mut ezra = score(&[chart_points[0],chart_points[1],chart_points[2],chart_points[3],fortune],true,false);
    let house_points = [12,6,3,9,7,1,10,4,5,11,8,2];
    let hsys = horosa_ephe::chart_parameters::house_system(params.get("hsys"));
    let ahead = if hsys == 0 || hsys == 24 { 0.0 } else { 5.0 };
    for (i,name) in SEVEN.iter().enumerate() {
        ezra[i] += house_points[house_of(norm(lon(name)+ahead),&frame.cusps)-1];
    }
    ezra[day_index] += 7;
    ezra[hour_index] += 6;
    let trip_key = if day { "dayTrip" } else { "nightTrip" };
    let mut current = Vec::new();
    for point in [lon("Sun"),lon("Moon"),asc,mc,norm(mc+180.0),norm(asc+180.0)] {
        let data = info(point);
        let star = data[trip_key].as_str().filter(|s| index(s).is_some()).ok_or("盘面细节三分主无效")?;
        current.push(lon(star));
    }
    current.extend([lord_at(syzygy_sun),fortune,spirit]);
    let mut moon = score(&[lon("Moon")],false,true);
    if let Some(i) = info(lon("Moon"))["partTrip"].as_str().and_then(index) { moon[i] += 2; }
    let mut objects = [0;7];
    for (i,name) in SEVEN.iter().enumerate() {
        let data = info(lon(name));
        objects[i] = score(&[lon(name)],true,false)[i]
            - if data["exile"] == *name { 5 } else { 0 }
            - if data["fall"] == *name { 4 } else { 0 };
    }
    let mut siblings_points = vec![house_lord(3)];
    if let Some(star) = info(lon("Mars"))["partTrip"].as_str().filter(|s| index(s).is_some()) {
        siblings_points.push(lon(star));
    }
    siblings_points.extend([siblings,siblings]);
    let tables = [
        score(&[lon("Moon"),lon("Mercury"),asc],true,false), ezra, score(&current,true,false),
        score(&[house_lord(5),lord_at(lon("Venus")),lord_at(lon("Jupiter")),children,children],true,false),
        score(&[house_lord(9),lon("Mars"),travel],true,false),
        score(&[lon("Sun"),house_lord(10),work],false,false),
        score(&[house_lord(11),lon("Venus"),friends],false,false),
        score(&[lon("Saturn"),house_lord(12),enemies,enemies],false,false),
        score(&siblings_points,true,false), score(&[house_lord(10),lon("Venus"),mother,mother],true,false),
        score(&[lon("Moon"),house_lord(7),lon("Venus"),union],true,false),
        score(&[lon("Mercury")],false,true), score(&[asc],false,true), moon,
        score(&chart_points,true,false), score(&chart_points,true,false),
        score(&[house_lord(2),lord_at(lon("Jupiter"))],true,false),
        score(&[house_lord(10),lord_at(lon("Sun"))],true,false), objects,
    ];
    let names = ["灵魂","全盘(加宫位与日时主)","主导星","子女","旅行","职业","朋友","仇敌","手足","母亲",
        "姻缘","水星","上升","月亮","全盘","灵魂(全盘)","财产","事业","各星自身"];
    Ok(json!(tables.into_iter().enumerate().map(|(i,scores)| {
        let top = *scores.iter().max().unwrap();
        let map: serde_json::Map<String,Value> = SEVEN.iter().enumerate().map(|(j,name)| ((*name).into(),json!(scores[j]))).collect();
        let winners: Vec<_> = SEVEN.iter().enumerate().filter_map(|(j,name)| (scores[j]==top).then_some(*name)).collect();
        json!({"id":i+1,"topic":names[i],"scores":map,"winners":winners})
    }).collect::<Vec<_>>()))
}

pub(super) fn calculate(frame: &Frame, params: &Value, natal: &Value, hour: Option<&str>, day: Option<&str>, syzygy: Option<&Value>, ep: &horosa_ephe::EphemerisSession) -> Result<Value, String> {
    if params["detailTable"] == "perfections" {
        return perfections::calculate(frame, params, ep);
    }
    let points = bindhu(frame,params,natal)?;
    let accidental = accidental::calculate(frame,params,natal,ep)?;
    let geniture = accidental["geniture"].as_str().ok_or("盘面细节缺少命主星")?;
    let lons = SEVEN.map(|name| frame.point(name).lon);
    let temperament = temperament::calculate(frame.point("Asc").lon, &frame.cusps, &lons, geniture, params["variant"] == "classic")?;
    let mut result = json!({"birth":frame.birth,
        "faces":if params["detailFaces"] == "element" {"element"} else {"chaldean"},
        "variant":if params["variant"] == "classic" {"classic"} else {"improved"},
        "day":natal["isDiurnal"],"dayLord":day.ok_or("盘面细节缺少日主星")?,
        "hourLord":hour.ok_or("盘面细节缺少时主星")?,
        "dispositors":dispositors(frame),"eminence":eminence(frame,natal)?,"anatomy":anatomy(frame),
        "stats":stats(frame,&points),"cuspAspects":cusp_aspects(frame,&points),"starAspects":star_aspects(frame,&points,ep),"sect":sect(frame,params,natal)?,
        "hellenistic":hellenistic(frame,params,natal)?,"slavery":slavery(frame,params,natal)?,
        "considerations":considerations(frame,params,natal,hour.ok_or("盘面细节缺少时主星")?)?,
        "persian":persian(frame,params,natal)?,"receptions":receptions(frame,params,natal)?,
        "relations":relations(frame,params,natal)?,
        "topics":topics(frame,params,natal,day.ok_or("盘面细节缺少日主星")?,hour.ok_or("盘面细节缺少时主星")?,syzygy)?,
        "patterns":super::chart_detail_patterns::calculate(frame,natal)?,"degrees":degrees::calculate(frame,params,natal,&points)?,
        "midpoints":midpoints::calculate(frame,params,&points,ep)?,
        "hourAspects":hours::calculate(frame,params,ep)?,
        "inMundo":mundo::calculate(frame,params,&points,ep)?,
        "accidental":accidental,"temperament":temperament,
        "sunPhases":sun_phases::calculate(frame,ep)?,
        "planetDetails":planets::calculate(frame,params,ep)?,
        "crisis":lunar_dates::crisis(frame,ep)?,
        "fertility":lunar_dates::fertility(frame,ep)?,
        "lunarDays":lunar_days::calculate(frame,params,ep)?,
        "hyleg":hyleg::calculate(frame,params,natal,syzygy,ep)?,
        "astrodynes":astrodynes::calculate(frame,ep),
        "bindhu":points});
    result["perfections"] = perfections::calculate(frame, params, ep)?["perfections"].clone();
    Ok(result)
}
