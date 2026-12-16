//! Original Windows flatlib-ctrad2/flatlib/predictives/primarydirections.py
//! Horosa Legacy flatlib source, not a Ptolemy approximation.
//! v3.14 converts physical ecliptic positions with the date's true
//! obliquity and the selected sidereal offset; the MC uses its true RA.
use super::{norm,pd_anniversary_date,zodiacal_aspect_side_keeps};
use crate::astro_engine;
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::chart_parameters;
use serde_json::{json,Value};

const SIG_OBJECTS:[&str;15]=[
 "Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
 "Pars Fortuna","North Node","South Node","Dark Moon","Purple Clouds",
 "Uranus","Neptune","Pluto"];
#[derive(Clone)]
struct LegacyPoint {id:String,lon:f64,lat:f64}
fn difference(a:f64,b:f64)->f64{
 let d=(b-a).rem_euclid(360.);
 if d<=180. {d} else {d-360.}
}

#[cfg(test)]
mod v314_legacy_reference {
 use super::*;
 fn seconds(text:&str)->i64 {
  let (date,time)=text.split_once(' ').unwrap();
  let mut fields=date.rsplitn(3,'-');
  let day=fields.next().unwrap().parse().unwrap();
  let month=fields.next().unwrap().parse().unwrap();
  let year=fields.next().unwrap().parse().unwrap();
  let mut clock=time.split(':').map(|x|x.parse().unwrap());
  chrono::NaiveDate::from_ymd_opt(year,month,day).unwrap()
   .and_hms_opt(clock.next().unwrap(),clock.next().unwrap(),clock.next().unwrap()).unwrap()
   .and_utc().timestamp()
 }
 fn compare_fixture(fixture:Value) {
  for case in fixture["cases"].as_array().unwrap() {
   let name=case["id"].as_str().unwrap();
   let actual=super::super::compute(&case["request"]).expect(name);
   let keyed=|rows:&[Value]| rows.iter().map(|row| {
    let key=(row[1].as_str().unwrap().to_owned(),row[2].as_str().unwrap().to_owned(),row[3].as_str().unwrap().to_owned());
    (key,row.clone())
   }).collect::<std::collections::BTreeMap<_,_>>();
   let actual=keyed(actual["pdlist"].as_array().unwrap());
   let expected=keyed(case["rows"].as_array().unwrap());
   assert_eq!(actual.len(),expected.len(),"{name} count");
   for (key,want) in expected {
    let got=actual.get(&key).unwrap_or_else(||panic!("{name} missing {key:?}"));
    let a=got[0].as_f64().unwrap();let b=want[0].as_f64().unwrap();
    assert!((a-b).abs()<1e-7,"{name} {key:?}: arc {a} != {b}");
    let date=got[4].as_str().unwrap();let expected=want[4].as_str().unwrap();
    assert!((seconds(date)-seconds(expected)).abs()<=3,"{name} {key:?}: date {date} != {expected}");
   }
  }
 }
 #[test]
 fn legacy_primary_directions_match_v314_reference() {
  compare_fixture(serde_json::from_str(include_str!("../test-data/legacy-primary-v314.json")).unwrap());
 }
 #[test]
 fn legacy_time_keys_match_v314_reference() {
  compare_fixture(serde_json::from_str(include_str!("../test-data/legacy-timekeys-v314.json")).unwrap());
 }
}
fn semi_arcs(decl:f64,phi:f64)->(f64,f64){
 let ad=(decl.to_radians().tan()*phi.to_radians().tan())
   .clamp(-1.,1.).asin().to_degrees();
 let day=180.+2.*ad;
 (day,360.-day)
}
fn source_arc(pra:f64,pdec:f64,sra:f64,sdec:f64,mc:f64,phi:f64)->f64{
 let (pd,pn)=semi_arcs(pdec,phi);
 let (sd,sn)=semi_arcs(sdec,phi);
 let above=difference(mc,sra).abs()<=sd/2.+0.0003;
 let meridian=if above{mc}else{norm(mc+180.)};
 let p_half=if above{pd/2.}else{pn/2.};
 let s_half=if above{sd/2.}else{sn/2.};
 let mut p_dist=difference(meridian,pra);
 let s_dist=difference(meridian,sra);
 if p_dist<s_dist{p_dist+=360.;}
 if p_half==0.||s_half==0. {return f64::INFINITY;}
 (p_dist/p_half-s_dist/s_half)*p_half
}
fn append(out:&mut Vec<LegacyPoint>,id:String,lon:f64,lat:f64){
 out.push(LegacyPoint{id,lon:norm(lon),lat});
}
pub(super) fn compute_legacy(q:&Value)->Result<Value,String>{
 let worldly=q["pdtype"].as_i64().unwrap_or(0)==1;
 let time=chart_parameters::chart_time(q)?;
 // A southern chart's half-turn changes sign labels, not the sky. The
 // reference computes directions on an unturned twin and turns only the
 // term-boundary positions back to their physical longitudes.
 let latitude=chart_parameters::coordinate(q.get("lat").or_else(||q.get("latitude")),0.0,90.0)?;
 let southern=latitude<0.0 && crate::western_objects::source_truthy(q.get("southchart"));
 let mut physical=q.clone();
 if southern { physical["southchart"]=json!(false); }
 let natal=astro_engine::compute_western_chart(&physical)?;
 let objects=natal["chart"]["objects"].as_array().ok_or("Legacy 缺少本命原生星体")?;
 let locate=|name:&str|->Result<(f64,f64),String>{
  objects.iter().find(|o|o["id"]==name)
   .and_then(|o|o["lon"].as_f64().map(|lon|(lon,o["lat"].as_f64().unwrap_or(0.))))
   .ok_or_else(||format!("原版 Horosa Legacy 必要本命星体 {name} 不可用"))
 };
 let lat=natal["chart"]["geo"]["lat"].as_f64().ok_or("缺少本命地理纬度")?;
 let sidereal=chart_parameters::is_sidereal(q);
 let (_,sidereal_mode)=chart_parameters::ayanamsa(q);
 let ep=ephemeris::EphemerisSession::new(if sidereal{Some(sidereal_mode)}else{None})?;
 let eps=ep.planet(time.jd,-1,0)?[0];
 let flags=ephemeris::SWIEPH | ephemeris::SPEED | if sidereal {ephemeris::SIDEREAL} else {0};
 let offset=if sidereal {ep.apparent_ayanamsa(time.jd,flags)?} else {0.0};
 let mc=objects.iter().find(|o|o["id"]=="MC").and_then(|o|o["ra"].as_f64())
  .ok_or("原版 Horosa Legacy 缺少天顶赤经")?;
 let aspects=super::parse_aspects(q)?;
 let mut sig=Vec::<LegacyPoint>::new();
 let mut proms=Vec::<LegacyPoint>::new();
 for name in SIG_OBJECTS {
  let (lon,latitude)=locate(name)?;
  append(&mut sig,format!("N_{name}_0"),lon,latitude);
  for (asp,label) in &aspects {
   if *asp==0.0||*asp==180.0{
    append(&mut proms,format!("N_{name}_{label}"),lon+*asp,latitude);
   }else{
    append(&mut proms,format!("D_{name}_{label}"),lon-*asp,latitude);
    append(&mut proms,format!("S_{name}_{label}"),lon+*asp,latitude);
   }
  }
 }
 for name in ["Asc","MC"]{
  let (lon,latitude)=locate(name)?;
  append(&mut sig,format!("N_{name}_0"),lon,latitude);
 }
 // Original _buildTerms always uses Egyptian table, regardless of optional
 // user termsVariant and pdTerms. Neither is silently injected here.
 for (ruler,sign,lon) in super::terms_source::request_term_boundaries(0,&json!({}),true)?{
  append(&mut proms,format!("T_{ruler}_{sign}"),lon-if southern {180.0} else {0.0},0.);
 }
 for name in SIG_OBJECTS{
  let (lon,latitude)=locate(name)?;
  append(&mut proms,format!("A_{name}"),360.-lon+180.,latitude);
  append(&mut proms,format!("C_{name}"),360.-lon,latitude);
 }
 // Flatlib converts every generated point in the same physical frame.
 let eq=|p:&LegacyPoint,zero:bool|{
  let v=ep.transform_coordinates(norm(p.lon+offset),if zero{0.}else{p.lat},-eps);
  (v[0],v[1])
 };
 let mut result=Vec::<(f64,String,String)>::new();
 for prom in &proms {
  let (ra_p,dec_p)=eq(prom,!worldly);
  for sign in &sig {
   if prom.id==sign.id{continue;}
   let (ra_s,dec_s)=eq(sign,!worldly);
   let arc=source_arc(ra_p,dec_p,ra_s,dec_s,mc,lat);
   if arc.is_finite()&&arc>0.&&arc<100.{
    result.push((arc,prom.id.clone(),sign.id.clone()));
   }
  }
 }
 result.sort_by(|a,b|a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2)));
 // The outer 3.13 aspect-row layer filters even the legacy Flatlib list.
 // In zodiacal mode its arcs are positive and the legacy kernel ignores
 // direction switches in traditional mode. With neo-converse selected,
 // the outer layer applies those switches without changing legacy arcs.
 if !worldly {
  let side=q["pdAspectSide"].as_i64().unwrap_or(0);
  let traditional=q.get("pdTradConverse").is_none_or(|v|crate::western_objects::source_truthy(Some(v)));
  let direct=q.get("pdDirect").is_none_or(|v|crate::western_objects::source_truthy(Some(v)));
  let converse=q.get("pdConverse").is_none_or(|v|crate::western_objects::source_truthy(Some(v)));
  result.retain(|(_,prom,sig)| (traditional || direct || !converse)
    && zodiacal_aspect_side_keeps(prom,sig,side));
 }
 let lon=natal["chart"]["geo"]["lon"].as_f64().ok_or("缺少本命地理经度")?;
 let time_key=ephemeris::primary_time_key::PrimaryTimeKey::from_options(&ep,time.jd,lat,lon,q)?;
 // This branch shares the original's fixed time-key table, not ordinary
 // active direction flags or extension filters: Flatlib always emits all
 // Egyptian terms and all antiscia/contra for the 15 significators.
 let rows=result.into_iter().map(|(arc,prom,sig)|->Result<Value,String>{
  let age=time_key.years_of_arc(arc)?;
  let (_,when)=pd_anniversary_date(&ep,time.jd,age,time.zone_offset,
   ephemeris::civil_calendar::primary_year_days_option(q.get("pdYearDays")));
  Ok(json!([arc,prom,sig,if worldly{"M"}else{"Z"},when]))
 }).collect::<Result<Vec<_>,_>>()?;
 Ok(json!({"pdlist":rows,"count":rows.len(),
  "projection":"horosa_legacy","pdFramework":"aspect",
  "scope":"flatlib semiarc proportionality, 15 source bodies, 60 Egyptian terms and antiscia; physical equatorial coordinates",
  "limitations":["Synthetic v3.14 reference samples cover selected tropical, sidereal, southern and mundane cases; other time keys and latitude regions are not exhaustive"]
 }))
}

