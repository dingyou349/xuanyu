//! Original Greek/Arabic lot formulas and request-local PerChart variants.
use serde_json::{json, Value};
use std::collections::BTreeMap;

pub const LOT_IDS: [&str; 33] = [
    "Pars Spirit",
    "Pars Faith",
    "Pars Substance",
    "Pars Wedding [Male]",
    "Pars Wedding [Female]",
    "Pars Sons",
    "Pars Father",
    "Pars Mother",
    "Pars Brothers",
    "Pars Diseases",
    "Pars Death",
    "Pars Travel",
    "Pars Friends",
    "Pars Enemies",
    "Pars Saturn",
    "Pars Jupiter",
    "Pars Mars",
    "Pars Venus",
    "Pars Mercury",
    "Pars Horsemanship",
    "Pars Life",
    "Pars Radix",
    "Pars Eros",
    "Pars Necessity",
    "Pars Courage",
    "Pars Victory",
    "Pars Nemesis",
    "Pars Basis",
    "Pars Exaltation",
    "Pars Sons Valens",
    "Pars Daughters",
    "Pars Praxis",
    "Pars Wedding Dorothean",
];

const SIGNS: [&str; 12] = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
];
const RULERS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
const HERMETIC: [&str; 6] = [
    "Pars Spirit",
    "Pars Eros",
    "Pars Necessity",
    "Pars Courage",
    "Pars Victory",
    "Pars Nemesis",
];

fn norm(value: f64) -> f64 {
    value.rem_euclid(360.0)
}
fn distance(a: f64, b: f64) -> f64 {
    ((b - a + 180.0).rem_euclid(360.0) - 180.0).abs()
}

// PerChart's switches deliberately use different Python contracts. In
// particular str(1.0) is "1.0", while tuple membership treats 1.0 == 1.
fn python_str(value: &Value) -> String {
    match value {
        Value::String(value) => value.clone(),
        Value::Bool(true) => "True".into(),
        Value::Bool(false) => "False".into(),
        Value::Null => "None".into(),
        _ => value.to_string(),
    }
}
fn string_on(value: Option<&Value>) -> bool {
    value
        .map(|v| matches!(python_str(v).as_str(), "1" | "true" | "True"))
        .unwrap_or(false)
}
fn string_off(value: Option<&Value>) -> bool {
    value
        .map(|v| matches!(python_str(v).as_str(), "0" | "false" | "False"))
        .unwrap_or(false)
}
fn doc_on(value: Option<&Value>) -> bool {
    match value {
        Some(Value::Bool(flag)) => *flag,
        Some(Value::Number(number)) => number.as_f64() == Some(1.0),
        Some(Value::String(text)) => matches!(text.as_str(), "1" | "true" | "True"),
        _ => false,
    }
}
fn truthy(value: Option<&Value>) -> bool {
    match value {
        None | Some(Value::Null) => false,
        Some(Value::Bool(flag)) => *flag,
        Some(Value::Number(number)) => number.as_f64() != Some(0.0),
        Some(Value::String(text)) => !text.is_empty(),
        Some(Value::Array(values)) => !values.is_empty(),
        Some(Value::Object(values)) => !values.is_empty(),
    }
}
fn python_float(value: Option<&Value>) -> Option<f64> {
    match value? {
        Value::Number(number) => number.as_f64(),
        Value::Bool(flag) => Some(if *flag { 1.0 } else { 0.0 }),
        Value::String(text) if !text.is_empty() => parse_python_float(text),
        _ => None,
    }
}

