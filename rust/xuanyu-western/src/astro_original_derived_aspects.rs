//! The Windows PerChart aspect tables used by harmonic, draconic and
//! relocation charts. Rows retain the source ordering, movement buckets and
//! unrounded orbs consumed by the original chart and AI snapshot.
use serde_json::{json,Map,Value};
use std::collections::BTreeMap;

const OBJECTS:&[&str]=&["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
 "Uranus","Neptune","Pluto","Chiron","North Node","South Node","Syzygy",
 "Pars Fortuna","Dark Moon","Purple Clouds","Pholus","Ceres","Pallas","Juno",
 "Vesta","Intp_Apog","Intp_Perg"];
const MIDDLE:&[&str]=&["MoonSun","SaturnMars","JupiterVenus"];
const ANGLES:&[&str]=&["Asc","MC","Desc","IC"];
const VIRTUAL:&[&str]=&["Dark Moon","Purple Clouds","North Node","South Node",
 "Pars Fortuna","Syzygy","MC","IC","Asc","Desc"];
const TEN:&[&str]=&["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
 "Uranus","Neptune","Pluto"];
const TARGETS:&[&str]=&["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
 "Uranus","Neptune","Pluto","Chiron","North Node","South Node","Syzygy",
 "Pars Fortuna","Dark Moon","Purple Clouds","Pholus","Ceres","Pallas","Juno",
 "Vesta","Intp_Apog","Intp_Perg","MC","IC","Asc","Desc"];
const MAJOR:&[f64]=&[0.,60.,90.,120.,180.];
const NORMAL:&[f64]=&[0.,60.,90.,120.,180.,45.];

