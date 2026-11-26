//! Installed 3.13 zodiacal Regiomontanus/Campanus position-circle directions.
use super::{arc_source_with_core_geometry, aspect_latitude::AspectLatitude, equatorial,
    mundane_alcabitius_v313, mundane_position_circle_v313, norm180,
    zodiacal_aspect_side_keeps, Point};
use horosa_ephe::EphemerisSession;
use serde_json::Value;

type Row = (f64, String, String, String);

pub(super) fn azimuth(ra:f64, dec:f64, ramc:f64, lat:f64) -> f64 {
    let (h,d,f)=((ramc-ra).to_radians(),dec.to_radians(),lat.to_radians());
    (-h.sin()*d.cos()).atan2(f.cos()*d.sin()-f.sin()*d.cos()*h.cos())
        .to_degrees().rem_euclid(360.0)
}

fn under_pole_arc(pole:f64,ra_t:f64,dec_t:f64,ra_m:f64,dec_m:f64)->Option<f64> {
    let x_t=pole.to_radians().tan()*dec_t.to_radians().tan();
    let x_m=pole.to_radians().tan()*dec_m.to_radians().tan();
    if x_t.abs()>=1.0 || x_m.abs()>=1.0 {return None;}
    Some(norm180((ra_m-x_m.asin().to_degrees())-(ra_t-x_t.asin().to_degrees())))
}

fn horizontal_arc(ra_t:f64,dec_t:f64,ra_m:f64,dec_m:f64,ramc:f64,lat:f64,classic:bool)->Option<f64> {
    let az=azimuth(ra_t,dec_t,ramc,lat);
    if classic {
        let p=(lat.to_radians().cos()*az.to_radians().sin().abs()).asin().to_degrees();
        let east=mundane_position_circle_v313::meridian_flags(ra_t.rem_euclid(360.0),ramc).1;
        let sign=if lat>=0.0 {1.0} else {-1.0};
        return under_pole_arc(sign*p*if east {-1.0} else {1.0},ra_t,dec_t,ra_m,dec_m);
    }
    let (f,a,d)=(lat.to_radians(),(az+90.0).to_radians(),dec_m.to_radians());
    let (nx,ny,nz)=(-a.cos()*f.sin(),-a.sin(),a.cos()*f.cos());
    let (aa,bb,cc)=(nx*d.cos(),ny*d.cos(),-nz*d.sin());
    let rr=aa.hypot(bb);
    if rr<1e-12 || cc.abs()>rr {return None;}
    let (base,off)=(bb.atan2(aa),(cc/rr).clamp(-1.0,1.0).acos());
    let mut best:Option<f64>=None;
    for h in [base+off,base-off] {
        let ra_new=ramc-h.to_degrees();
        if norm180(azimuth(ra_new,dec_m,ramc,lat)-az).abs()>1e-6 {continue;}
        let arc=norm180(ra_m-ra_new);
        if best.is_none_or(|v|arc.abs()<v.abs()) {best=Some(arc);}
    }
    best
}

fn koch_arc(ra_t:f64,dec_t:f64,ra_m:f64,dec_m:f64,ramc:f64,lat:f64,classic:bool)->Option<f64> {
    let east=if classic {mundane_position_circle_v313::meridian_flags(ra_t.rem_euclid(360.0),ramc).1}
        else {norm180(ra_t-ramc)>0.0};
    under_pole_arc(if east {lat} else {-lat},ra_t,dec_t,ra_m,dec_m)
}

fn topocentric_arc(ra_t:f64, dec_t:f64, ra_m:f64, dec_m:f64,
                   ramc:f64, lat:f64, classic:bool) -> Option<f64> {
    let ad=mundane_alcabitius_v313::ascensional_difference(dec_t,lat)?;
    let md=norm180(ra_t-ramc);
    let ratio=if md.abs()<=90.0+ad { md.abs()/(90.0+ad) }
              else { (180.0-md.abs())/(90.0-ad) };
    let east=if classic { mundane_position_circle_v313::meridian_flags(ra_t.rem_euclid(360.0),ramc).1 }
             else { md>0.0 };
    let pole=(lat.to_radians().tan()*ratio).atan() * if east {1.0} else {-1.0};
    let x_t=pole.tan()*dec_t.to_radians().tan();
    let x_m=pole.tan()*dec_m.to_radians().tan();
    if x_t.abs()>=1.0 || x_m.abs()>=1.0 { return None; }
    Some(norm180((ra_m-x_m.asin().to_degrees())-(ra_t-x_t.asin().to_degrees())))
}