fn parse_python_float(raw: &str) -> Option<f64> {
    // The original Python runtime uses Unicode 14 decimal digits and permits
    // separators between digits in decimal/scientific strings. Rust's parser
    // alone rejects these valid request values.
    const DIGIT_ZEROS: [u32; 66] = [
        0x30, 0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66,
        0xde6, 0xe50, 0xed0, 0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
        0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50, 0xabf0,
        0xff10, 0x104a0, 0x10d30, 0x11066, 0x110f0, 0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0,
        0x11650, 0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x16a60, 0x16ac0,
        0x16b50, 0x1d7ce, 0x1d7d8, 0x1d7e2, 0x1d7ec, 0x1d7f6, 0x1e140, 0x1e2f0, 0x1e950, 0x1fbf0,
    ];
    let input: String = raw
        .trim()
        .chars()
        .map(|ch| {
            let cp = ch as u32;
            DIGIT_ZEROS
                .iter()
                .find(|zero| cp >= **zero && cp < **zero + 10)
                .map(|zero| char::from(b'0' + (cp - *zero) as u8))
                .unwrap_or(ch)
        })
        .collect();
    let bytes = input.as_bytes();
    for (index, byte) in bytes.iter().enumerate() {
        if *byte == b'_'
            && (index == 0
                || index + 1 == bytes.len()
                || !bytes[index - 1].is_ascii_digit()
                || !bytes[index + 1].is_ascii_digit())
        {
            return None;
        }
    }
    input.replace('_', "").parse().ok()
}

struct Chart<'a> {
    data: &'a Value,
}
impl<'a> Chart<'a> {
    fn new(data: &'a Value) -> Self {
        Self { data }
    }
    fn list(&self, key: &str) -> Option<&Vec<Value>> {
        self.data
            .get(key)
            .or_else(|| self.data.get("chart")?.get(key))?
            .as_array()
    }
    fn object(&self, id: &str) -> Result<&Value, String> {
        let list = if id.starts_with("House") {
            self.list("houses")
        } else if ["Asc", "MC", "Desc", "IC"].contains(&id) {
            self.list("angles").or_else(|| self.list("objects"))
        } else {
            self.list("objects")
        };
        list.and_then(|items| items.iter().find(|point| point["id"] == id))
            .ok_or_else(|| format!("Western lots require source chart object {id}"))
    }
    fn lon(&self, id: &str) -> Result<f64, String> {
        self.object(id)?["lon"]
            .as_f64()
            .filter(|value| value.is_finite())
            .ok_or_else(|| format!("Western lot source object {id} has no finite longitude"))
    }
    fn latitude(&self) -> Result<f64, String> {
        self.data["geo"]["lat"]
            .as_f64()
            .or_else(|| self.data["lat"].as_f64())
            .or_else(|| self.data["chart"]["geo"]["lat"].as_f64())
            .filter(|value| value.is_finite() && (-90.0..=90.0).contains(value))
            .ok_or_else(|| "Western lots require the chart's numeric geographical latitude".into())
    }
    fn geometric_day(&self) -> Result<bool, String> {
        let sun = self.object("Sun")?;
        let (sun_ra, sun_decl) = eq_coords(self.lon("Sun")?, sun["lat"].as_f64().unwrap_or(0.0));
        let (mc_ra, _) = eq_coords(self.lon("MC")?, 0.0);
        Ok(above_horizon(sun_ra, sun_decl, mc_ra, self.latitude()?))
    }
    fn house(&self, longitude: f64, advance: f64) -> Option<String> {
        // The wire arrays are sorted by longitude. The original HouseList
        // iteration is House1..House12, which matters for overlapping cusps.
        for number in 1..=12 {
            let id = format!("House{number}");
            let house = self.object(&id).ok()?;
            let offset = if house["hsys"] == "Whole Sign" {
                0.0
            } else {
                -advance
            };
            let cusp = house["lon"].as_f64()?;
            let size = house["size"].as_f64().or_else(|| {
                let next = self.lon(&format!("House{}", number % 12 + 1)).ok()?;
                Some(norm(next - cusp))
            })?;
            if norm(longitude - (cusp + offset)) < size {
                return Some(id);
            }
        }
        None
    }
}

/// flatlib.utils.eqCoords uses swe_cotrans with fixed -23.44 degrees. These
/// ecliptic-vector rotations are pure math and do not touch Swiss global state.
fn eq_coords(lon: f64, lat: f64) -> (f64, f64) {
    let (sin_lon, cos_lon) = lon.to_radians().sin_cos();
    let (sin_lat, cos_lat) = lat.to_radians().sin_cos();
    let (sin_eps, cos_eps) = 23.44_f64.to_radians().sin_cos();
    let x = cos_lon * cos_lat;
    let y = sin_lon * cos_lat * cos_eps - sin_lat * sin_eps;
    let z = sin_lon * cos_lat * sin_eps + sin_lat * cos_eps;
    (
        norm(y.atan2(x).to_degrees()),
        z.clamp(-1.0, 1.0).asin().to_degrees(),
    )
}
fn above_horizon(ra: f64, decl: f64, mc_ra: f64, latitude: f64) -> bool {
    let x = decl.to_radians().tan() * latitude.to_radians().tan();
    let ad = if x >= 1.0 {
        90.0
    } else if x <= -1.0 {
        -90.0
    } else {
        x.asin().to_degrees()
    };
    distance(mc_ra, ra) <= 90.0 + ad + 0.0003
}

