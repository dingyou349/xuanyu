//! Installed 3.13 Edmund Jones zodiacal directions.
use super::{arc_source,aspect_latitude::AspectLatitude,equatorial,norm,norm180,zodiacal_aspect_side_keeps,Point};
use xuanyu_ephe::EphemerisSession;
use serde_json::Value;

type Row=(f64,String,String,String);

fn ascensional_difference(decl:f64, latitude:f64)->Option<f64> {
    let x=decl.to_radians().tan()*latitude.to_radians().tan();
    if x.abs()>=1.0 {None} else {Some(x.asin().to_degrees())}
}
fn target_ra(t:f64,ad:f64,ramc:f64,classic:bool)->f64 {
    let t=t.rem_euclid(4.0);
    let ic=if classic {norm(ramc+180.0)} else {ramc+180.0};
    if t<=1.0 {ramc-t*(90.0+ad)}
    else if t<=2.0 {ic+(2.0-t)*(90.0-ad)}
    else if t<=3.0 {ic-(t-2.0)*(90.0-ad)}
    else {ramc+(4.0-t)*(90.0+ad)}
}
fn semiarc(ra_p:f64,dec_p:f64,ra_s:f64,dec_s:f64,ramc:f64,lat:f64,classic:bool)->Option<f64> {
    let ad_p=ascensional_difference(dec_p,lat)?;
    let ad_s=ascensional_difference(dec_s,lat)?;
    let md=norm180(ra_p-ramc);
    if !classic {
        let t=if md.abs()<=90.0+ad_p {
            let q=md.abs()/(90.0+ad_p);
            if md>0.0 {(4.0-q).rem_euclid(4.0)} else {q}
        } else {
            let q=(180.0-md.abs())/(90.0-ad_p);
            if md>0.0 {2.0+q} else {2.0-q}
        };
        return Some(norm180(ra_s-target_ra(t,ad_s,ramc,false)));
    }
    let ic=norm(ramc+180.0);
    let east=ramc<ra_p && ra_p<ic;
    let med=(ramc-ra_p).abs();let icd=(ic-ra_p).abs();
    let fmed=if med>180.0 {360.0-med} else {med};
    let ficd=if icd>180.0 {360.0-icd} else {icd};
    let wrap=med.min(icd)>90.0;
    let above=md.abs()<=90.0+ad_p;
    let sa_p=if above {90.0+ad_p} else {90.0-ad_p};
    let target=if !wrap || fmed>ficd {
        let q=(if wrap {ficd} else {med.min(icd)})/sa_p;
        let t=if above {if east {(4.0-q).rem_euclid(4.0)} else {q}}
            else if east {2.0+q} else {2.0-q};
        target_ra(t,ad_s,ramc,true)
    } else {
        let q=med.min(icd)/sa_p;
        if above {if east {ramc+q*(90.0+ad_s)} else {ramc-q*(90.0+ad_s)}}
        else if east {ic-q*(90.0-ad_s)} else {ic+q*(90.0-ad_s)}
    };
    Some(norm(ra_s)-target)
}

pub(super) fn compute(ep:&EphemerisSession,q:&Value,promissors:&[Point],significators:&[Point],
                      aspect_latitude:&AspectLatitude<'_>,eps:f64,lat:f64,ramc:f64,years:f64)->Vec<Row> {
    let side=q["pdAspectSide"].as_i64().unwrap_or(0);
    let sinister=side==2;
    let classic=q["pdGeometry"].as_str()==Some("classic");
    let mut rows:Vec<Row>=Vec::new();
    for prom in promissors {
        let prefix=prom.name.split('_').next().unwrap_or("");
        let drop_body=if sinister {prefix=="D"||prefix=="FSD"} else {prefix=="S"||prefix=="FSS"};
        let theta=if ["N","D","S","FS","FSD","FSS"].contains(&prefix) {
            prom.name.rsplit('_').next().and_then(|s|s.parse::<f64>().ok()).unwrap_or(0.0).abs()
        } else {0.0};
        let prom_z_lat=aspect_latitude.latitude(prom);
        let (ra_q,decl_q)=equatorial(ep,prom.lon,prom_z_lat,eps);
        for sig in significators {
            if prom.body==sig.body {continue;}
            if sig.is_angle {
                if let Some((arc,_))=arc_source(ep,eps,lat,ramc,prom,sig,prom_z_lat,years) {
                    if arc.abs()<=years {rows.push((arc,prom.name.clone(),sig.name.clone(),"Z".into()));}
                }
                continue;
            }
            if drop_body {continue;}
            let (ra_s,decl_s)=equatorial(ep,sig.lon,sig.lat,eps);
            let mut arc=norm180(ra_s-ra_q+if sinister {theta} else {-theta}).abs();
            let mut id=prom.name.clone();
            if !sinister {
                if prefix=="D" {id=id.replacen("D_","S_",1);}
                else if prefix=="FSD" {id=id.replacen("FSD_","FSS_",1);}
                if theta>0.0 {
                    if let Some(c)=semiarc(ra_s,decl_s,ra_q,decl_q,ramc,lat,classic) {
                        if c.abs()<years {arc=c;id=prom.name.clone();}
                    }
                }
            }
            if arc.abs()<=1e-12 || arc.abs()>=years {continue;}
            rows.push((arc,id,sig.name.clone(),"Z".into()));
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
    rows.retain(|r|zodiacal_aspect_side_keeps(&r.1,&r.2,side));
    rows
}
