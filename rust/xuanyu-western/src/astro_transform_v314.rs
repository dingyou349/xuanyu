//! v3.14 transform charts. Formula coordinates and physical coordinates have
//! separate lifecycles; neither is a substitute for a newly computed radix.
use super::*;
use xuanyu_ephe::{EphemerisSession, EQUATORIAL, SWIEPH};
use std::collections::BTreeMap;

const TEN: [&str; 10] = HOUSE_PLANETS;
const KINDS: [&str; 33] = [
    "inverted",
    "sunRise",
    "superimposed",
    "antiscia",
    "contraAntiscia",
    "decanate",
    "novien",
    "vertical",
    "nodeHouses",
    "geodeticLong",
    "geodeticRa",
    "localityArmc",
    "localityMc",
    "planetCentered",
    "planetNodes",
    "planetNodesSouth",
    "perihelion",
    "aphelion",
    "secondFocus",
    "analogLatitude",
    "analogRightAscension",
    "analogDeclination",
    "analogDeclinationFold",
    "analogDeclinationBack",
    "analogAzimuth",
    "analogAzimuthLocal",
    "analogAltitude",
    "housePlacidus",
    "houseRegiomontanus",
    "houseCampanus",
    "houseTopocentric",
    "persona",
    "epoch",
];

fn number(v: &Value, key: &str) -> Result<f64, String> {
    v[key]
        .as_f64()
        .filter(|n| n.is_finite())
        .ok_or_else(|| format!("变换盘缺少 {key}"))
}
fn body(id: &str) -> Option<i32> {
    TEN.iter().position(|name| *name == id).map(|n| n as i32)
}
fn arc(a: f64, b: f64) -> f64 {
    norm(a - b + 180.) - 180.
}
fn relocate(point: &mut Value, lon: f64) {
    let lon = norm(lon);
    point["lon"] = json!(lon);
    point["sign"] = json!(SIGNS[(lon / 30.) as usize]);
    point["signlon"] = json!(lon % 30.);
}
fn refresh_point_antiscias(point: &mut Value) -> Result<(), String> {
    let lon = number(point, "lon")?;
    // Preserve flatlib's evaluation order: 360 - lon + 180 rounds differently
    // from 180 - lon on the 0°/180° boundary.
    for (key, value) in [
        ("antisciaPoint", norm(360. - lon + 180.)),
        ("cantisciaPoint", norm(360. - lon)),
    ] {
        point[key] =
            json!({"lon":value,"sign":SIGNS[(value / 30.) as usize],"signlon":value % 30.});
    }
    Ok(())
}

