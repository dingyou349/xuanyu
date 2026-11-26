//! v3.14 extra_tables.py: all tables use the original D1 zodiac and geometry.
use crate::india_primitives as p;
use horosa_ephe::{EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Map, Value};
use std::collections::HashMap;

pub(crate) const SEVEN: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];
const TEN: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
];
pub(crate) const LORDS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
const EXALT: [i64; 7] = [0, 1, 5, 11, 9, 3, 6];
const OWN: [&[i64]; 7] = [&[4], &[3], &[2, 5], &[1, 6], &[0, 7], &[8, 11], &[9, 10]];
const SAMAYA_A: [i64; 7] = [12, 20, 7, 13, 14, 5, 11];
const SAMAYA_C: [i64; 7] = [24, 13, 14, 26, 1, 10, 22];
const DIG: [f64; 7] = [10., 4., 1., 4., 10., 1., 7.];
const HOUSE_BALA: [i64; 12] = [40, 0, 0, 30, 20, -15, 30, -25, 20, 40, 20, -25];
const SLOW: [f64; 7] = [0.962, 12.48, 0.45, 0.26, 0.13, 0.047, 0.027];
const RADII: [f64; 13] = [7.5, 6., 3.5, 4., 3.5, 4.5, 4.5, 2., 2., 2., 2.5, 2.5, 2.5];

pub(crate) fn chart(response: &Value) -> &Value {
    response.get("chart").unwrap_or(response)
}
pub(crate) fn number(value: &Value, field: &str) -> Result<f64, String> {
    value
        .as_f64()
        .filter(|n| n.is_finite())
        .ok_or_else(|| format!("Missing or invalid India {field}"))
}
pub(crate) fn sign(lon: f64) -> i64 {
    (p::norm(lon) / 30.).floor() as i64
}
pub(crate) fn segment_index(lon: f64, span: f64, count: i64) -> i64 {
    (p::norm(lon) / span + 1e-9)
        .floor()
        .max(0.)
        .min((count - 1) as f64) as i64
}

