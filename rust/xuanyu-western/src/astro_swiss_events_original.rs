//! Independent Windows astrostudy/astroextra.py:1285-1408,1561-1622
//! Swiss-Ephemeris event roots and whole-window transit exact contacts.
//! No averaged orbital rates, simulated events or early 600-hit truncation.
use super::*;
const EVENT_FLAGS:i32=ephemeris::SWIEPH|ephemeris::SPEED;
fn angle180(x:f64)->f64{(x+180.).rem_euclid(360.)-180.}
fn source_time(jd:f64,zone:f64)->Value{
 crate::astro_predictive_original::local_datetime(jd,zone)
}
fn body_id(name:&str)->Option<i32>{BODIES.iter().find(|(n,_)|*n==name).map(|(_,id)|*id)}
fn body_set(params:&Value,name:&str,defaults:&[&str])->Result<Vec<(String,i32)>,String>{
 let names=if let Some(value)=params.get(name){
   value.as_array().ok_or_else(||format!("{name}需为星体列表"))?
    .iter().map(|v|v.as_str().ok_or_else(||format!("{name}星体名称必须是文本")))
    .collect::<Result<Vec<_>,_>>()?
 }else{defaults.to_vec()};
 if names.is_empty(){return Err(format!("{name}不允许为空")); }
 let mut list=Vec::new();
 for n in names{
  let id=body_id(n).ok_or_else(||format!("原版事件不支持星体{n}"))?;
  if list.iter().any(|(s,_)|s==n){return Err(format!("{name}星体不可重复")); }
  list.push((n.to_string(),id));
 }
 Ok(list)
}
fn chart_zone(params:&Value)->Result<f64,String>{Ok(chart_parameters::zone(params.get("zone"))?.0)}
fn range(params:&Value)->Result<(f64,f64,f64,bool,Value),String>{
 let zone=chart_zone(params)?;
 let start=params.get("startDate").and_then(Value::as_str)
  .ok_or("星历事件需要明确起始日期startDate")?;
 let end=params.get("endDate").and_then(Value::as_str)
  .ok_or("星历事件需要明确结束日期endDate")?;
 let mut q=params.clone();
 q["date"]=json!(start);
 xuanyu_ephe::civil_calendar::reset_ad_for_date(&mut q);
 q["time"]=json!(params.get("startTime").and_then(Value::as_str).unwrap_or("00:00:00"));
 let jd=chart_parameters::chart_time(&q)?.jd;
 q["date"]=json!(end);
 xuanyu_ephe::civil_calendar::reset_ad_for_date(&mut q);
 q["time"]=json!(params.get("endTime").and_then(Value::as_str).unwrap_or("00:00:00"));
 let requested=chart_parameters::chart_time(&q)?.jd;
 if requested<jd{return Err("星历事件结束时刻不得早于开始时刻".into());}
 let requested=requested.max(jd+1.);
 let limited=requested>jd+732.;
 let bounded=requested.min(jd+732.);
 Ok((jd,bounded,zone,limited,source_time(requested,zone)))
}
fn sample(sess:&ephemeris::EphemerisSession,id:i32,jd:f64)->Result<(f64,f64),String>{
 let row=sess.planet(jd,id,EVENT_FLAGS)?;
 Ok((norm(row[0]),row[3]))
}
fn bisect<F>(f:F,mut a:f64,mut b:f64)->Result<f64,String>
where F:Fn(f64)->Result<f64,String>{
 let mut fa=f(a)?;let fb=f(b)?;
 if fa==0.{return Ok(a)} if fb==0.{return Ok(b)}
 for _ in 0..24{
  let mid=(a+b)/2.;let fm=f(mid)?;
  if (fa<=0.&&fm>=0.)||(fa>=0.&&fm<=0.) {b=mid}
  else{a=mid;fa=fm}
 }
 Ok((a+b)/2.)
}
fn sort_events(rows:&mut [Value]){
 rows.sort_by(|a,b|a["jd"].as_f64().unwrap_or(0.).total_cmp(&b["jd"].as_f64().unwrap_or(0.)))
}
const SIGN_NAMES:[&str;12]=["Aries","Taurus","Gemini","Cancer","Leo","Virgo",
 "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
pub(super) fn events(params:&Value)->Result<Value,String>{
 let (start,end,zone,truncated,requested)=range(params)?;
 let bodies=body_set(params,"planets",&["Sun","Moon","Mercury","Venus","Mars",
  "Jupiter","Saturn","Uranus","Neptune","Pluto"])?;
 let sess=ephemeris::EphemerisSession::new(None)?;
 let mut ingresses=Vec::new();
 for (body,id) in &bodies {
  // Same source stepping: Moon 0.25 d, other planets 1 d.
  let step=if body=="Moon"{0.25}else{1.};
  let mut jd=start;
  let (initial_lon,_)=sample(&sess,*id,jd)?;
  let mut prev_sign=(initial_lon/30.).floor() as usize;
  while jd<end {
   let next=(jd+step).min(end);
   let (lon,_)=sample(&sess,*id,next)?;
   let cur_sign=(lon/30.).floor() as usize;
   if cur_sign!=prev_sign{
    let boundary=cur_sign as f64*30.;
    let hit=bisect(|t|Ok(angle180(sample(&sess,*id,t)?.0-boundary)),jd,next)?;
    let (hit_lon,hit_speed)=sample(&sess,*id,hit)?;
    let mut stamp=source_time(hit,zone);
    stamp["type"]=json!("ingress");stamp["body"]=json!(body);
    stamp["toSign"]=json!(SIGN_NAMES[cur_sign]);
    stamp["lon"]=json!(hit_lon);stamp["speed"]=json!(hit_speed);
    ingresses.push(stamp);
   }
   jd=next;prev_sign=cur_sign;
  }
 }
 let elong=|t:f64|->Result<f64,String>{
  Ok(norm(sample(&sess,1,t)?.0-sample(&sess,0,t)?.0))
 };
 let mut phases=Vec::new();
 for (target,label) in [(0.,"New Moon"),(90.,"First Quarter"),
                      (180.,"Full Moon"),(270.,"Last Quarter")] {
  let mut jd=start;
  let mut prev=angle180(elong(jd)?-target);
  while jd<end{
   let next=(jd+0.5).min(end);
   let cur=angle180(elong(next)?-target);
   if ((prev<=0.&&cur>=0.)||(prev>=0.&&cur<=0.))&&(cur-prev).abs()<180.{
    let hit=bisect(|t|Ok(angle180(elong(t)?-target)),jd,next)?;
    let moon_lon=sample(&sess,1,hit)?.0;
    let sun_lon=sample(&sess,0,hit)?.0;
    let mut stamp=source_time(hit,zone);
    stamp["type"]=json!("lunar_phase");stamp["phase"]=json!(label);
    stamp["moonLon"]=json!(moon_lon);stamp["sunLon"]=json!(sun_lon);
    stamp["sign"]=json!(SIGN_NAMES[(moon_lon/30.).floor() as usize]);
    stamp["signlon"]=json!(moon_lon%30.);
    phases.push(stamp);
   }
   jd=next;prev=cur;
  }
 }
 sort_events(&mut ingresses);sort_events(&mut phases);
 let planet_names: Vec<_> = bodies.iter().map(|(name,_)|name.clone()).collect();
 let stations = crate::astroextra_engine::calc_stations(&sess, start, end, zone, &planet_names)?;
 let limits=json!({"rangeDays":732,"rangeTruncated":truncated,
   "requestedEndDate":requested});
 Ok(json!({"startDate":source_time(start,zone),"endDate":source_time(end,zone),
  "planets":planet_names,
  "ingresses":ingresses,"stations":stations,"lunarPhases":phases,
  "limits":limits}))
}
fn signed_delta(lon:f64,natal:f64,target:f64)->f64{
 if target==0.{angle180(lon-natal)}
 else if target>=180.{angle180(lon-natal-180.)}
 else{angle180(lon-natal).abs()-target}
}
pub(super) fn transit_window(params:&Value)->Result<Value,String>{
 let (start,end,zone,truncated,requested)=range(params)?;
 let birth=params.get("date").and_then(Value::as_str).ok_or("区间行运需要真实出生日期")?;
 if birth.is_empty(){return Err("区间行运需要真实出生日期".into());}
 coordinate_pair(params)?;
 let natal_chart=crate::astro_engine::compute_western_chart(params)?;
 let source=natal_chart["chart"]["objects"].as_array().ok_or("原版本命盘缺少星体黄经")?;
 let planets=body_set(params,"planets",&["Sun","Moon","Mercury","Venus","Mars",
  "Jupiter","Saturn","Uranus","Neptune","Pluto"])?;
 let natal_ids=params.get("natalPoints").and_then(Value::as_array)
  .map(|v|v.iter().filter_map(Value::as_str).collect::<Vec<_>>())
  .unwrap_or_else(||vec!["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Asc","MC"]);
 if natal_ids.is_empty(){return Err("区间行运至少需要一个本命点".into())}
 let mut natal=Vec::new();
 for name in natal_ids{
  if !["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus",
       "Neptune","Pluto","Asc","MC"].contains(&name){
   return Err(format!("不支持本命点 {name}"));
  }
  let lon=source.iter().find(|v|v["id"].as_str()==Some(name))
   .and_then(|v|v["lon"].as_f64()).ok_or_else(||format!("本命点{name}经度缺失"))?;
  if natal.iter().any(|(id,_)|id==name){return Err("本命点重复".into())}
  natal.push((name.to_string(),lon));
 }
 let aspects=params.get("aspects").and_then(Value::as_array)
  .map(|v|v.iter().map(|r|r.as_f64().ok_or("相位角必须是数字")).collect::<Result<Vec<_>,_>>())
  .transpose()?.unwrap_or_else(||vec![0.,60.,90.,120.,180.]);
 if aspects.is_empty()||aspects.iter().any(|n|!n.is_finite()||!(0. ..=180.).contains(n)){
  return Err("相位角必须是0–180°非空有限列表".into())
 }
 let max_hits=params.get("maxHits").and_then(Value::as_u64).unwrap_or(600);
 if max_hits==0||max_hits>5000{return Err("区间行运返回上限必须在1–5000".into())}
 let sess=ephemeris::EphemerisSession::new(None)?;
 let mut events=Vec::new();
 for (body,id) in &planets {
  let step=if body=="Moon"{0.25}else{1.};
  // Source original memoizes the per-body longitude grid for all
  // natal points and aspects: compute it only once here as well.
  let mut grid=vec![(start,sample(&sess,*id,start)?.0)];
  let mut jd=start;
  while jd<end{
   let next=(jd+step).min(end);
   grid.push((next,sample(&sess,*id,next)?.0));
   jd=next;
  }
  for (natal_name,natal_lon) in &natal {
   for target in &aspects {
    let mut prev=signed_delta(grid[0].1,*natal_lon,*target);
    for i in 1..grid.len(){
     let (a,_)=grid[i-1];let (b,lon)=grid[i];
     let cur=signed_delta(lon,*natal_lon,*target);
     if ((prev<=0.&&cur>=0.)||(prev>=0.&&cur<=0.))&&(prev-cur).abs()<180.{
      let hit=bisect(|t|Ok(signed_delta(sample(&sess,*id,t)?.0,*natal_lon,*target)),a,b)?;
      let (hit_lon,hit_speed)=sample(&sess,*id,hit)?;
      let mut stamp=source_time(hit,zone);
      stamp["type"]=json!("transit_aspect");stamp["transitBody"]=json!(body);
      stamp["natalPoint"]=json!(natal_name);stamp["aspect"]=json!(target);
      stamp["orb"]=json!(signed_delta(hit_lon,*natal_lon,*target).abs());
      stamp["lon"]=json!(hit_lon);stamp["speed"]=json!(hit_speed);
      stamp["sign"]=json!(SIGN_NAMES[(hit_lon/30.).floor() as usize]);
      stamp["signlon"]=json!(hit_lon%30.);
      events.push(stamp);
     }
     prev=cur;
    }
   }
  }
 }
 sort_events(&mut events);
 let total=events.len();
 events.truncate(max_hits as usize);
 Ok(json!({"startDate":source_time(start,zone),"endDate":source_time(end,zone),
  "transitAspects":events,
  "params":{"planets":planets.iter().map(|(n,_)|n.as_str()).collect::<Vec<_>>(),
    "aspects":aspects,"natalPoints":natal.iter().map(|(n,_)|n.as_str()).collect::<Vec<_>>(),
    "limits":{"rangeDays":732,"rangeTruncated":truncated,"requestedEndDate":requested,
      "transitLimit":max_hits,"transitTotal":total,"transitTruncated":total>max_hits as usize}}}))
}

fn eclipse_type(flags:i32,lunar:bool)->String{
 let mut kinds=Vec::new();
 for (bit,name) in [(4,"total"),(8,"annular"),(32,"hybrid"),(16,"partial")] {
    if flags&bit!=0{kinds.push(name)}
 }
 if lunar&&flags&64!=0{kinds.push("penumbral")}
 if kinds.is_empty(){"eclipse".into()}else{kinds.join("/")}
}
fn eclipse_band(digit:f64)->&'static str{
 if digit<3.{"小"}else if digit<7.{"中"}else if digit<12.{"大"}else{"全"}
}
fn syzygy_near(sess:&ephemeris::EphemerisSession,e:f64,target:f64)->f64{
 let f=|jd:f64|->Result<f64,String>{
  let (sun,_)=sample(sess,0,jd)?;
  let (moon,_)=sample(sess,1,jd)?;
  Ok(angle180(moon-sun-target))
 };
 let mut lo=e-1.5;let mut hi=e+1.5;
 let Ok(mut flo)=f(lo)else{return e};
 let Ok(fhi)=f(hi)else{return e};
 if (flo<0.)==(fhi<0.){return e;}
 for _ in 0..40{
  let mid=(lo+hi)/2.;
  let Ok(fmid)=f(mid)else{return e};
  if (flo<0.)==(fmid<0.){lo=mid;flo=fmid}
  else{hi=mid}
 }
 (lo+hi)/2.
}
pub(super) fn observations(params:&Value)->Result<Value,String>{
 let (start,end,zone,truncated,requested)=range(params)?;
 let mode=params.get("eclipseTimeMode").and_then(Value::as_str).unwrap_or("max");
 if mode!="max"&&mode!="syzygy"{
  return Err("日月食时间口径仅支持食甚max或精确朔望syzygy".into());
 }
 let bodies=body_set(params,"planets",&["Sun","Moon","Mercury","Venus"])?;
 let sess=ephemeris::EphemerisSession::new(None)?;
 let mut eclipses=Vec::new();
 for (lunar,id,event_type) in [(false,0,"solar_eclipse"),(true,1,"lunar_eclipse")]{
  let mut jd=start-1.;
  // Swiss searches past the range to locate the first outside eclipse;
  // original Python suppresses an ephemeris-boundary failure.
  for _ in 0..300{
   let (flags,tret)=match sess.eclipse_next(jd,lunar){
    Ok(res)=>res,Err(_)=>break
   };
   let maximum=tret[0];
   if maximum>end{break}
   if maximum>=start{
    let (lon,_)=sample(&sess,id,maximum)?;
    let mag=sess.eclipse_magnitude(maximum,lunar).ok();
    let digit=mag.map(|m|(m*120.).round()/10.);
    let display=if mode=="syzygy"{
      syzygy_near(&sess,maximum,if lunar{180.}else{0.})
    }else{maximum};
    let mut event=source_time(display,zone);
    event["type"]=json!(event_type);
    event["eclipseType"]=json!(eclipse_type(flags,lunar));
    event["body"]=json!(if lunar{"Moon"}else{"Sun"});
    event["lon"]=json!(lon);
    event["sign"]=json!(SIGN_NAMES[(lon/30.).floor() as usize]);
    event["signlon"]=json!(lon%30.);
    event["magnitude"]=json!(mag);
    event["digit"]=json!(digit);
    event["band"]=json!(digit.map(eclipse_band));
    eclipses.push(event);
   }
   jd=maximum+1.;
  }
 }
 sort_events(&mut eclipses);
 let phenomena=bodies.iter().map(|(body,id)|{
  match sess.phase_phenomena(start,*id){
   Ok([phase_angle,phase,elongation,diameter,magnitude])=>json!({
    "body":body,"phaseAngle":phase_angle,"phase":phase,
    "elongation":elongation,"apparentDiameter":diameter,"magnitude":magnitude}),
   Err(e)=>json!({"body":body,"err":e})
  }
 }).collect::<Vec<_>>();
 // Source rise_trans zero=floor(jd-0.5)+0.5, not arbitrary local midnight.
 let zero=(start-0.5).floor()+0.5;
 let lat=chart_parameters::coordinate(
   params.get("lat").or_else(||params.get("latitude")),0.,90.)?;
 let lon=chart_parameters::coordinate(
   params.get("lon").or_else(||params.get("longitude")),0.,180.)?;
 let altitude=params.get("altitude").and_then(Value::as_f64).unwrap_or(0.);
 if !altitude.is_finite()||altitude.abs()>10000.{
  return Err("地平事件海拔必须为有效数值，绝对值不超过10000米".into());
 }
 let include_rise=params.get("includeRiseSet").and_then(Value::as_bool).unwrap_or(false);
 if include_rise&&(params.get("lat").or_else(||params.get("latitude")).is_none()||
    params.get("lon").or_else(||params.get("longitude")).is_none()){
    return Err("计算升落及上下中天需要真实观测地经纬度".into());
 }
 let geo=[lon,lat,altitude];
 let mut rise_set=Vec::new();
 if include_rise{
  for (body,id) in &bodies{
   let mut entry=json!({"body":body});
   for (key,code) in [("rise",1),("set",2),("upperTransit",4),("lowerTransit",8)]{
    match sess.rise_set_transit(zero,*id,code,geo){
     Ok(jd)=>{
      let mut stamp=source_time(jd,zone);
      stamp["retflag"]=json!(0);
      entry[key]=stamp;
     },
     Err(why)=>entry[key]=json!({"err":why}),
    }
   }
   rise_set.push(entry);
  }
 }
 let include_heliacal=params.get("includeHeliacal").and_then(Value::as_bool).unwrap_or(false);
 if include_heliacal&&(params.get("lat").or_else(||params.get("latitude")).is_none()||
     params.get("lon").or_else(||params.get("longitude")).is_none()){
     return Err("偕日首次和末次可见性需要真实观测地经纬度".into());
 }
 // astroextra.calc_heliacal original high-precision defaults. Validated
 // explicit overrides are passed unchanged to the same Swiss C routine.
 let atmo_src=params.get("heliacalAtmosphere");
 let observer_src=params.get("heliacalObserver");
 let field=|src:Option<&Value>,name:&str,default:f64,low:f64,high:f64|
     ->Result<f64,String>{
  let v=match src.and_then(|x|x.get(name)){
   Some(v)=>v.as_f64().ok_or_else(||format!("偕日参数{name}必须是数字"))?,
   None=>default
  };
  if !v.is_finite()||!(low..=high).contains(&v){
   return Err(format!("偕日参数{name}必须在{low}–{high}范围内"));
  }
  Ok(v)
 };
 let atmo=[
  field(atmo_src,"pressure",1013.25,0.,1100.)?,
  field(atmo_src,"temperature",15.,-80.,70.)?,
  field(atmo_src,"humidity",40.,0.,100.)?,
  field(atmo_src,"extinction",0.25,0.,200.)?
 ];
 let observer_values=[
  field(observer_src,"age",36.,1.,120.)?,
  field(observer_src,"snellen",1.,0.1,10.)?,0.,0.,0.,0.
 ];
 let mut heliacal=Vec::new();
 if include_heliacal {
  for (body,_) in &bodies{
   if !["Mercury","Venus","Mars","Jupiter","Saturn"].contains(&body.as_str()){
    continue; // original ignores non-classical naked-eye candidates
   }
   let mut entry=json!({"body":body});
   for (name,kind) in [("rising",1),("setting",2)]{
    match sess.heliacal_visibility(start,geo,atmo,observer_values,body,kind){
     Ok([first,optimum,end])=>{
      let mut stamp=source_time(first,zone);
      stamp["visibilityOptimum"]=if optimum>0.&&optimum.is_finite(){
       source_time(optimum,zone)
      }else{Value::Null};
      stamp["visibilityEnd"]=if end>0.&&end.is_finite(){
       source_time(end,zone)
      }else{Value::Null};
      entry[name]=stamp;
     },
     Err(e)=>entry[name]=json!({"err":e}),
    }
   }
   heliacal.push(entry);
  }
 }
 Ok(json!({
  "startDate":source_time(start,zone),"endDate":source_time(end,zone),
  "eclipseTimeMode":mode,"eclipses":eclipses,"riseSet":rise_set,
  "phenomena":phenomena,"heliacal":heliacal,
  "heliacalParameters":{"atmosphere":{"pressure":atmo[0],
    "temperature":atmo[1],"humidity":atmo[2],"extinction":atmo[3]},
    "observer":{"age":observer_values[0],"snellen":observer_values[1]},
    "flags":"SWIEPH|HELFLAG_HIGH_PRECISION"},
  "limits":{"rangeDays":732,"rangeTruncated":truncated,"requestedEndDate":requested}
 }))
}