#[derive(Clone)]
struct Point {id:String,lon:f64,speed:f64,planet:bool,orb:f64}
fn number(v:&Value)->Option<f64>{
 v.as_f64().or_else(||v.as_str().and_then(|s|s.trim().parse().ok()))
}
fn base_orb(id:&str)->f64{match id{
 "Sun"=>15.,"Moon"|"North Node"|"South Node"=>12.,"Mercury"=>7.,
 "Venus"|"Mars"=>8.,"Jupiter"|"Saturn"=>9.,
 "Uranus"|"Neptune"|"Pluto"|"Chiron"=>5.,
 "Pholus"|"Ceres"|"Pallas"|"Juno"|"Vesta"=>3.,_=>0.
}}
fn truthy(v:Option<&Value>)->bool{crate::western_objects::source_truthy(v)}
struct Policy {mode:String,bonus:f64,simple:bool,overrides:BTreeMap<String,f64>,scale:f64}
impl Policy {
 fn new(q:&Value)->Self{
  let mut overrides=BTreeMap::new();
  if let Some(map)=q["orbs"].as_object(){
   for (id,v) in map{
    if v.is_null()||v.as_str()==Some(""){continue}
    if let Some(n)=number(v){overrides.insert(id.clone(),n);}else{overrides.clear();break}
   }
  }
  let scale=q.get("orbScale").and_then(number).filter(|n|*n>0.).unwrap_or(1.);
  let bonus=q.get("luminaryOrbBonus").and_then(number).unwrap_or(0.)/100.;
  Self{mode:q["orbSystem"].as_str().unwrap_or("perObject").to_owned(),
   bonus:if bonus.is_finite()&&(0. ..=1.).contains(&bonus){bonus}else{0.},
   simple:truthy(q.get("simpleAsp")),overrides,scale}
 }
 fn effective(&self,p:&Point)->f64{
  if self.bonus>0.&&p.orb>0.&&["Sun","Moon"].contains(&p.id.as_str()){p.orb*(1.+self.bonus)}else{p.orb}
 }
 fn point(&self,v:&Value)->Option<Point>{
  let id=v["id"].as_str()?.to_owned();let typ=v["type"].as_str().unwrap_or("");
  // Angles and lots are GenericObject (orb -1); midpoints are Object
  // instances despite their non-Planet type, so support orb overrides.
  let object=typ=="Planet"||typ=="Middle";
  let orb=if object{self.overrides.get(&id).copied().unwrap_or(base_orb(&id)*self.scale)}else{-1.};
  Some(Point{id,lon:v["lon"].as_f64()?,speed:v["lonspeed"].as_f64().unwrap_or(0.),planet:typ=="Planet",orb})
 }
}
fn separation(a:f64,b:f64)->f64{
 let d=(b-a).rem_euclid(360.);if d>180.{d-360.}else{d}
}
fn aspect(a:&Point,b:&Point,list:&[f64],p:&Policy)->Option<(&'static str,Value)>{
 if a.id==b.id{return None}
 let sa=if a.planet{a.speed.abs()}else{-1.};
 let sb=if b.planet{b.speed.abs()}else{-1.};
 let (active,passive,a_active)=if sa>sb{(a,b,true)}else{(b,a,false)};
 if active.id=="Syzygy"{return None}
 let sep=separation(active.lon,passive.lon);
 for angle in list{
  let orb=(sep.abs()-angle).abs();
  if MAJOR.contains(angle){
   let sign_a=(active.lon.rem_euclid(360.)/30.).floor() as i32;
   let sign_b=(passive.lon.rem_euclid(360.)/30.).floor() as i32;
   let d=(sign_a-sign_b).abs();let sign_match=d.min(12-d)*30==*angle as i32;
   let aorb=p.effective(active);let borb=p.effective(passive);
   let within=match p.mode.as_str(){
    "byAspect"=>orb<=if *angle==60.{4.}else{8.},
    "wholeSign"=>sign_match,
    "wholeSignMoiety"=>sign_match&&orb<=(aorb+borb)/2.,
    _=>orb<=aorb||orb<=borb,
   };
   if !within{continue}
  }else if orb>3.{continue}
  if ["Pars Fortuna","Purple Clouds","Dark Moon","North Node","South Node",
      "MoonSun","SaturnMars","JupiterVenus"].contains(&active.id.as_str())&&*angle!=0.{continue}
  let allowed=if p.simple{(p.effective(active)+p.effective(passive))/2.}else{p.effective(a)};
  if orb>allowed{return None}
  let dir=if sep>=0.{sep-angle}else{sep+angle};
  let movement=if dir.abs()<0.3{"Exact"}else{
   let active_movement=if !active.planet||active.speed.abs()<0.0003{"None"}
    else if (dir>0.&&active.speed>0.)||(dir<0.&&active.speed<0.){"Applicative"}
    else{"Separative"};
   if a_active||(active.planet&&passive.planet&&active.speed*passive.speed<0.){
    active_movement
   }else{"None"}
  };
  return Some((movement,json!({"id":b.id,"asp":*angle as i32,"orb":orb})))
 }
 None
}
fn buckets(item:&Point,targets:&[Point],list:&[f64],p:&Policy)->Map<String,Value>{
 let mut out=Map::new();
 for k in ["Applicative","Separative","Exact","None"]{out.insert(k.into(),json!([]));}
 for target in targets{
  if let Some((key,row))=aspect(item,target,list,p){out[key].as_array_mut().unwrap().push(row);}
 }
 out
}
// PerChart caches the seven planets' directed aspect targets when the natal
// chart is initialized. Harmonic/draconic reinit keeps that same cache even
// though their longitudes change; capture it before transforming the points.
pub(super) fn update_natal_feral(chart:&mut Value,q:&Value)->Result<(),String>{
 let policy=Policy::new(q);
 let objects=chart["chart"]["objects"].as_array().ok_or("派生盘缺少星体")?;
 let seven=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];
 let points:Vec<Point>=objects.iter().filter_map(|o|policy.point(o))
  .filter(|p|seven.contains(&p.id.as_str())).collect();
 let mut results=BTreeMap::new();
 for planet in &points{
  let has_aspect=points.iter().filter(|other|other.id!=planet.id).any(|other|{
   [aspect(planet,other,MAJOR,&policy),aspect(other,planet,MAJOR,&policy)].iter()
    .flatten().any(|(kind,_)|["Exact","Applicative","Separative"].contains(kind))
  });
  results.insert(planet.id.clone(),!has_aspect);
 }
 for obj in chart["chart"]["objects"].as_array_mut().unwrap(){
  if let Some(value)=obj["id"].as_str().and_then(|id|results.get(id)){
   obj["feral"]=json!(value);
  }
 }
 Ok(())
}
fn sign_aspects(points:&[Point])->Value{
 let mut out=Map::new();
 for id in TEN{
  let Some(a)=points.iter().find(|p|p.id==*id)else{continue};
  let mut rows=Vec::new();
  for other in TEN{
   if id==other{continue}
   let Some(b)=points.iter().find(|p|p.id==*other)else{continue};
   let a=(a.lon.rem_euclid(360.)/30.).floor() as i32;
   let b=(b.lon.rem_euclid(360.)/30.).floor() as i32;
   let d=(a-b).rem_euclid(12);
   let angle=match d{0=>0,2|10=>60,3|9=>90,4|8=>120,6=>180,_=>continue};
   rows.push(json!({"asp":angle,"id":other}));
  }
  rows.sort_by_key(|row|row["asp"].as_i64().unwrap());
  out.insert((*id).to_owned(),Value::Array(rows));
 }
 Value::Object(out)
}

