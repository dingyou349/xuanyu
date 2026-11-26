//! Windows pd_engine.py::position_circle_samples, Swiss native backend.
//! Placidus / Topocentric curves are level sets of swe_house_pos, not
//! Regiomontanus/Campanus great circles. Every point must satisfy the
//! original mundane-position residual before it enters the 3-D renderer.
use horosa_ephe::EphemerisSession;
use serde_json::{json,Value};
fn norm(x:f64)->f64{x.rem_euclid(360.)}
fn norm180(x:f64)->f64{(x+180.).rem_euclid(360.)-180.}
fn find_roots<F:Fn(f64)->Option<f64>>(f:&F, center:f64, span:i32)->Vec<f64>{
 let mut out=Vec::new();
 let mut d0=-(span as f64);
 let mut f0=f(center+d0);
 for i in 1..=2*span{
  let d1=-(span as f64)+i as f64;
  let f1=f(center+d1);
  if let (Some(a),Some(b))=(f0,f1){
   if a==0.0 {out.push(center+d0);}
   else if a*b<0.0 && (b-a).abs()<90.0 {
    let (mut left,mut right,mut fl)=(d0,d1,a);
    for _ in 0..60 {
     let mid=0.5*(left+right);
     let Some(fm)=f(center+mid) else {break};
     if fl*fm<=0.0 {right=mid;} else {left=mid;fl=fm;}
    }
    out.push(center+0.5*(left+right));
   }
  }
  d0=d1;f0=f1;
 }
 out
}
fn root<F:Fn(f64)->Option<f64>>(f:&F,hint:Option<f64>)->Option<f64>{
 let scans=hint.map(|h|vec![(h,12),(0.0,180)]).unwrap_or_else(||vec![(0.0,180)]);
 for (center,span) in scans {
  let mut best:Option<(f64,f64)>=None;
  for r in find_roots(f,center,span) {
   let Some(mut value)=f(r).map(f64::abs) else {continue};
   let mut h=r;
   if value>1e-9 {
    for magnitude in [1e-9,3e-9,1e-8,3e-8,1e-7,3e-7,1e-6,3e-6,1e-5,3e-5] {
     for sign in [1.0,-1.0] {
      if let Some(v)=f(r+sign*magnitude).map(f64::abs) {
       if v<value {h=r+sign*magnitude;value=v;}
       if value<=1e-9 {break;}
      }
     }
     if value<=1e-9 {break;}
    }
   }
   if value<=1e-9 && best.is_none_or(|(_,v)|value<v) {best=Some((norm180(h),value));}
  }
  if let Some((h,_))=best {return Some(h);}
 }
 None
}
/// pd_engine.eq_to_ecl uses its own inverse spherical rotation rather than
/// swe_cotrans; tiny differences can change Topocentric's quantized roots.
fn eq_to_ecl(ra:f64,decl:f64,eps:f64)->(f64,f64){
 let (r,d,e)=(ra.to_radians(),decl.to_radians(),(-eps).to_radians());
 let lon=(r.sin()*e.cos()-d.tan()*e.sin()).atan2(r.cos()).to_degrees();
 let lat=(d.sin()*e.cos()+d.cos()*e.sin()*r.sin()).clamp(-1.0,1.0).asin().to_degrees();
 (norm(lon),lat)
}
/// The installed 3.13 Horizontal/Koch sky samples use improved geometry,
/// independent of the event table's classic/improved setting.
pub(super) fn new_pole_samples(lon:f64,lat:f64,armc:f64,phi:f64,eps:f64,kind:&str)->Vec<Vec<Value>> {
 let (l,b,e)=(lon.to_radians(),lat.to_radians(),eps.to_radians());
 let ra=norm((l.sin()*e.cos()-b.tan()*e.sin()).atan2(l.cos()).to_degrees());
 let decl=(b.sin()*e.cos()+b.cos()*e.sin()*l.sin()).clamp(-1.0,1.0).asin().to_degrees();
 if kind=="horizontal" {
  let (h,d,f)=((armc-ra).to_radians(),decl.to_radians(),phi.to_radians());
  // The source normalizes azimuth in degrees before converting it back to
  // radians for horizon_to_eq. Preserve that rounding: at the equator it
  // determines the ordering of symmetric samples with nearly equal declination.
  let az=(-h.sin()*d.cos()).atan2(f.cos()*d.sin()-f.sin()*d.cos()*h.cos())
   .to_degrees().rem_euclid(360.0).to_radians();
  let mut segment=Vec::with_capacity(64);
  for i in 0..64 {
   let alt=(-89.0+178.0*i as f64/63.0).to_radians();
   let x=alt.cos()*az.cos()*(-f.sin())+alt.sin()*f.cos();
   let y=-alt.cos()*az.sin();
   let z=alt.cos()*az.cos()*f.cos()+alt.sin()*f.sin();
   let ra=norm(armc-y.atan2(x).to_degrees());
   let decl=z.clamp(-1.0,1.0).asin().to_degrees();
   let (lon,lat)=eq_to_ecl(ra,decl,eps);
   segment.push(json!({"ra":ra,"decl":decl,"lon":lon,"lat":lat}));
  }
  segment.sort_by(|a,b|a["decl"].as_f64().unwrap().total_cmp(&b["decl"].as_f64().unwrap()));
  return vec![segment];
 }
 if kind!="koch" {return vec![];}
 let pole=if norm180(ra-armc)>0.0 {phi} else {-phi};
 let tp=pole.to_radians().tan();
 let x0=tp*decl.to_radians().tan();
 if x0.abs()>=1.0 {return vec![];}
 let oa=ra-x0.asin().to_degrees();
 let limit=if tp.abs()<1e-12 {89.0} else {89.0_f64.min(90.0-pole.abs()-1e-6)};
 let mut segment=Vec::with_capacity(64);
 for i in 0..64 {
  let decl=-limit+2.0*limit*i as f64/63.0;
  let x=tp*decl.to_radians().tan();
  if x.abs()>=1.0 {continue;}
  let ra=norm(oa+x.asin().to_degrees());
  let (lon,lat)=eq_to_ecl(ra,decl,eps);
  segment.push(json!({"ra":ra,"decl":decl,"lon":lon,"lat":lat}));
 }
 if segment.is_empty() {vec![]} else {vec![segment]}
}
/// 3.13 samples each signed pole circle rather than a Swiss contour.
pub(super) fn topocentric_pole_samples(lon:f64,lat:f64,armc:f64,phi:f64,eps:f64)->Vec<Vec<Value>> {
 pole_samples(lon,lat,armc,phi,eps,false)
}
// This source module is also included by event_chart, which only needs the
// legacy Swiss sampler; sky_geometry uses this entry point.
#[allow(dead_code)]
pub(super) fn placidus_pole_samples(lon:f64,lat:f64,armc:f64,phi:f64,eps:f64)->Vec<Vec<Value>> {
 pole_samples(lon,lat,armc,phi,eps,true)
}
fn pole_samples(lon:f64,lat:f64,armc:f64,phi:f64,eps:f64,placidus:bool)->Vec<Vec<Value>> {
 let (l,b,e)=(lon.to_radians(),lat.to_radians(),eps.to_radians());
 let ra=norm((l.sin()*e.cos()-b.tan()*e.sin()).atan2(l.cos()).to_degrees());
 let dec=(b.sin()*e.cos()+b.cos()*e.sin()*l.sin()).clamp(-1.0,1.0).asin().to_degrees();
 let x=phi.to_radians().tan()*dec.to_radians().tan();
 if x.abs()>=1.0{return vec![];}
 let ad=x.asin().to_degrees();
 let md=norm180(ra-armc);
 let ratio=if md.abs()<=90.0+ad {md.abs()/(90.0+ad)} else {(180.0-md.abs())/(90.0-ad)};
 let sign=if md>0.0{1.0}else{-1.0};
 let pole=if placidus {
  let Some(pole)=crate::astro_primary_direction_original::mundane_alcabitius_v313::placidus_pole(ra,dec,armc,phi) else {return vec![];};
  pole
 } else {sign*(phi.to_radians().tan()*ratio).atan().to_degrees()};
 let tp=pole.to_radians().tan();
 let x0=tp*dec.to_radians().tan();
 if x0.abs()>=1.0{return vec![];}
 let oa=ra-x0.asin().to_degrees();
 let limit=if tp.abs()<1e-12{89.0}else{89.0_f64.min(90.0-pole.abs()-1e-6)};
 let mut segment=Vec::with_capacity(64);
 for i in 0..64 {
  let decl=-limit+2.0*limit*i as f64/63.0;
  let x=tp*decl.to_radians().tan();
  if x.abs()>=1.0{continue;}
  let ra=norm(oa+x.asin().to_degrees());
  let (lon,lat)=eq_to_ecl(ra,decl,eps);
  segment.push(json!({"ra":ra,"decl":decl,"lon":lon,"lat":lat}));
 }
 if segment.is_empty(){vec![]}else{vec![segment]}
}
fn mundane(ep:&EphemerisSession,lon:f64,lat:f64,
 armc:f64,phi:f64,eps:f64,code:u8)->Option<f64>{
 ep.house_position(norm(armc),phi,eps,lon,lat,code).ok()
  .filter(|v|v.is_finite()).map(|v|norm((v-1.)*30.))
}
pub(super) fn source_samples(ep:&EphemerisSession,
 lon:f64,lat:f64,armc:f64,phi:f64,eps:f64,method:&str
)->Result<Vec<Vec<Value>>,String>{
 let code=match method{"placidus"|"placidus_under_pole"=>b'P',
  "topocentric"=>b'T',_=>return Err(format!("非原版采样位置圈流派 {method}"))};
 let target=mundane(ep,lon,lat,armc,phi,eps,code)
  .ok_or_else(||format!("Swiss {method} 应星世俗位置不可解"))?;
 let mut segments:Vec<Vec<Value>>=vec![];
 let mut current:Vec<Value>=vec![];
 let mut hint:Option<f64>=None;
 for index in 0..64{
  let decl=-89.+178.*index as f64/63.;
  let f=|h:f64|->Option<f64>{
   let (lon,lat)=eq_to_ecl(norm(armc-h),decl,eps);
   mundane(ep,lon,lat,armc,phi,eps,code)
    .map(|pos|norm180(pos-target))
  };
  if let Some(h)=root(&f,hint){
   hint=Some(h);
   let ra=norm(armc-h);
   let (lon,lat)=eq_to_ecl(ra,decl,eps);
   current.push(json!({"ra":ra,"decl":decl,
    "lon":lon,"lat":lat}));
  }else{
   hint=None;
   if !current.is_empty(){segments.push(std::mem::take(&mut current));}
  }
 }
 if !current.is_empty(){segments.push(current);}
 Ok(segments)
}
#[cfg(test)]
mod source_numeric_roots{
 use super::*;
 #[test]
 fn root_search_bisection_and_discontinuous_angle_not_fake(){
  let linear=root(&|h|Some(h-23.4567),None).unwrap();
  assert!((linear-23.4567).abs()<1e-8);
  let discontinuous=root(&|h|Some(norm180(h+180.1)),None).unwrap();
  assert!((discontinuous-179.9).abs()<1e-8);
  assert!(root(&|_|Some(10.),None).is_none());
  assert!(root(&|_|None,None).is_none());
 }
}