struct View {
    lons: HashMap<String, f64>,
    speeds: HashMap<String, f64>,
    signs: Value,
    asc: f64,
    mc: f64,
    offset: f64,
    armc: f64,
    phi: f64,
    eps: f64,
    polar: bool,
}
impl View {
    fn from(d1: &Value, session: &EphemerisSession) -> Result<Self, String> {
        let chart = chart(d1);
        let jd = number(&chart["date"]["jd"], "JD")?;
        let phi = number(&chart["geo"]["lat"], "latitude")?;
        let longitude = number(&chart["geo"]["lon"], "longitude")?;
        if phi.abs() > 90. {
            return Err("India latitude outside -90..90".into());
        }
        let objects = chart["objects"].as_array().ok_or("Missing India objects")?;
        let find = |id: &str| objects.iter().find(|point| point["id"] == id);
        let point_lon = |id: &str| {
            find(id)
                .ok_or_else(|| format!("Missing India {id}"))
                .and_then(|point| number(&point["lon"], id))
        };
        let mut lons = HashMap::new();
        let mut speeds = HashMap::new();
        let mut signs = Map::new();
        for id in TEN.into_iter().chain(["North Node", "South Node"]) {
            let Some(point) = find(id) else {
                if ["Uranus", "Neptune", "Pluto"].contains(&id) {
                    continue;
                }
                return Err(format!("Missing India {id}"));
            };
            let lon = number(&point["lon"], id)?;
            lons.insert(id.to_owned(), lon);
            speeds.insert(
                id.to_owned(),
                number(&point["lonspeed"], "longitude speed")?,
            );
            signs.insert(id.to_owned(), json!(p::sign_at(sign(lon))));
        }
        let eps = session.planet(jd, -1, 0)?[0];
        Ok(Self {
            asc: point_lon("Asc")?,
            mc: point_lon("MC")?,
            offset: p::norm(session.planet(jd, 0, SWIEPH | SPEED)?[0] - lons["Sun"]),
            armc: session.houses(jd, phi, longitude, b'O', 0)?.angles[2],
            phi,
            eps,
            polar: phi.abs() >= 90. - eps,
            lons,
            speeds,
            signs: Value::Object(signs),
        })
    }
    fn position(&self, session: &EphemerisSession, id: &str) -> Result<f64, String> {
        session.house_position(
            self.armc,
            self.phi,
            self.eps,
            p::norm(self.lons[id] + self.offset),
            0.,
            if self.polar { b'O' } else { b'P' },
        )
    }
    fn dirah(
        &self,
        session: &EphemerisSession,
        index: usize,
        classic: bool,
    ) -> Result<Value, String> {
        let id = SEVEN[index];
        let lon = self.lons[id];
        let sg = sign(lon);
        let mut scores = Map::new();
        let mut put = |key: &str, value: i64| {
            if value != 0 {
                scores.insert(key.into(), json!(value));
            }
        };
        if OWN[index].contains(&sg) {
            put("1", 40);
        }
        if EXALT[index] == sg {
            put("2", 45);
        }
        if (EXALT[index] + 6) % 12 == sg {
            put("3", -45);
        }
        if ![EXALT[index], (EXALT[index] + 6) % 12].contains(&sg) {
            match p::compound_relation(id, LORDS[sg as usize], &self.signs) {
                Some("adhimitra") => put("4", 20),
                Some("mitra") => put("5", 10),
                Some("satru") => put("7", -10),
                Some("adhisatru") => put(
                    if classic { "7" } else { "8" },
                    if classic { -10 } else { -20 },
                ),
                _ => {}
            }
        }
        let nav = segment_index(lon, 10. / 3., 108) % 12;
        if OWN[index].contains(&nav) || EXALT[index] == nav {
            put("9", 10);
        } else if (EXALT[index] + 6) % 12 == nav {
            put("9", -10);
        }
        let position = self.position(session, id)?;
        let from_apex = (position - DIG[index] + 0.5).rem_euclid(12.);
        if from_apex > 0. && from_apex < 2. {
            put("10", 15);
        }
        let house = (position as usize)
            .checked_sub(1)
            .filter(|h| *h < 12)
            .ok_or("Invalid Dirah house position")?;
        put("11", HOUSE_BALA[house]);
        let speed = self.speeds[id];
        if -SLOW[index] * 0.6 < speed && speed < SLOW[index] {
            put("12", 10);
        }
        if speed < 0. {
            if ["Mercury", "Venus", "Mars"].contains(&id) {
                put("13", -15);
            } else if ["Jupiter", "Saturn"].contains(&id) {
                put("13", -10);
            }
        }
        if id == "Moon" {
            let phase = p::norm(self.lons["Moon"] - self.lons["Sun"]);
            let bands = [
                (30., -22),
                (45., -7),
                (130., 0),
                (150., 7),
                (180., 22),
                (240., -22),
                (270., -7),
                (315., 0),
                (330., 7),
                (360., 22),
            ];
            put(
                "14",
                bands
                    .into_iter()
                    .find(|(limit, _)| phase < *limit)
                    .unwrap()
                    .1,
            );
        }
        let order = [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "North Node",
            "South Node",
        ];
        if !classic || sign(self.lons[order[index + 1]]) == sg {
            let within = p::norm(lon) % 30.;
            put(
                "15",
                if within < 1. || within > 29. {
                    -10
                } else if within < 3. || within > 27. {
                    -5
                } else {
                    0
                },
            );
        }
        let later: Vec<_> = order[index + 1..]
            .iter()
            .filter(|other| sign(self.lons[**other]) == sg)
            .copied()
            .collect();
        put(
            "16",
            if later
                .iter()
                .any(|p| ["Mars", "Saturn", "North Node", "South Node"].contains(p))
            {
                -10
            } else if later.iter().any(|p| ["Venus", "Jupiter"].contains(p)) {
                10
            } else {
                0
            },
        );
        if nav == sg {
            put("19", 5);
        }
        let sum: i64 = scores.values().map(|n| n.as_i64().unwrap()).sum();
        Ok(json!({"planet":id,"scores":scores,"sum":sum}))
    }
    fn western(
        &self,
        session: &EphemerisSession,
        index: usize,
        classic: bool,
    ) -> Result<Value, String> {
        let id = TEN[index];
        let lon = self.lons[id];
        let sg = sign(lon);
        let outer_own: [&[i64]; 3] = [&[10], &[11], &[7]];
        let own = if index < 7 {
            OWN[index]
        } else {
            outer_own[index - 7]
        };
        let exalt = if index < 7 {
            EXALT[index]
        } else {
            [7, 3, 4][index - 7]
        };
        let position = self.position(session, id)? as i64;
        let synergy: [&[i64]; 10] = [
            &[5],
            &[4],
            &[3, 6],
            &[2, 7],
            &[1],
            &[9],
            &[10],
            &[11],
            &[12],
            &[8],
        ];
        let mut scores = Map::new();
        let mut put = |key: &str, value: i64| {
            scores.insert(key.into(), json!(value));
        };
        if own.contains(&sg) && !(classic && id == "Uranus") {
            put("1", 1);
        }
        if exalt == sg {
            put("2", 2);
        }
        if (exalt + 6) % 12 == sg {
            put("3", -2);
        }
        if own.iter().any(|n| (n + 6) % 12 == sg) {
            put("4", -1);
        }
        if [8, 12].contains(&position) {
            put("5", -1);
        }
        if synergy[index].contains(&position) {
            put("6", 1);
        }
        let points = TEN.into_iter().chain(["North Node", "Asc", "MC"]);
        let mut near = Vec::new();
        for (other_index, other) in points.enumerate() {
            if other == id {
                continue;
            }
            let other_lon = match other {
                "Asc" => self.asc,
                "MC" => self.mc,
                _ => match self.lons.get(other) {
                    Some(lon) => *lon,
                    None => continue,
                },
            };
            let gap = ((lon - other_lon + 180.).rem_euclid(360.) - 180.).abs();
            if [0., 60., 90., 120., 180.]
                .into_iter()
                .any(|angle| (gap - angle).abs() <= RADII[index] + RADII[other_index])
            {
                near.push(other);
            }
        }
        if near.len() >= 3 {
            put("7", 1);
        }
        if near.contains(&"Jupiter") {
            put("8", 1);
        }
        if self.speeds[id] < 0. && ["Mercury", "Venus", "Mars"].contains(&id) {
            put("10", -1);
        }
        Ok(json!({"planet":id,"scores":scores}))
    }
}