struct Frame {
    jd: f64,
    lat: f64,
    lon: f64,
    eps: f64,
    offset: f64,
    armc: f64,
    asc: f64,
    mc: f64,
    cusps: [f64; 12],
    code: u8,
    lons: BTreeMap<String, f64>,
    lats: BTreeMap<String, f64>,
    speeds: BTreeMap<String, f64>,
}
impl Frame {
    fn tropical(&self, lon: f64) -> f64 {
        norm(lon + self.offset)
    }
    fn display(&self, lon: f64) -> f64 {
        norm(lon - self.offset)
    }
    fn from(chart: &Value, q: &Value) -> Result<Self, String> {
        let points = chart["chart"]["objects"]
            .as_array()
            .ok_or("变换盘缺少星体")?;
        let jd = number(&chart["chart"]["date"], "jd")?;
        let lat = number(&chart["chart"]["geo"], "lat")?;
        let lon = number(&chart["chart"]["geo"], "lon")?;
        let session = EphemerisSession::new(None)?;
        let eps = session.planet(jd, -1, 0)?[0];
        let offset = norm(session.planet(jd, 0, SWIEPH)?[0] - longitude(points, "Sun")?);
        let armc = session.houses(jd, lat, lon, b'O', 0)?.angles[2];
        let mut code = xuanyu_ephe::chart_parameters::HOUSE_SYSTEMS
            [xuanyu_ephe::chart_parameters::house_system(q.get("hsys"))]
        .1;
        // PerChart stores the base system on its chart; custom cusp placement
        // is a separate layer and is frozen before transform reinitialization.
        match xuanyu_ephe::chart_parameters::house_system(q.get("hsys")) {
            8 => code = b'B',
            24 => code = b'W',
            _ => {}
        }
        if [b'P', b'K', b'T', b'G'].contains(&code) && lat.abs() >= 90. - eps {
            code = b'O';
        }
        let houses = chart["chart"]["houses"]
            .as_array()
            .ok_or("变换盘缺少宫头")?;
        let mut cusps = [0.; 12];
        for (index, cusp) in cusps.iter_mut().enumerate() {
            let house = houses
                .iter()
                .find(|h| h["id"] == format!("House{}", index + 1))
                .ok_or("变换盘宫头不完整")?;
            *cusp = number(house, "lon")?;
        }
        let mut lons = BTreeMap::new();
        let mut lats = BTreeMap::new();
        let mut speeds = BTreeMap::new();
        for point in points {
            let id = point["id"].as_str().ok_or("变换盘星体缺编号")?;
            if body(id).is_some() || ["North Node", "South Node"].contains(&id) {
                lons.insert(id.into(), number(point, "lon")?);
                lats.insert(id.into(), number(point, "lat")?);
                speeds.insert(id.into(), point["lonspeed"].as_f64().unwrap_or(0.));
            }
        }
        Ok(Self {
            jd,
            lat,
            lon,
            eps,
            offset,
            armc,
            cusps,
            code,
            asc: longitude(points, "Asc")?,
            mc: longitude(points, "MC")?,
            lons,
            lats,
            speeds,
        })
    }
    fn equ(&self, session: &EphemerisSession, lon: f64, lat: f64) -> [f64; 3] {
        session.transform_coordinates(self.tropical(lon), lat, -self.eps)
    }
    fn horizon(&self, session: &EphemerisSession, lon: f64, lat: f64) -> [f64; 3] {
        session.flatlib_chart_horizontal(self.jd, self.lon, self.lat, self.tropical(lon), lat)
    }
}

struct Options<'a> {
    planet: Option<&'a str>,
    classic: bool,
    shift: bool,
}
impl<'a> Options<'a> {
    fn from(q: &'a Value) -> Self {
        Self {
            planet: q["transformPlanet"]
                .as_str()
                .filter(|name| body(name).is_some()),
            classic: q["transformVariant"] == "classic",
            shift: match &q["transformShift"] {
                Value::String(s) => {
                    ["1", "true", "yes", "on"].contains(&s.trim().to_lowercase().as_str())
                }
                v => crate::western_objects::source_truthy(Some(v)),
            },
        }
    }
}
struct Transform {
    asc: Option<f64>,
    mc: Option<f64>,
    cusps: Option<[f64; 12]>,
    derived: Option<&'static str>,
    physical: bool,
    local: bool,
    natal_horizon: bool,
    offset: f64,
    elements: BTreeMap<String, f64>,
}
fn decanate(lon: f64) -> f64 {
    let sign = (lon / 30.).floor();
    let within = lon % 30.;
    let part = (within / 10.).floor().min(2.);
    norm((sign + 4. * part) * 30. + 3. * (within - 10. * part))
}
fn novien(lon: f64) -> f64 {
    norm(9. * lon - 90.)
}

