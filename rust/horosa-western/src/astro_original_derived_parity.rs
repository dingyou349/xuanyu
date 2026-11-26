//! Original Windows astroextra harmonic, draconic, relocation, and ChartComp scoring.
//! Real source Swiss natal charts, never invented ephemeris positions.
use crate::astro_engine;
use serde_json::{json,Value};
use crate::perchart_timing as original_timing;
#[path="astro_original_chartcomp.rs"]
mod original_chartcomp;
#[path="astro_original_derived_antiscias.rs"]
mod original_antiscias;
#[path="astro_original_derived_fixed_stars.rs"]
mod original_fixed_stars;
#[path="astro_original_derived_aspects.rs"]
mod original_aspects;
#[path="astro_original_derived_status.rs"]
mod original_status;
#[path="astro_original_derived_dignity.rs"]
mod original_dignity;
#[path="astro_original_derived_su28_metadata.rs"]
pub(super) mod original_su28_metadata;
#[path="astro_original_derived_su28_modes.rs"]
mod original_su28_modes;
pub(super) fn apply_perchart_su28(q:&Value, chart:&mut Value)->Result<(),String>{original_su28_modes::compute(q,chart)}
pub fn relative_score_auto(q:&Value)->Result<Value,String>{original_chartcomp::calculate(q)}
pub fn relative_compare(q:&Value)->Result<Value,String>{original_chartcomp::compare(q)}
pub(super) fn prepare_directed_chart(chart:&mut Value,q:&Value)->Result<(),String>{
 original_aspects::update_natal_feral(chart,q)?;
 original_status::special(chart,q)
}
const SIGNS:[&str;12]=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra",
 "Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const TARGETS:[&str;13]=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
 "Uranus","Neptune","Pluto","Pars Fortuna","Asc","MC"];
const HOUSE_PLANETS:[&str;10]=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"];
// Source chart_points uses PerChart's roster followed by the four angles;
// tabular output must not inherit the wheel serializer's longitude ordering.
const SOURCE_POINT_IDS:[&str;28]=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
 "Uranus","Neptune","Pluto","Chiron","North Node","South Node","Syzygy","Pars Fortuna",
 "Dark Moon","Purple Clouds","Pholus","Ceres","Pallas","Juno","Vesta","Intp_Apog","Intp_Perg",
 "Asc","Desc","MC","IC"];