fn voc_applying_pair(a:&Point,b:&Point,p:&Policy)->Option<(f64,&'static str)>{
 if a.id==b.id{return None}
 let sa=if a.planet{a.speed.abs()}else{-1.};
 let sb=if b.planet{b.speed.abs()}else{-1.};
 let (active,passive,a_active)=if sa>sb{(a,b,true)}else{(b,a,false)};
 if active.id=="Syzygy"{return None}
 let sep=separation(active.lon,passive.lon);
 for angle in MAJOR{
  let orb=(sep.abs()-angle).abs();
  let sign_a=(active.lon.rem_euclid(360.)/30.).floor() as i32;
  let sign_b=(passive.lon.rem_euclid(360.)/30.).floor() as i32;
  let d=(sign_a-sign_b).abs();let sign_match=d.min(12-d)*30==*angle as i32;
  let aorb=p.effective(active);let borb=p.effective(passive);
  let within=match p.mode.as_str(){
   "byAspect"=>orb<=if *angle==60.{4.}else{8.},
   "wholeSign"=>sign_match,
   "wholeSignMoiety"=>sign_match&&orb<=(aorb+borb)/2.,
   _=>orb<=aorb||orb<=borb,
  };
  if !within{continue}
  let dir=if sep>=0.{sep-angle}else{sep+angle};
  let movement=if dir.abs()<0.3{"Exact"}else{
   let active_movement=if !active.planet||active.speed.abs()<0.0003{"None"}
    else if (dir>0.&&active.speed>0.)||(dir<0.&&active.speed<0.){"Applicative"}
    else{"Separative"};
   if a_active||(active.planet&&passive.planet&&active.speed*passive.speed<0.){
    active_movement
   }else{"None"}
  };
  if movement=="Applicative"||movement=="Exact"{return Some((orb,movement))}
  return None;
 }
 None
}