impl Transform {
    fn new(kind: &str, f: &Frame, o: &Options, s: &EphemerisSession) -> Result<Self, String> {
        let physical = [
            "inverted",
            "sunRise",
            "superimposed",
            "antiscia",
            "contraAntiscia",
            "nodeHouses",
            "geodeticLong",
            "geodeticRa",
            "localityArmc",
            "localityMc",
        ]
        .contains(&kind);
        let local = ["geodeticLong", "geodeticRa", "localityArmc", "localityMc"].contains(&kind);
        let mut t = Self {
            asc: None,
            mc: None,
            cusps: None,
            derived: None,
            physical,
            local,
            natal_horizon: !physical || kind == "nodeHouses",
            offset: 0.,
            elements: BTreeMap::new(),
        };
        match kind {
            "inverted" | "sunRise" | "superimposed" => {
                t.offset = if kind == "inverted" {
                    180.
                } else {
                    norm(
                        f.asc
                            - f.lons[if kind == "sunRise" {
                                "Sun"
                            } else {
                                o.planet.unwrap_or("Sun")
                            }],
                    )
                };
                if kind != "superimposed" || o.shift {
                    t.cusps = Some(f.cusps.map(|lon| norm(lon + t.offset)));
                    if kind == "superimposed" || !o.classic {
                        t.asc = Some(norm(f.asc + t.offset));
                        t.mc = Some(norm(f.mc + t.offset));
                    }
                }
            }
            "decanate" => {
                t.asc = Some(decanate(f.asc));
                t.mc = Some(decanate(f.mc));
            }
            "novien" => {
                let first = novien(f.lons["Moon"]);
                t.cusps = Some(std::array::from_fn(|i| norm(first + 30. * i as f64 - 1e-9)));
                t.derived = Some("equalFromTransform");
                if !o.classic {
                    t.asc = Some(first);
                    t.mc = Some(norm(first + 270.));
                }
            }
            "nodeHouses" => {
                let first = f.lons["North Node"];
                t.cusps = Some(std::array::from_fn(|i| {
                    norm(first - 30. * (i + 1) as f64 + 1e-9)
                }));
                t.derived = Some("equalFromTransform");
                if !o.classic {
                    t.asc = Some(first);
                    t.mc = Some(norm(first - 270.));
                }
            }
            _ if local => {
                let base = norm(
                    30.06305
                        + 46.1016 / 3600. * (f.jd - 2451545.) / 365.25
                        + (f.tropical(f.lons["Sun"]) - f.lon.abs()).abs(),
                );
                let value = if kind.starts_with("geodetic") {
                    norm(f.lon)
                } else {
                    base
                };
                let armc = if ["geodeticRa", "localityMc"].contains(&kind) {
                    s.transform_coordinates(value, 0., -f.eps)[0]
                } else {
                    value
                };
                let sun_dec = s.planet(f.jd, 0, SWIEPH | EQUATORIAL)?[1];
                let houses = s.transform_houses_armc(armc, f.lat, f.eps, f.code, sun_dec)?;
                t.asc = Some(f.display(houses.angles[0]));
                t.mc = Some(f.display(houses.angles[1]));
                t.cusps = Some(houses.cusps.map(|lon| f.display(lon)));
            }
            "planetNodes" | "planetNodesSouth" | "perihelion" | "aphelion" | "secondFocus" => {
                let index = match kind {
                    "planetNodes" => 0,
                    "planetNodesSouth" => 1,
                    "perihelion" => 2,
                    _ => 3,
                };
                for (id, name) in TEN.iter().enumerate().skip(1) {
                    let rows = s.nodes_apsides(
                        f.jd,
                        id as i32,
                        SWIEPH,
                        1 | if kind == "secondFocus" { 256 } else { 0 },
                    )?;
                    t.elements.insert((*name).into(), f.display(rows[index][0]));
                }
                if index < 2 {
                    t.elements.insert(
                        "Moon".into(),
                        f.display(s.planet(f.jd, 10, SWIEPH)?[0] + 180. * index as f64),
                    );
                }
                let sun = if index < 2 {
                    0.
                } else {
                    s.nodes_apsides(f.jd, 14, SWIEPH | 8, 1)?[if index == 2 { 3 } else { 2 }][0]
                };
                t.elements.insert("Sun".into(), f.display(sun));
            }
            _ if kind.starts_with("analog") || kind.starts_with("house") => {
                t.asc = Some(0.);
                t.mc = Some(270.);
                t.cusps = Some(std::array::from_fn(|i| 30. * i as f64));
                t.derived = Some("wholeFromAsc");
            }
            _ => {}
        }
        Ok(t)
    }
    fn vertical(
        f: &Frame,
        s: &EphemerisSession,
        name: &str,
        lon: f64,
        lat: f64,
    ) -> Result<f64, String> {
        if name == "South Node" {
            return Ok(norm(
                Self::vertical(f, s, "North Node", f.lons["North Node"], 0.)? + 180.,
            ));
        }
        if body(name).is_none() && name != "North Node" {
            return Ok(lon);
        }
        let decl = f.equ(s, lon, lat)[1];
        let ratio = decl.to_radians().sin() / f.eps.to_radians().sin();
        if ratio.abs() > 1. {
            return Ok(lon);
        }
        let base = ratio.asin().to_degrees().abs();
        let rising = if let Some(id) = body(name) {
            let row = s.planet(f.jd + 1., id, SWIEPH)?;
            s.transform_coordinates(row[0], row[1], -f.eps)[1].abs() >= decl.abs()
        } else {
            norm(f.tropical(lon) + 90.) < 180.
        };
        Ok(f.display(if decl >= 0. {
            if rising {
                base
            } else {
                180. - base
            }
        } else if rising {
            180. + base
        } else {
            360. - base
        }))
    }
    fn moved(
        &self,
        kind: &str,
        f: &Frame,
        o: &Options,
        s: &EphemerisSession,
        name: &str,
        lon: f64,
        lat: f64,
    ) -> Result<f64, String> {
        let equ = || f.equ(s, lon, lat);
        Ok(norm(match kind {
            "inverted" | "sunRise" | "superimposed" => lon + self.offset,
            "antiscia" => 180. - lon,
            "contraAntiscia" => -lon,
            "decanate" => decanate(lon),
            "novien" => novien(lon),
            "vertical" => Self::vertical(f, s, name, lon, lat)?,
            "planetNodes" | "planetNodesSouth" | "perihelion" | "aphelion" | "secondFocus" => {
                *self.elements.get(name).unwrap_or(&lon)
            }
            "planetCentered" if body(name).is_some() && name != o.planet.unwrap_or("Sun") => {
                let origin = s.planet(
                    f.jd,
                    body(o.planet.unwrap_or("Sun")).unwrap(),
                    SWIEPH | 4096,
                )?;
                let point = s.planet(f.jd, body(name).unwrap(), SWIEPH | 4096)?;
                f.display(
                    (point[1] - origin[1])
                        .atan2(point[0] - origin[0])
                        .to_degrees(),
                )
            }
            "analogLatitude" => lat,
            "analogRightAscension" => equ()[0],
            "analogDeclination" => equ()[1],
            "analogDeclinationFold" => (f.tropical(lon) / 90.).floor() * 90. + equ()[1].abs(),
            "analogDeclinationBack" => {
                [180., 90., 360., 270.][(f.tropical(lon) / 90.) as usize] - equ()[1].abs()
            }
            "analogAzimuth" => f.horizon(s, lon, lat)[0] + 180.,
            "analogAzimuthLocal" => 90. - (f.horizon(s, lon, lat)[0] + 180.),
            "analogAltitude" => f.horizon(s, lon, lat)[1],
            "housePlacidus" | "houseRegiomontanus" | "houseCampanus" | "houseTopocentric" => {
                let code = match kind {
                    "housePlacidus" => b'P',
                    "houseRegiomontanus" => b'R',
                    "houseCampanus" => b'C',
                    _ => b'T',
                };
                30. * (s.house_position(f.armc, f.lat, f.eps, f.tropical(lon), lat, code)? - 1.)
            }
            _ => lon,
        }))
    }
}

