//! Concentrated Windows astroextra.py audit: original A4b great conjunctions,
//! arbitrary slow-planet cycles, Barbault index and eclipse duration rule.
//! Independent outputs come from the unmodified Windows Python astroextra.py.
use serde_json::{json,Value};
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::chart_parameters;
const SWE:i32=ephemeris::SWIEPH;
const HELIO:i32=8;
const TOPO:i32=ephemeris::TOPOCENTRIC;
const PLANETS:[(&str,i32);11]=[
 ("Sun",0),("Moon",1),("Mercury",2),("Venus",3),("Mars",4),
 ("Jupiter",5),("Saturn",6),("Uranus",7),("Neptune",8),("Pluto",9),("Node",11)
];
fn num(v:f64,dec:i32)->f64{
 let p=10f64.powi(dec);(v*p).round()/p
}
fn wrap(x:f64)->f64{(x+180.).rem_euclid(360.)-180.}
fn year_value(v:Option<&Value>,default:i32)->Result<i32,String>{
 let val=match v{None=>default,Some(v)=>v.as_i64().ok_or("年份必须为整数")? as i32};
 if !(-3000..=4000).contains(&val){return Err("原版周期计算年份须为-3000至4000".into())}
 Ok(val)
}
fn years(q:&Value,end_default:i32,max_span:i32)->Result<(i32,i32),String>{
 let mut start=year_value(q.get("startYear"),1900)?;
 let mut end=year_value(q.get("endYear"),end_default)?;
 if end<start{std::mem::swap(&mut start,&mut end);}
 end=end.min(start+max_span);
 Ok((start,end))
}
fn body(name:&str)->Result<i32,String>{
 PLANETS.iter().find(|(n,_)|*n==name).map(|(_,id)|*id)
  .ok_or_else(||format!("原版星体名单不支持 {name}"))
}
fn coordinates(q:&Value,center:&str)->Result<(i32,f64,f64),String>{
 match center{
  "geo"=>Ok((SWE,0.,0.)),
  "helio"=>Ok((SWE|HELIO,0.,0.)),
  "topo"=>{
   let parse=|name:&str|q.get(name).and_then(Value::as_f64)
     .filter(|v|v.is_finite()).ok_or_else(||format!("站心周期需要实际{name}"));
   let longitude=parse("gpsLon")?;
   let latitude=parse("gpsLat")?;
   if longitude.abs()>180.||latitude.abs()>90.{return Err("站心经纬度超出地球范围".into())}
   Ok((SWE|TOPO,longitude,latitude))
  },
  _=>Err("周期计算中心须是geo、helio或topo".into())
 }
}
fn sky_lon(sess:&ephemeris::EphemerisSession,jd:f64,id:i32,flags:i32)->Result<f64,String>{
 Ok(sess.planet(jd,id,flags)?[0].rem_euclid(360.))
}
fn event_row(jd:f64,lon:f64)->Value{
 let (y,m,d,h)=ephemeris::civil_calendar::revjul(jd);
 json!({"jd":num(jd,4),"year":y,"month":m,"day":d,
  "hour":num(h,4),"lon":num(lon,2),"sign":(lon/30.).floor() as i32%12})
}
fn common_events(q:&Value,great:bool)->Result<Value,String>{
 let (start,end)=years(q,2100,3400)?;
 let first=if great{"Jupiter"}else{q.get("p1").and_then(Value::as_str).unwrap_or("Jupiter")};
 let second=if great{"Saturn"}else{q.get("p2").and_then(Value::as_str).unwrap_or("Saturn")};
 let a=body(first)?;let b=body(second)?;
 if a==b{return Err("周期两星体不得相同".into());}
 let aspect=if great{0.}else{q.get("aspect").and_then(Value::as_f64).unwrap_or(0.)};
 if !aspect.is_finite()||!(0. ..=180.).contains(&aspect){return Err("周期相位角须为0–180度".into())}
 let center=if great{"geo"}else{q.get("center").and_then(Value::as_str).unwrap_or("geo")};
 let (flags,lon,lat)=coordinates(q,center)?;
 let sess=ephemeris::EphemerisSession::new(None)?;
 if flags&TOPO!=0{sess.set_topocentric(lon,lat,0.);}
 let start_jd=ephemeris::civil_calendar::julday(start,1,1,0.);
 let end_jd=ephemeris::civil_calendar::julday(end,12,31,0.);
 let diff=|jd:f64|->Result<f64,String>{
  Ok(wrap(sky_lon(&sess,jd,a,flags)?-sky_lon(&sess,jd,b,flags)?-aspect))
 };
 let step=if great{8.}else{6.};
 let mut previous_jd=start_jd;let mut previous=diff(previous_jd)?;
 let mut jd=start_jd+step;let mut rows=Vec::new();
 while jd<=end_jd{
  let current=diff(jd)?;
  if (previous<0.)!=(current<0.)&&(previous-current).abs()<180.{
   let (mut left,mut right,mut left_val)=(previous_jd,jd,previous);
   for _ in 0..50{
    let mid=(left+right)*0.5;
    let mid_val=diff(mid)?;
    if (mid_val<0.)==(left_val<0.){left=mid;left_val=mid_val}
    else{right=mid}
   }
   let crossing=(left+right)*0.5;
   rows.push(event_row(crossing,sky_lon(&sess,crossing,a,flags)?));
  }
  previous_jd=jd;previous=current;jd+=step;
 }
 if great {
  Ok(json!({"conjunctions":rows,"startYear":start,"endYear":end}))
 }else{
  Ok(json!({"events":rows,"startYear":start,"endYear":end,
   "p1":first,"p2":second,"aspect":aspect,"center":center}))
 }
}
pub fn great_conjunctions(q:&Value)->Result<Value,String>{common_events(q,true)}