fn placidus_under_pole_arc(ra_t:f64, dec_t:f64, ra_m:f64, dec_m:f64,
                           ramc:f64, lat:f64) -> Option<f64> {
    let pole = mundane_alcabitius_v313::placidus_pole(ra_t,dec_t,ramc,lat)?.to_radians();
    let x_t = pole.tan()*dec_t.to_radians().tan();
    let x_m = pole.tan()*dec_m.to_radians().tan();
    if x_t.abs() >= 1.0 || x_m.abs() >= 1.0 { return None; }
    Some(norm180((ra_m-x_m.asin().to_degrees())-(ra_t-x_t.asin().to_degrees())))
}

pub(super) fn compute(ep:&EphemerisSession, q:&Value, promissors:&[Point], significators:&[Point],
    aspect_latitude:&AspectLatitude<'_>, eps:f64, axis_lat:f64,
    geo_lat:f64, geo_ramc:f64, years:f64, projection:&str) -> Vec<Row> {
    let prom_moves = q.get("pdTradConverse").is_some_and(|v| !crate::western_objects::source_truthy(Some(v)));
    let classic = q["pdGeometry"].as_str() == Some("classic");
    let mut rows: Vec<Row> = Vec::new();
    for prom in promissors {
        let prom_lat = aspect_latitude.latitude(prom);
        let (ra_p, dec_p) = equatorial(ep,prom.lon,prom_lat,eps);
        for sig in significators {
            if prom.body == sig.body { continue; }
            if sig.is_angle {
                if let Some((arc,_)) = arc_source_with_core_geometry(ep,eps,axis_lat,geo_lat,geo_ramc,prom,sig,prom_lat,years) {
                    if arc.abs() <= years { rows.push((arc,prom.name.clone(),sig.name.clone(),"Z".into())); }
                }
                continue;
            }
            let sig_lat=if projection=="morinus" && !prom_moves {0.0} else {sig.lat};
            let (ra_s,dec_s) = equatorial(ep,sig.lon,sig_lat,eps);
            let (ra_target,dec_target,ra_moving,dec_moving) = if prom_moves {
                (ra_s,dec_s,ra_p,dec_p)
            } else { (ra_p,dec_p,ra_s,dec_s) };
            let arc = match projection {
                "morinus" => if prom_moves {
                    super::field_plane_v313::ecliptic_circle(sig.lon,ra_p,dec_p,eps)
                } else {super::field_plane_v313::ecliptic_circle(prom.lon,ra_s,dec_s,eps)},
                "horizontal" => horizontal_arc(ra_target,dec_target,ra_moving,dec_moving,geo_ramc,geo_lat,classic),
                "koch" => koch_arc(ra_target,dec_target,ra_moving,dec_moving,geo_ramc,geo_lat,classic),
                "placidus" => mundane_alcabitius_v313::zodiacal_semiarc(
                    ra_target,dec_target,ra_moving,dec_moving,geo_ramc,geo_lat,classic),
                "topocentric" => topocentric_arc(
                    ra_target,dec_target,ra_moving,dec_moving,geo_ramc,geo_lat,classic),
                "placidus_under_pole" => placidus_under_pole_arc(
                    ra_target,dec_target,ra_moving,dec_moving,geo_ramc,geo_lat),
                _ if classic => mundane_position_circle_v313::classic_zodiacal_arc(
                    ra_target,dec_target,ra_moving,dec_moving,geo_ramc,geo_lat),
                _ => mundane_position_circle_v313::pole_circle_arc(
                    ra_target,dec_target,ra_moving,dec_moving,geo_ramc,geo_lat),
            };
            if let Some(arc) = arc {
                if arc.is_finite() && arc.abs() > 1e-12 && arc.abs() < years {
                    rows.push((arc,prom.name.clone(),sig.name.clone(),"Z".into()));
                }
            }
        }
    }
    if years > 180.0 {
        for (arc,prom,sig,cat) in rows.clone() {
            for m in 1.. {
                let mut added = false;
                for next in [arc+360.0*m as f64,arc-360.0*m as f64] {
                    if next.abs() <= years {
                        rows.push((next,prom.clone(),sig.clone(),cat.clone()));
                        added = true;
                    }
                }
                if !added { break; }
            }
        }
    }
    let direct = q.get("pdDirect").is_none_or(|v| crate::western_objects::source_truthy(Some(v)));
    let converse = q.get("pdConverse").is_none_or(|v| crate::western_objects::source_truthy(Some(v)));
    let side = q["pdAspectSide"].as_i64().unwrap_or(0);
    rows.retain(|r| ((r.0 > 0.0 && (direct || !converse)) || (r.0 < 0.0 && converse))
        && zodiacal_aspect_side_keeps(&r.1,&r.2,side));
    rows
}