fn triple(id: &str, day: bool, doc: bool) -> Option<[&'static str; 3]> {
    let (a, b, c) = match id {
        "Pars Fortuna" => ("Sun", "Moon", "Asc"),
        "Pars Spirit" => ("Moon", "Sun", "Asc"),
        "Pars Faith" => ("Moon", "Mercury", "Asc"),
        "Pars Substance" => return Some(["$RHouse2", "House2", "Asc"]),
        "Pars Wedding [Male]" => {
            if !doc || day {
                return Some(["Saturn", "Venus", "Asc"]);
            }
            return Some(["Venus", "Saturn", "Asc"]);
        }
        "Pars Wedding [Female]" => {
            if !doc || day {
                return Some(["Venus", "Saturn", "Asc"]);
            }
            return Some(["Saturn", "Venus", "Asc"]);
        }
        "Pars Sons" if doc => return Some(["Jupiter", "Saturn", "Asc"]),
        "Pars Sons" => ("Jupiter", "Saturn", "Asc"),
        "Pars Father" => ("Sun", "Saturn", "Asc"),
        "Pars Mother" => ("Venus", "Moon", "Asc"),
        "Pars Brothers" => return Some(["Saturn", "Jupiter", "Asc"]),
        "Pars Diseases" if doc => ("Mars", "Saturn", "Asc"),
        "Pars Diseases" => ("Saturn", "Mars", "Asc"),
        "Pars Death" => return Some(["Moon", "House8", "Saturn"]),
        "Pars Travel" => return Some(["$RHouse9", "House9", "Asc"]),
        "Pars Friends" if doc => ("Mercury", "Moon", "Asc"),
        "Pars Friends" => return Some(["Moon", "Mercury", "Asc"]),
        "Pars Enemies" => return Some(["$RHouse12", "House12", "Asc"]),
        "Pars Saturn" | "Pars Nemesis" => ("Saturn", "Pars Fortuna", "Asc"),
        "Pars Jupiter" | "Pars Victory" => ("Pars Spirit", "Jupiter", "Asc"),
        "Pars Mars" | "Pars Courage" => ("Mars", "Pars Fortuna", "Asc"),
        "Pars Venus" => ("Pars Spirit", "Venus", "Asc"),
        "Pars Mercury" | "Pars Necessity" => ("Mercury", "Pars Fortuna", "Asc"),
        "Pars Horsemanship" => ("Saturn", "Moon", "Asc"),
        "Pars Life" => return Some(["Syzygy", "Moon", "Asc"]),
        "Pars Radix" => return Some(["Moon", "Syzygy", "Asc"]),
        "Pars Eros" => ("Pars Spirit", "Venus", "Asc"),
        "Pars Sons Valens" => ("Jupiter", "Mercury", "Asc"),
        "Pars Daughters" => ("Jupiter", "Venus", "Asc"),
        "Pars Praxis" => ("Mercury", "Mars", "Asc"),
        "Pars Wedding Dorothean" => ("Sun", "Venus", "Asc"),
        _ => return None,
    };
    Some(if day { [a, b, c] } else { [b, a, c] })
}