fn golden(f: &Frame, o: &Options) -> Value {
    let start = o.planet.and_then(|p| f.lons.get(p)).copied().unwrap_or(0.);
    let mut rows = Vec::new();
    for ratio in [0.381966, 0.618034] {
        for extra in [0., 90., 180., 270.] {
            let lon = norm(start + 360. * ratio + extra);
            let near = TEN
                .iter()
                .filter(|name| arc(f.lons[**name], lon).abs() <= 1.)
                .collect::<Vec<_>>();
            rows.push(json!({"lon":lon,"ratio":ratio,"extra":extra,"near":near}));
        }
    }
    json!(rows)
}
fn rulers(f: &Frame, classic: bool) -> Value {
    let rulers = [
        if classic { "Pluto" } else { "Mars" },
        "Venus",
        "Mercury",
        "Moon",
        "Sun",
        "Mercury",
        "Venus",
        if classic { "Mars" } else { "Pluto" },
        "Jupiter",
        "Saturn",
        "Uranus",
        "Neptune",
    ];
    let co = |index: usize| match index {
        0 => Some(if classic { "Mars" } else { "Pluto" }),
        7 => Some(if classic { "Pluto" } else { "Mars" }),
        8 => Some("Neptune"),
        9 => Some("Uranus"),
        10 => Some("Saturn"),
        11 => Some("Jupiter"),
        _ => None,
    };
    let retro = |index| co(index).filter(|name| *f.speeds.get(*name).unwrap_or(&1.) < 0.);
    json!((0..12).map(|index| {
        let cusp = f.cusps[index]; let following = f.cusps[(index + 1) % 12];
        let width = norm(following - cusp); let sign = (cusp / 30.) as usize; let next = (sign + 1) % 12;
        let within = norm(following - (sign + 1) as f64 * 30.);
        let spans = within < width && within >= 15_f64.min(width / 2.) - 1e-6;
        let in_arc = |lon: f64, start: f64, end: f64| norm(lon - start) < norm(end - start);
        json!({"house":index+1,"ruler":rulers[sign],"rulerRetro":retro(sign),
            "coRuler":rulers[index],"coRulerRetro":retro(index),
            "nextRuler":if spans {Some(rulers[next])} else {None},
            "nextRulerRetro":if spans {retro(next)} else {None},
            "inside":TEN.iter().filter(|n|in_arc(f.lons[**n],cusp,following)).collect::<Vec<_>>(),
            "nearCusp":TEN.iter().filter(|n|in_arc(f.lons[**n],norm(cusp-3.),cusp)).collect::<Vec<_>>()})
    }).collect::<Vec<_>>())
}
fn vertical_rows(f: &Frame) -> Result<Value, String> {
    let s = EphemerisSession::new(None)?;
    Ok(json!(TEN.iter().map(|name| {
        let decl = f.equ(&s, f.lons[*name], f.lats[*name])[1];
        let ratio = decl.to_radians().sin() / f.eps.to_radians().sin();
        if ratio.abs() > 1. { json!({"id":name,"outside":true,"declination":decl}) }
        else { let first = norm(ratio.asin().to_degrees());
            json!({"id":name,"outside":false,"declination":decl,"first":f.display(first),"second":f.display(180.-first)}) }
    }).collect::<Vec<_>>()))
}

