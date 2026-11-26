//! v3.13 `/predict/pdpoles`: original per-significator pole metadata.
//! Uses the real natal chart, the resolved projection, and only requested
//! extra significators. The five-field primary-direction rows stay unchanged.
use horosa_ephe as ephemeris;
use horosa_ephe::chart_parameters;
use serde_json::{json,Map,Value};

fn norm(value:f64)->f64{value.rem_euclid(360.0)}
fn norm180(value:f64)->f64{(value+180.0).rem_euclid(360.0)-180.0}
fn round4(value:f64)->f64{(value*10000.0).round()/10000.0}
fn ecliptic_to_equatorial(lon:f64,lat:f64,eps:f64)->(f64,f64){
 let (l,b,e)=(lon.to_radians(),lat.to_radians(),eps.to_radians());
 let ra=(l.sin()*e.cos()-b.tan()*e.sin()).atan2(l.cos()).to_degrees();
 let dec=(b.sin()*e.cos()+b.cos()*e.sin()*l.sin()).clamp(-1.0,1.0).asin().to_degrees();
 (norm(ra),dec)
}
fn projection(q:&Value)->&str{
 let method=q["pdMethod"].as_str().unwrap_or("core_alchabitius");
 let fallback=match method{
  "placidus"|"regiomontanus"|"campanus"|"topocentric"|"in_zodiaco_lon"|
  "in_zodiaco_abs"|"horosa_legacy"|"morinus"=>method,
  _=>"ptolemy",
 };
 let value=q["pdProjection"].as_str().unwrap_or(fallback);
 match value{
  "ptolemy"|"placidus"|"regiomontanus"|"campanus"|"topocentric"|
  "placidus_under_pole"|"zodiacal"|"ra_direct"|"in_zodiaco_lon"|
  "in_zodiaco_abs"|"horosa_legacy"|"morinus"|"horizontal"|"koch"=>value,
  _=>"ptolemy",
 }
}
// The displayed poles are computed by getPdPoles independently of the arc
// kernel: Topocentric uses the signed 3.13 pole, and Horizontal chooses the
// branch that also contains a nearby point on the same vertical circle.
fn display_pole(projection:&str,ra:f64,dec:f64,ramc:f64,phi:f64)->f64{
 if projection=="koch" {return if norm180(ra-ramc)>0.0 {phi}else{-phi};}
 if projection=="topocentric" {
  let x=phi.to_radians().tan()*dec.to_radians().tan();
  if x.abs()>=1.0 {return 0.0;}
  let ad=x.asin().to_degrees();
  let md=norm180(ra-ramc);
  let ratio=if md.abs()<=90.0+ad {md.abs()/(90.0+ad)}
   else {(180.0-md.abs())/(90.0-ad)};
  return if md>0.0 {1.0}else{-1.0}*(phi.to_radians().tan()*ratio).atan().to_degrees();
 }
 if projection=="horizontal" {
  let (h,d,f)=((ramc-ra).to_radians(),dec.to_radians(),phi.to_radians());
  let az=norm((-h.sin()*d.cos()).atan2(f.cos()*d.sin()-f.sin()*d.cos()*h.cos()).to_degrees());
  let a=az.to_radians();
  let pole=(f.cos()*a.sin().abs()).min(1.0).asin().to_degrees();
  let first=-(if phi>=0.0 {1.0}else{-1.0})*(if a.sin()>=0.0 {1.0}else{-1.0})*pole;
  let alt=(f.sin()*d.sin()+f.cos()*d.cos()*h.cos()).clamp(-1.0,1.0).asin().to_degrees();
  let alt2=(alt+if alt<89.0 {0.5}else{-0.5}).to_radians();
  let x=alt2.cos()*a.cos()*(-f.sin())+alt2.sin()*f.cos();
  let y=-alt2.cos()*a.sin();
  let z=alt2.cos()*a.cos()*f.cos()+alt2.sin()*f.sin();
  let ra2=norm(ramc-y.atan2(x).to_degrees());
  let dec2=z.clamp(-1.0,1.0).asin().to_degrees();
  let oa=|r:f64,de:f64,p:f64|{
   let v=p.to_radians().tan()*de.to_radians().tan();
   if v.abs()>=1.0 {None}else{Some(r-v.asin().to_degrees())}
  };
  for cand in [first,-first] {
   if let (Some(o1),Some(o2))=(oa(ra,dec,cand),oa(ra2,dec2,cand)) {
    if norm180(o1-o2).abs()<1e-6 {return cand;}
   }
  }
  return first;
 }
 crate::astro_primary_direction_original::original_significator_pole(projection,ra,dec,ramc,phi)
}
fn house_system(q:&Value)->u8{
 let legacy_frame=match q["pdMethod"].as_str().unwrap_or("core_alchabitius"){
  "placidus"=>"placidus","regiomontanus"=>"regiomontanus","campanus"=>"campanus",
  "topocentric"=>"topocentric","meridian"=>"meridian","porphyry"=>"porphyry",
  "equal_ecliptic"=>"equal","equal_hour_circle"=>"equal_hour_circle","morinus"=>"morinus",
  _=>"alcabitius",
 };
 match q["pdFrame"].as_str().unwrap_or(legacy_frame){
  "placidus"=>b'P',"regiomontanus"=>b'R',"campanus"=>b'C',"topocentric"=>b'T',
  "meridian"|"equal_hour_circle"=>b'X',"porphyry"=>b'O',"equal"=>b'E',
  "wholesign"=>b'W',"morinus"=>b'M',"koch"=>b'K',_=>b'B',
 }
}
pub fn compute(params:&Value)->Result<Value,String>{
 let mut q=chart_parameters::flatten_options(params)?;
 let original_type=q.get("pdtype").cloned();
 crate::astro_primary_direction_original::normalize_parameter_values(&mut q)?;
 if q["date"].as_str().unwrap_or("").is_empty(){return Err("主限极点需要真实出生日期".into());}
 let time=chart_parameters::chart_time(&q)?;
 let lat_input=q.get("lat").or_else(||q.get("latitude"));
 let lon_input=q.get("lon").or_else(||q.get("longitude"));
 let lat=ephemeris::primary_time_key::source_core_coord(lat_input,chart_parameters::coordinate(lat_input,0.0,90.0)?);
 let lon=ephemeris::primary_time_key::source_core_coord(lon_input,chart_parameters::coordinate(lon_input,0.0,180.0)?);
 // The southern-chart option rotates zodiac labels, not celestial positions.
 // Reference getPdPoles computes on the corresponding unrotated chart.
 if lat<0.0 && crate::western_objects::source_truthy(q.get("southchart")){
  q["southchart"]=json!(false);
 }
 let enabled=|name:&str|q["pdSignificators"].as_array()
  .is_some_and(|values|values.iter().any(|v|v.as_str()==Some(name)));
 // Both calculate their own Swiss sessions, so finish before acquiring ours.
 let natal=crate::astro_engine::compute_western_chart(&q)?;
 let syzygy=if enabled("Syzygy"){
  crate::astro_predictive_original::calculate("prenatal_syzygy",&q).ok()
   .and_then(|v|v["hylegDegree"].as_f64())
 }else{None};
 let lots=if enabled("Lots"){
  crate::astro_primary_direction_original::original_sky_lots(&natal).unwrap_or_default()
 }else{Vec::new()};
 let objects=natal["chart"]["objects"].as_array().ok_or("本命星体数据缺失")?;
 let find=|name:&str|objects.iter().find(|o|o["id"].as_str()==Some(name))
  .and_then(|o|Some((o["lon"].as_f64()?,o["lat"].as_f64().unwrap_or(0.0))));
 let mut points=Vec::<(String,f64,f64)>::new();
 for name in ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto","North Node","Pars Fortuna"]{
  if let Some((l,b))=find(name){points.push((name.to_owned(),l,b));}
 }
 let sidereal=chart_parameters::is_sidereal(&q);
 let (_,mode)=chart_parameters::ayanamsa(&q);
 let ep=ephemeris::EphemerisSession::new(if sidereal{Some(mode)}else{None})?;
 let jd=time.jd;
 let ecl_nut=ep.planet(jd,-1,ephemeris::SWIEPH|ephemeris::SPEED)?;
 let eps=ecl_nut[1];
 let flags=ephemeris::SWIEPH|ephemeris::SPEED|if sidereal{ephemeris::SIDEREAL}else{0};
 let houses=crate::astro_primary_direction_original::original_polar_safe_houses(&ep,jd,lat,lon,b'P')?;
 let armc=houses.angles[2];
 if let Some(value)=syzygy{let (l,b)=find("Syzygy").unwrap_or((value,0.0));points.push(("Syzygy".into(),l,b));}
 if enabled("Spirit"){
  if let (Some((asc,_)),Some((mc,_)),Some((sun,sun_lat)),Some((moon,_)))=
   (find("Asc"),find("MC"),find("Sun"),find("Moon")){
   // _pdExtraSignificatorPoints uses chart.isDiurnal(), the geometric
   // horizon, rather than PerChart.isDiurnal with the optional sect buffer.
   // 3.14 determines the geometric day in tropical coordinates using the
   // date's true obliquity, including for a sidereal chart.
   let offset=if sidereal{ep.apparent_ayanamsa(jd,flags)?}else{0.0};
   let sun_eq=ep.transform_coordinates(norm(sun+offset),sun_lat,-ecl_nut[0]);
   let mc_eq=ep.transform_coordinates(norm(mc+offset),0.0,-ecl_nut[0]);
   let chart_lat=natal["chart"]["geo"]["lat"].as_f64().unwrap_or(lat);
   let chart_day=crate::western_objects::above_horizon(sun_eq[0],sun_eq[1],mc_eq[0],chart_lat);
   let spirit=if chart_day{asc+sun-moon}else{asc+moon-sun};
   points.push(("Spirit".into(),norm(spirit),0.0));
  }
 }
 if enabled("Cusps"){
  let cusps=crate::astro_primary_direction_original::original_polar_safe_houses(&ep,jd,lat,lon,house_system(&q))?;
  for n in [2,3,5,6,8,9,11,12]{points.push((format!("Cusp{n}"),cusps.cusps[n-1],0.0));}
 }
 if enabled("Stars"){
  let southern=lat<0.0&&crate::western_objects::source_truthy(q.get("southchart"));
  points.extend(crate::astro_primary_direction_original::original_sky_stars(&ep,jd,southern,sidereal).unwrap_or_default());
 }
 points.extend(lots);
 let mut poles=Map::new();
 poles.insert("Asc".into(),json!(round4(lat)));poles.insert("MC".into(),json!(0.0));
 poles.insert("Desc".into(),json!(round4(lat)));poles.insert("IC".into(),json!(0.0));
 // getPdPoles applies `(pdtype or 0) in (0,4)`: null is zodiacal,
 // but the nonempty string "0" is not equal to the integer zero.
 let zodiacal=match original_type.as_ref(){
  None|Some(Value::Null)|Some(Value::Bool(false))=>true,
  Some(Value::Number(v))=>v.as_f64().is_some_and(|n|n==0.0||n==4.0),
  Some(Value::String(v)) if v.is_empty()=>true,
  Some(Value::Array(v)) if v.is_empty()=>true,
  Some(Value::Object(v)) if v.is_empty()=>true,
  _=>false,
 };
 let ignore_lat=crate::western_objects::source_truthy(q.get("pdIgnoreSigLat"));
 let true_position=crate::western_objects::source_truthy(q.get("pdTruePosition"));
 let mut shifts=std::collections::HashMap::new();
 if true_position {
  for (name,id) in [("Sun",0),("Moon",1),("Mercury",2),("Venus",3),("Mars",4),
                    ("Jupiter",5),("Saturn",6),("Uranus",7),("Neptune",8),("Pluto",9),("North Node",11)] {
   let apparent=ep.planet(jd,id,flags)?;
   const TRUEPOS:i32=16; // Swiss SEFLG_TRUEPOS
   let geometric=ep.planet(jd,id,flags|TRUEPOS)?;
   shifts.insert(name,(norm180(geometric[0]-apparent[0]),if id==11{0.0}else{geometric[1]-apparent[1]}));
  }
  let sun=shifts["Sun"].0;let moon=shifts["Moon"].0;
  shifts.insert("Pars Fortuna",(if natal["isDiurnal"].as_bool().unwrap_or(true){moon-sun}else{sun-moon},0.0));
 }
 let projection=projection(&q);
 for (name,mut l,mut b) in points{
  if let Some((dl,db))=shifts.get(name.as_str()) {l=norm(l+dl);b+=db;}
  let (ra,dec)=ecliptic_to_equatorial(l,if zodiacal||ignore_lat{0.0}else{b},eps);
  let value=display_pole(projection,ra,dec,armc,lat);
  if value.is_finite(){poles.insert(name,json!(round4(value)));}
 }
 Ok(json!({"projection":projection,"poles":poles}))
}

