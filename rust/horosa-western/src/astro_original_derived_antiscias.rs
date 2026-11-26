//! Exact Windows PerChart.getAntiscia() for transformed chart data.
//! Preserves source object order, same-sign longitude filtering, strict orb,
//! angles as targets, and legacy canti difference against antiscia signlon.
use serde_json::{json,Value};
const ORDER: [&str; 27] = [
 "Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus",
 "Neptune","Pluto","Chiron","North Node","South Node","Syzygy",
 "Pars Fortuna","Dark Moon","Purple Clouds","Pholus","Ceres","Pallas",
 "Juno","Vesta","Intp_Apog","Intp_Perg","MoonSun","SaturnMars","JupiterVenus"
];
const ANGLES:[&str;4]=["Asc","MC","Desc","IC"];
const MIDDLE:[&str;3]=["MoonSun","SaturnMars","JupiterVenus"];
fn norm(x:f64)->f64{x.rem_euclid(360.)}
fn get<'a>(objects:&'a [Value],id:&str)->Option<&'a Value>{
 objects.iter().find(|x|x["id"]==id && x["lon"].as_f64().is_some())
}
fn source_matched<'a>(objects:&[Value],roster:&'a [&str],id:&str,lon:f64,orb:f64)->Vec<&'a str>{
 let sign=(lon/30.).floor() as i32;
 let within=lon%30.;
 roster.iter().chain(ANGLES.iter()).filter_map(|name|{
  let obj=get(objects,name)?;
  if *name==id{return None}
  let val=obj["lon"].as_f64()?;
  if (val/30.).floor() as i32==sign && ((val%30.)-within).abs()<orb{
   Some(*name)
  } else{None}
 }).collect()
}
pub fn calculate(objects:&[Value],q:&Value)->Value{
 let orb=q.get("antisciaOrb").and_then(|x|x.as_f64().or_else(||x.as_str().and_then(|s|s.parse().ok()))).unwrap_or(1.);
 let mut anti=Vec::new();
 let mut canti=Vec::new();
 let mut roster=q.get("objlists").and_then(Value::as_array)
  .map(|a|a.iter().filter_map(Value::as_str).collect::<Vec<_>>())
  .unwrap_or_else(||ORDER[..24].to_vec());
 for id in ["Moon","Sun"]{if !roster.contains(&id){roster.push(id);}}
 if ["Saturn","Mars","Jupiter","Venus"].iter().all(|id|roster.contains(id)){
  roster.extend(MIDDLE);
 }
 for &id in &roster{
  let Some(item)=get(objects,id) else{continue};
  let lon=item["lon"].as_f64().unwrap();
  let a=norm(360.-lon+180.);
  let c=norm(360.-lon);
  let antipoints=source_matched(objects,&roster,id,a,orb);
  let cantipoints=source_matched(objects,&roster,id,c,orb);
  if !antipoints.is_empty() && !anti.iter().any(|v:&Value|
      v.as_array().is_some_and(|xs|xs.iter().any(|x|x==id))){
    for n in antipoints{
     let other=get(objects,n).unwrap()["lon"].as_f64().unwrap();
     anti.push(json!([id,n,((other%30.)-(a%30.)).abs()]));
    }
  }
  if !cantipoints.is_empty() && !canti.iter().any(|v:&Value|
      v.as_array().is_some_and(|xs|xs.iter().any(|x|x==id))){
    for n in cantipoints{
     let other=get(objects,n).unwrap()["lon"].as_f64().unwrap();
     // Python source PerChart.getAntiscia uses antiscia signlon even
     // in the canti branch; preserve this output contract.
     canti.push(json!([id,n,((other%30.)-(a%30.)).abs()]));
    }
  }
 }
 json!({"antiscia":anti,"cantiscia":canti})
}