#[cfg(test)]
mod v312_cycle_calendar_tests {
 use super::*;
 #[test]
 fn barbault_harmonics_match_independent_v314_full_responses() {
  let fixture:Value=serde_json::from_str(include_str!("../test-data/barbault-harmonics-v314.json")).unwrap();
  for case in fixture["cases"].as_array().unwrap() {
   assert_eq!(barbault(&case["params"]).unwrap(),case["result"],"{}",case["name"]);
  }
 }
 #[test]
 fn cycles_keep_astronomical_years_on_the_civil_calendar() {
  let expected:Value=serde_json::from_str(include_str!("../test-data/civil-calendar-v312-tail-oracle.json")).unwrap();
  for (start,end,key) in [(-50,-40,"great-50"),(1500,1520,"great1500")] {
   assert_eq!(great_conjunctions(&json!({"startYear":start,"endYear":end})).unwrap(),expected[key]);
  }
  let mut legacy=expected["barbault"].clone();
  legacy["harm"]=json!(1); // v3.14 adds the explicit harmonic; all older values remain checked.
  assert_eq!(barbault(&json!({"startYear":-1,"endYear":0,"stepMonths":6})).unwrap(),legacy);
 }
}

pub fn planet_cycles(q:&Value)->Result<Value,String>{common_events(q,false)}
pub fn barbault(q:&Value)->Result<Value,String>{
 let (start,end)=years(q,2050,300)?;
 let step=q.get("stepMonths").and_then(Value::as_i64).unwrap_or(1).clamp(1,12) as i32;
 let raw_harm=q.get("harm").and_then(|v|v.as_i64()
  .or_else(||v.as_f64().filter(|x|x.is_finite()).map(|x|x.trunc() as i64))
  .or_else(||v.as_str().and_then(|s|s.trim().parse::<i64>().ok()))
  .or_else(||v.as_bool().map(i64::from))).unwrap_or(1);
 let harm=if (1..=12).contains(&raw_harm){raw_harm}else{1};
 let default=["Jupiter","Saturn","Uranus","Neptune","Pluto"];
 let mut names=q.get("planets").and_then(Value::as_array)
  .map(|xs|xs.iter().filter_map(Value::as_str).filter(|n|body(n).is_ok())
    .map(str::to_string).collect::<Vec<_>>()).unwrap_or_default();
 if names.len()<2{names=default.iter().map(|n|n.to_string()).collect();}
 if names.iter().collect::<std::collections::HashSet<_>>().len()!=names.len(){
  return Err("原版聚散指数计算星体不可重复".into());
 }
 let center=q.get("center").and_then(Value::as_str).unwrap_or("geo");
 let (flags,lon,lat)=coordinates(q,center)?;
 let sess=ephemeris::EphemerisSession::new(None)?;
 if flags&TOPO!=0{sess.set_topocentric(lon,lat,0.);}
 let ids=names.iter().map(|n|body(n)).collect::<Result<Vec<_>,_>>()?;
 let max_index=num(180.*((ids.len()*(ids.len()-1)/2) as f64),2);
 let mut points=Vec::new();
 let (mut y,mut m)=(start,1);
 while y<end||(y==end&&m<=12){
  let jd=ephemeris::civil_calendar::julday(y,m as u32,1,0.);
  let lons=ids.iter().map(|id|sky_lon(&sess,jd,*id,flags))
    .collect::<Result<Vec<_>,_>>()?;
  let mut index=0.;
  for (i,v) in lons.iter().enumerate(){
   for u in lons.iter().skip(i+1){
    let diff=((v-u).abs()*harm as f64).rem_euclid(360.);
    index+=if diff>180.{360.-diff}else{diff};
   }
  }
  points.push(json!({"year":y,"month":m,"index":num(index,2)}));
  m+=step;
  while m>12{m-=12;y+=1;}
 }
 let mut extrema=Vec::new();
 for i in 1..points.len().saturating_sub(1){
  let before=points[i-1]["index"].as_f64().unwrap();
  let current=points[i]["index"].as_f64().unwrap();
  let after=points[i+1]["index"].as_f64().unwrap();
  let kind=if current<before&&current<=after{Some("min")}
   else if current>before&&current>=after{Some("max")}
   else{None};
  if let Some(kind)=kind{
   extrema.push(json!({"year":points[i]["year"],"month":points[i]["month"],
    "index":current,"kind":kind}));
  }
 }
 Ok(json!({"points":points,"extrema":extrema,"maxIndex":max_index,
  "planets":names,"startYear":start,"endYear":end,
  "stepMonths":step,"center":center,"harm":harm}))
}
pub fn eclipse_detail(q:&Value)->Result<Value,String>{
 let kind=q.get("eclipseKind").and_then(Value::as_str).unwrap_or("solar");
 if kind!="solar"&&kind!="lunar"{return Err("食时长定则需要solar或lunar食类别".into())}
 let mut result=json!({"kind":kind,"durationHours":0.,"influence":0.,
  "influenceUnit":if kind=="solar"{"年"}else{"月"}});
 let stamp=chart_parameters::chart_time(q)?;
 let sess=ephemeris::EphemerisSession::new(None)?;
 if let Ok((_,tret))=sess.eclipse_next(stamp.jd-2.,kind=="lunar"){
  let (first,last)=if kind=="solar"{(tret[2],tret[3])}
    else{(if tret[2]!=0.{tret[2]}else{tret[6]},
          if tret[3]!=0.{tret[3]}else{tret[7]})};
  let duration=if first>0.&&last>first{(last-first)*24.}else{0.};
  result["durationHours"]=json!(num(duration,2));
  result["influence"]=json!(num(duration,1));
 }
 Ok(result)
}