fn object_lon(id: &str, chart: &Chart<'_>, day: bool, doc: bool) -> Result<f64, String> {
    if let Some(point) = id.strip_prefix("$R") {
        let longitude = norm(chart.lon(point)?);
        let index = (longitude / 30.0).floor() as usize % 12;
        return chart.lon(RULERS[index]);
    }
    if id.starts_with("Pars") {
        return part_lon(id, chart, day, doc);
    }
    chart.lon(id)
}
fn formula_lon(abc: [&str; 3], chart: &Chart<'_>, day: bool, doc: bool) -> Result<f64, String> {
    let a = object_lon(abc[0], chart, day, doc)?;
    let b = object_lon(abc[1], chart, day, doc)?;
    let c = object_lon(abc[2], chart, day, doc)?;
    Ok(c + b - a)
}
fn part_lon(id: &str, chart: &Chart<'_>, day: bool, doc: bool) -> Result<f64, String> {
    if id == "Pars Basis" {
        let fortune = norm(part_lon("Pars Fortuna", chart, day, doc)?);
        let spirit = norm(part_lon("Pars Spirit", chart, day, doc)?);
        let arc = norm(spirit - fortune);
        return Ok(chart.lon("Asc")? + arc.min(360.0 - arc));
    }
    if id == "Pars Exaltation" {
        return Ok(chart.lon("Asc")?
            + if day {
                19.0 - chart.lon("Sun")?
            } else {
                33.0 - chart.lon("Moon")?
            });
    }
    formula_lon(
        triple(id, day, doc).ok_or_else(|| format!("No original lot formula for {id}"))?,
        chart,
        day,
        doc,
    )
}

fn relocate(point: &mut Value, longitude: f64) {
    let longitude = norm(longitude);
    point["lon"] = json!(longitude);
    point["signlon"] = json!(longitude % 30.0);
    point["sign"] = json!(SIGNS[(longitude / 30.0).floor() as usize % 12]);
}
fn new_part(id: &str, longitude: f64, house: Option<String>) -> Value {
    let mut point = json!({"id":id,"type":"Arabic Part","lon":0.0,"lat":0.0,"ra":0.0,"decl":0.0,
        "sign":"Aries","signlon":0.0,"azimuth":0.0,"altitudeTrue":0.0,"altitudeAppa":0.0});
    relocate(&mut point, longitude);
    if let Some(house) = house {
        point["house"] = json!(house);
    }
    point
}
fn sign_count(a: f64, b: f64, c: f64) -> f64 {
    let sa = (norm(a) / 30.0).floor() as i64;
    let sb = (norm(b) / 30.0).floor() as i64;
    let sc = (norm(c) / 30.0).floor() as i64;
    (sc + (sb - sa).rem_euclid(12)).rem_euclid(12) as f64 * 30.0 + c.rem_euclid(30.0)
}