fn norm(n:f64)->f64{n.rem_euclid(360.)}
fn update_su27(chart:&mut Value){
 if let Some(objects)=chart["chart"]["objects"].as_array_mut(){
  for object in objects{
   let su=object["sign"].as_str().zip(object["lon"].as_f64())
    .and_then(|(sign,lon)|astro_engine::original_su27(sign,lon));
   if let Some(su)=su{object["su"]=json!(su);}
  }
 }
}
// PerChart.setupPlanets recalculates these facts on each actual derived
// longitude, while the four angles receive only the lunar mansion.  Do not
// reuse the separate generic mansion table: the source classical table uses
// different Chinese names, meanings and spelling.
fn update_classical_degrees(chart:&mut Value)->Result<(),String>{
 let objects=chart["chart"]["objects"].as_array_mut().ok_or("派生盘无星体列表")?;
 for point in objects{
  let id=point["id"].as_str().ok_or("派生盘星体缺编号")?.to_owned();
  let facts=crate::western_classical_degrees::compute_all(point)?;
  point["mansion"]=facts["mansion"].clone();
  if !["Asc","Desc","MC","IC"].contains(&id.as_str()){
   for (target,source) in [("degreeGender","gender"),("degreeQuality","quality"),
    ("specialDegree","special"),("monomoiria","monomoiria"),
    ("ninthPart","ninthPart"),("darijan","darijan")]{
    point[target]=facts[source].clone();
   }
  }
 }
 Ok(())
}
fn update_house_rosters(chart:&mut Value){
 let Some(objects)=chart["chart"]["objects"].as_array()else{return};
 let Some(asc)=objects.iter().find(|o|o["id"]=="Asc").and_then(|o|o["lon"].as_f64())else{return};
 let asc_idx=(norm(asc)/30.).floor() as usize;
 let rosters=(1..=12).map(|i|{
  let house=format!("House{i}");
  HOUSE_PLANETS.iter().filter(|id|objects.iter().any(|o|o["id"]==**id&&o["house"]==house))
   .map(|id|(*id).to_owned()).collect::<Vec<_>>()
 }).collect::<Vec<_>>();
 let exists=|id:&str|objects.iter().any(|o|o["id"]==id);
 let rulers=[("Mars",Some("Sun")),("Venus",Some("Moon")),("Mercury",None),
  ("Moon",Some("Jupiter")),("Sun",None),("Mercury",Some("Mercury")),
  ("Venus",Some("Saturn")),("Mars",None),("Jupiter",None),("Saturn",Some("Mars")),
  ("Saturn",None),("Jupiter",Some("Venus"))];
 let dignity=(0..12).map(|i|{
  let (r,e)=rulers[(asc_idx+i)%12];
  (if exists(r){Some(r)}else{None},e.filter(|id|exists(id)))
 }).collect::<Vec<_>>();
 if let Some(houses)=chart["chart"]["houses"].as_array_mut(){
  for house in houses.iter_mut(){
   if let Some(i)=house["id"].as_str().and_then(|id|id.strip_prefix("House"))
     .and_then(|id|id.parse::<usize>().ok()).filter(|i|(1..=12).contains(i)){
    house["planets"]=json!(rosters[i-1]);house["ruler"]=json!(dignity[i-1].0);
    house["exalt"]=json!(dignity[i-1].1);
   }
  }
  // PerChart.getChartObj sorts by longitude, including after relocation.
  houses.sort_by(|a,b|a["lon"].as_f64().unwrap_or(0.).total_cmp(&b["lon"].as_f64().unwrap_or(0.)));
 }
}
fn update(o:&mut Value,lon:f64){
 let n=norm(lon);o["lon"]=json!(n);o["sign"]=json!(SIGNS[(n/30.) as usize]);
 o["signlon"]=json!(n%30.);
 let (anti,canti)=astro_engine::calc_antiscia(n);
 o["antisciaPoint"]=anti;o["cantisciaPoint"]=canti;
 o["mansion"]=astro_engine::get_arabic_mansion(n);
}
// PerChart.reinit attaches these attributes to chart.objects, but not to
// the separately held angles or lots. A malformed override discards the map.
fn apply_orb_overrides(objects:&mut [Value],q:&Value){
 let number=|v:&Value|v.as_f64().or_else(||v.as_bool().map(|b|if b{1.}else{0.}))
  .or_else(||v.as_str().and_then(|s|s.trim().parse::<f64>().ok())).filter(|n|n.is_finite());
 let overrides=q.get("orbs").and_then(Value::as_object).and_then(|values|{
  let mut parsed=std::collections::BTreeMap::new();
  for (id,value) in values{
   if value.is_null()||value.as_str()==Some(""){continue}
   parsed.insert(id.clone(),number(value)?);
  }
  Some(parsed)
 });
 let scale=q.get("orbScale").and_then(number).filter(|n|*n>0.);
 for object in objects{
  if object["type"]=="Generic"{continue}
  let id=object["id"].as_str().unwrap_or("");
  if let Some(value)=overrides.as_ref().and_then(|m|m.get(id)){object["_orbOverride"]=json!(value);}
  if let Some(value)=scale{object["_orbScale"]=json!(value);}
 }
}
// v3.14 reinit_derived freezes topocentric Moon and lot variants: the natal
// values were already transformed together with every other point. Reapplying
// the natal options here would silently undo or recalculate that transform.
fn reinit_transformed_points(chart:&mut Value,q:&Value,cusps:&[f64],hsys:usize)->Result<(),String>{
 let objects=chart["chart"]["objects"].as_array_mut().ok_or("派生盘缺少星体")?;
 for object in objects.iter_mut(){
  let lon=object["lon"].as_f64().ok_or("派生盘星体缺少黄经")?;
  object["house"]=json!(crate::western_objects::house_by_longitude(lon,cusps,hsys,q)
   .ok_or("派生盘宫位无法判定")?);
 }
 apply_orb_overrides(objects,q);
 objects.sort_by(|a,b|a["lon"].as_f64().unwrap().total_cmp(&b["lon"].as_f64().unwrap()));
 Ok(())
}
fn birth(q:&Value)->Result<(),String>{
 for key in ["date","time","zone"]{
  if q.get(key).and_then(Value::as_str).unwrap_or("").is_empty(){
   return Err(format!("真实出生参数缺失: {key}"))
  }
 }
 for key in ["lat","lon"]{
  if q.get(key).or_else(||q.get(if key=="lat"{"latitude"}else{"longitude"})).is_none(){
   return Err(format!("真实出生地缺失: {key}"))
  }
 }
 Ok(())
}
fn longitude(objects:&[Value],name:&str)->Result<f64,String>{
 objects.iter().find(|x|x["id"]==name).and_then(|x|x["lon"].as_f64())
   .ok_or_else(||format!("原版盘缺少真实黄经 {name}"))
}
fn effective_zodiac_options(q:&Value)->Value{
 let mut opts=q.clone();
 // Original PerChart enforces Sidereal for Zheng mode 4 even when
 // caller passes zodiacal=0; guolaoZhengSidereal is the other override.
 let mode=opts.get("doubingSu28").or_else(||opts.get("su28Mode"))
   .and_then(|v|v.as_i64().or_else(||v.as_str().and_then(|s|s.parse().ok())))
   .unwrap_or(0);
 if mode==4||crate::western_objects::source_truthy(q.get("guolaoZhengSidereal")){
  opts["zodiacal"]=json!(1);
  // Source ZHENG_SIDEREAL_MODE is SIDM_USER t0=2195875.5,
  // ayan_t0=4.0, NOT Lahiri. A user's explicit ayanamsa overrides it.
  let chosen=q.get("siderealAyanamsa").filter(|v|v.as_str().is_some_and(|s|!s.is_empty()))
    .or_else(||q.get("ayanamsa"))
    .and_then(Value::as_str).unwrap_or("");
  if chosen.is_empty(){
   opts["siderealAyanamsa"]=json!("user");
   opts["userAyanT0"]=json!(2195875.5);
   opts["userAyanDeg"]=json!(4.);
  }
 }
 opts
}
// The original derived endpoints instantiate PerChart in its modern roster
// mode even when the input carries `tradition`; this also controls which
// bodies appear in the fixed-star contact table.
fn derived_options(q:&Value)->Value{
 let mut opts=effective_zodiac_options(q);
 opts["tradition"]=json!(false);
 let value=q.get("termsVariant").or_else(||q.get("options").and_then(|o|o.get("termsVariant")));
 opts["termsVariant"]=json!(source_terms_variant(value));
 opts
}
fn source_auxiliary_options(requested:&Value)->Result<Value,String>{
 if !requested.is_object(){return Err("辅盘参数必须是对象".into());}
 let mut q=effective_zodiac_options(requested);
 for (key,default) in [("time",json!("12:00:00")),("zone",json!("+00:00")),
  ("lat",json!("0n00")),("lon",json!("0e00")),("hsys",json!(0)),
  ("zodiacal",json!(0)),("predictive",json!(false))]{
  q.as_object_mut().unwrap().entry(key).or_insert(default);
 }
 // PerChart fixes the modern roster, independently of the incoming setting.
 q["tradition"]=json!(false);
 q["termsVariant"]=json!(source_terms_variant(requested.get("termsVariant")));
 birth(&q)?;
 Ok(q)
}
fn source_terms_variant(value:Option<&Value>)->i64{
 value.and_then(|v|v.as_i64().or_else(||v.as_bool().map(i64::from))
  .or_else(||v.as_f64().map(|n|n as i64))
  .or_else(||v.as_str().and_then(|s|s.trim().parse().ok())))
  .filter(|v|(0..=4).contains(v)).unwrap_or(0)
}
fn set_source_derived_params(chart:&mut Value,q:&Value,lat:&Value,lon:&Value){
 // Preserve the reference's input representation in the response; numerical
 // coordinates remain available separately in chart.geo for calculations.
 let date=q["date"].as_str().unwrap_or("").trim().replace('/',"-");
 let date=if chart["params"]["ad"]==json!(-1)&&!date.starts_with('-'){
  format!("-{date}")
 }else{date};
 chart["params"]["birth"]=json!(format!("{} {}",date,q["time"].as_str().unwrap_or("")));
 chart["params"]["lat"]=lat.clone();chart["params"]["lon"]=lon.clone();
 chart["params"]["hsys"]=q.get("hsys").cloned().unwrap_or(json!(0));
 chart["params"]["zone"]=q["zone"].clone();
 chart["params"]["tradition"]=json!(false);
 chart["params"]["termsVariant"]=json!(source_terms_variant(q.get("termsVariant")
  .or_else(||q.get("options").and_then(|o|o.get("termsVariant")))));
}
// /chart13 and /chart12 echo the normalized primary-direction settings so
// another technique can identify which options produced the current chart.
fn set_divisional_primary_params(chart:&mut Value,q:&Value){
 let params=&mut chart["params"];
 for (key,default) in [("showPdBounds",json!(1)),("pdtype",json!(0)),("pdTimeKey",json!("Ptolemy"))]{
  params[key]=q.get(key).cloned().unwrap_or(default);
 }
 const METHODS:&[&str]=&["core_alchabitius","horosa_legacy","placidus","regiomontanus",
  "campanus","topocentric","meridian","porphyry","equal_ecliptic","equal_hour_circle",
  "morinus","in_zodiaco_lon","in_zodiaco_abs"];
 let method=q["pdMethod"].as_str().filter(|v|METHODS.contains(v)).unwrap_or("core_alchabitius");
 params["pdMethod"]=json!(method);
 let enabled=|value:&Value|value.as_bool()==Some(true)||value.as_f64()==Some(1.)||
  matches!(value.as_str(),Some("1"|"true"));
 let explicitly_off=|value:&Value|value.as_bool()==Some(false)||value.as_f64()==Some(0.)||
  matches!(value.as_str(),Some("0"|"false"));
 for key in ["pdDirect","pdTradConverse"]{
  params[key]=json!(if q.get(key).is_some_and(explicitly_off){0}else{1});
 }
 for (key,default) in [("pdConverse",true),("pdAntiscia",false),("pdTerms",false),
  ("pdIgnoreSigLat",false),("pdIgnorePromLat",false),("pdLunarParallax",false),
  ("pdTruePosition",false),("pdSolarArcRegressive",false)]{
  params[key]=json!(i32::from(q.get(key).map(enabled).unwrap_or(default)));
 }
 let integer=|value:Option<&Value>|value.and_then(|v|v.as_i64()
  .or_else(||v.as_f64().filter(|n|n.is_finite()).map(|n|n.trunc() as i64))
  .or_else(||v.as_bool().map(i64::from))
  .or_else(||v.as_str().and_then(|s|s.trim().parse::<i64>().ok()))).unwrap_or(0);
 for (key,max) in [("pdAspectSide",2),("pdYearDays",1),("pdPromAspectLat",4)]{
  let value=integer(q.get(key));params[key]=json!(if (0..=max).contains(&value){value}else{0});
 }
 let geometry=q["pdGeometry"].as_str().unwrap_or("").trim().to_lowercase();
 params["pdGeometry"]=json!(if geometry=="classic"{"classic"}else{"improved"});
 params["pdSyncRev"]=json!("pd_method_sync_v26");
}
// Python's `relocLat or reloc_lat or natal_lat` treats numeric zero as
// absent but accepts a zero-coordinate string such as "0n00".
fn source_location_supplied(v:&Value)->bool{
 match v{
  Value::Null=>false,Value::Bool(b)=>*b,
  Value::Number(n)=>n.as_f64().is_some_and(|v|v!=0.),
  Value::String(s)=>!s.is_empty(),Value::Array(a)=>!a.is_empty(),Value::Object(o)=>!o.is_empty(),
 }
}
fn add_polar_stars(chart:&mut Value,effective:&Value,requested:&Value)->Result<(),String>{
 let (beidou,beiji)=crate::perchart_polar_stars::calculate(chart,effective)?;
 // Zheng's implicit sidereal mode is implemented as an internal user mode;
 // the reference only labels it when the caller actually selected one.
 let explicit=requested.get("siderealAyanamsa").filter(|v|source_location_supplied(v))
  .or_else(||requested.get("ayanamsa").filter(|v|source_location_supplied(v)));
 let label=if horosa_ephe::chart_parameters::is_sidereal(effective)&&explicit.is_some(){
  horosa_ephe::chart_parameters::ayanamsa(requested).0
 }else{String::new()};
 chart["chart"]["siderealAyanamsa"]=json!(label);
 chart["chart"]["beidou"]=beidou;chart["chart"]["beiji"]=beiji;
 Ok(())
}
#[derive(Clone, Copy, PartialEq, Eq)]
enum DerivedKind { Harmonic, Draconic, Chart13, Chart12 }

