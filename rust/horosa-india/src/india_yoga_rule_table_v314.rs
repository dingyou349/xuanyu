//! v3.14 fixed 111-rule Yoga table; the original YogaEngine remains separate.
use super::india_extra_tables_v314::{chart, number, sign, LORDS, SEVEN};
use horosa_ephe::{EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Map, Value};
use std::sync::OnceLock;

fn rules() -> &'static [Value] {
    static RULES: OnceLock<Value> = OnceLock::new();
    RULES.get_or_init(|| {
        serde_json::from_str(include_str!("india_yoga_rules_v314.json"))
            .expect("pinned Yoga descriptors")
    })["rules"]
        .as_array()
        .expect("pinned Yoga rule array")
}

struct RuleChart<'a> {
    signs: &'a Value,
    asc: i64,
    diurnal: bool,
}
impl RuleChart<'_> {
    fn planet(&self, point: &Value) -> Result<Option<String>, String> {
        if let Some(parts) = point.as_array() {
            return match parts[0].as_str() {
                Some("lord") => Ok(Some(
                    LORDS[(self.asc + parts[1].as_i64().ok_or("Invalid Yoga house")? - 1)
                        .rem_euclid(12) as usize]
                        .into(),
                )),
                Some("dispositor") => Ok(Some(LORDS[self.sign(&parts[1])? as usize].into())),
                Some("cusp") => Ok(None),
                _ => Err("Invalid Yoga point".into()),
            };
        }
        match point.as_str() {
            Some("ASC") => Ok(None),
            Some(id) => Ok(Some(id.to_owned())),
            None => Err("Invalid Yoga point".into()),
        }
    }
    fn sign(&self, point: &Value) -> Result<i64, String> {
        if point == "ASC" {
            return Ok(self.asc);
        }
        if point[0] == "cusp" {
            return Ok(
                (self.asc + point[1].as_i64().ok_or("Invalid Yoga cusp")? - 1).rem_euclid(12),
            );
        }
        let id = self.planet(point)?.ok_or("Yoga point has no sign")?;
        self.signs[&id]
            .as_i64()
            .filter(|n| (0..12).contains(n))
            .ok_or_else(|| format!("Missing Yoga sign {id}"))
    }
    fn house(&self, point: &Value) -> Result<i64, String> {
        Ok((self.sign(point)? - self.asc).rem_euclid(12) + 1)
    }
    fn evaluate(&self, cond: &Value) -> Result<bool, String> {
        let includes = |index: usize, n: i64| {
            cond[index]
                .as_array()
                .is_some_and(|items| items.iter().any(|v| *v == n))
        };
        let kind = cond[0].as_str().ok_or("Invalid Yoga condition")?;
        let modality = |key: &Value| -> Result<&[i64], String> {
            match key.as_str() {
                Some("cardinal") => Ok(&[0, 3, 6, 9]),
                Some("fixed") => Ok(&[1, 4, 7, 10]),
                Some("dual") => Ok(&[2, 5, 8, 11]),
                _ => Err("Invalid Yoga modality".into()),
            }
        };
        Ok(match kind {
            "all" => {
                for item in cond[1].as_array().ok_or("Invalid Yoga conjunction")? {
                    if !self.evaluate(item)? {
                        return Ok(false);
                    }
                }
                true
            }
            "any" => {
                for item in cond[1].as_array().ok_or("Invalid Yoga alternatives")? {
                    if self.evaluate(item)? {
                        return Ok(true);
                    }
                }
                false
            }
            "not" => !self.evaluate(&cond[1])?,
            "house" => includes(2, self.house(&cond[1])?),
            "sign" => includes(2, self.sign(&cond[1])?),
            "modality" => modality(&cond[2])?.contains(&self.sign(&cond[1])?),
            "from" => includes(
                3,
                (self.sign(&cond[1])? - self.sign(&cond[2])?).rem_euclid(12) + 1,
            ),
            "with" => {
                let (first, second) = (self.planet(&cond[1])?, self.planet(&cond[2])?);
                if first.is_some() && first == second {
                    cond[3] == true
                } else {
                    self.sign(&cond[1])? == self.sign(&cond[2])?
                }
            }
            "drishti" => {
                let (giver, receiver) = (self.planet(&cond[1])?, self.planet(&cond[2])?);
                if giver == receiver {
                    false
                } else {
                    let giver = giver.ok_or("Yoga aspect giver must be a planet")?;
                    let aspects: &[i64] = match giver.as_str() {
                        "Mars" => &[4, 7, 8],
                        "Jupiter" | "North Node" | "South Node" => &[5, 7, 9],
                        "Saturn" => &[3, 7, 10],
                        _ => &[7],
                    };
                    let base = self.signs[&giver].as_i64().ok_or("Missing aspect giver")?;
                    aspects.contains(
                        &(self.sign(&cond[2])? - base)
                            .rem_euclid(12)
                            .saturating_add(1),
                    )
                }
            }
            "exalted" => {
                let planet = self.planet(&cond[1])?;
                let exalt = match planet.as_deref() {
                    Some("Sun") => Some(0),
                    Some("Moon") => Some(1),
                    Some("Mercury") => Some(5),
                    Some("Venus") => Some(11),
                    Some("Mars") => Some(9),
                    Some("Jupiter") => Some(3),
                    Some("Saturn") => Some(6),
                    _ => None,
                };
                exalt == Some(self.sign(&cond[1])?)
            }
            "parity" => {
                (self.sign(&cond[1])? + 1) % 2 == cond[2].as_i64().ok_or("Invalid Yoga parity")?
            }
            "count" => {
                let mut count = 0;
                for id in SEVEN {
                    if includes(1, self.house(&json!(id))?) {
                        count += 1;
                    }
                }
                let expected = cond[3].as_i64().ok_or("Invalid Yoga count")?;
                if cond[2] == ">=" {
                    count >= expected
                } else {
                    count == expected
                }
            }
            "modality_count" => {
                let signs = modality(&cond[1])?;
                SEVEN
                    .into_iter()
                    .filter(|id| self.signs[*id].as_i64().is_some_and(|n| signs.contains(&n)))
                    .count() as i64
                    == cond[2].as_i64().ok_or("Invalid Yoga modality count")?
            }
            "sign_empty" => SEVEN.into_iter().all(|id| self.signs[id] != cond[1]),
            "occupied" => {
                let occupied: std::collections::HashSet<_> = SEVEN
                    .into_iter()
                    .filter_map(|id| self.signs[id].as_i64())
                    .collect();
                occupied.len() as i64 == cond[1].as_i64().ok_or("Invalid Yoga occupied count")?
            }
            "day" => self.diurnal == cond[1].as_bool().ok_or("Invalid Yoga day condition")?,
            _ => return Err(format!("Unsupported pinned Yoga condition: {kind}")),
        })
    }
}