/// Return the original getPars array. Constructor and post-topocentric numeric
/// snapshots retain the original order of lot calculations and house assignment.
///
/// `_lotsInitialChart` contains geocentric objects, angles, and the base Swiss
/// houses before custom-house relocation. `_lotsTopoChart` contains current
/// (possibly topocentric/rotated) objects and angles, custom houses before the
/// final Fortuna-house relocation, and Fortuna before lot variants. Each is a
/// `{objects, angles, houses, geo:{lat,lon}}` value. With no staged snapshots the
/// supplied chart is used for both phases, suitable for an unmodified chart.
/// `is_diurnal` is the final PerChart sect decision; formula recursion uses the
/// original geometric decision independently. Fortuna itself remains in the
/// objects collection; this function returns the 33 supplementary lots only.
pub fn compute_western_lots(
    chart: &Value,
    params: &Value,
    is_diurnal: bool,
) -> Result<Value, String> {
    // PerChart tests only for the presence of this key, independent of its value.
    if params.get("needpars").is_some() {
        return Ok(json!([]));
    }
    let initial = Chart::new(chart.get("_lotsInitialChart").unwrap_or(chart));
    let current = Chart::new(chart.get("_lotsTopoChart").unwrap_or(chart));
    let initial_day = initial.geometric_day()?;
    let current_day = current.geometric_day()?;
    let doc = doc_on(params.get("lotsDocReverse"));
    let advance = python_float(params.get("houseCuspAdvance"))
        .filter(|value| [0.0, 1.0, 3.0, 5.0].contains(value))
        .unwrap_or(5.0);
    let south = truthy(params.get("southchart")) && initial.latitude()? < 0.0;
    let topo = string_on(params.get("topocentricMoon"));
    // v3.14 computes the topocentric Moon and its dependent lots before
    // turning a southern chart. Recompute against the unturned geometry, then
    // rotate the resulting lots together with the rest of the chart.
    let topo_unturned = if topo && south {
        let mut snapshot = current.data.clone();
        for name in ["objects", "angles", "houses"] {
            if let Some(points) = snapshot[name].as_array_mut() {
                for point in points {
                    if let Some(lon) = point["lon"].as_f64() { relocate(point, lon + 180.0); }
                }
            }
        }
        Some(snapshot)
    } else { None };
    let topo_chart = Chart::new(topo_unturned.as_ref().unwrap_or(current.data));
    let topo_day = if topo { topo_chart.geometric_day()? } else { current_day };
    let mut parts = Vec::with_capacity(33);
    for id in LOT_IDS {
        let lon = norm(part_lon(id, &initial, initial_day, doc)?);
        let mut part = new_part(id, lon, initial.house(lon, advance));
        if south {
            relocate(&mut part, lon + 180.0);
        }
        if topo {
            let lon = part_lon(id, &topo_chart, topo_day, doc)?;
            relocate(&mut part, lon + if south { 180.0 } else { 0.0 });
        }
        parts.push(part);
    }
    // The original variant method exits if the Fortuna object was not selected.
    // Recursive formulas above still calculate conceptual Fortuna in that case.
    let Ok(pf) = current.object("Pars Fortuna") else {
        return Ok(Value::Array(parts));
    };
    let mut fortune = pf["lon"].as_f64().ok_or("Pars Fortuna has no longitude")?;
    let asc = current.lon("Asc")?;
    let sun = current.lon("Sun")?;
    let moon = current.lon("Moon")?;
    let day_fortune = norm(asc + moon - sun);
    let night_fortune = norm(asc + sun - moon);
    if string_off(params.get("lotReversal")) {
        fortune = day_fortune;
    } else if params["lotFortuneVariant"] == "moonAboveNight" {
        let moon_point = current.object("Moon")?;
        let mc_point = current.object("MC")?;
        if let (Some(ra), Some(decl), Some(mc_ra)) = (
            moon_point["ra"].as_f64(),
            moon_point["decl"].as_f64(),
            mc_point["ra"].as_f64(),
        ) {
            if above_horizon(ra, decl, mc_ra, current.latitude()?) {
                fortune = night_fortune;
            }
        }
    }
    let schmidt = string_off(params.get("hermeticLotsReversal"));
    if schmidt && !is_diurnal {
        for id in HERMETIC {
            let part = parts.iter_mut().find(|point| point["id"] == id).unwrap();
            // The recursive operands are recomputed with chart.isDiurnal(),
            // even though only the outer triple is selected from the day table.
            relocate(
                part,
                formula_lon(triple(id, true, false).unwrap(), &current, current_day, doc)?,
            );
        }
    }
    if params["erosConstruction"] == "valens" {
        let spirit = parts
            .iter()
            .find(|point| point["id"] == "Pars Spirit")
            .unwrap()["lon"]
            .as_f64()
            .unwrap();
        let (eros, necessity) = if is_diurnal || schmidt {
            (asc + spirit - fortune, asc + fortune - spirit)
        } else {
            (asc + fortune - spirit, asc + spirit - fortune)
        };
        relocate(
            parts
                .iter_mut()
                .find(|point| point["id"] == "Pars Eros")
                .unwrap(),
            eros,
        );
        relocate(
            parts
                .iter_mut()
                .find(|point| point["id"] == "Pars Necessity")
                .unwrap(),
            necessity,
        );
    }
    let beams = python_float(params.get("underBeamsOrb")).unwrap_or(17.0);
    let father_alt = string_on(params.get("lotFatherCombustAlt"))
        && distance(sun, current.lon("Saturn")?) < beams;
    if father_alt {
        let jupiter = current.lon("Jupiter")?;
        let mars = current.lon("Mars")?;
        let lon = if is_diurnal {
            asc + jupiter - mars
        } else {
            asc + mars - jupiter
        };
        relocate(
            parts
                .iter_mut()
                .find(|point| point["id"] == "Pars Father")
                .unwrap(),
            lon,
        );
    }
    if params["lotProjection"] == "sign" {
        let mut resolved: BTreeMap<&str, f64> = BTreeMap::new();
        let fortune_is_day = distance(fortune, day_fortune) < 1e-6;
        fortune = if fortune_is_day {
            sign_count(sun, moon, asc)
        } else {
            sign_count(moon, sun, asc)
        };
        resolved.insert("Pars Fortuna", norm(fortune));
        // LIST_PARS already begins with Spirit; preserve its source order while
        // resolving Spirit/Fortuna before the dependent Hermetic lots.
        for (index, id) in LOT_IDS.iter().enumerate() {
            let use_day = is_diurnal || (schmidt && HERMETIC.contains(id));
            let abc = if params["erosConstruction"] == "valens" && *id == "Pars Eros" {
                Some(if use_day {
                    ["Pars Fortuna", "Pars Spirit", "Asc"]
                } else {
                    ["Pars Spirit", "Pars Fortuna", "Asc"]
                })
            } else if params["erosConstruction"] == "valens" && *id == "Pars Necessity" {
                Some(if use_day {
                    ["Pars Spirit", "Pars Fortuna", "Asc"]
                } else {
                    ["Pars Fortuna", "Pars Spirit", "Asc"]
                })
            } else if father_alt && *id == "Pars Father" {
                Some(if is_diurnal {
                    ["Mars", "Jupiter", "Asc"]
                } else {
                    ["Jupiter", "Mars", "Asc"]
                })
            } else {
                triple(id, use_day, doc)
            };
            if let Some(abc) = abc {
                let operand = |name: &str| -> Result<f64, String> {
                    if let Some(value) = resolved.get(name) {
                        return Ok(*value);
                    }
                    if name == "Pars Fortuna" {
                        return Ok(fortune);
                    }
                    object_lon(name, &current, current_day, doc)
                };
                let lon = norm(sign_count(
                    operand(abc[0])?,
                    operand(abc[1])?,
                    operand(abc[2])?,
                ));
                relocate(&mut parts[index], lon);
                resolved.insert(id, lon);
            } else {
                let lon = parts[index]["lon"].as_f64().unwrap();
                relocate(&mut parts[index], (lon / 30.0).floor() * 30.0);
            }
        }
    }
    Ok(Value::Array(parts))
}