fn coordinates(point: &mut Value, f: &Frame, s: &EphemerisSession, lat: f64) -> Result<(), String> {
    let lon = number(point, "lon")?;
    let equ = f.equ(s, lon, lat);
    let hor = f.horizon(s, lon, lat);
    if point.get("ra").is_some() {
        point["ra"] = json!(equ[0]);
        point["decl"] = json!(equ[1]);
    }
    if point.get("azimuth").is_some() {
        point["azimuth"] = json!(hor[0]);
        point["altitudeTrue"] = json!(hor[1]);
        if point.get("altitudeAppa").is_some() {
            point["altitudeAppa"] = json!(hor[2]);
        }
    }
    Ok(())
}

fn place_points(chart: &mut Value, q: &Value) -> Result<(), String> {
    let houses = chart["chart"]["houses"]
        .as_array()
        .ok_or("变换盘缺少宫位")?
        .clone();
    let advance = source_number(q.get("houseCuspAdvance"), 5.);
    // getPars attaches the original house before applying the transform.
    // relocate changes the lot's longitude but does not overwrite that field.
    if let Some(points) = chart["chart"]["objects"].as_array_mut() {
        for point in points.iter_mut() {
            let lon = number(point, "lon")?;
            let house = (1..=12)
                .find_map(|index| {
                    let h = houses.iter().find(|h| h["id"] == format!("House{index}"))?;
                    let offset = if h["hsys"] == "Whole Sign" || h["hsys"] == "Fortuna_Whole" {
                        0.
                    } else {
                        advance
                    };
                    (norm(lon - (h["lon"].as_f64()? - offset)) < h["size"].as_f64()?)
                        .then(|| h["id"].clone())
                })
                .ok_or("变换盘星体无所属宫位")?;
            point["house"] = house;
        }
        apply_orb_overrides(points, q);
        points.sort_by(|a, b| {
            a["lon"]
                .as_f64()
                .unwrap()
                .total_cmp(&b["lon"].as_f64().unwrap())
        });
    }
    Ok(())
}

