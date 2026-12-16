//! Selected-row real original PD special points. Original Windows
//! perpredict._pdFixedStarPoints / _pdLotPoints / _pdIntermediateCuspPoints
//! are used for the event's own spatial marker, not a synthetic body.
//! The body positions in this module are natal; the parent rotates their
//! equatorial RA by the selected genuine signed event arc.
use xuanyu_ephe::{EphemerisSession,SWIEPH,SPEED};
use serde_json::{json,Value};
const STARS:[&str;15]=[
 "Aldebaran","Regulus","Antares","Fomalhaut","Algol",
 "Alcyone","Capella","Sirius","Procyon","Algorab","Spica",
 "Arcturus","Alphecca","Vega","Deneb Algedi",
];
use crate::western_primitives::norm360 as norm;
fn virtual_base<'a>(id:&'a str)->Result<Option<(&'a str,&'a str,f64)>,String>{
 let Some((prefix,tail))=id.split_once('_')else{return Ok(None)};
 if !["N","D","S","A","C","PD","PC"].contains(&prefix) {
  return Ok(None);
 }
 let Some((body,angle))=tail.rsplit_once('_')else{return Ok(None)};
 if body.is_empty(){return Err(format!("无效原版主限事件点编号 {id}"));}
 let deg=angle.parse::<f64>().map_err(|_|format!("无效原版相位角 {id}"))?;
 if !deg.is_finite()||deg<0.||deg>180.||
  (prefix=="N"&&deg!=0.)||
  (!["N","D","S"].contains(&prefix)&&deg!=0.)||
  (["D","S"].contains(&prefix)&&deg==0.) {
  return Err(format!("非原版主限相位角 {id}"));
 }
 Ok(Some((prefix,body,deg)))
}

