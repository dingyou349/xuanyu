//! Installed 3.13 Field Plane: first future longitude crossing supplies latitude.
use super::{equatorial, mundane_alcabitius_v313, mundane_position_circle_v313,
    norm180, zodiacal_aspect_side_keeps, Point, ID_NAMES};
use xuanyu_ephe::EphemerisSession;
use serde_json::Value;
use std::collections::BTreeMap;

type Row = (f64, String, String, String);

/// Scan monotonic segments, splitting at stations so close retrograde crossings
/// are not missed. These steps and bisection counts match pd_fieldplane.py.
pub(crate) fn first_arrival_latitude(ep: &EphemerisSession, jd: f64, body: i32,
    target: f64, flags: i32, conjunction: bool) -> Result<Option<f64>, String> {
    // _coreTrueNodeBaseLons resets the installed Python Swiss global sidereal
    // mode to Lahiri immediately before this scan, even for another ayanamsa.
    let position=|t| if flags & xuanyu_ephe::SIDEREAL != 0 {
        ep.planet_in_sidereal_mode(t,body,flags,xuanyu_ephe::SiderealMode{mode:1,t0:0.0,ayan_t0:0.0})
    } else {ep.planet(t,body,flags)};
    let step = match body { 0 => 2.0, 1 => 0.25, 2|3 => 1.0, 4 => 2.0,
        5 => 5.0, 6 => 10.0, 7..=9 => 20.0, _ => 5.0 };
    let start = if conjunction { 1.0 } else { 1.0 / 86400.0 };
    let mut t0 = jd + start;
    let base = if conjunction { t0 } else { jd };
    let mut p0 = position(t0)?;
    let mut k = 1;
    while (k as f64)*step <= 200_000.0+step {
        let t1 = base+(k as f64)*step;
        let p1 = position(t1)?;
        let mut segments = vec![(t0,p0)];
        if p0[3]*p1[3] < 0.0 {
            let (mut lo,mut hi,mut vl)=(t0,t1,p0[3]);
            for _ in 0..35 {
                let mid=(lo+hi)/2.0;
                let vm=position(mid)?[3];
                if vm*vl <= 0.0 {hi=mid;} else {lo=mid;vl=vm;}
            }
            let station=(lo+hi)/2.0;
            segments.push((station,position(station)?));
        }
        segments.push((t1,p1));
        for segment in segments.windows(2) {
            let (ta,pa)=segment[0];
            let (tb,pb)=segment[1];
            let va=norm180(pa[0]-target);
            let vb=norm180(pb[0]-target);
            if (vb-va).abs()<180.0 && va*vb<=0.0 {
                let (mut lo,mut hi,mut vlo)=(ta,tb,va);
                for _ in 0..45 {
                    let mid=(lo+hi)/2.0;
                    let vm=norm180(position(mid)?[0]-target);
                    if vm*vlo<=0.0 {hi=mid;} else {lo=mid;vlo=vm;}
                }
                return Ok(Some(position((lo+hi)/2.0)?[1]));
            }
        }
        t0=t1;p0=p1;k+=1;
    }
    Ok(None)
}

pub(crate) fn latitude(ep:&EphemerisSession, q:&Value, jd:f64, flags:i32,
    id:&str, body:&str, lon:f64, base_lat:f64) -> Result<Option<f64>,String> {
    let classic=q["pdGeometry"].as_str().is_some_and(|v|v.eq_ignore_ascii_case("classic"));
    let ignore=!classic && crate::western_objects::source_truthy(q.get("pdIgnorePromLat"));
    let prefix=id.split('_').next().unwrap_or("");
    let aspect_point=["N","D","S","FS","FSD","FSS"].contains(&prefix);
    let offset=if aspect_point {id.rsplit('_').next().and_then(|s|s.parse::<f64>().ok())
        .unwrap_or(0.0).abs()} else {0.0};
    let mut beta=base_lat;
    if (offset>1e-9 || (classic && aspect_point)) && !ignore
        && !super::special_points::STARS.contains(&body) {
        if let Some((_,model))=ID_NAMES[..10].iter().find(|(name,_)|*name==body) {
            if let Some(value)=first_arrival_latitude(ep,jd,*model,lon,flags,offset<=1e-9)? {beta=value;}
            else if offset>1e-9 {return Ok(None);}
        } else if offset>1e-9 {beta=0.0;}
    }
    Ok(Some(beta))
}

pub(super) fn ecliptic_circle(lon:f64, ra:f64, decl:f64, eps:f64)->Option<f64> {
    let (ce,se)=(eps.to_radians().cos(),eps.to_radians().sin());
    let sl=lon.to_radians().sin();
    let v=decl.to_radians().sin()/ce.hypot(se*sl);
    if v.abs()>1.0{return None;}
    let beta=v.asin()-(se*sl).atan2(ce);
    let cb=beta.cos();
    let target=(sl*cb*ce-beta.sin()*se).atan2(lon.to_radians().cos()*cb).to_degrees();
    Some(norm180(ra-target))
}

