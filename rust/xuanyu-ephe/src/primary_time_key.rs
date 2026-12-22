//! StarQue 3.13 primary-direction time keys, shared by table and date chart.
//! All positions are tropical, regardless of the chart's zodiac setting.
use crate::{EphemerisSession, EQUATORIAL, SPEED, SWIEPH};
use serde_json::Value;

enum Kind {
    Scale(f64),
    Solar { longitude: bool, mean_obliquity: bool, regressive: bool },
    Angle { armc: f64, latitude: f64, eps: f64, vertex: bool },
}

pub struct PrimaryTimeKey<'a> {
    ep: &'a EphemerisSession,
    jd: f64,
    kind: Kind,
}

impl<'a> PrimaryTimeKey<'a> {
    pub fn from_options(ep: &'a EphemerisSession, jd: f64, lat: f64, lon: f64, options: &Value) -> Result<Self, String> {
        let custom = options["pdTimeKeyCustom"].as_f64().or_else(|| options["pdTimeKeyCustom"].as_str().and_then(|s| s.trim().parse().ok()));
        let regressive = match &options["pdSolarArcRegressive"] {
            Value::Bool(b) => *b,
            Value::Number(n) => n.as_f64() == Some(1.0),
            Value::String(s) => s == "1" || s == "true",
            _ => false,
        };
        let lat = source_core_coord(options.get("lat").or_else(||options.get("latitude")), lat);
        let lon = source_core_coord(options.get("lon").or_else(||options.get("longitude")), lon);
        Self::new(ep, jd, lat, lon, options["pdTimeKey"].as_str().unwrap_or("Ptolemy"), custom, regressive)
    }

    pub fn new(ep: &'a EphemerisSession, jd: f64, lat: f64, lon: f64, name: &str, custom: Option<f64>, regressive: bool) -> Result<Self, String> {
        if !jd.is_finite() || !lat.is_finite() || lat.abs() > 90.0 || !lon.is_finite() {
            return Err("主限时钥出生数据无效".into());
        }
        let key = name.trim().to_ascii_lowercase();
        let kind = match key.as_str() {
            "truesolararc" | "truesolararcmean" | "placidus_key" | "vandam" => Kind::Solar {
                longitude: false, mean_obliquity: key == "truesolararcmean", regressive,
            },
            "symbolicsolararc" => Kind::Solar { longitude: true, mean_obliquity: false, regressive: false },
            "ascendantarc" | "verticalarc" => Kind::Angle {
                armc: ep.houses(jd, lat, lon, b'P', 0)?.angles[2],
                latitude: lat,
                eps: ep.planet(jd, -1, SWIEPH)?[1],
                vertex: key == "verticalarc",
            },
            _ => {
                let scale = match key.as_str() {
                    "naibod" | "naibodra" => 0.9856473354,
                    "cardano" => 74.0 / 75.0,
                    "umar" => 72.0 / 73.0,
                    "wollner" => 0.98604,
                    "wollnerclassic" => 0.9860361213,
                    "plantiko" => 60.0 / 59.3,
                    "synodicyear" => 12.0 * 29.530588853 / 360.0,
                    "synodicyearclassic" => 0.98435,
                    "symbolicyear" => 360.0 / 365.25,
                    "symbolicmoon" => 13.0 + 10.0 / 60.0 + 35.0 / 3600.0,
                    "symbolicmoonclassic" => 13.167,
                    "symbolicmonth" => 4.0,
                    "symbolicweek" => 1.0 / 7.0,
                    "quarterly" => 0.25,
                    "quinary" => 30.0 / 5.0,
                    "septenary" => 30.0 / 7.0,
                    "novenary" => 30.0 / 9.0,
                    "novenaryclassic" => 3.3333,
                    "duodenary" => 30.0 / 12.0,
                    "subduodenary" => 30.0 / 144.0,
                    "selfmeasure" => 13.0 / 7.0,
                    "user" => custom.filter(|v| (0.001..=30.0).contains(v)).unwrap_or(1.0),
                    "simmonite" | "birthdaysunlon" => {
                        let j0 = (jd - 0.5).floor() + 0.5;
                        let longitude = key == "birthdaysunlon";
                        (sun(ep, j0 + 1.0, longitude, false)? - sun(ep, j0, longitude, false)?).rem_euclid(360.0)
                    },
                    "kepler" | "brahe" => {
                        midnight_motion(ep, jd, lon, false)?
                    },
                    "keplerclassic" | "braheclassic" => {
                        (sun(ep, jd + 1.0, true, false)? - sun(ep, jd, true, false)?).rem_euclid(360.0)
                    },
                    _ => 1.0,
                };
                if !scale.is_finite() || scale <= 0.0 { return Err("主限时钥缩放无效".into()); }
                Kind::Scale(scale)
            },
        };
        Ok(Self { ep, jd, kind })
    }

