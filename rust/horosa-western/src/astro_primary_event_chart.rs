//! Exact Swiss ARM C directed-wheel primitive used by the Windows source
//! perpredict.py::getPrimaryDirectionChartByDate. Input is the actual signed
//! event arc from /predict/pd: no transit chart, simulated Julian day or
//! guessed event time. Dates are labels, not a second arc interpolation.
use crate::astro_engine;
use horosa_ephe as ephemeris;
use horosa_ephe::chart_parameters;
use serde_json::{json,Value};
#[path = "astro_primary_event_markers.rs"]
mod event_markers;
#[path = "astro_primary_sphere_samples.rs"]
mod sphere_samples;
const SIGNS:[&str;12]=["Aries","Taurus","Gemini","Cancer","Leo","Virgo",
 "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
fn norm(x:f64)->f64{x.rem_euclid(360.)}
fn sign_fields(payload:&mut Value,lon:f64,lat:f64,ra:f64,decl:f64){
 payload["lon"]=json!(norm(lon));
 payload["lat"]=json!(lat);
 payload["ra"]=json!(norm(ra));
 payload["decl"]=json!(decl);
 payload["sign"]=json!(SIGNS[(norm(lon)/30.) as usize %12]);
 payload["signlon"]=json!(norm(lon)%30.);
}
// Original getPrimaryDirection3D includes every DISTINCT row-referenced
// source ID. The incoming array can repeat a point across thousands of
// genuine rows; never reject a real chart just because raw rows exceed 1024.
// Keep a finite visible dot budget so a huge/event-corrupted list does not
// exhaust the 3-D renderer. Overflow is separately reported, never faked.
const MAX_PD3D_SOURCE_POINTS:usize=4096;
fn partition_source_ids(list:&[Value])->Result<(Vec<String>,Vec<String>),String>{
 let mut seen=std::collections::BTreeSet::new();
 let mut kept=Vec::new();let mut truncated=Vec::new();
 for item in list {
  let id=item.as_str().filter(|s|!s.trim().is_empty()&&s.len()<=128)
   .ok_or("主限三维点位编号必须为不超过128字的真实原版字符串")?;
  if !seen.insert(id){continue;}
  if kept.len()<MAX_PD3D_SOURCE_POINTS{kept.push(id.to_string());}
  else{truncated.push(id.to_string());}
 }
 Ok((kept,truncated))
}
fn resolved_frame(p:&Value)->&str {
 p["pdFrame"].as_str().unwrap_or_else(||
  if p["pdMethod"]=="morinus" {"morinus"} else {"alcabitius"})
}
fn hsys_code(p:&Value)->Result<u8,String>{
 let frame=resolved_frame(p);
 // Original perpredict._PD_FRAME_HSYS, independent from pdProjection.
 let code=match frame {
  "alcabitius"=>b'B',"placidus"=>b'P',
  "regiomontanus"=>b'R',"campanus"=>b'C',
  "topocentric"=>b'T',"meridian"|"equal_hour_circle"=>b'X',
  "porphyry"=>b'O',"equal"=>b'A',
  "wholesign"=>b'W',"morinus"=>b'M',"koch"=>b'K',
  _=>return Err(format!("主限法盘定局 {frame} 不在原版已映射宫制表内"))
 };
 Ok(code)
}
/// perpredict._corePdDeltaTSeconds: only future (2018+) positions,
/// not RAMC or house cusp angles, receive this common Swiss JD correction.
fn pd_delta_days(ep:&ephemeris::EphemerisSession,jd:f64)->f64{
 let (y,m,d,_)=ephemeris::reverse_julian_day(jd,true);
 let year=y as f64+(m as f64-1.)/12.+(d as f64-1.)/365.25;
 if year<2018. {return 0.;}
 let t=year-2000.;
 let reference=42.33232+1.390136*t+0.0036433*t*t;
 let delta=(reference-ep.delta_t_days(jd)*86400.)/86400.;
 if delta.abs()<1e-9{0.}else{delta}
}
const PD_BODY_IDS:[(&str,i32);10]=[
 ("Sun",0),("Moon",1),("Mercury",2),("Venus",3),
 ("Mars",4),("Jupiter",5),("Saturn",6),("Uranus",7),
 ("Neptune",8),("Pluto",9),
];
fn corrected_pd_positions(ep:&ephemeris::EphemerisSession,
 jd:f64,sidereal:bool,is_diurnal:bool
)->Result<(f64,std::collections::BTreeMap<String,(f64,f64)>),String>{
 let flags=ephemeris::SWIEPH|ephemeris::SPEED|
  if sidereal{ephemeris::SIDEREAL}else{0};
 let lahiri=ephemeris::SiderealMode{mode:1,t0:0.,ayan_t0:0.};
 let position=|at,body|if sidereal{ep.planet_in_sidereal_mode(at,body,flags,lahiri)}else{ep.planet(at,body,flags)};
 // True node (Swiss TRUE_NODE=11) supersedes user-selected mean node in PD.
 let true_node=norm(position(jd,11)?[0]);
 let mut delta_map=std::collections::BTreeMap::new();
 let delta=pd_delta_days(ep,jd);
 if delta!=0.{
  for (name,id) in PD_BODY_IDS{
   let a=position(jd,id)?;
   let b=position(jd+delta,id)?;
   delta_map.insert(name.to_string(),
    (((b[0]-a[0]+180.).rem_euclid(360.)-180.),b[1]-a[1]));
  }
  let a=position(jd,11)?;
  let b=position(jd+delta,11)?;
  let node_delta=(b[0]-a[0]+180.).rem_euclid(360.)-180.;
  delta_map.insert("North Node".into(),(node_delta,0.));
  delta_map.insert("South Node".into(),(node_delta,0.));
  let dmoon=delta_map["Moon"].0;
  let dsun=delta_map["Sun"].0;
  delta_map.insert("Pars Fortuna".into(),
   (if is_diurnal{dmoon-dsun}else{dsun-dmoon},0.));
 }
 Ok((true_node,delta_map))
}
/// Original _pdChartAdjustedBasePoint: TRUE_NODE normalization happens
/// before the optional shared future Delta-T correction.
fn adjusted_pd_point(src:&Value,true_node:f64,
 correction:&std::collections::BTreeMap<String,(f64,f64)>)->Value{
 let mut point=src.clone();
 let id=src["id"].as_str().unwrap_or("");
 if id=="North Node"||id=="South Node" {
  point["lon"]=json!(norm(true_node+if id=="South Node"{180.}else{0.}));
  point["lat"]=json!(0.0);
 }
 if let Some(&(dlon,dlat))=correction.get(id){
  if let Some(lon)=point["lon"].as_f64(){
   point["lon"]=json!(norm(lon+dlon));
   point["lat"]=json!(point["lat"].as_f64().unwrap_or(0.)+dlat);
  }
 }
 point
}
fn projected_point(ep:&ephemeris::EphemerisSession,src:&Value,
 arc:f64,eps:f64,ayan:f64)->Option<Value>{
 let original=src["lon"].as_f64()?;
 if !original.is_finite(){return None;}
 let lat=src["lat"].as_f64().unwrap_or(0.);
 if !lat.is_finite(){return None;}
  // Windows original _pdChartPointEqCoords transforms the source ecliptic
  // longitude directly; _pdChartNormalizeLon subtracts ayanamsa at output.
 let eq=ep.transform_coordinates(norm(original),lat,-eps);
 let ra=norm(eq[0]+arc);
 let transformed=ep.transform_coordinates(ra,eq[1],eps);
 let mut out=src.clone();
 sign_fields(&mut out,norm(transformed[0]-ayan),transformed[1],ra,eq[1]);
 Some(out)
}
pub fn compute(params:&Value)->Result<Value,String>{
 let p=chart_parameters::flatten_options(params)?;
 // TermDirection uses ASC-sign-time distance, not equatorial RA.
 // Never produce fake houses_armc event spheres for these rows.
 if matches!(p["pdtype"].as_i64(),Some(2)|Some(3)) {
  return Err("界限顺逆向运是上升时值弧，非赤经主限弧；原版无对应赤经推进法盘，不生成虚假三维盘".into());
 }
 // Distinguish unsupported previews from independent real /predict/pd rows.
 let event=p["eventArc"].as_f64().or_else(||p["eventArc"].as_i64().map(|n|n as f64))
  .ok_or("请选择具有真实主限弧的事件；不能用任意日期生成模拟法盘")?;
 // Long-range source tables repeat the same geometry at ±360° intervals;
 // retain the complete signed event arc for its date and animation.
 if !event.is_finite(){
  return Err("原版主限事件弧必须为有限值".into());
 }
 for key in ["date","time","zone"]{
  if p[key].as_str().unwrap_or("").is_empty(){return Err(format!("主限盘缺失本命 {key}"));}
 }
 if p.get("lat").or_else(||p.get("latitude")).is_none()||
   p.get("lon").or_else(||p.get("longitude")).is_none(){
  return Err("主限事件盘需要真实出生经纬度".into());
 }
 // Use the same 3.13 sky point pool as the worldly event table, including
 // the method's node, per-role options and circle samples. It must be built
 // before this function takes the non-reentrant Swiss session lock.
 let projection=p["pdProjection"].as_str().filter(|s|!s.is_empty())
  .or_else(||p["pdMethod"].as_str()).unwrap_or("ptolemy");
 let zodiacal_core_sky=p["pdtype"].as_i64().unwrap_or(0)==0
  && (["ptolemy","in_zodiaco_lon","in_zodiaco_abs","regiomontanus","campanus","placidus","topocentric","placidus_under_pole","morinus","horizontal","koch","zodiacal","ra_direct","horosa_legacy"].contains(&projection) || (p.get("pdProjection").is_none()
      && !["in_zodiaco_lon","in_zodiaco_abs","horosa_legacy"]
       .contains(&p["pdMethod"].as_str().unwrap_or("core_alchabitius"))));
 let framework=p["pdFramework"].as_str().unwrap_or("aspect");
 let verified_framework_rows=if ["release","bounds"].contains(&framework) {
  if let (Some(prom),Some(sig))=(p["eventPromittorId"].as_str(),p["eventSignificatorId"].as_str()) {
   let mut framework_request=p.clone();
   // Older stored selections did not retain pdYears. When it is absent,
   // include the selected arc so that a legitimate long-range row can be
   // validated, while an explicit range remains authoritative.
   if framework_request.get("pdYears").is_none() && event.abs()>100. {
    framework_request["pdYears"]=json!(event.abs().ceil().min(3000.));
   }
   let result=crate::astro_primary_direction_original::compute(&framework_request)?;
   let name=if framework=="release"{"释放"}else{"界行"};
   let rows=result["pdlist"].as_array().ok_or_else(||format!("{name}框架真实事件表不可用"))?;
   let category=p["eventCategory"].as_str().unwrap_or("Z");
   if !rows.iter().any(|row|row[1]==prom&&row[2]==sig&&row[3]==category&&
     row[0].as_f64().is_some_and(|arc|(arc-event).abs()<1e-7)) {
    return Err(format!("所选行不属于当前{name}框架真实事件表"));
   }
   rows.clone()
  }else{vec![]}
 }else{vec![]};
 let worldly_sky=if zodiacal_core_sky || [Some(1),Some(4)].contains(&p["pdtype"].as_i64()) || ["bounds","release"].contains(&framework) {
  Some(crate::astro_primary_sky_geometry::compute_with_event_rows(&p,&verified_framework_rows)?)
 }else{None};
 let latitude=chart_parameters::coordinate(
  p.get("lat").or_else(||p.get("latitude")),0.,90.)?;
 let longitude=chart_parameters::coordinate(
  p.get("lon").or_else(||p.get("longitude")),0.,180.)?;
 let southern=latitude<0. && crate::western_objects::source_truthy(p.get("southchart"));
 // The southern reading is a label rotation. The event and its sphere must
 // be projected from physical positions, while the natal display retains
 // the label chart and its annotations.
 let natal=astro_engine::compute_western_chart(&p)?;
 let physical_natal=if southern{
  let mut physical=p.clone();physical["southchart"]=json!(false);
  astro_engine::compute_western_chart(&physical)?
 }else{natal.clone()};
 let natal_objects=physical_natal["chart"]["objects"].as_array()
  .ok_or("本命原生星体结构不完整")?;
 let natal_lots=physical_natal["lots"].as_array().ok_or("本命阿拉伯点结构缺失")?;
 let time=chart_parameters::chart_time(&p)?;
 let sidereal=chart_parameters::is_sidereal(&p);
 let (_key,mode)=chart_parameters::ayanamsa(&p);
 let ep=ephemeris::EphemerisSession::new(if sidereal{Some(mode)}else{None})?;
 // Original Windows PerPredict.getPrimaryDirection3D separates frame.eps
 // (_coreTrueObliquity, true ε) from frame.epsMean (pd_engine/primary
 // point geometry, mean ε). Swiss ECL_NUT[0]=true,[1]=mean.
 let ecl_nut=ep.planet(time.jd,-1,ephemeris::SWIEPH)?;
 let eps_true=ecl_nut[0];
 let eps=ecl_nut[1];
 let natal_houses=ep.houses(time.jd,latitude,longitude,b'P',if sidereal{
  ephemeris::SIDEREAL
 }else{0})?;
 // Swiss source advances natal RAMC, not JD. Negative event is converse.
 let ramc=norm(natal_houses.angles[2]+event);
 let frame=hsys_code(&p)?;
 let directed_houses=ep.houses_armc(ramc,latitude,eps,frame)?;
 let ayan=if sidereal{ep.ayanamsa(time.jd)}else{0.};
 // The reference PD object path explicitly uses Lahiri, even when the
 // natal chart and houses use another selected sidereal mode.
 let object_ayan=if sidereal{ep.ayanamsa_in_sidereal_mode(time.jd,ephemeris::SiderealMode{mode:1,t0:0.,ayan_t0:0.})}else{0.};
 let (true_node,delta_map)=corrected_pd_positions(
  &ep,time.jd,sidereal,physical_natal["isDiurnal"].as_bool().unwrap_or(true))?;
 let mut houses=Vec::new();
 for index in 0..12{
  let tr_lon=norm(directed_houses.cusps[index]);
  let next=norm(directed_houses.cusps[(index+1)%12]);
  let lon=norm(tr_lon-ayan);
  let eq=ep.transform_coordinates(tr_lon,0.,-eps);
  let mut h=json!({"id":format!("House{}",index+1),
   "hsys":chart_parameters::HOUSE_SYSTEMS.iter()
    .find(|(_,code)|*code==frame).map(|(label,_)|*label)
    .unwrap_or("Unknown"),"size":norm(next-tr_lon)});
  sign_fields(&mut h,lon,0.,eq[0],eq[1]);
  if let Some(fallback)=directed_houses.fallback{
   h["hsysFallback"]=json!(fallback);
  }
  houses.push(h);
 }
 // Original directed four angles always lie on ecliptic (latitude=0).
 let a=&directed_houses.angles;
 let angular=[("Asc",norm(a[0])),("Desc",norm(a[0]+180.)),
  ("MC",norm(a[1])),("IC",norm(a[1]+180.))];
 let mut angles=Vec::new();
 let mut physical_angles=Vec::new();
 for (id,tr_lon) in angular{
  let eq=ep.transform_coordinates(tr_lon,0.,-eps);
  let mut sphere=json!({"id":id,"type":"Generic"});
  sign_fields(&mut sphere,norm(tr_lon-ayan),0.,eq[0],eq[1]);
  physical_angles.push(sphere);
  let label_lon=norm(tr_lon-ayan);
  let label_eq=ep.transform_coordinates(label_lon,0.,-eps);
  let mut obj=json!({"id":id,"type":"Generic"});
  sign_fields(&mut obj,norm(label_lon-ayan),0.,label_eq[0],label_eq[1]);
  angles.push(obj);
 }
 let mut objects=Vec::new();
 for obj in natal_objects {
  if let Some(id)=obj["id"].as_str(){
   if let Some(angle)=angles.iter().find(|x|x["id"]==id){
    objects.push(angle.clone());continue;
   }
  }
  // Never replace an unprojectable real object with a synthetic 0°.
  let source=adjusted_pd_point(obj,true_node,&delta_map);
  if let Some(value)=projected_point(&ep,&source,event,eps,object_ayan){objects.push(value);}
 }
 let mut lots=Vec::new();
 for obj in natal_lots{
  let source=adjusted_pd_point(obj,true_node,&delta_map);
  if let Some(value)=projected_point(&ep,&source,event,eps,object_ayan){lots.push(value);}
 }
 // Same original true-node and Delta-T adjusted natal body longitudes
 // must feed both the basic object and its virtual aspect/antiscia rays.
 let corrected_natal_objects:Vec<Value>=natal_objects.iter()
  .map(|v|adjusted_pd_point(v,true_node,&delta_map)).collect();
 // Legacy sampled circles use β=0 for Z and the natal latitude for M.
 // Newer 3.13 paths instead use the sampled circle from the actual sky
 // point pool, whose latitude can also reflect request options.
 let event_category=p["eventCategory"].as_str().unwrap_or("Z");
 if !["Z","M","T"].contains(&event_category){
  return Err(format!("原版主限事件类别 {event_category} 不受支持"));
 }
 let mut unavailable_event_markers=Vec::new();
 let mut event_points=Vec::new();
 let mut sampled_circles:Vec<Vec<Value>>=vec![];
 let sky_source=|id:&str|->Option<Value>{
  let point=worldly_sky.as_ref()?.get("points")?.get(id)?.as_object()?;
  Some(json!({"id":id,"lon":point.get("lon")?,"lat":point.get("lat")?,"kind":point.get("kind")?,
   "ra":point.get("ra")?,"decl":point.get("decl")?,"raZ":point.get("raZ")?,"declZ":point.get("declZ")?}))
 };
 // A parallel is an axis relation without its own sky dot. Its body can be
 // a selected fixed star, lot or cusp as well as a natal planet; validate it
 // against the actual source sky roster before accepting that omission.
 let sky_parallel_body_exists=|id:&str|->bool{
  if event_markers::unsupported_mundane_parallel(id).is_none(){return false;}
  let Some(body)=id.split_once('_').and_then(|(_,tail)|tail.rsplit_once('_').map(|(body,_)|body)) else{return false};
  ["N","FS","HC","LT"].iter().any(|prefix|sky_source(&format!("{prefix}_{body}_0")).is_some())
 };
 for (key,role) in [("eventPromittorId","promittor"),
                    ("eventSignificatorId","significator")]{
  let Some(id)=p[key].as_str().filter(|id|!id.is_empty())else{continue};
  let source=if worldly_sky.is_some() && (event_markers::unsupported_mundane_parallel(id).is_none() || sky_parallel_body_exists(id)) { sky_source(id) } else { event_markers::source_point(&ep,id,time.jd,
     latitude,longitude,frame,
     false,
     p["termsVariant"].as_i64().or_else(||
      p["termsVariant"].as_str()?.parse::<i64>().ok()).unwrap_or(0),
     &p,physical_natal["isDiurnal"].as_bool().unwrap_or(true),
     &corrected_natal_objects,natal_lots)?.map(|mut point|{
      if southern && id.starts_with("T_") {if let Some(lon)=point["lon"].as_f64(){point["lon"]=json!(norm(lon+180.));}}
      point
     }) };
   if let Some(source)=source {
   let src_lon=source["lon"].as_f64().ok_or("选中主限事件无真实黄经")?;
   let src_lat=source["lat"].as_f64().unwrap_or(0.);
   if role=="significator" {
    let projection=p["pdProjection"].as_str().unwrap_or("ptolemy");
    let axis_id=event_markers::decode_source_id(id).map(|(_,base)|base)
     .unwrap_or("");
    if let Some(sky)=worldly_sky.as_ref() {
     // The source can choose a sampled fallback from the old method even
     // when the independent projection is Regiomontanus or Campanus.
     if sky["circles"][id]["type"]=="sampled" {
      sampled_circles=serde_json::from_value(sky["circles"][id]["points"].clone()).unwrap_or_default();
     }
    } else if ["placidus","topocentric","placidus_under_pole"].contains(&projection)
      && !["Asc","MC","Vertex"].contains(&axis_id) {
     let circle_lat=if event_category=="M"{src_lat}else{0.};
     sampled_circles=sphere_samples::source_samples(&ep,src_lon,circle_lat,
       natal_houses.angles[2],latitude,eps,projection)?;
    }
   }
   let eq=ep.transform_coordinates(norm(src_lon),src_lat,-eps);
   let eq_z=ep.transform_coordinates(norm(src_lon),0.,-eps);
   let source_value=|key:&str,fallback:f64| {
    if worldly_sky.is_some() {source[key].as_f64().unwrap_or(fallback)} else {fallback}
   };
   let source_ra=source_value("ra",norm(eq[0]));
   let source_decl=source_value("decl",eq[1]);
   let source_ra_z=source_value("raZ",norm(eq_z[0]));
   let source_decl_z=source_value("declZ",eq_z[1]);
   let mut directed=projected_point(&ep,&source,event,eps,ayan)
     .ok_or("选中主限事件的真实迫星或应星投影失败")?;
   if source["kind"]=="angle"{
    if let Some((_,base))=event_markers::decode_source_id(id){
     if let Some(target)=physical_angles.iter().find(|v|v["id"]==base){
      directed=target.clone();
     }
    }
   }
   let raz=norm(source_ra_z+event);
   let directed_z=ep.transform_coordinates(raz,source_decl_z,eps);
   event_points.push(json!({
     "id":id,"role":role,"kind":source["kind"],
     "natal":{"lon":norm(src_lon),"lat":src_lat,
       "ra":source_ra,"decl":source_decl,
       "raZ":source_ra_z,"declZ":source_decl_z},
     "directed":{"lon":directed["lon"],"lat":directed["lat"],
       "ra":directed["ra"],"decl":directed["decl"],
       "raZ":raz,"declZ":source_decl_z,
       "lonZ":norm(directed_z[0]-ayan)}
   }));
  }else if let Some(label)=event_markers::unsupported_mundane_parallel(id){
   // Original /predict/pd3d has MP/RP rows but intentionally lacks their
   // independent 3-D point: it is an axis relation, not natal body position.
   if role!="promittor"{return Err(format!(
    "原版 {label} {id} 只能作为促发事件，不能伪作三维应星"));}
   unavailable_event_markers.push(json!({"id":id,"role":role,
    "reason":format!("原版世俗/急动平行事件 {id} 为轴成相条件，Windows 三维接口没有独立迫星坐标；不将普通行星点冒充该事件。")
   }));
  }else{
   return Err(format!("选中原版主限事件 {id} 缺少独立真实迫星／应星坐标，拒绝无标记的法盘"));
  }
 }
 // Full source-ID roster is supplied only from already-calculated genuine
 // /predict/pd rows. Reuse the SAME Swiss/source-point resolver as the
 // selected event; never infer unused aspects from arbitrary longitude math.
 // MP/RP axis conditions intentionally have no sphere point.
 let mut source_points=Vec::new();
 let mut unavailable_source_ids=Vec::new();
 let mut truncated_source_ids=Vec::new();
 if let Some(ids)=p.get("spherePointIds"){
  let list=ids.as_array().ok_or("主限三维点位集合必须为真实事件编号数组")?;
  let (unique,overflow)=partition_source_ids(list)?;
  truncated_source_ids=overflow;
  for id in unique.iter().map(String::as_str) {
   let resolved=if worldly_sky.is_some() && (event_markers::unsupported_mundane_parallel(id).is_none() || sky_parallel_body_exists(id)) { Ok(sky_source(id)) } else { event_markers::source_point(&ep,id,time.jd,
     latitude,longitude,frame,
     false,
     p["termsVariant"].as_i64().or_else(||
      p["termsVariant"].as_str()?.parse::<i64>().ok()).unwrap_or(0),
     &p,physical_natal["isDiurnal"].as_bool().unwrap_or(true),
     &corrected_natal_objects,natal_lots).map(|point|point.map(|mut point|{
      if southern && id.starts_with("T_") {if let Some(lon)=point["lon"].as_f64(){point["lon"]=json!(norm(lon+180.));}}
      point
     })) };
   // Optional non-selected source dots must never destroy a genuine
   // selected event wheel if an old/unsupported row cannot be projected.
   // Record the omission; selected promissor/significator remain strict.
   let source=match resolved{
    Ok(v)=>v,Err(_)=>{unavailable_source_ids.push(id.to_string());continue;}
   };
   if let Some(point)=source {
    let lon=point["lon"].as_f64().filter(|x|x.is_finite())
     .ok_or_else(||format!("主限原版三维点 {id} 黄经不可用"))?;
    let lat=point["lat"].as_f64().filter(|x|x.is_finite())
     .ok_or_else(||format!("主限原版三维点 {id} 黄纬不可用"))?;
    let eq=ep.transform_coordinates(norm(lon),lat,-eps);
    let zero=ep.transform_coordinates(norm(lon),0.,-eps);
    if ![eq[0],eq[1],zero[0],zero[1]].iter().all(|x|x.is_finite()){
     return Err(format!("主限原版三维点 {id} 无真实有限赤道坐标"));
    }
    let source_value=|key:&str,fallback:f64| {
     if worldly_sky.is_some() {point[key].as_f64().unwrap_or(fallback)} else {fallback}
    };
    source_points.push(json!({"id":id,"kind":point["kind"],
     "lon":norm(lon),"lat":lat,"ra":source_value("ra",norm(eq[0])),
     "decl":source_value("decl",eq[1]),"raZ":source_value("raZ",norm(zero[0])),
     "declZ":source_value("declZ",zero[1])}));
   }else{
    unavailable_source_ids.push(id.to_string());
   }
  }
 }
 if southern {
  fn restore_labels(items:&mut [Value],label_natal:&[Value]){
   for item in items{
    if let Some(lon)=item["lon"].as_f64(){
     let lon=norm(lon+180.);item["lon"]=json!(lon);
     item["sign"]=json!(SIGNS[(lon/30.) as usize%12]);item["signlon"]=json!(lon%30.);
    }
    if let Some(base)=label_natal.iter().find(|base|base["id"]==item["id"]){
     let mut merged=base.clone();
     if let Some(map)=merged.as_object_mut(){map.remove("sunPos");}
     for key in ["lon","lat","ra","decl","sign","signlon"]{
      if let Some(value)=item.get(key){merged[key]=value.clone();}
     }
     *item=merged;
    }
   }
  }
  restore_labels(&mut objects,natal["chart"]["objects"].as_array().ok_or("本命标签星体结构不完整")?);
  restore_labels(&mut lots,natal["lots"].as_array().ok_or("本命标签阿拉伯点结构不完整")?);
  restore_labels(&mut houses,&[]);
 }
 objects.sort_by(|a,b|a["lon"].as_f64().unwrap_or(0.)
  .total_cmp(&b["lon"].as_f64().unwrap_or(0.)));
 lots.sort_by(|a,b|a["lon"].as_f64().unwrap_or(0.)
  .total_cmp(&b["lon"].as_f64().unwrap_or(0.)));
 houses.sort_by(|a,b|a["lon"].as_f64().unwrap_or(0.)
  .total_cmp(&b["lon"].as_f64().unwrap_or(0.)));
 Ok(json!({
  "arc":event.abs(),"directedArc":event,"converse":event<0.,
  "date":p["eventDate"].as_str().unwrap_or(""),
  "pos":{"lat":latitude,"lon":longitude},
  "obliquity":eps_true,"obliquityMean":eps,
  "natalRamc":norm(natal_houses.angles[2]),
  "directedRamc":ramc,"frame":resolved_frame(&p),
  "chart":{"objects":objects,"houses":houses,
   "isDiurnal":natal["isDiurnal"].clone()},
  "lots":lots,"deltaTPointCorrected":!delta_map.is_empty(),
   "eventPoints":event_points,
   "sourcePoints":source_points,
   "unavailableSourcePointIds":unavailable_source_ids,
   "truncatedSourcePointIds":truncated_source_ids,
   "sourcePointLimit":MAX_PD3D_SOURCE_POINTS,
   "unavailableEventMarkers":unavailable_event_markers,
   "sampledCircles":sampled_circles,
   "eventCategory":event_category,
   "sampledSignificatorLatitudeMode":if worldly_sky.is_some(){
     "source-sky-latitude"}else if event_category=="M"{
     "true-ecliptic-latitude"}else{"zero-ecliptic-latitude"},
  "trueNodeSource":"Swiss TRUE_NODE",
  "natal":{"chart":natal["chart"].clone(),
   "lots":natal["lots"].clone()},
  "scope":"真实瑞士星历原版RA+弧及houses_armc，未宣称覆盖全部主限流派和天球三维交互"
 }))
}
#[cfg(test)]
mod directed_event_tests{
 use super::*;
 #[test]
 fn event_wheel_matches_v314_directed_chart_coordinates(){
  // Reference getPrimaryDirectionChartByDate computes the same signed arc.
  // Compare by ID because this endpoint sorts its output for wheel drawing.
  let reference:Value=serde_json::from_str(include_str!("../../horosa-contract/test-data/primary-south-pdchart-v314.json")).unwrap();
  let mut failures=Vec::new();
  for case in reference["cases"].as_array().unwrap().iter().take(8){
   let expected=&case["result"];
   let mut params=case["params"].clone();
   let arc=expected["arc"].as_f64().unwrap();
   params["eventArc"]=json!(if expected["converse"]==true{-arc}else{arc});
   let actual=compute(&params).unwrap();
   for path in [["chart","objects"],["chart","houses"],["","lots"]]{
    let a=if path[0].is_empty(){&actual[path[1]]}else{&actual[path[0]][path[1]]};
    let e=if path[0].is_empty(){&expected[path[1]]}else{&expected[path[0]][path[1]]};
    for item in e.as_array().unwrap(){
     let Some(found)=a.as_array().unwrap().iter().find(|x|x["id"]==item["id"]) else{failures.push(format!("{} {} missing {}",case["name"],path[1],item["id"]));continue};
     for field in ["lon","lat","ra","decl"]{
      let Some(y)=item[field].as_f64() else{continue};
      let Some(x)=found[field].as_f64() else{failures.push(format!("{} {} {} missing {}",case["name"],path[1],item["id"],field));break};
      let delta=if ["lon","ra"].contains(&field){(x-y+180.).rem_euclid(360.)-180.}else{x-y};
      if delta.abs()>1e-6{failures.push(format!("{} {} {} {}: {} != {}",case["name"],path[1],item["id"],field,x,y));break}
     }
    }
   }
   if actual["chart"]["isDiurnal"]!=expected["chart"]["isDiurnal"]{failures.push(format!("{} isDiurnal",case["name"]));}
  }
  assert!(failures.is_empty(),"{}",failures.into_iter().take(30).collect::<Vec<_>>().join("\n"));
 }
 #[test]
 fn southern_labels_do_not_rotate_selected_event_sphere(){
  let mut p=json!({"date":"2000/02/29","time":"23:45:30","zone":"+10:00",
   "lat":"33s52","lon":"151e12","hsys":0,"zodiacal":1,"siderealAyanamsa":"fagan_bradley",
   "pdProjection":"placidus","pdFrame":"alcabitius","eventArc":34.998657724504326,
   "eventCategory":"Z","eventPromittorId":"N_Moon_0","eventSignificatorId":"N_Asc_0",
   "spherePointIds":["N_Moon_0","N_Asc_0"]});
  let physical=compute(&p).unwrap();
  p["southchart"]=json!(1);
  let labeled=compute(&p).unwrap();
  assert_eq!(labeled["eventPoints"],physical["eventPoints"]);
  assert_eq!(labeled["sourcePoints"],physical["sourcePoints"]);
  let object=|out:&Value,id:&str|out["chart"]["objects"].as_array().unwrap().iter().find(|v|v["id"]==id).unwrap().clone();
  for id in ["Moon","Asc"]{
   let a=object(&physical,id);let b=object(&labeled,id);
   assert!((norm(b["lon"].as_f64().unwrap()-a["lon"].as_f64().unwrap())-180.).abs()<1e-8,"{id} displayed longitude");
   assert!((b["ra"].as_f64().unwrap()-a["ra"].as_f64().unwrap()).abs()<1e-8,"{id} directed RA");
  }
 }
 #[test]
 fn genuine_multi_revolution_events_keep_full_arc_and_periodic_geometry(){
  // Installed 3.13 /predict/pd, pdYears=800, returns these five actual
  // rows. The circle repeats, but the signed event arc and date do not.
  let base=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
   "lat":"30n00","lon":"120e00","hsys":1,"pdMethod":"core_alchabitius",
   "pdProjection":"ptolemy","pdFrame":"alcabitius","pdTimeKey":"Ptolemy",
   "pdYears":800,"pdtype":0,"eventCategory":"Z",
   "eventPromittorId":"S_Pluto_90","eventSignificatorId":"N_North Node_0"});
  let small=-0.21853274326185;
  let mut p=base.clone();p["eventArc"]=json!(small);
  p["eventDate"]=json!("1990-03-21 22:20:48");
  let first=compute(&p).unwrap();
  for (event,date) in [(small+360.,"2349-10-13 09:39:11"),
    (small-360.,"2350-03-21 22:20:48"),
    (small+720.,"2709-10-13 09:39:11"),
    (small-720.,"2710-03-21 22:20:48")] {
   p["eventArc"]=json!(event);p["eventDate"]=json!(date);
   let out=compute(&p).unwrap();
   assert!((out["directedArc"].as_f64().unwrap()-event).abs()<1e-9);
   assert_eq!(out["date"],date);
   assert_eq!(out["converse"],event<0.);
   for field in ["natalRamc","directedRamc"] {
    assert!((out[field].as_f64().unwrap()-first[field].as_f64().unwrap()).abs()<1e-7,"{field}");
   }
   for collection in ["houses","objects"] {
    let actual=out["chart"][collection].as_array().unwrap();
    let expected=first["chart"][collection].as_array().unwrap();
    assert_eq!(actual.len(),expected.len());
    for (a,b) in actual.iter().zip(expected) {
     assert_eq!(a["id"],b["id"]);
     for field in ["lon","ra","decl"] {
      assert!((a[field].as_f64().unwrap()-b[field].as_f64().unwrap()).abs()<1e-7,"{collection} {field}");
     }
    }
   }
  }
 }
 #[test]
 fn release_zodiacal_and_ra_direct_use_installed_source_point_pool(){
  // Both actual release rows and 3D natal coordinates were captured from
  // the installed 3.13 endpoints. The old fallback reversed D_90.
  let mut p=json!({"date":"1990/01/04","time":"23:00:00","zone":"+08:00",
   "lat":"30n00","lon":"120e00","hsys":1,"pdMethod":"core_alchabitius",
   "pdFrame":"alcabitius","pdTimeKey":"Ptolemy","pdFramework":"release",
   "pdYears":10,"pdtype":0,"eventCategory":"Z",
   "eventPromittorId":"D_Saturn_90","eventSignificatorId":"N_Moon_0"});
  for (projection,arc) in [("zodiacal",-0.23161012854586716),("ra_direct",-0.3057131397517878)] {
   p["pdProjection"]=json!(projection);p["eventArc"]=json!(arc);
   let out=compute(&p).unwrap();
   let prom=out["eventPoints"].as_array().unwrap().iter().find(|x|x["role"]=="promittor").unwrap();
   assert!((prom["natal"]["lon"].as_f64().unwrap()-196.02747418116041).abs()<1e-7,"{projection}");
   assert!((prom["natal"]["lat"].as_f64().unwrap()-0.2895374573483537).abs()<1e-7,"{projection}");
   assert!((prom["natal"]["ra"].as_f64().unwrap()-194.87696138502082).abs()<1e-7,"{projection}");
  }
 }
 #[test]
 fn bounds_event_resolves_real_term_without_aspect_term_option(){
  // Installed /predict/pd: bounds produces term entrances even when the
  // ordinary aspect-table "terms" switch is off. /predict/pd3d with the
  // switch on independently gives this term's natal longitude and RA.
  let mut p=json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
   "lat":"39n54","lon":"116e28","hsys":1,"pdMethod":"core_alchabitius",
   "pdProjection":"topocentric","pdFrame":"alcabitius","pdTimeKey":"Ptolemy",
   "pdFramework":"bounds","pdYears":100,"pdtype":0,"termsVariant":0,"pdTerms":0,
   "eventArc":-2.949405095932093,"eventCategory":"Z",
   "eventPromittorId":"T_Mercury_Cancer","eventSignificatorId":"N_Asc_0",
   "spherePointIds":["T_Mercury_Cancer","N_Asc_0"]});
  let out=compute(&p).unwrap();
  let prom=out["eventPoints"].as_array().unwrap().iter().find(|x|x["role"]=="promittor").unwrap();
  assert!((prom["natal"]["lon"].as_f64().unwrap()-103.).abs()<1e-8);
  assert!((prom["natal"]["ra"].as_f64().unwrap()-104.12436580647731).abs()<1e-7);
  assert!(out["sourcePoints"].as_array().unwrap().iter().any(|x|x["id"]=="T_Mercury_Cancer"));
  p["eventArc"]=json!(0.123456789);
  assert!(compute(&p).unwrap_err().contains("界行框架真实事件"));
 }
 #[test]
 fn real_release_event_keeps_selected_points_when_aspect_sky_has_no_matching_rows(){
  // Installed /predict/pd returns the Saturn→Moon event in all three
  // directions at one year; its /predict/pd3d is built from a different
  // aspect table and has no D_Saturn_90 (In Mundo has no rows at all).
  let mut p=json!({"date":"1990/01/04","time":"23:00:00","zone":"+08:00",
   "lat":"30n00","lon":"120e00","hsys":1,"pdMethod":"core_alchabitius",
   "pdProjection":"topocentric","pdFrame":"alcabitius","pdTimeKey":"Ptolemy",
   "pdFramework":"release","pdYears":1,"pdtype":4,
   "eventArc":-0.36408252250146234,"eventCategory":"Z",
   "eventPromittorId":"D_Saturn_90","eventSignificatorId":"N_Moon_0",
   "spherePointIds":["D_Saturn_90","N_Moon_0"]});
  for (kind,category,arc,lon,lat) in [
   (0,"Z",-0.36408252250146234,196.02747418116041,0.2895374573483537),
   (1,"M",-0.5388636955743493,16.027474181160414,0.0),
   (4,"Z",-0.36408252250146234,196.02747418116041,2.357079284249095)
  ] {
   p["pdtype"]=json!(kind);p["eventCategory"]=json!(category);p["eventArc"]=json!(arc);
   let sky=crate::astro_primary_sky_geometry::compute(&p).unwrap();
   assert!(sky["points"].get("D_Saturn_90").is_none(),"the reference sky contract stays unchanged");
   let out=compute(&p).unwrap();
   let prom=out["eventPoints"].as_array().unwrap().iter().find(|x|x["role"]=="promittor").unwrap();
   assert!((prom["natal"]["lon"].as_f64().unwrap()-lon).abs()<1e-7,"type={kind} longitude");
   assert!((prom["natal"]["lat"].as_f64().unwrap()-lat).abs()<1e-7,"type={kind} latitude");
   assert!(out["sourcePoints"].as_array().unwrap().iter().any(|x|x["id"]=="D_Saturn_90"));
   assert_eq!(out["sampledCircles"][0].as_array().unwrap().len(),64);
  }
  p["eventArc"]=json!(0.123456789);
  assert!(compute(&p).unwrap_err().contains("释放框架真实事件"));
 }
 #[test]
 fn release_moon_circle_matches_installed_sky_not_event_calculation_latitude(){
  // Independent installed 3.13 /predict/pd3d samples. The release table
  // computes its zodiacal event at zero latitude, but the sphere uses the
  // actual point-pool latitude. The two source contracts differ.
  let mut p=json!({"date":"1990/01/04","time":"23:00:00","zone":"+08:00",
   "lat":"30n00","lon":"120e00","hsys":1,"pdMethod":"core_alchabitius",
   "pdProjection":"topocentric","pdFrame":"alcabitius","pdTimeKey":"Ptolemy",
   "pdFramework":"release","pdtype":4,"eventArc":-0.36408252250146234,
   "eventCategory":"Z","eventPromittorId":"D_Saturn_90","eventSignificatorId":"N_Moon_0"});
  let reference=[
   (19.59901753201911,-3.1228806037593486),
   (18.65226823713406,-1.0409602012531138),
   (17.706897747189103,1.0409602012531138),
  ];
  for (kind,category,arc) in [(0,"Z",-0.36408252250146234),
    (1,"M",-0.5388636955743493),(4,"Z",-0.36408252250146234)] {
   p["pdtype"]=json!(kind);p["eventCategory"]=json!(category);p["eventArc"]=json!(arc);
   let output=compute(&p).unwrap();
   let moon=output["eventPoints"].as_array().unwrap().iter()
    .find(|m|m["role"]=="significator").unwrap();
   assert!((moon["natal"]["lat"].as_f64().unwrap()-4.485364350442925).abs()<1e-8);
   assert_eq!(output["sampledSignificatorLatitudeMode"],"source-sky-latitude");
   let samples=output["sampledCircles"][0].as_array().unwrap();
   assert_eq!(samples.len(),64);
   for (index,(ra,decl)) in reference.iter().enumerate() {
    assert!((samples[30+index]["ra"].as_f64().unwrap()-ra).abs()<1e-8,"type={kind}, ra index={index}");
    assert!((samples[30+index]["decl"].as_f64().unwrap()-decl).abs()<1e-8,"type={kind}, decl index={index}");
   }
  }
 }
 #[test]
 fn legacy_morinus_method_keeps_directed_frame_and_explicit_override(){
  let legacy=json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
   "lat":"39N54","lon":"116E28","eventArc":12.5,"pdMethod":"morinus"});
  let mut explicit=legacy.clone();explicit["pdFrame"]=json!("morinus");
  let a=compute(&legacy).unwrap();let b=compute(&explicit).unwrap();
  assert_eq!(a["frame"],"morinus");
  assert_eq!(a["chart"]["houses"],b["chart"]["houses"]);
  explicit["pdFrame"]=json!("koch");
  let c=compute(&explicit).unwrap();
  assert_eq!(c["frame"],"koch");
  assert_ne!(a["chart"]["houses"],c["chart"]["houses"]);
 }
 #[test]
 fn rejects_missing_real_event_arc_or_natal(){
  assert!(compute(&json!({"date":"2000/01/01","time":"12:00:00",
   "zone":"+00:00","lat":0.,"lon":0.})).is_err());
  assert!(compute(&json!({"eventArc":1.5})).is_err());
  assert!(hsys_code(&json!({"pdFrame":"unknown"})).is_err());
 }
 #[test]
 fn term_direction_ascensional_arc_must_not_be_used_as_ramc_arc(){
  for pdtype in [2,3]{
   let input=json!({"date":"1990/03/15","time":"12:30:00",
     "zone":"+08:00","lat":"39N54","lon":"116E28",
     "pdtype":pdtype,"eventArc":12.5});
   let error=compute(&input).unwrap_err();
   assert!(error.contains("上升时值弧"),"{error}");
  }
 }
 #[test]
 fn original_row_point_pool_deduplicates_before_bounded_rendering(){
  let repeats=vec![json!("N_Sun_0");MAX_PD3D_SOURCE_POINTS+100];
  let (unique,overflow)=partition_source_ids(&repeats).unwrap();
  assert_eq!(unique,vec!["N_Sun_0"]);
  assert!(overflow.is_empty(),"1000+ real rows sharing one point are valid");
  let ids:Vec<Value>=(0..MAX_PD3D_SOURCE_POINTS+3)
   .map(|i|json!(format!("N_Marker{i}_0"))).collect();
  let (unique,overflow)=partition_source_ids(&ids).unwrap();
  assert_eq!(unique.len(),MAX_PD3D_SOURCE_POINTS);
  assert_eq!(overflow,vec!["N_Marker4096_0","N_Marker4097_0",
   "N_Marker4098_0"]);
  assert!(partition_source_ids(&[json!("N_Sun_0"),Value::Null]).is_err());
  assert!(partition_source_ids(&[json!("  ")]).is_err());
  assert!(partition_source_ids(&[json!("x".repeat(129))]).is_err());
 }
 #[test]
 fn full_sphere_point_roster_uses_only_real_windows_source_ids(){
  let p=json!({"date":"1990/03/15","time":"12:30:00",
    "zone":"+08:00","lat":"39N54","lon":"116E28",
    "eventArc":12.5,"pdFrame":"alcabitius","eventCategory":"Z",
    "eventPromittorId":"D_Sun_60","eventSignificatorId":"N_Moon_0",
    "pdaspects":[0,60,90],"pdAntiscia":1,
    "spherePointIds":["N_Sun_0","D_Sun_60","D_Sun_60",
      "S_Sun_90","A_Venus_0","MP_Sun_HOR","D_Sun_70"]});
  let output=compute(&p).unwrap();
  let pool=output["sourcePoints"].as_array().unwrap();
  assert_eq!(pool.len(),4,"deduplicate and skip unsupported MP axis");
  assert!(output["unavailableSourcePointIds"].as_array().unwrap()
    .iter().any(|x|x=="MP_Sun_HOR"));
  assert!(output["unavailableSourcePointIds"].as_array().unwrap()
    .iter().any(|x|x=="D_Sun_70"),
    "unsupported non-selected aspect is omitted, never faked");
  let get=|id:&str|pool.iter().find(|x|x["id"]==id).unwrap();
  let n=get("N_Sun_0");let d=get("D_Sun_60");
  assert_eq!(d["kind"],"aspect");
  assert_eq!(get("A_Venus_0")["kind"],"antiscia");
  // 3.13 core sky assigns the D side to negative aspect offsets.
  assert!((norm(n["lon"].as_f64().unwrap()-60.)-
    d["lon"].as_f64().unwrap()).abs()<1e-8);
  assert!((norm(n["lon"].as_f64().unwrap()+90.)-
    get("S_Sun_90")["lon"].as_f64().unwrap()).abs()<1e-8);
  let selected=output["eventPoints"].as_array().unwrap().iter()
    .find(|x|x["id"]=="D_Sun_60").unwrap();
  assert!((d["ra"].as_f64().unwrap()-
    selected["natal"]["ra"].as_f64().unwrap()).abs()<1e-8);
  assert!((d["declZ"].as_f64().unwrap()-
    selected["natal"]["declZ"].as_f64().unwrap()).abs()<1e-8);
  let mut invalid=p.clone();
  invalid["spherePointIds"]=json!(["D_Sun_60",null]);
  assert!(compute(&invalid).unwrap_err().contains("编号必须"));
 }
 #[test]
 fn independent_windows_true_obliquity_framework_and_mean_event_geometry(){
  // Swiss original swe.calc_ut(jd, ECL_NUT) returns true ε then mean ε.
  // Windows PerPredict.getPrimaryDirection3D.frame.eps uses true;
  // frame.epsMean drives the engine ecl_to_eq and sampled circle.
  let q=json!({"date":"1990/03/15","time":"12:30:00",
   "zone":"+08:00","lat":"39N54","lon":"116E28",
   "eventArc":12.5,"pdFrame":"alcabitius","pdProjection":"placidus",
   "eventCategory":"Z","eventPromittorId":"D_Sun_60",
   "eventSignificatorId":"N_Moon_0","pdaspects":[0,60]});
  let actual=compute(&q).unwrap();
  let time=chart_parameters::chart_time(&q).unwrap();
  let ep=ephemeris::EphemerisSession::new(None).unwrap();
  let source=ep.planet(time.jd,-1,ephemeris::SWIEPH).unwrap();
  let true_value=actual["obliquity"].as_f64().unwrap();
  let mean_value=actual["obliquityMean"].as_f64().unwrap();
  // Independently executed Windows PerPredict._coreTrueObliquity
  // and swe.calc_ut(2447965.6875, ECL_NUT):
  assert!((time.jd-2447965.6875).abs()<1e-8);
  assert!((true_value-23.442512497531567).abs()<1e-8,
   "Windows 1990 Beijing frame.eps true reference");
  assert!((mean_value-23.44055439492448).abs()<1e-8,
   "Windows 1990 Beijing frame.epsMean reference");
  assert!((true_value-source[0]).abs()<1e-11,
    "original Windows true ε must belong to three-dimensional framework");
  assert!((mean_value-source[1]).abs()<1e-11,
    "original Windows mean ε must belong to PD sky markers/circle sampling");
  assert!((true_value-mean_value).abs()>0.001,
    "do not silently conflate separate reference obliquities");
  let sun=actual["eventPoints"].as_array().unwrap().iter()
   .find(|m|m["id"]=="D_Sun_60").unwrap();
  let ref_eq=ep.transform_coordinates(sun["natal"]["lon"].as_f64().unwrap(),
   sun["natal"]["lat"].as_f64().unwrap(),-mean_value);
  assert!((sun["natal"]["ra"].as_f64().unwrap()-ref_eq[0]).abs()<1e-9);
  // Selected original sampled circle remains tied to mean ε; its four
  // independently verified numeric families are tested separately.
  assert!(!actual["sampledCircles"].as_array().unwrap().is_empty());
 }
 #[test]
 fn independent_windows_placidus_topocentric_four_sampled_circles_match_python(){
  let ep=ephemeris::EphemerisSession::new(None).unwrap();
  // Executed original Python astrostudy.pd_engine.position_circle_samples,
  // PerChart 1990-03-15 12:30 (+08), Beijing; lunar β=-5.084778926.
  let lon=216.02148250084042;
  let lat=-5.08477892610572;
  let armc=349.8327093250319;
  let eps=23.440626;
  for (method,category,circle_lat,count,expected_ra,expected_decl) in [
   ("placidus","Z",0.,50,247.55890472,-89.0),
   ("placidus","M",lat,50,241.28172163,-89.0),
   ("topocentric","Z",0.,28,248.88687517,-60.74603175),
   ("topocentric","M",lat,29,247.59769013,-63.57142857),
  ]{
    let segs=sphere_samples::source_samples(&ep,lon,circle_lat,armc,39.9,eps,method).unwrap();
    let pts:Vec<_>=segs.iter().flatten().collect();
    let first=pts.first().map(|v|(
     v["ra"].as_f64().unwrap(),v["decl"].as_f64().unwrap()));
    assert_eq!(segs.len(),1,"{method} {category}: original segments");
    assert_eq!(pts.len(),count,"{method} {category}: original sample count");
    let (ra,decl)=first.unwrap();
    assert!((ra-expected_ra).abs()<1e-6,
      "{method} {category}: original Windows first RA {expected_ra} vs {ra}");
    assert!((decl-expected_decl).abs()<1e-6,
      "{method} {category}: original Windows first Dec {expected_decl} vs {decl}");
  }
 }
 #[test]
 fn selected_zodiacal_and_mundane_use_source_sampled_circles(){
  // 3.13 takes both circles from the real sky pool. Compare every sample
  // for both categories with independently captured PerPredict output.
  for (name,category) in [("topocentric-event-z","Z"),("topocentric-event-m","M")] {
   let fixture=crate::astro_primary_direction_original::semiarc_zodiacal_v313_tests::prior_case(name);
   let mut q=fixture["params"].clone();
   q["eventArc"]=json!(12.5);
   q["eventCategory"]=json!(category);
   q["eventPromittorId"]=json!("N_Sun_0");
   q["eventSignificatorId"]=json!("N_Moon_0");
   let result=compute(&q).unwrap();
   assert_eq!(result["eventCategory"],category);
   assert_eq!(result["sampledSignificatorLatitudeMode"],"source-sky-latitude");
   let actual=result["sampledCircles"].as_array().unwrap();
   let reference=fixture["circles"]["N_Moon_0"]["points"].as_array().unwrap();
   assert_eq!(actual.len(),reference.len(),"{name} segments");
   for (a,b) in actual.iter().zip(reference) {
    let a=a.as_array().unwrap();let b=b.as_array().unwrap();
    assert_eq!(a.len(),b.len(),"{name} samples");
    for (a,b) in a.iter().zip(b) {
     for key in ["ra","decl","lon","lat"] {
      assert!((a[key].as_f64().unwrap()-b[key].as_f64().unwrap()).abs()<1e-6,"{name} {key}");
     }
    }
   }
   q["eventCategory"]=json!("invalid");
   assert!(compute(&q).unwrap_err().contains("不受支持"));
  }
 }
 #[test]
 fn windows_1990_n_moon_selected_3d_zodiacal_latitude_goldens(){
  // Installed 3.13 uses the core sky point pool for all four zodiacal
  // position-circle projections and retains the Moon's ecliptic latitude.
  let mut p=json!({"date":"1990/03/15","time":"12:30:00",
   "zone":"+08:00","lat":"39N54","lon":"116E28",
   "eventArc":12.5,"pdFrame":"alcabitius","eventCategory":"Z",
   "eventPromittorId":"N_Sun_0","eventSignificatorId":"N_Moon_0"});
  for (projection,expect_beta) in [
   ("placidus",-5.08477892610572),("topocentric",-5.08477892610572),
   ("regiomontanus",-5.08477892610572),
   ("campanus",-5.08477892610572),
  ]{
   p["pdProjection"]=json!(projection);
   let chart=compute(&p).unwrap();
   let moon=chart["eventPoints"].as_array().unwrap().iter()
    .find(|v|v["id"]=="N_Moon_0").unwrap();
   let lat=moon["natal"]["lat"].as_f64().unwrap();
   assert!((lat-expect_beta).abs()<1e-6,
    "{projection}: Windows original N_Moon_0 three-dimensional latitude");
   let lon=moon["natal"]["lon"].as_f64().unwrap();
   assert!((lon-216.02148250084042).abs()<1e-6);
  }
 }
 #[test]
 fn windows_original_four_projection_six_special_point_families_real_birth_goldens(){
  // Independent live Windows PerPredict._pd3dEnginePointList from
  // PerChart 1990/03/15 12:30 UTC+8 Beijing, aspects 0/60/90/120/180,
  // pdAntiscia/pdTerms enabled, termsVariant=0. No self-Oracle values.
  let mut p=json!({"date":"1990/03/15","time":"12:30:00",
   "zone":"+08:00","lat":"39N54","lon":"116E28",
   "hsys":3,"eventArc":12.5,"pdFrame":"alcabitius",
   "eventCategory":"Z","eventSignificatorId":"N_MC_0",
   "termsVariant":0,"pdAntiscia":1,"pdParallel":1,"pdTerms":1});
  let points=[
    ("N_Sun_0",354.32847355242393,"planet"),
    // All four 3.13 position-circle projections share the core point pool.
    ("D_Sun_60",54.32847355242393,"aspect"),
    ("S_Moon_90",126.02148250084042,"aspect"),
    ("A_Mercury_0",189.37867222457356,"antiscia"),
    ("C_Venus_0",51.130037402717846,"antiscia"),
    ("PD_Mercury_0",189.37867222457356,"planet"),
    ("PC_Venus_0",51.130037402717846,"planet"),
    ("T_Jupiter_Aries",0.0,"term"),
    ("T_Mars_Aries",20.0,"term"),
  ];
  for projection in ["placidus","regiomontanus","campanus","topocentric"]{
   p["pdProjection"]=json!(projection);
   for (id,reference,kind) in points {
    p["eventPromittorId"]=json!(id);
    let output=compute(&p).unwrap();
    let marker=output["eventPoints"].as_array().unwrap().iter()
      .find(|v|v["id"]==id).unwrap();
    let expected = match id {
     "D_Sun_60" => 294.32847355242393,
     "S_Moon_90" => 306.0214825008404,
     _ => reference,
    };
    let actual=marker["natal"]["lon"].as_f64().unwrap();
    let error=(actual-expected+180.).rem_euclid(360.)-180.;
    assert!(error.abs()<1e-5,
      "{projection} {id}: independent Windows 3D source longitude={expected}, Rust={actual}");
    assert_eq!(marker["kind"],kind,"{projection}: {id} kind");
    let actual_lat=marker["natal"]["lat"].as_f64().unwrap();
    let reference_lat=match id {
     "N_Sun_0" | "D_Sun_60" => -0.00015816541797320036,
     "S_Moon_90" => -5.08477892610572,
     _ => 0.0,
    };
    assert!((actual_lat-reference_lat).abs()<1e-8,
      "{projection} {id}: original Windows full ecliptic latitude");
    if id!="T_Jupiter_Aries"&&id!="T_Mars_Aries"{
     let natal_ra=marker["natal"]["ra"].as_f64().unwrap();
     let directed_ra=marker["directed"]["ra"].as_f64().unwrap();
     let arc=(directed_ra-natal_ra+180.).rem_euclid(360.)-180.;
     assert!((arc-12.5).abs()<1e-8,"{projection} {id}: RA must use selected signed real arc");
    }
   }
  }
 }
 #[test]
 fn independent_windows_original_pd3d_point_types_node_vertex_angles_lots(){
  // Re-capture the identical special-point request from 3.14. Its four
  // ecliptic axes have zero latitude, unlike the old 3.13 sky fixture.
  let fixture:Value=serde_json::from_str(include_str!("../test-data/primary-pd3d-special-points-v314.json")).unwrap();
  let mut p=fixture["params"].clone();
  p["eventArc"]=json!(12.5);
  p["eventCategory"]=json!("Z");
  p["eventSignificatorId"]=json!("N_MC_0");
  for (id,kind) in [
   ("N_North Node_0","node"),
   ("N_Vertex_0","vertex"),("N_Asc_0","angle"),
   ("N_Pars Fortuna_0","lot"),("N_Syzygy_0","planet"),
   ("PD_Sun_0","planet"),("PC_Sun_0","planet"),
   ("A_Mercury_0","antiscia"),("C_Venus_0","antiscia")
  ]{
   p["eventPromittorId"]=json!(id);
   let chart=compute(&p).unwrap();
   let point=chart["eventPoints"].as_array().unwrap().iter()
     .find(|x|x["id"]==id).unwrap();
   assert_eq!(point["kind"],kind,"{id}: exact Windows _pd3dKindOf");
   for key in ["lon","lat","ra","decl","raZ","declZ"] {
    let actual=point["natal"][key].as_f64().unwrap();
    let reference=fixture["points"][id][key].as_f64().unwrap();
    assert!((actual-reference).abs()<1e-7,"{id} {key}: {actual} != {reference}");
   }
  }
  assert_eq!(fixture["southNodePresent"],false);
  p["eventPromittorId"]=json!("N_South Node_0");
  assert!(compute(&p).unwrap_err().contains("缺少独立真实"));
 }
 #[test]
 fn selected_source_aspects_antiscia_terms_and_parallels_guards_are_real(){
  let mut p=json!({"date":"1990/03/15","time":"12:30:00",
   "zone":"+08:00","lat":"39N54","lon":"116E28",
   "eventArc":12.5,"pdFrame":"alcabitius","pdProjection":"placidus",
   "eventCategory":"Z","eventSignificatorId":"N_MC_0"});
  let cases=[
   ("D_Sun_60","pdaspects",json!([0,90]),json!([0,60])),
   ("S_Moon_90","pdaspects",json!([0,60]),json!([0,90])),
   ("A_Mercury_0","pdAntiscia",json!(0),json!(1)),
   ("C_Venus_0","pdAntiscia",json!(false),json!(true)),
   ("PD_Mercury_0","pdParallel",json!(0),json!(1)),
   ("PC_Venus_0","pdParallel",json!(false),json!(true)),
   ("T_Jupiter_Aries","pdTerms",json!(0),json!(1)),
  ];
  for (id,key,disabled,enabled) in cases{
   p["eventPromittorId"]=json!(id);
   p[key]=disabled;
   let problem=compute(&p).unwrap_err();
   assert!(problem.contains(id),"{id} explicit forbidden option: {problem}");
   p[key]=enabled;
   let ok=compute(&p).unwrap();
   assert!(ok["eventPoints"].as_array().unwrap()
    .iter().any(|e|e["id"]==id),"{id} enabled original point");
   p.as_object_mut().unwrap().remove(key);
  }
  // In 3.13 N_Moon_180 is a real opposition point; a fabricated
  // N_Sun_60 still cannot resolve to an original selected event point.
  p["eventPromittorId"]=json!("N_Moon_180");
  assert!(compute(&p).unwrap()["eventPoints"].as_array().unwrap().iter().any(|e|e["id"]=="N_Moon_180"));
  p["eventPromittorId"]=json!("N_Sun_60");
  assert!(compute(&p).unwrap_err().contains("缺少独立真实"));
 }
 #[test]
 fn original_mundane_parallel_and_rapt_parallel_rows_do_not_fake_3d_encounter(){
  let mut p=json!({"date":"1990/03/15","time":"12:30:00",
   "zone":"+08:00","lat":"39N54","lon":"116E28",
   "eventArc":12.5,"pdFrame":"alcabitius","pdProjection":"placidus",
   "pdtype":1,"eventCategory":"M", "eventSignificatorId":"N_Moon_0"});
  for id in ["MP_Sun_HOR","RP_Mars_MER"]{
   p["eventPromittorId"]=json!(id);
   let out=compute(&p).unwrap();
   let unavailable=out["unavailableEventMarkers"].as_array().unwrap();
   assert_eq!(unavailable.len(),1);
   assert_eq!(unavailable[0]["id"],id);
   assert_eq!(unavailable[0]["role"],"promittor");
   assert!(unavailable[0]["reason"].as_str().unwrap().contains("Windows"));
   assert!(out["eventPoints"].as_array().unwrap().iter()
    .all(|m|m["id"]!=id),"parallel axis condition cannot be a physical promissor dot");
   assert_eq!(out["chart"]["houses"].as_array().unwrap().len(),12);
  }
  p["eventPromittorId"]=json!("MP_Unicorn_HOR");
  assert!(compute(&p).unwrap_err().contains("不在真实出生盘"));
  p["eventPromittorId"]=json!("MP_Sun_INVALID");
  assert!(compute(&p).unwrap_err().contains("缺少独立真实"));
  p["eventPromittorId"]=json!("N_Sun_0");
  p["eventSignificatorId"]=json!("MP_Sun_HOR");
  assert!(compute(&p).unwrap_err().contains("只能作为促发事件"));
  // Both 3.13 sky-backed projections must validate the missing parallel body.
  p["pdProjection"]=json!("topocentric");
  p["eventPromittorId"]=json!("MP_Unicorn_HOR");
  p["eventSignificatorId"]=json!("N_Moon_0");
  assert!(compute(&p).unwrap_err().contains("不在真实出生盘"));
 }
 #[test]
 fn source_hsys_frame_decoupled_from_pd_projection(){
  assert_eq!(hsys_code(&json!({"pdFrame":"alcabitius"})).unwrap(),b'B');
  assert_eq!(hsys_code(&json!({"pdFrame":"equal_hour_circle"})).unwrap(),b'X');
  assert_eq!(hsys_code(&json!({"pdFrame":"topocentric"})).unwrap(),b'T');
  assert_eq!(hsys_code(&json!({"pdFrame":"campanus"})).unwrap(),b'C');
  let src=json!({"id":"North Node","lon":300.,"lat":5.});
  let map=std::collections::BTreeMap::new();
  let node=adjusted_pd_point(&src,100.,&map);
  assert_eq!(node["lon"],json!(100.));
  assert_eq!(node["lat"],json!(0.));
  let south=adjusted_pd_point(&json!({"id":"South Node","lon":60.}),100.,&map);
  assert_eq!(south["lon"],json!(280.));
  let mut delta_map=std::collections::BTreeMap::new();
  delta_map.insert("North Node".into(),(0.02,0.));
  let node=adjusted_pd_point(&src,100.,&delta_map);
  assert!((node["lon"].as_f64().unwrap()-100.02).abs()<1e-8);
  let unchanged=adjusted_pd_point(&json!({"id":"Asc","lon":11.}),100.,&delta_map);
  assert_eq!(unchanged["lon"],json!(11.));
  assert_eq!(hsys_code(&json!({"pdFrame":"meridian"})).unwrap(),b'X');
 }
}
