//! Installed 3.13 zodiacal promissor aspect-point latitude rules.
use super::{equatorial, norm, norm180, Point};
use horosa_ephe::EphemerisSession;
use serde_json::Value;

#[derive(Clone, Copy)]
enum Metric {
    Meridian,
    Alcabitius(f64),
    PositionCircle(f64, super::mundane_position_circle_v313::Kind),
    Placidus(f64),
    Topocentric(f64),
    Horizontal(f64),
    Koch(f64,f64),
}

pub(super) struct AspectLatitude<'a> {
    ep: &'a EphemerisSession,
    mode: i64,
    eps: f64,
    ramc: f64,
    metric: Option<Metric>,
}

impl<'a> AspectLatitude<'a> {
    pub(super) fn new(ep: &'a EphemerisSession, q: &Value, eps: f64, lat: f64,
                      ramc: f64, asc: f64, mc: f64, projection: &str, frame: &str) -> Self {
        let mode = q["pdPromAspectLat"].as_i64().or_else(|| q["pdPromAspectLat"].as_str()
            .and_then(|s| s.parse().ok())).filter(|m| (0..=4).contains(m)).unwrap_or(0);
        let metric = if mode != 4 { None }
            else if projection == "regiomontanus" { Some(Metric::PositionCircle(lat, super::mundane_position_circle_v313::Kind::Regiomontanus)) }
            else if projection == "campanus" { Some(Metric::PositionCircle(lat, super::mundane_position_circle_v313::Kind::Campanus)) }
            else if ["placidus", "placidus_under_pole"].contains(&projection) { Some(Metric::Placidus(lat)) }
            else if projection == "topocentric" { Some(Metric::Topocentric(lat)) }
            else if projection == "horizontal" { Some(Metric::Horizontal(lat)) }
            else if projection == "koch" {
                let (_,decl)=equatorial(ep,mc,0.0,eps);
                let ad=(decl.to_radians().tan()*lat.to_radians().tan()).clamp(-1.0,1.0).asin().to_degrees();
                Some(Metric::Koch(lat,ad))
            }
            else if projection != "ptolemy" { None }
            else if frame == "meridian" { Some(Metric::Meridian) }
            else if frame == "alcabitius" {
                let (_, decl) = equatorial(ep, asc, 0.0, eps);
                let x = (decl.to_radians().tan() * lat.to_radians().tan()).clamp(-1.0, 1.0);
                let dsa = 90.0 + x.asin().to_degrees();
                if dsa > 0.0 && dsa < 180.0 { Some(Metric::Alcabitius(dsa)) } else { None }
            } else { None };
        Self { ep, mode, eps, ramc, metric }
    }

    fn metric(&self, lon: f64, beta: f64) -> Option<f64> {
        let (ra, decl) = equatorial(self.ep, lon, beta, self.eps);
        let x = norm(ra - self.ramc);
        match self.metric? {
            Metric::Meridian => Some(x),
            Metric::Alcabitius(d) => {
                let n = 180.0 - d;
                Some(norm(if x < d { 90.0*x/d }
                    else if x < 180.0 { 90.0 + 90.0*(x-d)/n }
                    else if x < 180.0+d { 180.0 + 90.0*(x-180.0)/d }
                    else { 270.0 + 90.0*(x-180.0-d)/n }))
            }
            Metric::PositionCircle(lat,kind) => Some(super::mundane_position_circle_v313::position(ra,decl,self.ramc,lat,kind)),
            Metric::Placidus(lat) => {
                let ad=(decl.to_radians().tan()*lat.to_radians().tan()).clamp(-1.0,1.0).asin().to_degrees();
                let md=norm180(ra-self.ramc);
                let (d,n)=(90.0+ad,90.0-ad);
                let t=if md.abs()<=d {
                    let q=if d>1e-12 {md.abs()/d} else {0.0};
                    if md>0.0 {(4.0-q).rem_euclid(4.0)} else {q}
                } else {
                    let q=if n>1e-12 {(180.0-md.abs())/n} else {0.0};
                    if md>0.0 {2.0+q} else {2.0-q}
                };
                Some(t*90.0)
            }
            Metric::Topocentric(lat) => self.ep.house_position(self.ramc,lat,self.eps,lon,beta,b'T')
                .ok().map(|pos|(pos-1.0)*30.0),
            Metric::Horizontal(lat) => Some(super::zodiacal_position_circle_v313::azimuth(ra,decl,self.ramc,lat)),
            Metric::Koch(lat,ad_mc) => {
                let ad=(decl.to_radians().tan()*lat.to_radians().tan()).clamp(-1.0,1.0).asin().to_degrees();
                let dsa=90.0+ad_mc;
                if norm180(ra-self.ramc)>0.0 {
                    Some(norm(90.0*norm((ra-ad)-(self.ramc-ad_mc))/dsa))
                } else {
                    Some(norm(360.0-90.0*norm((self.ramc+ad_mc)-(ra+ad))/dsa))
                }
            },
        }
    }

    fn house_position(&self, lon: f64, beta: f64, aspect: f64) -> f64 {
        if beta.abs() < 1e-12 { return 0.0; }
        let target_lon = norm(lon + aspect);
        let Some((up,u0,ua)) = self.metric(lon,beta).zip(self.metric(lon,0.0))
            .zip(self.metric(target_lon,0.0)).map(|((a,b),c)| (a,b,c)) else { return beta; };
        let want = norm180(up-u0);
        let f = |x: f64| self.metric(target_lon,x).map(|v| norm180(v-ua)-want);
        let start = (beta * aspect.to_radians().cos()).clamp(-89.5,89.5);
        if f(start).is_some_and(|value| value.abs() < 1e-12) { return start; }
        for k in 1.. {
            let mut moved = false;
            for side in [1.0,-1.0] {
                let x1 = start + side * (k-1) as f64 * 0.5;
                let x2 = start + side * k as f64 * 0.5;
                if x2.abs() > 89.5 { continue; }
                moved = true;
                let Some((f1,f2)) = f(x1).zip(f(x2)) else { continue; };
                if f1*f2 > 0.0 || (f1-f2).abs() > 60.0 { continue; }
                let (mut lo,mut hi,mut flo) = (x1,x2,f1);
                for _ in 0..60 {
                    let mid = 0.5*(lo+hi);
                    let Some(fm) = f(mid) else { break; };
                    if flo*fm <= 0.0 { hi=mid; } else { lo=mid; flo=fm; }
                }
                return 0.5*(lo+hi);
            }
            if !moved { return beta; }
        }
        unreachable!()
    }

    /// The installed source applies this before appending stars, lots, cusps,
    /// mirrors and terms. Only ordinary N/D/S aspect rays acquire latZ.
    pub(super) fn latitude(&self, p: &Point) -> f64 {
        let Some((prefix, rest)) = p.name.split_once('_') else { return 0.0; };
        if !["N","D","S"].contains(&prefix) { return 0.0; }
        let Some(aspect) = rest.rsplit('_').next().and_then(|s|s.parse::<f64>().ok()).map(f64::abs)
            else { return 0.0; };
        match self.mode {
            1 if aspect < 1e-9 => p.lat,
            1 if (aspect-180.0).abs() < 1e-9 => -p.lat,
            2 => (p.lat.to_radians().tan()*aspect.to_radians().cos()).atan().to_degrees(),
            3 => p.lat*(1.0-aspect/90.0),
            4 if self.metric.is_some() => {
                let signed = if prefix == "D" {-aspect} else {aspect};
                self.house_position(norm(p.lon-signed), p.lat, signed)
            }
            _ => 0.0,
        }
    }
}