pub(crate) fn compute_rule_chart(signs: &Value, asc: i64, diurnal: bool) -> Result<Value, String> {
    if !(0..12).contains(&asc) {
        return Err("Invalid Yoga ascendant sign".into());
    }
    for id in SEVEN.into_iter().chain(["North Node", "South Node"]) {
        if !signs[id].as_i64().is_some_and(|n| (0..12).contains(&n)) {
            return Err(format!("Missing Yoga sign {id}"));
        }
    }
    let chart = RuleChart {
        signs,
        asc,
        diurnal,
    };
    let mut rows = Vec::with_capacity(111);
    for rule in rules() {
        let hit = chart.evaluate(&rule["cond"])?;
        let classic_hit = if rule["classic"].is_null() {
            hit
        } else {
            chart.evaluate(&rule["classic"])?
        };
        let mut row = json!({"id":rule["id"],"name":rule["name"],"zh":rule["zh"],"group":rule["group"],
            "nature":rule["nature"],"hit":hit,"classicHit":classic_hit,"cond":rule["text"]});
        if let Some(text) = rule.get("classicText") {
            row["classicCond"] = text.clone();
        }
        rows.push(row);
    }
    Ok(
        json!({"available":true,"hits":rows.iter().filter(|row| row["hit"]==true).count(),
        "classicHits":rows.iter().filter(|row| row["classicHit"]==true).count(),"rows":rows}),
    )
}

pub fn compute_yoga_table(display: &Value, d1: &Value) -> Result<Value, String> {
    let objects = chart(display)["objects"]
        .as_array()
        .ok_or("Missing India display objects")?;
    let find = |id: &str| objects.iter().find(|point| point["id"] == id);
    let missing: Vec<_> = [
        "Sun",
        "Moon",
        "Mars",
        "Mercury",
        "Jupiter",
        "Venus",
        "Saturn",
        "North Node",
        "South Node",
    ]
    .into_iter()
    .filter(|id| find(id).is_none())
    .collect();
    if !missing.is_empty() {
        return Ok(json!({"available":false,"error":format!("缺少星体 {}",missing.join(","))}));
    }
    let mut signs = Map::new();
    for id in SEVEN.into_iter().chain(["North Node", "South Node"]) {
        signs.insert(
            id.into(),
            json!(sign(number(&find(id).unwrap()["lon"], id)?)),
        );
    }
    let asc = match find("Asc") {
        Some(point) => sign(number(&point["lon"], "Asc")?),
        None => 0,
    };
    let d1 = chart(d1);
    let jd = number(&d1["date"]["jd"], "birth JD")?;
    let longitude = number(&d1["geo"]["lon"], "birth longitude")?;
    let latitude = number(&d1["geo"]["lat"], "birth latitude")?;
    if latitude.abs() > 90. {
        return Err("Invalid Yoga birth latitude".into());
    }
    let session = EphemerisSession::new(None)?;
    let sun = session.planet(jd, 0, SWIEPH | SPEED)?;
    // True altitude is independent of the pressure used for apparent altitude.
    let day = session.horizontal(jd, longitude, latitude, 0., sun[0], sun[1])[1] > -50. / 60.;
    compute_rule_chart(&Value::Object(signs), asc, day)
}