pub(super) fn compute(ep:&EphemerisSession,q:&Value,promissors:&[Point],significators:&[Point],
    jd:f64,flags:i32,eps:f64,lat:f64,ramc:f64,years:f64,projection:&str)->Result<Vec<Row>,String> {
    let classic=q["pdGeometry"].as_str().is_some_and(|v|v.eq_ignore_ascii_case("classic"));
    let edmund=projection=="in_zodiaco_abs";
    let mut rows:Vec<Row>=Vec::new();
    let mut cache=BTreeMap::<(String,i64,bool),Option<f64>>::new();
    for prom in promissors {
        let prefix=prom.name.split('_').next().unwrap_or("");
        if edmund && ["S","FSS"].contains(&prefix) {continue;}
        let aspect_point=["N","D","S","FS","FSD","FSS"].contains(&prefix);
        let offset=if aspect_point {prom.name.rsplit('_').next().and_then(|s|s.parse::<f64>().ok())
            .unwrap_or(0.0).abs()} else {0.0};
        let key=(prom.body.clone(),(prom.lon*1e9).round() as i64,offset<=1e-9);
        let beta=if let Some(value)=cache.get(&key) {*value} else {
            let value=latitude(ep,q,jd,flags,&prom.name,&prom.body,prom.lon,prom.lat)?;
            cache.insert(key,value);value
        };
        let Some(beta)=beta else {continue;};
        let (ra_q,dec_q)=equatorial(ep,prom.lon,beta,eps);
        for sig in significators {
            if prom.body==sig.body || sig.is_angle {continue;}
            let (ra_s,dec_s)=equatorial(ep,sig.lon,sig.lat,eps);
            let mut row_id=prom.name.clone();
            let arc=if edmund {
                if prefix=="D" {row_id=row_id.replacen("D_","S_",1);}
                else if prefix=="FSD" {row_id=row_id.replacen("FSD_","FSS_",1);}
                let mut arc=norm180(ra_s-ra_q-offset).abs();
                if offset>1e-9 {
                    if let Some(c)=mundane_alcabitius_v313::zodiacal_semiarc(ra_s,dec_s,ra_q,dec_q,ramc,lat,classic) {
                        if c.abs()<years {arc=c;row_id=prom.name.clone();}
                    }
                }
                Some(arc)
            } else {match projection {
                "placidus"=>mundane_alcabitius_v313::zodiacal_semiarc(ra_s,dec_s,ra_q,dec_q,ramc,lat,classic),
                "regiomontanus"|"campanus"=>if classic {
                    mundane_position_circle_v313::classic_zodiacal_arc(ra_s,dec_s,ra_q,dec_q,ramc,lat)
                } else {mundane_position_circle_v313::pole_circle_arc(ra_s,dec_s,ra_q,dec_q,ramc,lat)},
                "morinus"=>ecliptic_circle(sig.lon,ra_q,dec_q,eps),
                _=>Some(norm180(ra_q-ra_s)),
            }};
            if let Some(arc)=arc {
                if arc.is_finite() && arc.abs()>1e-12 && arc.abs()<years {
                    rows.push((arc,row_id,sig.name.clone(),"Z".into()));
                }
            }
        }
        let ad=|latitude:f64| {
            let x=dec_q.to_radians().tan()*latitude.to_radians().tan();
            if x.abs()>=1.0 {None} else {Some(x.asin().to_degrees())}
        };
        let mut axes=vec![("MC",norm180(ra_q-ramc).abs())];
        if let Some(ad)=ad(lat) {axes.push(("Asc",norm180(ra_q-ad-(ramc+90.0))));}
        if let Some(ad)=ad(90.0-lat) {axes.push(("Vertex",norm180(ra_q-ad-(ramc+270.0))));}
        for (axis,arc) in axes {
            if arc.abs()>1e-12 && arc.abs()<years {
                rows.push((arc,prom.name.clone(),format!("N_{axis}_0"),"Z".into()));
            }
        }
    }
    if years>180.0 {
        for (arc,prom,sig,cat) in rows.clone() {
            for m in 1.. {
                let mut added=false;
                for next in [arc+360.0*m as f64,arc-360.0*m as f64] {
                    if next.abs()<=years {rows.push((next,prom.clone(),sig.clone(),cat.clone()));added=true;}
                }
                if !added {break;}
            }
        }
    }
    let direct=q.get("pdDirect").is_none_or(|v|crate::western_objects::source_truthy(Some(v)));
    let converse=q.get("pdConverse").is_none_or(|v|crate::western_objects::source_truthy(Some(v)));
    let side=q["pdAspectSide"].as_i64().unwrap_or(0);
    rows.retain(|r| ((r.0>0.0 && (direct || !converse)) || (r.0<0.0 && converse))
        && zodiacal_aspect_side_keeps(&r.1,&r.2,side));
    Ok(rows)
}
