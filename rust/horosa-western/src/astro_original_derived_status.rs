//! Source PerChart status recalculated after derived longitudes change.
use horosa_ephe::{EphemerisSession,EQUATORIAL,SPEED,SWIEPH};
use serde_json::{json,Value};

fn num(v:&Value,key:&str)->Result<f64,String>{
 v[key].as_f64().filter(|x|x.is_finite()).ok_or_else(||format!("派生盘缺少 {key}"))
}
fn option(q:&Value,key:&str,default:f64)->f64{
 q.get(key).and_then(|v|v.as_f64().or_else(||v.as_str().and_then(|x|x.parse().ok())))
  .filter(|x:&f64|x.is_finite()).unwrap_or(default)
}
fn mean(id:&str)->Option<f64>{Some(match id{
 "Sun"|"Mercury"|"Venus"=>0.9833,"Moon"|"North Node"|"South Node"|"Dark Moon"=>13.1833,
 "Mars"=>0.5166,"Jupiter"=>0.0833,"Saturn"=>0.0333,"Uranus"=>0.001,
 "Neptune"=>0.0001,"Purple Clouds"=>0.0357,"Syzygy"=>0.,
 "Pluto"|"Chiron"|"Pholus"|"Ceres"|"Pallas"|"Juno"|"Vesta"|"Intp_Apog"|"Intp_Perg"|
 "MoonSun"|"SaturnMars"|"JupiterVenus"=>0.00001,_=>return None})}
fn arcus(id:&str)->Option<f64>{Some(match id{
 "Mercury"=>10.,"Venus"=>5.,"Mars"=>11.5,"Jupiter"=>10.,"Saturn"=>11.,_=>return None})}
fn joy(id:&str)->Option<i64>{Some(match id{
 "Mercury"=>1,"Moon"=>3,"Venus"=>5,"Mars"=>6,"Sun"=>9,"Jupiter"=>11,"Saturn"=>12,_=>return None})}
fn angle(x:f64)->f64{(x+180.).rem_euclid(360.)-180.}
fn r3(x:f64)->f64{(x*1000.).round()/1000.}
fn station_body(id:&str)->Option<(i32,f64)>{Some(match id{
 "Mercury"=>(2,1.383),"Venus"=>(3,1.2),"Mars"=>(4,0.524),"Jupiter"=>(5,0.083),
 "Saturn"=>(6,0.033),"Uranus"=>(7,0.012),"Neptune"=>(8,0.006),"Pluto"=>(9,0.004),
 _=>return None})}
// The source searches the nearest geocentric station within 40 days and
// refines each daily sign change by 24 bisections.
fn nearest_station(session:&EphemerisSession,jd:f64,body:i32)->Option<(f64,bool)>{
 let speed=|t|session.planet(t,body,SWIEPH|SPEED).ok().map(|x|x[3]);
 let mut prev_t=jd-40.;let mut prev_v=speed(prev_t)?;let mut hit:Option<(f64,bool)>=None;
 for i in 1..=80{
  let t=jd-40.+i as f64;let v=speed(t)?;
  if (prev_v<0.)!=(v<0.){
   let (mut lo,mut hi,mut lv)=(prev_t,t,prev_v);
   for _ in 0..24{let mid=(lo+hi)/2.;let mv=speed(mid)?;
    if (lv<0.)!=(mv<0.){hi=mid;}else{lo=mid;lv=mv;}}
   let candidate=((lo+hi)/2.,prev_v<0.);
   if hit.is_none_or(|old|(candidate.0-jd).abs()<(old.0-jd).abs()){hit=Some(candidate);}
  }
  prev_t=t;prev_v=v;
 }
 hit
}
fn station_state(session:&EphemerisSession,q:&Value,jd:f64,id:&str,lon:f64,speed:f64)->Option<&'static str>{
 let (body,mean)=station_body(id)?;
 match q["stationMarking"].as_str().unwrap_or("off"){
  "absSpeed"=>if speed.abs()<1./60.{Some("S")}else{None},
  "relSpeed"=>if speed.abs()<0.03*mean{Some("S")}else{None},
  mode@("exactWindow"|"distance")=>{
   if speed.abs()>=0.2*mean{return None;}
   let (time,direct)=nearest_station(session,jd,body)?;
   let close=if mode=="exactWindow"{(jd-time).abs()<=1.}else{
    let at_station=session.planet(time,body,SWIEPH).ok()?[0];
    angle(lon-at_station).abs()<=2./60.
   };
   if close{Some(if direct&&jd>=time{"D"}else{"S"})}else{None}
  },
  _=>None,
 }
}