#[cfg(test)]
mod tests {
 use super::*;
 #[test]
 fn backend_pdpoles_parameters_match_original_source(){
  let fixture:Value=serde_json::from_str(include_str!("../test-data/backend-pdpoles-parameters-original.json")).unwrap();
  let cases=fixture["cases"].as_array().unwrap();
  assert!(!cases.is_empty());
  let mut differences=Vec::new();
  for case in cases {
   let name=case["name"].as_str().unwrap();
   let result=compute(&case["params"]);
   if case.get("sourceException").is_some(){
    if result.is_ok(){differences.push(format!("{name}: reference rejected but native succeeded"));}
    continue;
   }
   let actual=match result {Ok(result)=>result,Err(error)=>{differences.push(format!("{name}: {error}"));continue;}};
   let expected=&case["result"];
   if actual["projection"]!=expected["projection"]{differences.push(format!("{name}: wrong projection"));}
   let got=actual["poles"].as_object().unwrap();
   let want=expected["poles"].as_object().unwrap();
   for key in got.keys().filter(|key|!want.contains_key(*key)){differences.push(format!("{name}: unexpected {key}"));}
   for (key,value) in want{
    match got.get(key).and_then(Value::as_f64){
     None=>differences.push(format!("{name}: missing {key}")),
     Some(n) if (n-value.as_f64().unwrap()).abs()>=0.000001=>differences.push(format!("{name}: {key}: {n} != {value}")),
     _=>{}
    }
   }
  }
  assert!(differences.is_empty(),"{} differences: {}",differences.len(),differences.join("; "));
 }
 #[test]
 fn v314_projection_roster_and_southern_positions_match_source(){
  let fixture:Value=serde_json::from_str(include_str!("../test-data/primary-south-poles-v314.json")).unwrap();
  let mut differences=Vec::new();
  for case in fixture["cases"].as_array().unwrap(){
   let name=case["name"].as_str().unwrap();
   let actual=compute(&case["params"]).unwrap_or_else(|e|panic!("{name}: {e}"));
   let expected=&case["result"];
   if actual["projection"]!=expected["projection"]{differences.push(format!("{name}: wrong projection"));}
   let got=actual["poles"].as_object().unwrap();
   let want=expected["poles"].as_object().unwrap();
   for key in got.keys().filter(|k|!want.contains_key(*k)){differences.push(format!("{name}: unexpected {key}"));}
   for (key,value) in want{
    match got.get(key).and_then(Value::as_f64){
     None=>differences.push(format!("{name}: missing {key}")),
     Some(n) if (n-value.as_f64().unwrap()).abs()>=0.000001=>differences.push(format!("{name}: {key}: {n} != {value}")),
     _=>{}
    }
   }
  }
  assert!(differences.is_empty(),"{} differences: {}",differences.len(),differences.join("; "));
 }
 #[test]
 fn v312_unchanged_classical_poles_remain_stable(){
  let cases:Value=serde_json::from_str(include_str!("../test-data/pd-poles-v312-oracle.json")).unwrap();
  for case in cases.as_array().unwrap(){
   let name=case["name"].as_str().unwrap();
   // 3.13 deliberately expands the roster and signs Topocentric poles; its
   // own reference fixtures above replace the old exact-roster assertions.
   if !["ptolemy-0","ptolemy-1","placidus-0","placidus-1",
        "regiomontanus-0","regiomontanus-1","campanus-0","campanus-1"].contains(&name) {continue;}
   let actual=compute(&case["params"]).unwrap_or_else(|e|panic!("{name}: {e}"));
   assert_eq!(actual["projection"],case["result"]["projection"],"{name}");
   let expected=case["result"]["poles"].as_object().unwrap();
   let values=actual["poles"].as_object().unwrap();
   let mut differences=Vec::new();
   for (body,value) in expected{
    let observed=values.get(body).and_then(Value::as_f64).unwrap_or_else(||panic!("{name} missing {body}"));
    let want=value.as_f64().unwrap();
    if (observed-want).abs()>=0.00011{differences.push(format!("{body}: expected {want}, got {observed}"));}
   }
   assert!(differences.is_empty(),"{name}: {}",differences.join("; "));
  }
 }
}
