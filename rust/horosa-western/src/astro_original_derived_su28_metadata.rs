//! Exact original PerChart.orientalOccidental and
//! astrostudy.nakshatra.nakshatra_from_lon output for *transformed* objects.
//! Unlike a zodiac-sign approximation, preserves source strict tie handling,
//! directional delta sorting, 27-nak progress/pada and inserted 28th Abhijit.
use horosa_ephe::chart_parameters;
use serde_json::{json,Map,Value};
const SEVEN:[&str;7]=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];
fn lon(objects:&[Value],id:&str)->Option<f64>{
 objects.iter().find(|v|v["id"]==id).and_then(|v|v["lon"].as_f64())
}
pub fn oriental_occidental(objects:&[Value])->Value{
 let mut out=Map::new();
 for name in SEVEN{
  let Some(a)=lon(objects,name)else{continue};
  let antipode=if a<=180.{a+180.}else{a-180.};
  let(mut oriental,mut occidental)=(Vec::<Value>::new(),Vec::<Value>::new());
  for other in SEVEN{
   if name==other{continue;}
   let Some(b)=lon(objects,other)else{continue};
   if (antipode<b && b<a) || (b>=0. && b<a && antipode>180.)
      || (antipode>180. && b>antipode){
    oriental.push(json!({"id":other,"delta":(a-b).rem_euclid(360.)}));
   }else{
    occidental.push(json!({"id":other,"delta":(b-a).rem_euclid(360.)}));
   }
  }
  oriental.sort_by(|a,b|a["delta"].as_f64().unwrap().total_cmp(&b["delta"].as_f64().unwrap()));
  occidental.sort_by(|a,b|a["delta"].as_f64().unwrap().total_cmp(&b["delta"].as_f64().unwrap()));
  out.insert(name.to_string(),json!({"oriental":oriental,"occidental":occidental}));
 }
 Value::Object(out)
}
pub fn nakshatra(longitude:f64)->Value{
 horosa_ephe::nakshatra::from_longitude(longitude)
}
pub fn natal_derived_metadata(objects:&[Value],q:&Value)->(Value,Value,Value){
 let orient=oriental_occidental(objects);
 let sidereal=chart_parameters::is_sidereal(q);
 let nak=if sidereal{
  let mut map=Map::new();
  for obj in objects{
   if let (Some(id),Some(deg))=(obj["id"].as_str(),obj["lon"].as_f64()){
    map.insert(id.to_owned(),nakshatra(deg));
   }
  }
  Value::Object(map)
 }else{Value::Null};
 // Original PerChart.getChartObj uses these four modes by ecliptic
 // longitude; every other mode is equatorial RA-based.
 let mode=q.get("su28Mode").and_then(Value::as_i64).unwrap_or(0);
 let display=if [2,3,4,6].contains(&mode){"ecliptic"}else{"equatorial"};
 (orient,nak,json!(display))
}