#[cfg(test)]
mod tests {
    use super::*;

    fn oracle() -> &'static Value {
        static DATA: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
        DATA.get_or_init(|| {
            use sha2::{Digest,Sha256};
            let old=include_bytes!("../test-data/western-lots-oracle.json");
            let current=include_bytes!("../test-data/western-lots-current-source-oracle.json");
            assert_eq!(format!("{:x}",Sha256::digest(old)),"df2bd8edc921e939fef741f5989e7dd5f6f48bc61aef75b1c5c83147cea40853");
            assert_eq!(format!("{:x}",Sha256::digest(current)),"5725314d45862fcf5307195ad510f9f79b64d1dca9b0bc5adc073dfb21476905");
            let mut old:Value=serde_json::from_slice(old).unwrap();let current:Value=serde_json::from_slice(current).unwrap();
            for key in ["cases","rejectedCases"] {
                let a=old[key].as_array().unwrap();let b=current[key].as_array().unwrap();assert_eq!(a.len(),b.len());
                for (a,b) in a.iter().zip(b) {assert_eq!(a["id"],b["id"]);assert_eq!(a["params"],b["params"]);}
                old[key]=current[key].clone();
            }
            // Preserve all 240 independent synthetic formula boundaries and exact
            // lexical/Unicode probes. The new capture is actual PerChart only.
            assert_eq!(old["cases"].as_array().unwrap().len(),713);
            assert_eq!(old["boundaryCases"].as_array().unwrap().len(),240);
            old
        })
    }

    fn assert_source(actual: &Value, expected: &Value, path: &str) {
        match (actual, expected) {
            (Value::Number(a), Value::Number(b)) => {
                assert!(
                    (a.as_f64().unwrap() - b.as_f64().unwrap()).abs() <= 1e-8,
                    "{path}: actual={a}, expected={b}"
                );
            }
            (Value::Array(a), Value::Array(b)) => {
                assert_eq!(a.len(), b.len(), "{path}: array length");
                for (i, (x, y)) in a.iter().zip(b).enumerate() {
                    assert_source(x, y, &format!("{path}[{i}]"));
                }
            }
            (Value::Object(a), Value::Object(b)) => {
                assert_eq!(
                    a.len(),
                    b.len(),
                    "{path}: field count: actual={a:?}, expected={b:?}"
                );
                for (key, value) in b {
                    assert!(a.contains_key(key), "{path}: missing {key}");
                    assert_source(&a[key], value, &format!("{path}.{key}"));
                }
            }
            _ => assert_eq!(actual, expected, "{path}"),
        }
    }

    #[test]
    fn source_cold_perchart_all_lots_options_houses_and_initial_fields() {
        for case in oracle()["cases"].as_array().unwrap() {
            let id = case["id"].as_str().unwrap();
            let result = compute_western_lots(
                &case["chart"],
                &case["params"],
                case["isDiurnal"].as_bool().unwrap(),
            )
            .unwrap_or_else(|error| panic!("{id}: {error}"));
            assert_source(&result, &case["expected"], id);
        }
    }

    #[test]
    fn source_formula_boundaries_recursive_sign_projection_and_combust_strictness() {
        for case in oracle()["boundaryCases"].as_array().unwrap() {
            let id = case["id"].as_str().unwrap();
            let result = compute_western_lots(
                &case["chart"],
                &case["params"],
                case["isDiurnal"].as_bool().unwrap(),
            )
            .unwrap_or_else(|error| panic!("{id}: {error}"));
            assert_source(&result, &case["expected"], id);
        }
    }

    #[test]
    fn source_optional_float_lexical_unicode_and_nonfinite_contract() {
        for row in oracle()["floatParsing"].as_array().unwrap() {
            let actual = python_float(Some(&row[0]));
            match row[1].as_str().unwrap() {
                "none" => assert!(actual.is_none(), "input={}, actual={actual:?}", row[0]),
                "nan" => assert!(actual.unwrap().is_nan(), "input={}", row[0]),
                "positiveInf" => assert_eq!(actual, Some(f64::INFINITY), "input={}", row[0]),
                "negativeInf" => assert_eq!(actual, Some(f64::NEG_INFINITY), "input={}", row[0]),
                "finite" => assert_eq!(
                    actual.unwrap().to_bits(),
                    row[2].as_f64().unwrap().to_bits(),
                    "input={}",
                    row[0]
                ),
                kind => panic!("Unknown source float kind {kind}"),
            }
        }
    }

    #[test]
    fn source_required_objects_fail_and_needpars_key_skips_calculation() {
        let data = oracle();
        let base = data["cases"]
            .as_array()
            .unwrap()
            .iter()
            .find(|case| case["id"] == "default-12")
            .unwrap();
        for case in data["rejectedCases"].as_array().unwrap() {
            let selected = case["params"]["objlists"].as_array().unwrap();
            let mut chart = base["chart"].clone();
            for context in ["_lotsInitialChart", "_lotsTopoChart"] {
                chart[context]["objects"]
                    .as_array_mut()
                    .unwrap()
                    .retain(|point| {
                        selected.contains(&point["id"])
                            || point["id"] == "Sun"
                            || point["id"] == "Moon"
                    });
            }
            let result = std::panic::catch_unwind(|| {
                compute_western_lots(
                    &chart,
                    &case["params"],
                    base["isDiurnal"].as_bool().unwrap(),
                )
            });
            let error = result
                .expect("missing source data must not panic")
                .expect_err("must not invent missing source objects");
            assert!(
                error.contains(case["message"].as_str().unwrap().trim_matches('\'')),
                "{}: {error}",
                case["id"]
            );
        }
        for value in [
            json!(null),
            json!(false),
            json!(true),
            json!(0),
            json!(1),
            json!("bad"),
        ] {
            assert_eq!(
                compute_western_lots(&json!({}), &json!({"needpars":value}), false).unwrap(),
                json!([])
            );
        }
        assert!(
            std::panic::catch_unwind(|| compute_western_lots(&json!({}), &json!({}), false))
                .unwrap()
                .is_err()
        );
    }
}
