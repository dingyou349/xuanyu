//! Exact Windows astrostudy/solararc.py original solar-arc and planetary-arc
//! geometry. Source: solararc.compute; PerPredict.getSolarArcByDate.
//! Rotate every natal object, intermediate midpoint, four axes and 12 cusps,
//! using the source 365.2421904 tropical-year key rather than the separate
//! 365.2425 progression key. Never infer natal planets from progressions.
use crate::{astro_engine, astro_predictive_original};
use horosa_ephe::chart_parameters;
use serde_json::{json,Value};
fn norm(x:f64)->f64{x.rem_euclid(360.)}
fn zodiac(x:f64)->(&'static str,f64){
 const Z:[&str;12]=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
 let x=norm(x);(Z[(x/30.).floor() as usize],x%30.)
}
fn full_at(p:&Value,jd:f64,zone:f64)->Result<Value,String>{
 let st=astro_predictive_original::local_datetime(jd,zone);
 let mut at=p.clone();
 at["date"]=st["date"].clone();at["time"]=st["time"].clone();
 horosa_ephe::civil_calendar::reset_ad_for_date(&mut at);
 at["tradition"]=json!(false);at["predictive"]=json!(false);
 if let Some(obj)=at.as_object_mut(){obj.remove("birth");}
 astro_engine::compute_western_chart(&at)
}
fn get_source<'a>(objs:&'a [Value],name:&str)->Result<f64,String>{
 objs.iter().find(|v|v["id"]==name)
 .and_then(|v|v["lon"].as_f64())
 .filter(|v|v.is_finite()).ok_or_else(||format!("原版太阳／行星弧缺少真实 {name} 本命或推运坐标"))
}
fn source_aspect(a:f64,b:f64,orb:f64)->Option<(i32,f64)>{
 // Preserve Windows solararc.compute priority and both 0/360 conjunctions.
 let d=(norm(a)-norm(b)).abs();
 for (angle,targets) in [(0,&[0.,360.][..]),(45,&[45.,315.][..]),
   (90,&[90.,270.][..]),(135,&[135.,225.][..]),(180,&[180.][..])]{
  if let Some(delta)=targets.iter().map(|v|(d-v).abs()).find(|v|*v<orb){
   return Some((angle,delta));
  }
 }
 None
}
pub fn compute(p:&Value)->Result<Value,String>{
 let birth=chart_parameters::chart_time(p)?;
 let zone=birth.zone_offset;
 let birth_jd=birth.jd;
 let target=if let Some(date)=p.get("targetDate").and_then(Value::as_str){
  let mut t=p.clone();
  t["date"]=json!(date);
  horosa_ephe::civil_calendar::reset_ad_for_date(&mut t);
  t["time"]=json!(p.get("targetTime").and_then(Value::as_str).unwrap_or("12:00:00"));
  if let Some(z)=p.get("dirZone"){t["zone"]=z.clone();}
  chart_parameters::chart_time(&t)?.jd
 }else{
  let age=chart_parameters::number(p.get("targetAge"))
   .ok_or("太阳弧需要明确原版目标日期或目标年龄")?;
  if !(0.0..=140.0).contains(&age){return Err("太阳弧目标年龄须在0–140之间".into());}
  birth_jd+age*365.2421904
 };
 if target<birth_jd{return Err("太阳弧目标时间早于出生时刻".into());}
 let real_years=(target-birth_jd)/365.2421904;
 let progressed_jd=birth_jd+real_years;
 let natal=full_at(p,birth_jd,zone)?;
 // Windows solararc.py constructs a raw Chart(date,pos,zodiacal).
 // Raw sidereal flatlib Chart uses default Lahiri even when natal PerChart
 // retained selected Fagan/Raman. Preserve this distinct source rule.
 let mut progress_options=p.clone();
 if chart_parameters::is_sidereal(p){
  progress_options["siderealAyanamsa"]=json!("lahiri");
  progress_options["ayanamsa"]=json!("lahiri");
 }
 let progressed=full_at(&progress_options,progressed_jd,zone)?;
 let original=natal["chart"]["objects"].as_array().ok_or("原版本命盘缺少星体")?;
 let secondary=progressed["chart"]["objects"].as_array().ok_or("原版次限盘缺少真实星体")?;
 let source=p.get("arcSource").and_then(Value::as_str).unwrap_or("Sun");
 let natal_arc_lon=get_source(original,source)?;
 let progressed_arc_lon=get_source(secondary,source)?;
 let signed_rotation=(progressed_arc_lon-natal_arc_lon+180.).rem_euclid(360.)-180.;
 let rotation=norm(signed_rotation);
 let node_retro=chart_parameters::enabled(p.get("nodeRetrograde"));
 let orb=p.get("orb").or_else(||p.get("asporb"))
     .map(|v|chart_parameters::number(Some(v)).ok_or("太阳弧相位容许度必须是有限数字"))
     .transpose()?.unwrap_or(1.);
 if !(0.0..=12.).contains(&orb){return Err("太阳弧相位容许度须在0–12之间".into());}
 let rotate=|id:&str,lon:f64|->f64{
  if node_retro && (id=="North Node"||id=="South Node"){
    norm(lon-signed_rotation)
  }else{norm(lon+signed_rotation)}
 };
 let mut positions=Vec::new();
 for v in original {
  let (Some(id),Some(lon))=(v["id"].as_str(),v["lon"].as_f64())else{continue;};
  let dl=rotate(id,lon);
  let (sign,signlon)=zodiac(dl);
  positions.push(json!({"id":id,"lon":dl,"natalLon":lon,
     "sign":sign,"signlon":signlon}));
 }
 let mut houses=Vec::new();
 for h in natal["chart"]["houses"].as_array().ok_or("原版本命盘缺少宫头")?{
  let (Some(id),Some(lon))=(h["id"].as_str(),h["lon"].as_f64())else{continue;};
  houses.push(json!({"id":id,"lon":norm(lon+signed_rotation)}));
 }
 // Windows solararc.compute rotates pChart.pars WITH pChart.houses.
 // PerPredict.getSolarArcByDate only reads getPars(chart['chart']); it does
 // not recompute 33 lots using rotated Sun/Moon/Asc inputs. Take natal's
 // independently source-verified supplementary lots, retain their real IDs
 // and house occupancy, and rotate by the same signed source arc.
 let mut lots=Vec::new();
 for lot in natal["lots"].as_array().ok_or("原版本命盘未返回真实阿拉伯点目录")?{
  let id=lot["id"].as_str().ok_or("阿拉伯点缺少真实来源ID")?;
  let lon=lot["lon"].as_f64().filter(|x|x.is_finite())
    .ok_or_else(||format!("原版阿拉伯点 {id} 缺少真实黄经"))?;
  let directed=norm(lon+signed_rotation);
  let (sign,signlon)=zodiac(directed);
  lots.push(json!({"id":id,"lon":directed,"natalLon":lon,
    "sign":sign,"signlon":signlon,"house":lot["house"]}));
 }
 let mut ordered=Vec::new();
 let mut cross=Vec::new();
 for d in &positions{
  let a=d["lon"].as_f64().unwrap();
  let mut items=Vec::new();
  for n in original {
   let (Some(id),Some(b))=(n["id"].as_str(),n["lon"].as_f64())else{continue;};
   if let Some((aspect,delta))=source_aspect(a,b,orb){
    items.push(json!({"natalId":id,"aspect":aspect,"delta":delta}));
    cross.push(json!({"a":d["id"],"b":id,"aspect":aspect,"orb":delta}));
   }
  }
  ordered.push(json!({"directId":d["id"],"objects":items}));
 }
 let stamp=astro_predictive_original::local_datetime(target,zone);
 Ok(json!({
  "arc":rotation,"signedArc":signed_rotation,"arcSource":source,
  "natalSun":get_source(original,"Sun")?,
  "progressedSun":get_source(secondary,"Sun")?,
  "natalArcLon":natal_arc_lon,"progressedArcLon":progressed_arc_lon,
  "progressedJd":progressed_jd,
  "sourceYearLength":365.2421904,
  "nodeRetrograde":node_retro,"orb":orb,
  "positions":positions,"houses":houses,"lots":lots,
  "chart":{"objects":positions,"houses":houses},
  "natal":{"chart":{"objects":original,"houses":natal["chart"]["houses"]},
    "lots":natal["lots"]},
  "aspectsToNatal":cross,"originalAspects":ordered,
  "target":stamp,"ageDays":target-birth_jd
 }))
}