/// Unknown or explicitly null pdtype invokes PrimaryDirections.getList
/// directly in the reference: it returns both worldly and zodiacal arcs,
/// independently of the user-specified year and direction filters.
pub(super) fn compute_flatlib_both(q:&Value)->Result<Value,String>{
 let mut normalized=q.clone();
 normalized["pdtype"]=json!(0);
 normalized["pdTradConverse"]=json!(true);
 normalized["pdAspectSide"]=json!(0);
 let mut result=compute_legacy(&normalized)?;
 normalized["pdtype"]=json!(1);
 let worldly=compute_legacy(&normalized)?;
 let mut rows=result["pdlist"].as_array().cloned().ok_or("Legacy 黄道表无效")?;
 rows.extend(worldly["pdlist"].as_array().cloned().ok_or("Legacy 世俗表无效")?);
 rows.sort_by(|a,b| {
  a[0].as_f64().unwrap_or(0.0).total_cmp(&b[0].as_f64().unwrap_or(0.0))
   .then_with(||a[1].as_str().cmp(&b[1].as_str()))
   .then_with(||a[2].as_str().cmp(&b[2].as_str()))
   .then_with(||a[3].as_str().cmp(&b[3].as_str()))
 });
 result["count"]=json!(rows.len());
 result["pdlist"]=json!(rows);
 Ok(result)
}
#[cfg(test)]
mod genuine_flatlib_legacy_goldens {
 use super::*;
 #[test]
 fn five_original_executed_python_arc_samples(){
  // Independently executed Flatlib's unmodified 'arc' AST from the
  // Windows checkout with source utils/angle semantics.
  let cases=[
   (30.,0.,65.,15.,10.,39.9,331.9167493141757),
   (230.,-14.,20.,10.,280.,51.5,240.22595565224856),
   (18.,8.,195.,-12.,120.,-33.8,193.37314045878156),
   (302.,20.,92.,-9.,0.,67.,146.3513626088178),
   (0.,0.,90.,0.,30.,0.,270.)
  ];
  for (pra,pdec,sra,sdec,mc,phi,expected) in cases {
   let actual=source_arc(pra,pdec,sra,sdec,mc,phi);
   assert!((actual-expected).abs()<1e-10,"{actual} expected {expected}");
  }
 }