/// The reference keeps the natal horizon side and sect when it relocates a
/// draconic, harmonic or divisional chart. Its horizon calculation uses the
/// physical ecliptic position, including the actual obliquity and ayanamsa.
pub struct HorizonSnapshot{
 day:bool,
 above:std::collections::HashMap<String,bool>,
}
pub fn natal_horizon(chart:&Value,q:&Value)->Result<HorizonSnapshot,String>{
 let jd=num(&chart["chart"]["date"],"jd")?;
 let lat=num(&chart["chart"]["geo"],"lat")?;
 let objects=chart["chart"]["objects"].as_array().ok_or("派生盘缺少星体")?;
 let mc=objects.iter().find(|obj|obj["id"]=="MC").ok_or("派生盘缺少 MC")?;
 let sidereal=horosa_ephe::chart_parameters::is_sidereal(q);
 let (_,mode)=horosa_ephe::chart_parameters::ayanamsa(q);
 let session=EphemerisSession::new(if sidereal{Some(mode)}else{None})?;
 let flags=SWIEPH|if sidereal{horosa_ephe::SIDEREAL}else{0};
 let offset=if sidereal{session.apparent_ayanamsa(jd,flags)?}else{0.};
 let eps=session.planet(jd,-1,0)?[0];
 let turn=if crate::western_objects::source_truthy(q.get("southchart"))&&lat<0.{180.}else{0.};
 let equatorial=|lon:f64,lat:f64|session.transform_coordinates((lon+turn+offset).rem_euclid(360.),lat,-eps);
 let mc_ra=equatorial(num(mc,"lon")?,0.)[0];
 let mut above=std::collections::HashMap::new();
 for obj in objects{
  let Some(id)=obj["id"].as_str() else{continue};
  if mean(id).is_none(){continue;}
  let eq=equatorial(num(obj,"lon")?,num(obj,"lat")?);
  above.insert(id.to_string(),crate::western_objects::above_horizon(eq[0],eq[1],mc_ra,lat));
 }
 let day=chart["isDiurnal"].as_bool().ok_or("派生盘缺少昼夜")?;
 Ok(HorizonSnapshot{day,above})
}