#[cfg(test)]
#[path="inline_current_source.rs"]
mod inline_current_source;
#[cfg(test)]
mod original_windows_arc_goldens{
 use super::*;
 #[test]
 fn independent_windows_five_solar_and_lunar_arc_complete_goldens(){
  for (name,birth,source,retro,_historical_arc,_historical_aspects,_historical_sample) in [
   ("bj_tropical",json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00","lat":"39N54","lon":"116E28","hsys":3}),"Sun",false,36.084306805,42,[30.412780,252.105789,350.670322,3.259737,141.566728,32.259945]),
   ("bj_node_retro",json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00","lat":"39N54","lon":"116E28","hsys":3}),"Sun",true,36.084306805,38,[30.412780,252.105789,278.501708,3.259737,141.566728,32.259945]),
   ("bj_fagan",json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00","lat":"39N54","lon":"116E28","hsys":10,"zodiacal":1,"siderealAyanamsa":"fagan_bradley"}),"Sun",false,36.966297192,44,[6.687960,228.380969,326.945502,339.534916,117.841907,8.535125]),
   ("south",json!({"date":"2024/04/05","time":"05:06:00","zone":"-08:00","lat":"57S52","lon":"124W46","hsys":3}),"Sun",false,2.485740915,37,[18.719535,333.645620,18.303257,45.018565,359.944651,268.869204]),
   ("moon_arc",json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00","lat":"39N54","lon":"116E28","hsys":3}),"Moon",false,114.342650597,54,[108.671124,330.364133,68.928666,81.518080,219.825071,110.518289]),
  ]{
   let mut q=birth;
   q["targetDate"]=json!("2026/10/15");q["targetTime"]=json!("15:20:30");
   q["dirZone"]=json!(if name=="south"{"+11:00"}else{"+08:00"});
   q["arcSource"]=json!(source);q["nodeRetrograde"]=json!(retro);q["orb"]=json!(1.);
   let current=super::inline_current_source::solar_case(name,&q);
   let expected_arc=current["arc"].as_f64().unwrap();
   let expected_aspects:usize=current["rawCompute"]["aspects"].as_array().unwrap().iter().map(|r|r["objects"].as_array().unwrap().len()).sum();
   let v=compute(&q).unwrap();
   let rows=v["positions"].as_array().unwrap();
   let ids=["Sun","Moon","North Node","Pars Fortuna","Asc","MC"];
   let sample=ids.iter().map(|id|get_source(current["rawCompute"]["objects"].as_array().unwrap(),id).unwrap()).collect::<Vec<_>>();
   let measured=ids.iter().map(|id|get_source(rows,id).unwrap()).collect::<Vec<_>>();
   let diff=measured.iter().zip(&sample).map(|(v,e)|(v-e+180.).rem_euclid(360.)-180.).collect::<Vec<_>>();
   // Windows original is authoritative. The native date->ephemeris roundtrip
   // is second-precision, hence a documented <0.0001 degree source allowance,
   // not a self-generated Rust fixture.
   assert!((v["arc"].as_f64().unwrap()-expected_arc).abs()<0.0001,
      "{name}: source solar / lunar arc");
   assert_eq!(rows.len(),31,"{name}: source 27 natal bodies including midpoints and 4 angles");
   assert_eq!(v["houses"].as_array().unwrap().len(),12,"{name}: original 12 rotated cusps");
   assert_eq!(v["aspectsToNatal"].as_array().unwrap().len(),expected_aspects,
      "{name}: Windows 0/45/90/135/180 natal aspects");
   assert_eq!(v["originalAspects"].as_array().unwrap().len(),31);
   assert_eq!(v["sourceYearLength"],json!(365.2421904));
   for (index,err) in diff.iter().enumerate(){
    assert!(err.abs()<0.0001,
     "{name}: Windows source {} expected={} error={err}",ids[index],sample[index]);
   }
   let lots=v["lots"].as_array().unwrap();
   assert_eq!(lots.len(),33,"{name}: source 33 Arabic parts moved with natal");
   assert_eq!(v["natal"]["lots"].as_array().unwrap().len(),33);
   let source_lots:Option<[f64;5]>=match name{
    "bj_tropical"|"bj_node_retro"|"moon_arc"=>if name=="moon_arc"{None}else{
      Some([279.873718657,80.550150436,76.486176860,224.952745502,96.108216650])},
    "bj_fagan"=>Some([256.148898403,56.825330182,52.761356606,201.227925248,72.383396396]),
    "south"=>Some([314.870735765,32.073193856,48.028057303,90.092480178,15.710042973]),
    _=>None,
   };
   if let Some(_historical_values)=source_lots{
    for id in ["Pars Spirit","Pars Father","Pars Eros",
      "Pars Basis","Pars Wedding Dorothean"].iter(){
      let reference=get_source(current["final"]["lots"].as_array().unwrap(),id).unwrap();
      let found=get_source(lots,id).unwrap();
      let err=(found-reference+180.).rem_euclid(360.)-180.;
      assert!(err.abs()<0.0001,"{name}: real Python directed {id}={reference}, native={found}, deviation={err}");
    }
   }
   for lot in lots{
    let source=lot["natalLon"].as_f64().unwrap();
    let rotated=(source+v["signedArc"].as_f64().unwrap()).rem_euclid(360.);
    assert!((lot["lon"].as_f64().unwrap()-rotated).abs()<1e-9,
     "{name}: must rotate original natal lot rather than recalculate it");
   }
   assert!(rows.iter().any(|r|r["id"]=="MoonSun"));
   assert!(rows.iter().any(|r|r["id"]=="SaturnMars"));
   assert!(rows.iter().any(|r|r["id"]=="JupiterVenus"));
  }
 }
}