 #[test]
 fn original_legacy_zodiacal_and_explicit_worldly_dispatch_are_distinct(){
  let mut q=json!({"date":"1990/03/15","time":"12:30:00",
   "zone":"+08:00","lat":"39N54","lon":"116E28",
   "pdProjection":"horosa_legacy","pdtype":0,"pdYears":100,
   "pdaspects":[0,60,90,120,180]});
  let real=super::super::compute(&q).unwrap();
  assert_eq!(real["projection"],"horosa_legacy");
  let rows=real["pdlist"].as_array().unwrap();
  assert_eq!(rows.len(),878,"v3.14 Windows 1990 natal event count");
  assert!(!rows.is_empty());
  assert!(rows.iter().all(|row|row.as_array().unwrap().len()==5
   &&row[3]=="Z"&&row[0].as_f64().is_some_and(|x|x>0.&&x<100.)));
  assert!(rows.iter().any(|r|r[1].as_str().unwrap().starts_with("A_")));
  assert!(rows.iter().any(|r|r[1].as_str().unwrap().starts_with("C_")));
  assert!(rows.iter().any(|r|r[1].as_str().unwrap().starts_with("T_")));
  q["pdtype"]=json!(1);
  let worldly=super::super::compute(&q).unwrap();
  let worldly_rows=worldly["pdlist"].as_array().unwrap();
  assert!(!worldly_rows.is_empty());
  assert!(worldly_rows.iter().all(|row|row[3]=="M"));
 }
}