// Source setupSpecial adds true flags without clearing flags on a previously
// initialized body. Harmonic/Draconic reinit the same objects after relocation.
pub fn special(chart:&mut Value,q:&Value)->Result<(),String>{
 let (lo,hi)=match q["viaCombustaVariant"].as_str().unwrap_or("standard"){
  "narrow"=>(208.,217.),"scorpioFull"=>(195.,240.),"bothFull"=>(180.,240.),_=>(195.,225.)};
 let objects=chart["chart"]["objects"].as_array_mut().ok_or("派生盘缺少星体")?;
 for obj in objects{
  let lon=num(obj,"lon")?;
  if lon>=lo&&lon<hi{obj["isViaCombust"]=json!(true);}
  if (178. ..186.).contains(&lon){obj["isViaRepression"]=json!(true);}
 }
 Ok(())
}
pub fn update(chart:&mut Value,q:&Value,natal:Option<&HorizonSnapshot>)->Result<(),String>{
 let jd=num(&chart["chart"]["date"],"jd")?;
 let lat=num(&chart["chart"]["geo"],"lat")?;
 let lon=num(&chart["chart"]["geo"],"lon")?;
 let objects=chart["chart"]["objects"].as_array().ok_or("派生盘缺少星体")?;
 let point=|id:&str|objects.iter().find(|o|o["id"]==id).ok_or_else(||format!("派生盘缺少 {id}"));
 let sun=point("Sun")?;let asc=point("Asc")?;let mc=point("MC")?;
 let sun_lon=num(sun,"lon")?;let sun_lat=num(sun,"lat")?;
 let asc_lon=num(asc,"lon")?;let mc_lon=num(mc,"lon")?;
 let session=EphemerisSession::new(None)?;
 let eq_sun=session.transform_coordinates(sun_lon,sun_lat,-23.44);
 let eq_mc=session.transform_coordinates(mc_lon,0.,-23.44);
 let mut day=crate::western_objects::above_horizon(eq_sun[0],eq_sun[1],eq_mc[0],lat);
 if q["sectBuffer"]=="ptolemy5"&&!day {day=angle(sun_lon-asc_lon).abs()<=5.;}
 if q["sectBuffer"]=="apparent"{
  if let (Ok(rise),Ok(set))=(session.rise_set_transit(jd,0,1,[lon,lat,0.]),
   session.rise_set_transit(jd,0,2,[lon,lat,0.])){day=set<rise;}
 }
 if let Some(snapshot)=natal{day=snapshot.day;}
 let eps=(session.planet(jd,-1,0)?[0]*10000.).round()/10000.;
 let moon_now=session.planet(jd,1,SWIEPH|EQUATORIAL)?[1].abs();
 let moon_before=session.planet(jd-1./24.,1,SWIEPH|EQUATORIAL)?[1].abs();
 let mut trends=std::collections::HashMap::new();
 for (id,code) in [("Sun",0),("Moon",1),("Mercury",2),("Venus",3),("Mars",4),("Jupiter",5),("Saturn",6)]{
  if let Ok(data)=session.planet(jd,code,SWIEPH|SPEED){trends.insert(id,data[5]>0.);}
 }
 let asc_sign=(asc_lon/30.).floor() as i64;
 let objects=chart["chart"]["objects"].as_array_mut().unwrap();
 for obj in objects{
  let id=obj["id"].as_str().ok_or("派生盘星体缺编号")?.to_owned();
  if ["Asc","Desc","MC","IC"].contains(&id.as_str()){continue;}
  let lon_obj=num(obj,"lon")?;let decl=num(obj,"decl")?;
  obj["outOfBounds"]=json!(decl.abs()>eps);
  obj["oobDelta"]=json!(r3(decl.abs()-eps));
  if id=="Moon"{obj["oobMode"]=json!(if moon_now>moon_before{"going"}else{"returning"});}
  if let Some(speed)=mean(&id){
   obj["meanSpeed"]=json!(speed);
   let above=if let Some(snapshot)=natal{
    *snapshot.above.get(&id).ok_or_else(||format!("本命盘缺少 {id} 的地平状态"))?
   }else{crate::western_objects::above_horizon(num(obj,"ra")?,decl,eq_mc[0],lat)};
   obj["aboveHorizon"]=json!(above);
   let even=((lon_obj/30.).floor() as i64)%2==0;
   let diurnal=["Sun","Jupiter","Saturn"].contains(&id.as_str());
   let nocturnal=["Moon","Venus","Mars"].contains(&id.as_str());
   let hayyiz=if above&&day&&diurnal&&even{"Hayyiz"}
    else if above&&!day&&diurnal&&!even{"InWrongPos"}
    else if above&&!day&&nocturnal&&id=="Mars"{if even{"Hayyiz"}else{"DemiHayyiz"}}
    else if above&&!day&&nocturnal&&!even{"Hayyiz"}
    else if above&&day&&nocturnal&&even{"InWrongPos"}else{"None"};
   obj["hayyiz"]=json!(hayyiz);
  }
  if let Some(rising)=trends.get(id.as_str()){
   obj["apogeeDir"]=json!(if *rising{"rising"}else{"falling"});
   obj["numberTrend"]=json!(if *rising{"decreasing"}else{"increasing"});
   if id=="Moon"{obj["lightTrend"]=json!(if (lon_obj-sun_lon).rem_euclid(360.)<180.{"waxing"}else{"waning"});}
  }
  let motion=num(obj,"lonspeed")?;
  obj["movedir"]=json!(if motion.abs()<0.0003{"Stationary"}else if motion>0.{"Direct"}else{"Retrograde"});
  obj["stationState"]=json!(station_state(&session,q,jd,&id,lon_obj,motion));
  if let Some(j)=joy(&id){
   let house=((lon_obj/30.).floor() as i64-asc_sign).rem_euclid(12)+1;
   obj["wholeSignHouse"]=json!(house);obj["joy"]=json!(house==j);obj["joyHouse"]=json!(j);
   let sect=match id.as_str(){"Sun"|"Jupiter"|"Saturn"=>day,
    "Moon"|"Venus"|"Mars"=>!day,"Mercury"=>(angle(lon_obj-sun_lon)<0.)==day,_=>unreachable!()};
   obj["ofSect"]=json!(sect);
  }
  if let Some(visible_arc)=arcus(&id){
   let elong=angle(lon_obj-sun_lon).abs();
   obj["phasisElong"]=json!(r3(elong));
   obj["phase"]=json!(if elong<=option(q,"cazimiOrb",17./60.){"cazimi"}
    else if elong<option(q,"combustOrb",8.5){"combust"}
    else if elong<visible_arc{"underBeams"}else{"free"});
   let mut event=Value::Null;
   if (elong-visible_arc).abs()<=5.{
    for (kind,label) in [(1,"morningRising"),(2,"eveningSetting")]{
     if let Ok(result)=session.heliacal_visibility(jd-15.,[lon,lat,0.],
      [1013.25,15.,40.,0.25],[36.,1.,0.,0.,0.,0.],&id,kind){
      if (result[0]-jd).abs()<=7.{event=json!(label);break;}
     }
    }
   }
   obj["phasisEvent"]=event;
  }
 }
 chart["chart"]["isDiurnal"]=json!(day);
 chart["isDiurnal"]=json!(day);
 Ok(())
}
