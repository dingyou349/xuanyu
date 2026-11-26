//! Windows astrostudy.modern.chartcomp.ChartComp.compute core upstream.
//! Two independently recomputed natal charts, strict (< effective orb)
//! bidirectional aspects, mirrored anti / contra-antiscia and midpoint contacts.
use crate::astro_engine;
use horosa_ephe::stable_order::{near_midpoint, sort_number_then};
use serde_json::{json,Map,Value};
use std::cmp::Ordering;
pub(super) const CROSS_ASPECT_ORB:f64=1.;
const SIGNS:[&str;12]=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const MID_FACTORS:[&str;14]=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
 "North Node","South Node","Uranus","Neptune","Pluto","Dark Moon","Purple Clouds"];
// PerChart.chart.objects preserves construction order rather than sorted
// zodiacal longitude. ChartComp then appends Asc/Desc/MC/IC angles.
const CHARTCOMP_ORDER:[&str;31]=["Sun","Moon","Mercury","Venus","Mars",
 "Jupiter","Saturn","Uranus","Neptune","Pluto","Chiron","North Node",
 "South Node","Syzygy","Pars Fortuna","Dark Moon","Purple Clouds",
 "Pholus","Ceres","Pallas","Juno","Vesta","Intp_Apog","Intp_Perg",
 "MoonSun","SaturnMars","JupiterVenus","Asc","Desc","MC","IC"];