/// Windows PerPredict.getPrimaryDirection3D joins only physical 3D point IDs;
/// MP_<body>_HOR/MER and RP_<body>_HOR/MER are mundane/rapt axis
/// *conditions*, not extra ecliptic points. Source omits these IDs from
/// points rather than claiming their natal body is the parallel event ray.
pub(super) fn unsupported_mundane_parallel(id:&str)->Option<&'static str>{
 let (prefix,tail)=id.split_once('_')?;
 if !["MP","RP"].contains(&prefix){return None;}
 let (body,axis)=tail.rsplit_once('_')?;
 if body.is_empty()||!["HOR","MER"].contains(&axis){return None;}
 Some(if prefix=="MP"{"世俗平行"}else{"急动平行"})
}
/// A clicked virtual event must be valid for the original source settings
/// that produced its 5-field PD row, not just an arbitrary syntactically
/// recognizable D/S/A/C/T/PD/PC string from stale sessionStorage.
fn check_original_selected_virtual_options(prefix:&str,angle:f64,
 id:&str,request:&Value)->Result<(),String>{
 if ["D","S","N"].contains(&prefix) && angle>0. {
  if let Some(aspects)=request.get("pdaspects").and_then(Value::as_array){
   let enabled=aspects.iter().any(|v|v.as_f64().or_else(||
     v.as_i64().map(|x|x as f64))==Some(angle));
   if !enabled{return Err(format!(
    "选中主限虚点 {id} 的相位 {angle}° 不在原版 pdaspects 启用集合中"));}
  }
 }
 let flag=match prefix{
  "A"|"C"=>Some("pdAntiscia"),"PD"|"PC"=>Some("pdParallel"),
  _=>None
 };
 if let Some(key)=flag{
  if request.get(key).is_some() &&
    !crate::western_objects::source_truthy(request.get(key)){
    return Err(format!("选中主限虚点 {id} 需要原版 {key} 已启用"));
  }
 }
 Ok(())
}
pub(super) fn decode_source_id(id:&str)->Option<(&str,&str)> {
 let (prefix,tail)=id.split_once('_')?;
 let (body,aspect)=tail.rsplit_once('_')?;
 if aspect!="0"||body.is_empty(){return None;}
 Some((prefix,body))
}
fn natal_point(id:&str,objects:&[Value],lots:&[Value])->Option<Value>{
 objects.iter().chain(lots.iter()).find(|v|v["id"].as_str()==Some(id)
  &&v["lon"].as_f64().is_some_and(f64::is_finite)).cloned()
}
/// The complete source roster uses unique FS_/LT_/HC_ event ids; the
/// corresponding N_ signifier reuses the very same birth-epoch coordinates.
pub(super) fn source_point(
 ep:&EphemerisSession,source_id:&str,jd:f64,latitude:f64,
 longitude:f64,frame:u8,southchart:bool,terms_variant:i64,
 request:&Value,is_diurnal:bool,objects:&[Value],lots:&[Value]
)->Result<Option<Value>,String>{
 if unsupported_mundane_parallel(source_id).is_some(){
  // Reject fabricated MP_/RP_ source bodies, and never substitute their
  // natal positions for the original missing 3-D parallel-event rays.
  let body=source_id.split_once('_').and_then(|(_,tail)|
    tail.rsplit_once('_').map(|(base,_)|base)).unwrap_or("");
  if natal_point(body,objects,lots).is_none(){
   return Err(format!("原版世俗／急动平行迫星 {body} 不在真实出生盘中"));
  }
  // Windows PerPredict.getPrimaryDirection3D omits these independent dots.
  return Ok(None);
 }
 if source_id.starts_with("T_"){
  if request.get("pdTerms").is_some() &&
     !crate::western_objects::source_truthy(request.get("pdTerms")) {
    return Err(format!("选中主限界点 {source_id} 必须启用原版 pdTerms"));
  }
  let lon=crate::astro_primary_direction_original::original_term_marker_lon(
   terms_variant,source_id,request,is_diurnal)?
   .ok_or_else(||format!("原版界表无主限界点 {source_id}"))?;
  return Ok(Some(json!({"id":source_id,"kind":"term",
    "lon":norm(lon),"lat":0.0})));
 }
 if let Some((prefix,body,aspect))=virtual_base(source_id)?{
  check_original_selected_virtual_options(prefix,aspect,source_id,request)?;
  if ["D","S","A","C","PD","PC"].contains(&prefix)||aspect!=0.{
   let base=natal_point(body,objects,lots)
    .ok_or_else(||format!("本命原生星体 {body} 未找到，拒绝生成虚假主限虚点"))?;
   let lon=base["lon"].as_f64()
    .ok_or_else(||format!("原版点位 {body} 没有可用黄经"))?;
   let virtual_lon=match prefix{
    "D"=>norm(lon+aspect),"S"=>norm(lon-aspect),
    "A"|"PD"=>norm(180.-lon),
    "C"|"PC"=>norm(360.-lon),
    "N" if aspect!=0.=>norm(lon+aspect),
    _=>return Err(format!("无效原版主限虚点 {source_id}"))
   };
   return Ok(Some(json!({"id":source_id,
    // Windows PerPredict._pd3dKindOf classifies PD_/PC_ as planet
    // (even though their coordinates share the antiscia transform).
    "kind":if ["A","C"].contains(&prefix){"antiscia"}
      else if ["PD","PC"].contains(&prefix){"planet"}else{"aspect"},
    "lon":virtual_lon,"lat":0.0})));
  }
 }
 let Some((prefix,body))=decode_source_id(source_id)else{return Ok(None)};
 if !["N","FS","LT","HC"].contains(&prefix){return Ok(None);}
 let is_star=STARS.contains(&body);
 if is_star&&["N","FS"].contains(&prefix) {
  // Original perchart._getFixedStars67Cached -> swe.fixstar_ut:
  // southern relocation rotates ecliptic longitude only.
  let x=ep.fixed_star(jd,body,SWIEPH|SPEED)?;
  return Ok(Some(json!({"id":source_id,"kind":"star",
   "lon":norm(x[0]+if southchart{180.}else{0.}),
   "lat":x[1]})));
 }
 if prefix=="FS" {return Err(format!("原版主限恒星清单不包含 {body}，拒绝虚拟恒星"));}
 if body.starts_with("Pars ")&&["N","LT"].contains(&prefix){
  let candidate=natal_point(body,objects,lots)
   .ok_or_else(||format!("原生本命阿拉伯点 {body} 缺失，拒绝虚拟坐标"))?;
  if prefix=="LT"&&body=="Pars Fortuna"{
   return Err("原版福点已属于主限核心，不生成重复 LT_ 迫星".into());
  }
  return Ok(Some(json!({"id":source_id,"kind":"lot",
   "lon":candidate["lon"],"lat":0.0})));
 }
 if prefix=="LT" {return Err(format!("无原版阿拉伯点 {body}"));}
 if body.starts_with("Cusp")&&["N","HC"].contains(&prefix){
  let index=body.strip_prefix("Cusp").and_then(|t|t.parse::<usize>().ok())
   .filter(|i|[2,3,5,6,8,9,11,12].contains(i))
   .ok_or_else(||format!("非原版中间宫始点 {body}"))?;
  let houses=crate::astro_primary_direction_original::original_polar_safe_houses(ep,jd,latitude,longitude,frame)?;
  return Ok(Some(json!({"id":source_id,"kind":"house",
   "lon":norm(houses.cusps[index-1]),"lat":0.0})));
 }
 if prefix=="HC"{return Err(format!("非原版宫头迫星 {body}"));}
 if prefix=="N"&&["Asc","Desc","MC","IC","Vertex"].contains(&body){
  // Main original PD core natal angles derive from Placidus Swiss houses_ex.
  let angles=ep.houses(jd,latitude,longitude,b'P',0)?.angles;
  let lon=match body{"Asc"=>angles[0],"Desc"=>angles[0]+180.,
   "MC"=>angles[1],"IC"=>angles[1]+180.,_=>angles[3]};
  return Ok(Some(json!({"id":source_id,
   "kind":if body=="Vertex"{"vertex"}else{"angle"},
   "lon":norm(lon),"lat":0.0})));
 }
 // N_ ordinary natal physical bodies; unsupported virtual rays remain absent.
 Ok(natal_point(body,objects,lots).map(|v|{
  let projection=request["pdProjection"].as_str().unwrap_or("ptolemy");
  let zodiacal=request["eventCategory"].as_str().unwrap_or("Z")=="Z";
  // Independently executed Windows PerPredict._pd3dEnginePointList:
  // placidus/topocentric significators and duplicate N_ body promissors
  // have β=0; regio/campanus position-circle dual retains true β.
  let zero_lat=zodiacal&&matches!(projection,
   "placidus"|"topocentric"|"placidus_under_pole");
  // Original _pd3dKindOf: N_Node= node; other real N objects=planet.
  let kind=if ["North Node","South Node"].contains(&body){"node"}
    else{"planet"};
  json!({"id":source_id,"kind":kind,"lon":v["lon"],
    "lat":if zero_lat{0.0}else{v["lat"].as_f64().unwrap_or(0.0)}})
 }))
}
#[cfg(test)]
mod selected_original_points{
 use super::*;
 #[test]
 fn original_special_role_prefix_and_no_synthetic_aspect(){
  assert_eq!(decode_source_id("FS_Aldebaran_0"),Some(("FS","Aldebaran")));
  assert_eq!(decode_source_id("LT_Pars Spirit_0"),Some(("LT","Pars Spirit")));
  assert_eq!(decode_source_id("N_Spica_0"),Some(("N","Spica")));
  assert_eq!(decode_source_id("HC_Cusp12_0"),Some(("HC","Cusp12")));
  assert_eq!(decode_source_id("N_Moon_180"),None);
  assert_eq!(decode_source_id("S_Sun_60"),None);
  assert_eq!(virtual_base("D_Sun_60").unwrap(),Some(("D","Sun",60.)));
  assert_eq!(virtual_base("S_Moon_120").unwrap(),Some(("S","Moon",120.)));
  assert_eq!(virtual_base("PD_North Node_0").unwrap(),
   Some(("PD","North Node",0.)));
  assert_eq!(virtual_base("FS_Aldebaran_0").unwrap(),None);
  assert!(virtual_base("D_Sun_0").is_err());
  assert!(virtual_base("A_Moon_90").is_err());
  assert!(virtual_base("N_Moon_180").is_err());
  assert!(virtual_base("N_Sun_60").is_err());
  assert_eq!(unsupported_mundane_parallel("MP_Sun_HOR"),Some("世俗平行"));
  assert_eq!(unsupported_mundane_parallel("RP_Mars_MER"),Some("急动平行"));
  assert_eq!(unsupported_mundane_parallel("PD_Sun_0"),None);
  assert_eq!(unsupported_mundane_parallel("MP_Moon_INVALID"),None);
  assert_eq!(unsupported_mundane_parallel("RP__MER"),None);
  assert_eq!(STARS.len(),15);
 }
}