fn derived(q:&Value,kind:DerivedKind)->Result<Value,String>{
 let requested=q;
 let resolved=derived_options(q);
 let q=&resolved;
 birth(q)?;
 let mut natal=astro_engine::compute_western_chart(q)?;
 original_aspects::update_natal_feral(&mut natal,q)?;
 original_status::special(&mut natal,q)?;
 let natal_horizon=original_status::natal_horizon(&natal,q)?;
 let objects=natal["chart"]["objects"].as_array().ok_or("原生盘无星体列表")?;
 let harmonic=kind==DerivedKind::Harmonic;
 let h=if harmonic{q.get("harmonic").and_then(Value::as_i64).unwrap_or(9).clamp(1,360) as f64}else{0.};
 let node=if kind==DerivedKind::Draconic{longitude(objects,"North Node")?}else{0.};
 let ratio=if kind==DerivedKind::Chart13{
  let speed=|id:&str|objects.iter().find(|o|o["id"]==id)
   .and_then(|o|o["lonspeed"].as_f64()).filter(|x|x.is_finite()&&*x!=0.)
   .ok_or_else(||format!("十三分盘缺少真实黄经速度 {id}"));
  // The reference preserves the geocentric Moon speed before applying a
  // topocentric position; observer rotation must not change the 13-fold ratio.
  let jd=natal["chart"]["date"]["jd"].as_f64().ok_or("十三分盘缺少出生时刻")?;
  let sidereal=horosa_ephe::chart_parameters::is_sidereal(q);
  let (_,mode)=horosa_ephe::chart_parameters::ayanamsa(q);
  let session=horosa_ephe::EphemerisSession::new(if sidereal{Some(mode)}else{None})?;
  let flags=horosa_ephe::SWIEPH|horosa_ephe::SPEED|if sidereal{horosa_ephe::SIDEREAL}else{0};
  let lunar_speed=session.planet_fresh(jd,1,flags)?[3];
  if !lunar_speed.is_finite()||lunar_speed==0.{return Err("十三分盘缺少真实地心月速".into())}
  lunar_speed/speed("Sun")?
 }else{0.};
 let f=|lon:f64|{
  let n=norm(lon);
  match kind{
   DerivedKind::Harmonic=>norm(n*h),
   DerivedKind::Draconic=>norm(horosa_ephe::stable_order::snap_integer(norm(n-node))),
   DerivedKind::Chart12=>{
    let sign=(n/30.).floor();let within=n-sign*30.;
    let room=(within/2.5).floor();
    norm((sign+room).rem_euclid(12.)*30.+(within*12.).rem_euclid(30.))
   },
   DerivedKind::Chart13=>{
    let sign=(n/30.).floor();let within=n-sign*30.;let interval=30./ratio;
    let room=(within/interval).trunc().min(12.);
    norm((sign+room).rem_euclid(12.)*30.+(within-interval*room)/interval*30.)
   }
  }
 };
 let mut positions=Vec::new();
 for name in TARGETS{
  let natal_lon=if name=="Pars Fortuna"{
   longitude(objects,name).or_else(|_|natal["lots"].as_array()
     .ok_or_else(||"无福点".to_string()).and_then(|lots|longitude(lots,name)))?
  }else{longitude(objects,name)?};
  let lon=f(natal_lon);
  let mut row=json!({"id":name,"natalLon":natal_lon,
   "lon":lon,"sign":SIGNS[(lon/30.) as usize],"signlon":lon%30.});
  if harmonic{row["harmonic"]=json!(h as i32);}
  positions.push(row);
 }
 let orb=q.get("orb").and_then(Value::as_f64).unwrap_or(2.);
 if !orb.is_finite()||!(0. ..=30.).contains(&orb){return Err("原版合相容许度必须为0–30".into())}
 let mut conjunctions=Vec::new();
 for a in &positions{
  if a["id"]=="Pars Fortuna"{continue}
  for b in &positions{
   if b["id"]=="Pars Fortuna"||a["id"]==b["id"]{continue}
   // Match the reference norm180 evaluation order: the alternative
   // min(delta, 360-delta) can differ by an ULP for reverse pairs and
   // reorder the stable source list.
   let d=(norm(a["lon"].as_f64().unwrap()-b["lon"].as_f64().unwrap()+180.)-180.).abs();
   if d<=orb{conjunctions.push(json!({"a":a["id"],"b":b["id"],
    "aspect":0,"orb":d}));}
  }
 }
 conjunctions.sort_by(|a,b|a["orb"].as_f64().unwrap().total_cmp(&b["orb"].as_f64().unwrap()));
 conjunctions.truncate(120);
 let asc=f(longitude(objects,"Asc")?);
 let mc=f(longitude(objects,"MC")?);
 let first=(asc/30.).floor()*30.;
 let shift=kind==DerivedKind::Draconic&&q["draconicHouses"]=="shift";
 let cusps=if shift{
  let houses=natal["chart"]["houses"].as_array().ok_or("原生盘无宫位")?;
  (1..=12).map(|id|{
   let house=houses.iter().find(|house|house["id"]==format!("House{id}"))
    .ok_or_else(||format!("原生盘缺少 House{id}"))?;
   house["lon"].as_f64().map(f).ok_or_else(||format!("原生宫头 House{id} 缺少黄经"))
  }).collect::<Result<Vec<_>,String>>()?
 }else{(0..12).map(|i|norm(first+30.*i as f64)).collect::<Vec<_>>()};
 let hsys=horosa_ephe::chart_parameters::house_system(q.get("hsys"));
 if let Some(objects)=natal["chart"]["objects"].as_array_mut(){
  // getChartObj starts each stable longitude sort from chart.objects'
  // insertion order, not from the natal chart's previously sorted list.
  let source_objects=q.get("objlists").and_then(Value::as_array)
   .map(|values|values.iter().filter_map(Value::as_str).collect::<Vec<_>>())
   .unwrap_or_else(||crate::western_objects::DEFAULT_OBJECTS.to_vec());
  let source_order=|object:&Value|{
   let id=object["id"].as_str().unwrap_or("");
   source_objects.iter().position(|name|*name==id)
    .or_else(||["MoonSun","SaturnMars","JupiterVenus","Asc","MC","Desc","IC"].iter()
      .position(|name|*name==id).map(|index|source_objects.len()+index))
    .unwrap_or(usize::MAX)
  };
  objects.sort_by_key(source_order);
  for o in objects.iter_mut(){
   let id=o["id"].as_str().unwrap_or("").to_string();
   let old=o["lon"].as_f64().ok_or("原始星体缺少黄经")?;
   let next=match id.as_str() {
    "Asc"=>asc,"MC"=>mc,"Desc"=>norm(asc+180.),"IC"=>norm(mc+180.),_=>f(old)};
   update(o,next);
   o["house"]=json!(crate::western_objects::house_by_longitude(next,&cusps,hsys,q)
    .ok_or("派生盘宫位无法判定")?);
  }
  objects.sort_by(|a,b|a["lon"].as_f64().unwrap().total_cmp(&b["lon"].as_f64().unwrap()));
 }
 reinit_transformed_points(&mut natal,q,&cusps,hsys)?;
 if matches!(kind,DerivedKind::Chart13|DerivedKind::Chart12){
  // These endpoints expose a native position summary of the final chart.
  // Harmonic/draconic instead expose the reference's pre-reinit transform.
  if let Some(objects)=natal["chart"]["objects"].as_array(){
   for row in &mut positions{
    if let Some(point)=objects.iter().find(|point|point["id"]==row["id"]){
     row["lon"]=point["lon"].clone();row["sign"]=point["sign"].clone();row["signlon"]=point["signlon"].clone();
    }
   }
  }
 }
 if let Some(houses)=natal["chart"]["houses"].as_array_mut(){
  for o in houses{
   let name=o["id"].as_str().unwrap_or("");
   let id=name.trim_start_matches("House").parse::<i32>().unwrap_or(1);
   if shift{
    let lon=o["lon"].as_f64().ok_or("原生宫头缺少黄经")?;
    update(o,f(lon));
   }else{
    update(o,first+30.*(id-1) as f64);
    o["size"]=json!(30);
    o["hsysDerived"]=json!("wholeFromAsc");
   }
   // Original reinit refreshes the actual cusp's sign dignities.
   let r=match o["sign"].as_str().unwrap_or(""){
    "Aries"=>("Mars",Some("Sun")),"Taurus"=>("Venus",Some("Moon")),
    "Gemini"=>("Mercury",None),"Cancer"=>("Moon",Some("Jupiter")),
    "Leo"=>("Sun",None),"Virgo"=>("Mercury",Some("Mercury")),
    "Libra"=>("Venus",Some("Saturn")),"Scorpio"=>("Mars",None),
    "Sagittarius"=>("Jupiter",None),"Capricorn"=>("Saturn",Some("Mars")),
    "Aquarius"=>("Saturn",None),"Pisces"=>("Jupiter",Some("Venus")),
    _=>("Mars",None)
   };
   o["ruler"]=json!(r.0);o["exalt"]=json!(r.1);
  }
 }
 // Source rosters use Sun-to-Pluto order and the transformed placement.
 update_house_rosters(&mut natal);
 if let Some(lots)=natal["lots"].as_array_mut(){
  for o in lots {if let Some(x)=o["lon"].as_f64(){update(o,f(x));}}
 }
 update_su27(&mut natal);
 update_classical_degrees(&mut natal)?;
 original_status::special(&mut natal,q)?;
 original_status::update(&mut natal,q,Some(&natal_horizon))?;
 // The reference freezes natal lot variants before reinitializing this chart;
 // `natal["lots"]` already contains their transformed positions.
 original_dignity::update(&mut natal,q)?;
 original_aspects::update_status(&mut natal,q)?;
 // PerChart.getChartObj::antiscias is a source-level chart field,
 // distinct from each object's antisciaPoint and cantisciaPoint.
 if let Some(objects)=natal["chart"]["objects"].as_array(){
  natal["chart"]["antiscias"]=original_antiscias::calculate(objects,q);
 }
 natal["aspects"]=original_aspects::calculate(&natal,q);
 // Windows PerChart.getStars/getFixedStars draws the same exact-epoch
 // 67-entry Swiss star cache, with source-ordered contacts and star orbs.
 let (star_contacts,fixed_stars)=original_fixed_stars::generate(&natal,q)?;
 natal["chart"]["stars"]=star_contacts;
 natal["chart"]["fixedStars"]=fixed_stars;
 // Recompute real PerChart.orientalOccidental, sidereal 27/28-nakshatra
 // and the source-owned RA-versus-ecliptic display-coordinate switch.
 if let Some(objects)=natal["chart"]["objects"].as_array(){
  let (orient,nak,coord)=original_su28_metadata::natal_derived_metadata(objects,q);
  natal["chart"]["orientOccident"]=orient;
  natal["chart"]["nakshatras"]=nak;
  natal["chart"]["displayCoord"]=coord;
 }
 original_su28_modes::compute(q,&mut natal)?;
 original_timing::update(&mut natal,q)?;
 add_polar_stars(&mut natal,q,requested)?;
 // Original PerChart.reinit recomputes essential dignity and placements
 // on relocated planetary longitudes. Reuse the independent source-matched
 // native reception/mutual/parallel kernel instead of dropping these fields.
 if let Some(objects)=natal["chart"]["objects"].as_array(){
  let (rec,mutual,parallel)=astro_engine::derived_relation_tables(objects,q);
  natal["receptions"]=rec;natal["mutuals"]=mutual;
  natal["declParallel"]=parallel;
 }
 if matches!(kind,DerivedKind::Chart13|DerivedKind::Chart12){
  let objects=natal["chart"]["objects"].as_array().ok_or("派生盘缺少星体")?;
  let houses=natal["chart"]["houses"].as_array().ok_or("派生盘缺少宫位")?;
  let (surround,guostar)=astro_engine::derived_auxiliary_tables(objects,houses,&natal["mutuals"])?;
  natal["surround"]=surround;natal["guoStarSect"]=guostar;
 }else{
  // Harmonic/draconic auxiliary tables remain omitted until separately checked.
  for key in ["surround","guoStarSect"]{natal.as_object_mut().unwrap().remove(key);}
 }
 if shift{natal["params"].as_object_mut().unwrap().remove("hsysDerived");}
 else{natal["params"]["hsysDerived"]=json!("wholeFromAsc");}
 if kind==DerivedKind::Draconic{natal["params"]["draconicHouses"]=json!(if shift{"shift"}else{"whole"});}
 let lat=q.get("lat").or_else(||q.get("latitude")).unwrap();
 let lon=q.get("lon").or_else(||q.get("longitude")).unwrap();
 set_source_derived_params(&mut natal,q,lat,lon);
 if matches!(kind,DerivedKind::Chart13|DerivedKind::Chart12){set_divisional_primary_params(&mut natal,q);}
 if harmonic{
  natal["params"]["harmonic"]=json!(h as i32);
  Ok(json!({"harmonic":h as i32,"positions":positions,
   "conjunctions":conjunctions,"chart":natal,
   "parityLimit":"映点、七政东出西入、恒星黄道27/28宿标记、显示坐标口径及67恒星合相已核验；动态28宿星界按所选制式计算；部分尊贵缓存仍待金标核销"}))
 }else if kind==DerivedKind::Draconic{
  Ok(json!({"nodeLon":node,"positions":positions,
   "conjunctions":conjunctions,"chart":natal,
   "parityLimit":"映点、七政东出西入、恒星黄道27/28宿标记、显示坐标口径及67恒星合相已核验；动态28宿星界按所选制式计算；部分尊贵缓存仍待金标核销"}))
 }else{
  Ok(json!({"positions":positions,"chart":natal,
   "parityLimit":"星体位置与宫头使用各自派生算法；其他派生资料仍需逐项与参考端核验"}))
 }
}
pub fn harmonic(q:&Value)->Result<Value,String>{derived(q,DerivedKind::Harmonic)}
pub fn draconic(q:&Value)->Result<Value,String>{derived(q,DerivedKind::Draconic)}
pub fn chart13(q:&Value)->Result<Value,String>{derived(q,DerivedKind::Chart13)}
pub fn chart12(q:&Value)->Result<Value,String>{derived(q,DerivedKind::Chart12)}
#[path="astro_transform_v314.rs"]
mod transform_v314;
pub fn transformchart(q:&Value)->Result<Value,String>{transform_v314::calculate(q)}
pub(super) fn reinitialize_directed_chart(chart:&mut Value,requested:&Value)->Result<(),String>{
 let q=source_auxiliary_options(requested)?;
 // Ordinary PerChart.reinit recalculates sect and horizon from the moved
 // bodies. The frozen natal horizon belongs only to reinit_derived.
 original_status::update(chart,&q,None)?;
 transform_v314::refresh(chart,&q,requested,None,false)?;
 set_source_derived_params(chart,&q,&q["lat"],&q["lon"]);
 Ok(())
}
#[path="astro_zodiac_systems_v314.rs"]
mod zodiac_systems_v314;
pub fn zodiacsystems(q:&Value)->Result<Value,String>{zodiac_systems_v314::calculate(q)}
#[cfg(test)]
#[path="astro_transform_v314_tests.rs"]
mod transform_v314_tests;
#[cfg(test)]
#[path="astro_zodiac_systems_v314_tests.rs"]
mod zodiac_systems_v314_tests;
pub fn relocation(q:&Value)->Result<Value,String>{
 let requested=q;
 let resolved=derived_options(q);
 let q=&resolved;
 birth(q)?;
 let lat=q.get("lat").or_else(||q.get("latitude")).unwrap().clone();
 let lon=q.get("lon").or_else(||q.get("longitude")).unwrap().clone();
 let relocated_lat=q.get("relocLat").filter(|v|source_location_supplied(v))
   .or_else(||q.get("reloc_lat").filter(|v|source_location_supplied(v))).cloned().unwrap_or(lat.clone());
 let relocated_lon=q.get("relocLon").filter(|v|source_location_supplied(v))
   .or_else(||q.get("reloc_lon").filter(|v|source_location_supplied(v))).cloned().unwrap_or(lon.clone());
 let mut p=q.clone();
 p["lat"]=relocated_lat.clone();p["lon"]=relocated_lon.clone();
 p["tradition"]=json!(false);p["predictive"]=json!(false);
 let mut chart=astro_engine::compute_western_chart(&p)?;
 if let Some(objects)=chart["chart"]["objects"].as_array_mut(){
  apply_orb_overrides(objects,&p);
 }
 original_aspects::update_natal_feral(&mut chart,&p)?;
 update_su27(&mut chart);
 update_classical_degrees(&mut chart)?;
 original_status::special(&mut chart,&p)?;
 original_status::update(&mut chart,&p,None)?;
 original_dignity::update(&mut chart,&p)?;
 original_aspects::update_status(&mut chart,&p)?;
 update_house_rosters(&mut chart);
 if let Some(objects)=chart["chart"]["objects"].as_array(){
  let (rec,mutual,parallel)=astro_engine::derived_relation_tables(objects,&p);
  chart["receptions"]=rec;chart["mutuals"]=mutual;chart["declParallel"]=parallel;
 }
 chart["aspects"]=original_aspects::calculate(&chart,&p);
 if let Some(objects)=chart["chart"]["objects"].as_array(){
  chart["chart"]["antiscias"]=original_antiscias::calculate(objects,&p);
 }
 chart["params"]["relocation"]=json!(true);
 chart["params"]["natalLat"]=lat.clone();chart["params"]["natalLon"]=lon.clone();
 set_source_derived_params(&mut chart,q,&relocated_lat,&relocated_lon);
 if let Some(objects)=chart["chart"]["objects"].as_array(){
  let (orient,nak,coord)=original_su28_metadata::natal_derived_metadata(objects,&p);
  chart["chart"]["orientOccident"]=orient;
  chart["chart"]["nakshatras"]=nak;
  chart["chart"]["displayCoord"]=coord;
 }
 original_su28_modes::compute(&p,&mut chart)?;
 original_timing::update(&mut chart,&p)?;
 add_polar_stars(&mut chart,&p,requested)?;
 let (star_contacts,fixed_stars)=original_fixed_stars::generate(&chart,&p)?;
 chart["chart"]["stars"]=star_contacts;
 chart["chart"]["fixedStars"]=fixed_stars;
 // astroextra's relocation response does not include these natal-only tables.
 for key in ["surround","guoStarSect"]{
  chart.as_object_mut().unwrap().remove(key);
 }
 Ok(json!({"chart":chart,"relocLat":relocated_lat,"relocLon":relocated_lon,
   "natalLat":lat,"natalLon":lon}))
}
fn weight(name:&str)->f64{match name{
 "Sun"|"Moon"|"Mercury"|"Venus"|"Mars"|"Jupiter"|"Saturn"|
 "Asc"|"Desc"|"MC"|"IC"=>1.,
 "Uranus"|"Neptune"|"Pluto"=>0.6,"Juno"=>0.5,
 "North Node"|"South Node"=>0.4,
 "Ceres"|"Pallas"|"Vesta"|"Pholus"|"Chiron"=>0.2,
 _=>0.1
}}
fn source_number(value:Option<&Value>,default:f64)->f64{
 value.and_then(|v|v.as_f64().or_else(||v.as_str().and_then(|s|s.parse::<f64>().ok())))
  .unwrap_or(default)
}
pub fn score_relative(q:&Value)->Result<Value,String>{
 let comp=q.get("comp").unwrap_or(q);
 if !comp.is_object() || !["outToInAsp","inToOutAsp"].iter()
  .any(|key|comp.get(*key).is_some_and(Value::is_array)){
  return Err("需要包含相位数组的真实ChartComp结果，拒绝模拟双方星盘".into());
 }
 let cross_orb=source_number(comp.get("crossOrb"),original_chartcomp::CROSS_ASPECT_ORB);
 let cross_orb=if cross_orb.is_finite()&&cross_orb>0.{cross_orb}else{original_chartcomp::CROSS_ASPECT_ORB};
 let mut score=50.;
 let (mut all,mut highs,mut lows)=(Vec::new(),Vec::new(),Vec::new());
 let mut seen=std::collections::HashSet::new();
 let custom=q.get("bodyWeight").and_then(Value::as_object);
 let bw=|name:&str| match custom {
  Some(m)=>m.get(name).and_then(Value::as_f64).unwrap_or(0.1),
  None=>weight(name),
 };
 for direction in ["outToInAsp","inToOutAsp"]{
  if let Some(groups)=comp.get(direction).and_then(Value::as_array){
   for group in groups{
    let a=group["id"].as_str().unwrap_or("");
    if let Some(aspects)=group["objects"].as_array(){
     for asp in aspects{
      let deg=source_number(asp.get("aspect"),-999.).trunc() as i64;
      let coef=match deg{0=>6.,60=>3.,90=>-4.,120=>4.,180=>-5.,_=>0.};
      let b=["id","idB","obj"].iter().find_map(|name|
        asp.get(*name).and_then(Value::as_str).filter(|v|!v.is_empty())).unwrap_or("");
      // Normalize the two directions without conflating opposite chart assignments.
      let pair=if direction=="outToInAsp"{(a,b,deg)}else{(b,a,deg)};
      if !seen.insert(pair){continue;}
      let orb=source_number(asp.get("orb").or_else(||asp.get("delta")),0.);
      if !orb.is_finite(){return Err("相位容许度非有限数".into())}
      let body_mult=bw(a)*bw(b);
      let impact=coef*body_mult*(1.-orb.min(cross_orb)/cross_orb).max(0.2);
      score+=impact;
      let item=json!({"a":a,"b":b,"aspect":deg,"orb":orb,
       "impact":impact,"direction":direction});
      all.push(item.clone());
      if impact>0.{highs.push(item)}else if impact<0.{lows.push(item)}
     }
    }
   }
  }
 }
 all.sort_by(|a,b|b["impact"].as_f64().unwrap().abs()
   .total_cmp(&a["impact"].as_f64().unwrap().abs()));
 highs.sort_by(|a,b|b["impact"].as_f64().unwrap().total_cmp(&a["impact"].as_f64().unwrap()));
 lows.sort_by(|a,b|a["impact"].as_f64().unwrap().total_cmp(&b["impact"].as_f64().unwrap()));
 all.truncate(80);highs.truncate(20);lows.truncate(20);
 Ok(json!({"score":crate::acg_engine::py_round(score,1).clamp(0.,100.),
  "aspects":all,"highlights":highs,"challenges":lows}))
}