pub(super) fn refresh(
    chart: &mut Value,
    q: &Value,
    requested: &Value,
    saved: Option<&Value>,
    natal_horizon: bool,
) -> Result<(), String> {
    let horizon = original_status::natal_horizon(chart, q)?;
    place_points(chart, q)?;
    update_su27(chart);
    update_classical_degrees(chart)?;
    for point in chart["chart"]["objects"]
        .as_array_mut()
        .ok_or("变换盘缺少星体")?
    {
        refresh_point_antiscias(point)?;
    }
    original_status::special(chart, q)?;
    original_status::update(chart, q, Some(&horizon))?;
    if natal_horizon {
        if let (Some(before), Some(points)) = (
            saved.and_then(|v| v["chart"]["objects"].as_array()),
            chart["chart"]["objects"].as_array_mut(),
        ) {
            for point in points {
                if let Some(old) = before.iter().find(|p| p["id"] == point["id"]) {
                    for key in ["aboveHorizon", "hayyiz"] {
                        if let Some(value) = old.get(key) {
                            point[key] = value.clone();
                        }
                    }
                }
            }
        }
    }
    original_dignity::update(chart, q)?;
    original_aspects::update_status(chart, q)?;
    update_house_rosters(chart);
    if let Some(points) = chart["chart"]["objects"].as_array() {
        chart["chart"]["antiscias"] = original_antiscias::calculate(points, q);
    }
    chart["aspects"] = original_aspects::calculate(chart, q);
    let (contacts, stars) = original_fixed_stars::generate(chart, q)?;
    chart["chart"]["stars"] = contacts;
    chart["chart"]["fixedStars"] = stars;
    if let Some(points) = chart["chart"]["objects"].as_array() {
        let (orient, nak, coord) = original_su28_metadata::natal_derived_metadata(points, q);
        chart["chart"]["orientOccident"] = orient;
        chart["chart"]["nakshatras"] = nak;
        chart["chart"]["displayCoord"] = coord;
    }
    original_su28_modes::compute(q, chart)?;
    original_timing::update(chart, q)?;
    add_polar_stars(chart, q, requested)?;
    if let Some(points) = chart["chart"]["objects"].as_array() {
        let (rec, mutual, parallel) = astro_engine::derived_relation_tables(points, q);
        chart["receptions"] = rec;
        chart["mutuals"] = mutual;
        chart["declParallel"] = parallel;
    }
    Ok(())
}