pub fn compute_extra_tables(d1: &Value, gulika: Option<f64>) -> Result<Value, String> {
    if gulika.is_some_and(|n| !n.is_finite()) {
        return Err("Invalid Gulika longitude".into());
    }
    let session = EphemerisSession::new(None)?;
    let view = View::from(d1, &session)?;
    let asc_sign = sign(view.asc);
    let samaya: Vec<_> = SEVEN.into_iter().enumerate().map(|(i, id)| {
        json!({"planet":id,"value":(SAMAYA_A[i] * (asc_sign + (sign(view.lons[id]) - asc_sign).rem_euclid(12)) + SAMAYA_C[i]) % 27})
    }).collect();
    let dirah = |classic| {
        (0..7)
            .map(|index| view.dirah(&session, index, classic))
            .collect::<Result<Vec<_>, _>>()
    };
    let western = |classic| {
        (0..10)
            .filter(|index| view.lons.contains_key(TEN[*index]))
            .map(|index| view.western(&session, index, classic))
            .collect::<Result<Vec<_>, _>>()
    };
    let sphuta = if let Some(g) = gulika {
        let (sun, moon, asc) = (view.lons["Sun"], view.lons["Moon"], view.asc);
        let tri = asc + moon + g;
        let (prana, deha, mrityu) = (5. * asc + g, 8. * moon + g, 7. * g + sun);
        [
            ("Trisphuta", tri),
            ("Chatusphuta", tri + sun),
            ("Panchasphuta", tri + sun + view.lons["North Node"]),
            ("Prana", prana),
            ("Deha", deha),
            ("Mrityu", mrityu),
            ("Sookshma", prana + deha + mrityu),
        ]
        .into_iter()
        .map(|(name, lon)| json!({"name":name,"lon":p::norm(lon),"sign":sign(lon)}))
        .collect::<Vec<_>>()
    } else {
        Vec::new()
    };
    Ok(json!({"available":true,"polar":view.polar,"samaya":samaya,
        "dirah":dirah(false)?,"dirahClassic":dirah(true)?,
        "dirahWestern":western(false)?,"dirahWesternClassic":western(true)?,"sphuta":sphuta,
        "dirahTypes":{"1":"本座","2":"擢升","3":"落","4":"至友","5":"友","6":"中性","7":"敌","8":"死敌","9":"九分","10":"方位","11":"宫位","12":"慢行","13":"逆行","14":"月相","15":"座首尾","16":"同座","19":"同九分"}}))
}