fn norm(v:f64)->f64{v.rem_euclid(360.)}
fn point_lon(v:&Value)->f64{v["lon"].as_f64().unwrap_or(0.)}
fn dist(a:f64,b:f64)->f64{let d=(a-b).abs().rem_euclid(360.);d.min(360.-d)}
fn valid_birth(q:&Value)->Result<(),String>{
 for key in ["date","time","zone"]{
  if q.get(key).and_then(Value::as_str).unwrap_or("").is_empty(){
   return Err(format!("真实关系盘必须填写出生参数 {key}"))
  }
 }
 for (name,alt) in [("lat","latitude"),("lon","longitude")]{
  if q.get(name).or_else(||q.get(alt)).is_none(){
   return Err(format!("真实关系盘必须填写出生地 {name}"))
  }
 }
 Ok(())
}
fn objects(chart:&Value)->Result<Vec<Value>,String>{
 // Original ChartComp concatenates PerChart.chart.objects then chart.angles.
 // Core native output may already include the axes in chart.objects.
 let xs=chart["chart"]["objects"].as_array().ok_or("真实本命盘没有objects")?;
 if !xs.iter().any(|x|x["id"]=="Sun")||!xs.iter().any(|x|x["id"]=="Moon"){
  return Err("双方星盘均须有真实日月黄经".into())
 }
 let ordered=CHARTCOMP_ORDER.iter().filter_map(|id|
  xs.iter().find(|obj|obj["id"]==*id&&obj["lon"].as_f64().is_some())
 ).cloned().collect::<Vec<_>>();
 // Original PerChart may omit objects outside their valid physical epochs;
 // do not fabricate absent asteroids or reject an otherwise valid chart.
 Ok(ordered)
}
fn aspect_rows(a:&[Value],b:&[Value],orb:f64)->Vec<Value>{
 let mut res=Vec::new();
 for outer in a{
  let mut found=Vec::new();
  for inner in b{
   let d=dist(point_lon(outer),point_lon(inner));
   let aspect=[0.,60.,90.,120.,180.].iter()
    .find(|angle|(d-**angle).abs()<orb);
   if let Some(angle)=aspect {
    found.push(json!({"id":inner["id"],"aspect":*angle as i32,
     "delta":(d-*angle).abs()}))
   }
  }
  res.push(json!({"id":outer["id"],"objects":found}));
 }
 res
}
fn contacts(a:&[Value],b:&[Value],contra:bool,orb:f64)->Vec<Value>{
 let mut res=Vec::new();
 for outer in a{
  let aid=outer["id"].as_str().unwrap_or("");
  for inner in b{
   let bid=inner["id"].as_str().unwrap_or("");
   if aid==bid{continue;}
   // flatlib.object.Object.antisciaPoint = 180 - lon;
   // .cantisciaPoint = 360 - lon.
   let transformed=if contra{norm(360.-point_lon(inner))}
    else{norm(360.-point_lon(inner)+180.)};
   let d=dist(point_lon(outer),transformed);
   if d<orb{res.push(json!({"idA":aid,"idB":bid,"delta":d}));}
  }
 }
 res
}
fn original_midpoints(factors:&[Value])->Vec<Value>{
 let mut result=Vec::new();
 let mut seen=std::collections::HashSet::new();
 // MidPoint.getMidpoints keeps the first pair at an exactly equal longitude,
 // then sorts by longitude with v3.15 generation order for floating-point ties.
 for a in factors{
  for b in factors{
   if a["id"]==b["id"]{continue;}
   let midpoint=near_midpoint(point_lon(a),point_lon(b));
   if !seen.insert(midpoint.to_bits()){continue;}
   let sign=SIGNS[(midpoint/30.).floor() as usize%12];
   result.push(json!({"lon":midpoint,"sign":sign,"signlon":midpoint%30.,
    "idA":a["id"],"idB":b["id"]}));
  }
 }
 sort_number_then(result, point_lon, |_, _| Ordering::Equal)
}
fn midpoint_contacts(targets:&[Value],factor_source:&[Value],orb:f64)->Value{
 let factors=MID_FACTORS.iter().filter_map(|id|
   factor_source.iter().find(|obj|obj["id"]==*id))
  .cloned().collect::<Vec<_>>();
 let mids=original_midpoints(&factors);
 let mut rows=Map::new();
 for obj in targets{
  let mut contacts=Vec::new();
  let olon=point_lon(obj);
  for mid in &mids {
   let d=dist(olon,point_lon(mid));
   let aspect=if d<orb{Some((0.,d))}
    else if (d-90.).abs()<orb{Some((90.,(d-90.).abs()))}
    else if (d-180.).abs()<orb{Some((180.,(d-180.).abs()))}
    else{None};
   if let Some((angle,delta))=aspect{
    contacts.push(json!({"midpoint":mid,"delta":delta,"aspect":angle as i32}));
   }
  }
  if let Some(id)=obj["id"].as_str(){rows.insert(id.to_string(),json!(contacts));}
 }
 Value::Object(rows)
}
// The two routes share the 3.14 orb options. Other classical options retain
// the distinct comparison and score request semantics of the reference.
const COMPARE_KEYS:&[&str]=&[
 "westNodeType","sectBuffer","lotReversal","houseCuspAdvance","triplicity",
 "cazimiOrb","combustOrb","underBeamsOrb","vocMode","vocIncludeOuter",
 "starOrb","starOrbMode","antisciaOrb","viaCombustaVariant",
 "combustOwnChariotExempt","westLilithType","topocentricMoon",
 "stationMarking","planetaryHourMethod","sunriseMode","vulcanCalc","hermeticLotsReversal",
 "erosConstruction","lotFortuneVariant","lotFatherCombustAlt","lotProjection",
 "siderealAyanamsa","userAyanT0","userAyanDeg","termsVariant","leoBoundFirst",
 "geminiBoundEmended","customTermsDay","customTermsNight","lotsDocReverse",
 "nodeExaltation","dignityDebilities","almutenTripMode","orbSystem",
 "luminaryOrbBonus","aspectIncludeCusps","aspectIncludeLots","aspectIncludeMidpoints",
];
fn chart_with_options(profile:&Value,q:&Value,compare:bool)->Result<Value,String>{
 valid_birth(profile)?;
 let mut data=profile.clone();
 data["hsys"]=q.get("hsys").cloned().unwrap_or(json!(0));
 data["zodiacal"]=q.get("zodiacal").cloned().unwrap_or(json!(0));
 data["tradition"]=json!(false);
 data["predictive"]=json!(false);
 if compare{
  data["siderealAyanamsa"]=q.get("siderealAyanamsa").cloned().unwrap_or(json!(""));
  data["strongRecption"]=json!(true);
  for key in COMPARE_KEYS { if let Some(v)=q.get(*key){data[*key]=v.clone();} }
 }
 for key in ["orbs","orbScale"] {
  if let Some(value)=q.get(key) {
   if compare || data.get(key).is_none(){data[key]=value.clone();}
  }
 }
 let mut chart=astro_engine::compute_western_chart(&data)?;
 if compare{
  chart["chart"]["isDiurnal"]=chart["isDiurnal"].clone();
  super::original_dignity::update(&mut chart,&data)?;
  // Comparison wheels draw the inner chart's PerChart aspect buckets.
  // The generic engine returns a simplified flat list with different orbs.
  chart["aspects"]=super::original_aspects::calculate(&chart,&data);
 }
 Ok(chart)
}
fn chartcomp(q:&Value,compare:bool)->Result<Value,String>{
 let inner=q.get("inner").and_then(Value::as_object)
  .ok_or("关系评分需要两张真实出生盘 inner 与 outer")?;
 let outer=q.get("outer").and_then(Value::as_object)
  .ok_or("关系评分需要两张真实出生盘 inner 与 outer")?;
 // /modern/relative overwrites each side with shared settings, while the
 // score route fills only missing values. ChartComp uses the first valid
 // positive scale, inner first, and leaves the default response unchanged.
 let orb=[inner,outer].iter().find_map(|side|{
  let value=if compare {q.get("orbScale").or_else(||side.get("orbScale"))}
   else {side.get("orbScale").or_else(||q.get("orbScale"))};
  value.and_then(|v|v.as_f64().or_else(||v.as_str().and_then(|s|s.trim().parse::<f64>().ok())))
   .filter(|v|v.is_finite()&&*v>0.)
 }).unwrap_or(CROSS_ASPECT_ORB);
 let inner_chart=chart_with_options(&Value::Object(inner.clone()),q,compare)?;
 let outer_chart=chart_with_options(&Value::Object(outer.clone()),q,compare)?;
 let ins=objects(&inner_chart)?;
 let outs=objects(&outer_chart)?;
 let mut raw=json!({
  "inner":inner_chart,"outer":outer_chart,
  "outToInAsp":aspect_rows(&outs,&ins,orb),
  "inToOutAsp":aspect_rows(&ins,&outs,orb),
  "inToOutAnti":contacts(&ins,&outs,false,orb),
  "outToInAnti":contacts(&outs,&ins,false,orb),
  "inToOutCAnti":contacts(&ins,&outs,true,orb),
  "outToInCAnti":contacts(&outs,&ins,true,orb),
  "inToOutMidpoint":midpoint_contacts(&ins,&outs,orb),
  "outToInMidpoint":midpoint_contacts(&outs,&ins,orb)
 });
 if orb!=CROSS_ASPECT_ORB {raw["crossOrb"]=json!(orb);}
 Ok(raw)
}
pub fn compare(q:&Value)->Result<Value,String>{chartcomp(q,true)}
pub fn calculate(q:&Value)->Result<Value,String>{
 let raw=chartcomp(q,false)?;
 let mut result=super::score_relative(&raw)?;
 result["raw"]=raw;
 Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relative_v315_cross_midpoint_uses_only_the_lower_antipodal_longitude() {
        for offset in [-1e-11, 0.0, 1e-11] {
            let factors = [json!({"id":"North Node", "lon":150.0}),
                json!({"id":"South Node", "lon":330.0 + offset})];
            let targets = [json!({"id":"Vesta", "lon":60.5})];
            let aspect_map = midpoint_contacts(&targets, &factors, 1.0);
            let rows = aspect_map["Vesta"].as_array().unwrap();
            assert_eq!(rows.len(), 1, "{rows:?}");
            assert_eq!(rows[0]["midpoint"]["idA"], "North Node");
            assert_eq!(rows[0]["midpoint"]["idB"], "South Node");
            assert_eq!(rows[0]["aspect"], 0, "{rows:?}");
            assert!((point_lon(&rows[0]["midpoint"]) - 60.0).abs() < 1e-10);
        }
    }

    #[test]
    fn relative_v315_cross_midpoint_ties_preserve_generation_order() {
        let factors = [json!({"id":"Sun", "lon":10.0}),
            json!({"id":"Moon", "lon":20.0 + 1e-11}),
            json!({"id":"Mercury", "lon":20.0})];
        let targets = [json!({"id":"Vesta", "lon":15.0})];
        let aspect_map = midpoint_contacts(&targets, &factors, 1.0);
        let rows = aspect_map["Vesta"].as_array().unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0]["midpoint"]["idB"], "Moon");
        assert_eq!(rows[1]["midpoint"]["idB"], "Mercury");
    }
}