fn moment(kind: &str, f: &Frame, o: &Options, q: &Value) -> Result<Option<f64>, String> {
    let s = EphemerisSession::new(None)?;
    if kind == "persona" {
        let target = f.tropical(f.lons[o.planet.unwrap_or("Moon")]);
        let gap = norm(target - s.planet(f.jd, 0, SWIEPH)?[0]);
        return Ok(Some(if gap < 1e-6 || gap > 360. - 1e-6 {
            f.jd
        } else {
            s.solar_crossing(target, f.jd + gap / 0.9856 - 5., SWIEPH)?
        }));
    }
    let house = q
        .get("transformHouse")
        .and_then(|v| match v {
            Value::String(s) => s.trim().parse::<i64>().ok(),
            Value::Bool(b) => Some(i64::from(*b)),
            Value::Number(n) => n.as_i64().or_else(|| n.as_f64().map(|n| n as i64)),
            _ => None,
        })
        .unwrap_or(1);
    let house = if (1..=12).contains(&house) {
        house as usize
    } else {
        1
    };
    let moon = f.tropical(f.lons["Moon"]);
    let target = f.tropical(f.cusps[house - 1]);
    let value = |jd| -> Result<f64, String> {
        Ok(arc(s.houses(jd, f.lat, f.lon, b'O', 0)?.angles[0], moon))
    };
    let mut jd = f.jd - 290.;
    let end = f.jd - 250.;
    let step = 1. / 48.;
    let mut best: Option<(f64, f64)> = None;
    while jd < end {
        let before = value(jd)?;
        let after = value(jd + step)?;
        if before * after <= 0. && (before - after).abs() < 90. {
            let (mut low, mut high) = (jd, jd + step);
            let start = before;
            while high - low > 1. / 86400. {
                let middle = (low + high) / 2.;
                if (value(middle)? < 0.) == (start < 0.) {
                    low = middle;
                } else {
                    high = middle;
                }
            }
            let gap = arc(s.planet(high, 1, SWIEPH)?[0], target).abs();
            if best.is_none_or(|old| gap < old.0) {
                best = Some((gap, high));
            }
        }
        jd += step;
    }
    Ok(best.map(|b| b.1))
}