/// PerChart.setupDignities and getAspects also mutate Moon.isVOC/vocModes and
/// each eligible object's sunPos. Both must use the final derived chart.
pub(super) fn update_status(chart:&mut Value,q:&Value)->Result<(),String>{
 let policy=Policy::new(q);
 let objects=chart["chart"]["objects"].as_array().ok_or("派生盘缺少星体")?;
 let points:Vec<Point>=objects.iter().filter_map(|o|policy.point(o)).collect();
 let moon=points.iter().find(|p|p.id=="Moon");
 let sun=points.iter().find(|p|p.id=="Sun");
 let mode=q["vocMode"].as_str().unwrap_or("classic");
 let outer=truthy(q.get("vocIncludeOuter"));
 let voc_modes=moon.map(|moon|{
  let remain=30.-moon.lon.rem_euclid(30.);
  let exempt=[1,3,8,11].contains(&((moon.lon.rem_euclid(360.)/30.).floor() as usize));
  let pair_orb=|other:&Point,angle:f64|->f64{
   match policy.mode.as_str(){
    "wholeSign"|"wholeSignMoiety"=>0.,
    "byAspect"=>if angle==60.{4.}else{8.},
    _=>policy.effective(moon).max(policy.effective(other)),
   }
  };
  let mut classic_arr=[false,false];
  let mut by_orb_arr=[false,false];
  let mut by_sign_perfect_arr=[false,false];
  let mut by_sign_orb_arr=[false,false];
  let mut kenodromia_arr=[false,false];
  let mut exempt4_arr=[false,false];
  for (i,inc_outer) in [false,true].into_iter().enumerate(){
   let targets:Vec<&Point>=points.iter().filter(|p|{
    let id=p.id.as_str();id!="Moon"&&TEN.contains(&id)&&(inc_outer||!["Uranus","Neptune","Pluto"].contains(&id))
   }).collect();
   let mut app:Vec<(f64,&'static str)>=Vec::new();
   let mut arcs:Vec<(f64,f64)>=Vec::new();
   let vm=moon.speed;
   for other in targets{
    if let Some(hit)=voc_applying_pair(moon,other,&policy){app.push(hit);}
    let rel=vm-other.speed;
    let scale=if vm>0.&&rel>1e-6{Some(vm/rel)}else if vm<=0.{Some(1.)}else{None};
    if let Some(sc)=scale{
     for a in MAJOR{
      let l=pair_orb(other,*a);
      for pt in [(other.lon-a).rem_euclid(360.),(other.lon+a).rem_euclid(360.)]{
       let x=(pt-moon.lon).rem_euclid(360.);
       if x>1e-9{arcs.push((x*sc,l*sc));}
      }
     }
    }
   }
   let classic=app.is_empty();
   let exact_now=app.iter().any(|(_,m)|*m=="Exact");
   classic_arr[i]=classic;
   exempt4_arr[i]=classic&&!exempt;
   by_orb_arr[i]=!app.iter().any(|(o,_)|*o<=12.5);
   by_sign_perfect_arr[i]=!exact_now&&!arcs.iter().any(|(x,_)|*x<=remain+1e-9);
   kenodromia_arr[i]=!exact_now&&!arcs.iter().any(|(x,_)|*x<=30.+1e-9);
   by_sign_orb_arr[i]=classic&&!arcs.iter().any(|(x,l)|*x-*l<=remain+1e-9);
  }
  let mut m=Map::new();
  m.insert("classic".into(),json!(classic_arr));
  m.insert("by_orb".into(),json!(by_orb_arr));
  m.insert("by_sign_perfect".into(),json!(by_sign_perfect_arr));
  m.insert("by_sign_orb".into(),json!(by_sign_orb_arr));
  m.insert("kenodromia".into(),json!(kenodromia_arr));
  m.insert("exempt4".into(),json!(exempt4_arr));
  m
 });
 let is_voc=voc_modes.as_ref().map(|vm|{
  let key=match mode{
   "classic"|"by_orb"|"by_sign_perfect"|"by_sign_orb"|"kenodromia"|"exempt4"=>mode,
   _=>"classic",
  };
  vm[key].as_array().and_then(|a|a.get(if outer{1}else{0})).and_then(Value::as_bool).unwrap_or(false)
 });
 let sun_lon=sun.map(|p|p.lon).ok_or("派生盘缺少太阳")?;
 let day=chart["chart"]["isDiurnal"].as_bool().ok_or("派生盘缺少昼夜")?;
 let threshold=|key:&str,default:f64|q.get(key).and_then(number).filter(|n|n.is_finite()).unwrap_or(default);
 let (cazimi,combust,beams)=(threshold("cazimiOrb",17./60.),threshold("combustOrb",8.5),threshold("underBeamsOrb",17.));
 let chariot=matches!(q.get("combustOwnChariotExempt"),Some(Value::Bool(true)))||
  matches!(q.get("combustOwnChariotExempt").and_then(Value::as_str),Some("1"|"true"|"True"))||
  q.get("combustOwnChariotExempt").and_then(Value::as_i64)==Some(1);
 let mut roster:Vec<String>=q["objlists"].as_array().map(|a|a.iter().filter_map(Value::as_str).map(str::to_owned).collect())
  .unwrap_or_else(||OBJECTS.iter().map(|s|(*s).to_owned()).collect());
 for id in ["Sun","Moon"]{if !roster.iter().any(|s|s==id){roster.push(id.to_owned());}}
 for obj in chart["chart"]["objects"].as_array_mut().unwrap(){
  let id=obj["id"].as_str().unwrap_or("").to_owned();
  if id=="Moon"{
   if let Some(voc)=is_voc{obj["isVOC"]=json!(voc);}
   if let Some(ref vm)=voc_modes{obj["vocModes"]=Value::Object(vm.clone());}
  }
  if id=="Sun"||!OBJECTS.contains(&id.as_str())||!roster.contains(&id){continue;}
  let Some(lon)=obj["lon"].as_f64()else{continue};
  let elong=separation(sun_lon,lon).abs();
  let info=&obj["dignities"];
  let exempt=chariot&&(info["term"]==id||info[if day{"dayTrip"}else{"nightTrip"}]==id);
  let position=if elong<cazimi{Some("Cazimi")}else if exempt{None}
   else if elong<combust{Some("Combust")}else if elong<beams{Some("Sunbeams")}else{None};
  if let Some(position)=position{obj["sunPos"]=json!(position);}
 }
 Ok(())
}
pub(super) fn calculate(chart:&Value,q:&Value)->Value{
 let p=Policy::new(q);
 let objects:Vec<Point>=chart["chart"]["objects"].as_array().into_iter().flatten()
  .filter_map(|v|p.point(v)).collect();
 let lots:Vec<Point>=chart["lots"].as_array().into_iter().flatten()
  .filter_map(|v|p.point(v)).collect();
 let virtuals=truthy(q.get("virtualPointReceiveAsp"));
 let mut roster:Vec<String>=if let Some(a)=q["objlists"].as_array(){
  a.iter().filter_map(Value::as_str).map(str::to_owned).collect()
 }else{OBJECTS.iter().map(|s|(*s).to_owned()).collect()};
 for id in ["Moon","Sun"]{if !roster.iter().any(|x|x==id){roster.push(id.to_owned());}}
 if ["Saturn","Mars","Jupiter","Venus"].iter().all(|id|roster.iter().any(|x|x==id)){
  roster.extend(MIDDLE.iter().map(|s|(*s).to_owned()));
 }
 let find=|id:&str|objects.iter().find(|p|p.id==id);
 let candidates:Vec<Point>=roster.iter().filter_map(|id|find(id))
  .filter(|o|virtuals||!VIRTUAL.contains(&o.id.as_str())).cloned().collect();
 let targets:Vec<Point>=if virtuals{
  let mut v:Vec<Point>=TARGETS.iter().filter_map(|id|find(id)).cloned().collect();
  if q.get("needpars").is_none(){v.extend(lots);}
  v
 }else{TEN.iter().filter_map(|id|find(id)).cloned().collect()};
 let mut normal=Map::new();let mut immediate=Map::new();
 let mut subjects=candidates.clone();
 if virtuals{subjects.extend(ANGLES.iter().filter_map(|id|find(id)).cloned());}
 for item in &subjects{
  let mut groups=buckets(item,&targets,NORMAL,&p);
  let mut obvious=groups["Exact"].as_array().unwrap().clone();
  for key in ["Applicative","None","Separative"]{
   obvious.extend(groups[key].as_array().unwrap().iter().filter(|x|x["orb"].as_f64().unwrap()<=3.).cloned());
  }
  groups.insert("Obvious".into(),Value::Array(obvious));
  normal.insert(item.id.clone(),Value::Object(groups));
 }
 for item in &candidates{
  let groups=buckets(item,&targets,MAJOR,&p);
  let mut separations=groups["Separative"].as_array().unwrap().clone();
  let mut applications=groups["Applicative"].as_array().unwrap().clone();
  applications.extend(groups["Exact"].as_array().unwrap().iter().cloned());
  let sort=|v:&mut Vec<Value>|v.sort_by(|a,b|a["orb"].as_f64().unwrap().total_cmp(&b["orb"].as_f64().unwrap()));
  sort(&mut separations);sort(&mut applications);
  if let (Some(s),Some(a))=(separations.first(),applications.first()){
   immediate.insert(item.id.clone(),json!([s,a]));
  }
 }
 json!({"normalAsp":normal,"immediateAsp":immediate,"signAsp":sign_aspects(&objects)})
}