    pub fn years_of_arc(&self, arc: f64) -> Result<f64, String> {
        if !arc.is_finite() || arc.abs() > 100_000.0 { return Err("主限方向弧无效".into()); }
        match self.kind {
            Kind::Scale(scale) => Ok(arc / scale),
            Kind::Solar { longitude, mean_obliquity, regressive } => {
                let back = regressive && arc < 0.0;
                let days = self.solve_solar(arc.abs(), longitude, mean_obliquity, back)?;
                Ok(if arc < 0.0 { -days } else { days })
            },
            Kind::Angle { armc, latitude, eps, vertex } => {
                let delta = self.angle_change(armc, latitude, eps, vertex, arc.abs())?;
                let days = if delta > 0.0 { self.solve_solar(delta, true, false, false)?.abs() } else { 0.0 };
                Ok(if arc < 0.0 { -days } else { days })
            },
        }
    }

    pub fn arc_of_years(&self, years: f64, converse: bool) -> Result<f64, String> {
        if !years.is_finite() || years.abs() > 100_000.0 { return Err("主限年数无效".into()); }
        match self.kind {
            Kind::Scale(scale) => Ok(years * scale),
            Kind::Solar { longitude, mean_obliquity, regressive } => {
                self.solar_for_years(years, longitude, mean_obliquity, regressive && converse)
            },
            Kind::Angle { armc, latitude, eps, vertex } => {
                let delta = self.solar_for_years(years, true, false, false)?.abs();
                if delta <= 0.0 { return Ok(0.0); }
                let turns = (delta / 360.0).floor();
                let rem = delta - 360.0 * turns;
                let (mut lo, mut hi) = (0.0, 360.0);
                for _ in 0..60 {
                    let mid = (lo + hi) / 2.0;
                    if self.angle_change(armc, latitude, eps, vertex, mid)? < rem { lo = mid; } else { hi = mid; }
                }
                Ok(360.0 * turns + (lo + hi) / 2.0)
            },
        }
    }

    fn solve_solar(&self, arc: f64, longitude: bool, mean: bool, backward: bool) -> Result<f64, String> {
        let sign = if backward { -1.0 } else { 1.0 };
        let target = sun(self.ep, self.jd, longitude, mean)? + sign * arc;
        let eval = |days: f64| -> Result<f64, String> {
            if !days.is_finite() || days.abs() > 100_000.0 { return Err("主限太阳时钥迭代超出有效日数".into()); }
            let pos = sun(self.ep, self.jd + sign * days, longitude, mean)?;
            Ok(sign * (pos + 360.0 * ((target - pos) / 360.0).round_ties_even() - target))
        };
        let (mut d0, mut d1) = (arc * 0.98, arc * 1.05 + 0.5);
        let (mut f0, mut f1) = (eval(d0)?, eval(d1)?);
        for _ in 0..60 {
            if (f1 - f0).abs() < 1e-12 { break; }
            let d2 = d1 - f1 * (d1 - d0) / (f1 - f0);
            d0 = d1; f0 = f1; d1 = d2; f1 = eval(d2)?;
            if f1.abs() < 1e-9 { break; }
        }
        Ok(d1)
    }

    fn solar_for_years(&self, years: f64, longitude: bool, mean: bool, backward: bool) -> Result<f64, String> {
        let start = sun(self.ep, self.jd, longitude, mean)?;
        let end = sun(self.ep, self.jd + if backward { -years } else { years }, longitude, mean)?;
        let arc = if backward { start - end } else { end - start };
        Ok(arc + 360.0 * ((years - arc) / 360.0).round_ties_even())
    }

    fn angle_change(&self, armc: f64, latitude: f64, eps: f64, vertex: bool, arc: f64) -> Result<f64, String> {
        if arc <= 0.0 { return Ok(0.0); }
        let steps = (arc / 2.0).ceil() as usize;
        let index = if vertex { 3 } else { 0 };
        let mut prev = self.ep.houses_armc(armc, latitude, eps, b'O')?.angles[index];
        let mut total = 0.0;
        for i in 1..=steps {
            let cur = self.ep.houses_armc(armc + arc * i as f64 / steps as f64, latitude, eps, b'O')?.angles[index];
            total += (cur - prev + 180.0).rem_euclid(360.0) - 180.0;
            prev = cur;
        }
        Ok(total.abs())
    }
}