pub fn calculate(requested: &Value) -> Result<Value, String> {
    let mut q = source_auxiliary_options(requested)?;
    let kind = requested["transformKind"]
        .as_str()
        .filter(|k| KINDS.contains(k))
        .unwrap_or("inverted");
    let o = Options::from(requested);
    let mut chart = astro_engine::compute_western_chart(&q)?;
    original_aspects::update_natal_feral(&mut chart, &q)?;
    original_status::special(&mut chart, &q)?;
    let natal_horizon = original_status::natal_horizon(&chart, &q)?;
    original_status::update(&mut chart, &q, Some(&natal_horizon))?;
    let custom_base = match xuanyu_ephe::chart_parameters::house_system(q.get("hsys")) {
        8 => Some("Alcabitus"),
        24 => Some("Whole Sign"),
        _ => None,
    };
    if let Some(base) = custom_base {
        chart["chart"]["hsys"] = json!(base);
        if xuanyu_ephe::chart_parameters::house_system(q.get("hsys")) == 24 {
            if let Some(houses) = chart["chart"]["houses"].as_array_mut() {
                for house in houses {
                    house["hsys"] = json!(base);
                }
            }
        }
    }
    let frame = Frame::from(&chart, &q)?;
    let natal = chart.clone();
    let mut result =
        json!({"kind":kind,"rulers":rulers(&frame,o.classic),"golden":golden(&frame,&o)});
    if kind == "vertical" {
        result["vertical"] = vertical_rows(&frame)?;
    }
    if ["persona", "epoch"].contains(&kind) {
        let Some(jd) = moment(kind, &frame, &o, &q)? else {
            result["momentFailed"] = json!(true);
            return Ok(result);
        };
        let zone = xuanyu_ephe::chart_parameters::zone(q.get("zone"))?.0;
        let local = xuanyu_ephe::civil_calendar::local_datetime(jd, zone);
        result["moment"] = local["datetime"].clone();
        q["date"] = local["date"].clone();
        q["time"] = local["time"].clone();
        xuanyu_ephe::civil_calendar::reset_ad_for_date(&mut q);
        q["tradition"] = json!(false);
        q["predictive"] = json!(false);
        chart = astro_engine::compute_western_chart(&q)?;
        original_aspects::update_natal_feral(&mut chart, &q)?;
        refresh(&mut chart, &q, requested, None, false)?;
    } else {
        let s = EphemerisSession::new(None)?;
        let transform = Transform::new(kind, &frame, &o, &s)?;
        for objects in [true, false] {
            let points = if objects {
                chart["chart"]["objects"].as_array_mut()
            } else {
                chart["lots"].as_array_mut()
            };
            let Some(points) = points else { continue };
            for point in points {
                let name = point["id"].as_str().unwrap_or("").to_owned();
                if ["Asc", "Desc", "MC", "IC"].contains(&name.as_str()) {
                    continue;
                }
                let before = number(point, "lon")?;
                let lat = point["lat"].as_f64().unwrap_or(0.);
                let after = transform.moved(kind, &frame, &o, &s, &name, before, lat)?;
                relocate(point, after);
                if transform.physical && after != before {
                    coordinates(point, &frame, &s, lat)?;
                }
            }
        }
        if let Some(points) = chart["chart"]["objects"].as_array_mut() {
            for (first, second, value) in
                [("Asc", "Desc", transform.asc), ("MC", "IC", transform.mc)]
            {
                if let Some(value) = value {
                    for (id, lon) in [(first, value), (second, norm(value + 180.))] {
                        let p = points
                            .iter_mut()
                            .find(|p| p["id"] == id)
                            .ok_or("变换盘缺少四轴")?;
                        relocate(p, lon);
                        if transform.physical {
                            coordinates(p, &frame, &s, 0.)?;
                        }
                    }
                }
            }
        }
        if let Some(cusps) = transform.cusps {
            let custom =
                [8, 24].contains(&xuanyu_ephe::chart_parameters::house_system(q.get("hsys")));
            for house in chart["chart"]["houses"]
                .as_array_mut()
                .ok_or("变换盘缺少宫头")?
            {
                let index = house["id"]
                    .as_str()
                    .and_then(|id| id.strip_prefix("House"))
                    .and_then(|s| s.parse::<usize>().ok())
                    .filter(|i| (1..=12).contains(i))
                    .ok_or("变换盘宫头无效")?
                    - 1;
                let step = norm(cusps[(index + 1) % 12] - cusps[index]);
                house["size"] = json!(if transform.derived.is_some() || step == 0. {
                    30.
                } else {
                    step
                });
                relocate(house, cusps[index]);
                if let Some(mode) = transform.derived {
                    house["hsys"] = json!("Whole Sign");
                    house["hsysDerived"] = json!(mode);
                } else if custom && transform.local {
                    house["hsysDerived"] = json!("baseFromTransform");
                }
            }
        }
        drop(s);
        refresh(
            &mut chart,
            &q,
            requested,
            Some(&natal),
            transform.natal_horizon,
        )?;
        result["coordinatesMoved"] = json!(transform.physical);
        result["natalHorizon"] = json!(transform.natal_horizon);
    }
    let hidden = if kind == "planetCentered" {
        Some(o.planet.unwrap_or("Sun"))
    } else {
        None
    };
    let before = natal["chart"]["objects"]
        .as_array()
        .ok_or("变换盘缺少本命位置")?;
    let points = chart["chart"]["objects"]
        .as_array()
        .ok_or("变换盘缺少结果位置")?;
    result["positions"] = json!(SOURCE_POINT_IDS
        .iter()
        .filter_map(|&id| {
            if hidden == Some(id) {
                return None;
            }
            let p = points.iter().find(|p| p["id"] == id)?;
            let old = before.iter().find(|old| old["id"] == id)?;
            Some(json!({"id":id,"natalLon":old["lon"],"lon":p["lon"]}))
        })
        .collect::<Vec<_>>());
    let date = q["date"].as_str().unwrap_or("").replace('/', "-");
    let date = if chart["params"]["ad"] == -1 && !date.starts_with('-') {
        format!("-{date}")
    } else {
        date
    };
    let params = json!({"birth":format!("{} {}",date,q["time"].as_str().unwrap_or("")),"ad":chart["params"]["ad"],
        "lat":q["lat"],"lon":q["lon"],"hsys":q["hsys"],"zone":q["zone"],
        "tradition":q["tradition"],"zodiacal":chart["params"]["zodiacal"],"termsVariant":q["termsVariant"]});
    result["chart"] = json!({"params":params,"chart":chart["chart"],"aspects":chart["aspects"],
        "lots":chart["lots"],"receptions":chart["receptions"],"mutuals":chart["mutuals"],"declParallel":chart["declParallel"]});
    Ok(result)
}