// PerPredict._coreParseCoord accepts only integer minutes in cardinal DMS.
// Other strings use float parsing and, when it fails, the source falls to 0.
/// Match the original primary-direction core's coordinate parser.
pub fn source_core_coord(value: Option<&Value>, fallback: f64) -> f64 {
    let Some(value) = value else { return fallback; };
    if let Some(n) = value.as_f64() { return n; }
    let Some(text) = value.as_str() else { return 0.0; };
    let text = text.trim().to_ascii_uppercase();
    if let Some(i) = text.find(['N', 'S', 'E', 'W']) {
        let (degrees, tail) = text.split_at(i);
        let (direction, minutes) = tail.split_at(1);
        if !degrees.is_empty() && !minutes.is_empty()
            && degrees.bytes().all(|b|b.is_ascii_digit()) && minutes.bytes().all(|b|b.is_ascii_digit()) {
            let result = degrees.parse::<f64>().unwrap_or(0.0) + minutes.parse::<f64>().unwrap_or(0.0) / 60.0;
            return if direction == "S" || direction == "W" { -result } else { result };
        }
    }
    text.parse().unwrap_or(0.0)
}

fn sun(ep: &EphemerisSession, jd: f64, longitude: bool, mean: bool) -> Result<f64, String> {
    if mean {
        let p = ep.planet(jd, 0, SWIEPH | SPEED)?;
        let eps = ep.planet(jd, -1, SWIEPH)?[1].to_radians();
        let l = p[0].to_radians(); let b = p[1].to_radians();
        Ok((l.sin() * eps.cos() - b.tan() * eps.sin()).atan2(l.cos()).to_degrees().rem_euclid(360.0))
    } else {
        // Python's default calc_ut includes SPEED for longitude. Its explicit
        // EQUATORIAL call does not. Swiss changes a final ULP between flags,
        // which can move a dynamic time key across a calendar-second floor.
        Ok(ep.planet(jd, 0, SWIEPH | if longitude { SPEED } else { EQUATORIAL })?[0])
    }
}

fn hour_angle(ep: &EphemerisSession, jd: f64, lon: f64) -> Result<f64, String> {
    Ok((ep.sidereal_time(jd) + lon - sun(ep, jd, false, false)?).rem_euclid(360.0) - 180.0)
}

fn lower_culmination(ep: &EphemerisSession, guess: f64, lon: f64) -> Result<f64, String> {
    let mut t = guess;
    for _ in 0..12 {
        let h = hour_angle(ep, t, lon)?;
        if h.abs() < 1e-9 { break; }
        t -= h / 359.0147;
    }
    Ok(t)
}

fn midnight_motion(ep: &EphemerisSession, jd: f64, lon: f64, classic: bool) -> Result<f64, String> {
    let h = hour_angle(ep, jd, lon)?.rem_euclid(360.0);
    let (first, second) = if classic {
        let mut first = lower_culmination(ep, jd + (360.0 - h) / 359.0147, lon)?;
        if first <= jd { first = lower_culmination(ep, first + 1.0, lon)?; }
        (first, lower_culmination(ep, first + 1.0, lon)?)
    } else {
        let mut first = lower_culmination(ep, jd - h / 359.0147, lon)?;
        if first > jd { first = lower_culmination(ep, first - 1.0, lon)?; }
        let mut second = lower_culmination(ep, first + 1.0, lon)?;
        if second <= jd { second = lower_culmination(ep, second + 1.0, lon)?; }
        (first, second)
    };
    Ok((sun(ep, second, false, false)? - sun(ep, first, false, false)?).rem_euclid(360.0))
}

#[cfg(test)]
mod v314_angle_boundary_tests {
    use super::*;
    #[test]
    fn ascendant_arc_solver_follows_reference_at_calendar_second_boundary() {
        // Independently executed pd_engine.key_angle_arc: a one-ULP solar
        // coordinate change can cross the final calendar-second floor.
        let ep=EphemerisSession::new(None).unwrap();
        let jd=2_447_892.2604166665;
        let key=PrimaryTimeKey::new(&ep,jd,30.0,120.0,"AscendantArc",None,false).unwrap();
        let age=key.years_of_arc(52.27186999538813).unwrap();
        assert!((age-43.870142345256106).abs()<1e-10,"reference age {age:.15}");
        let when=crate::civil_calendar::primary_direction_jd(jd,8.0,age,0);
        let (_,_,_,_,_,second)=ep.ut1_to_utc(when,true);
        assert_eq!(second as u32,48,"age={age:.15}, UTC seconds={second:.12}");
    }
}
