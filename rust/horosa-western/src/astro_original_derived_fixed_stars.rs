//! Exact Windows flatlib const.LIST_FIXED_STARS 67-item source roster.
//! All longitudes are *calculated* for the native birth JD by Swiss fixstar_ut,
//! never replaced with static J2000 constants. Names/magnitudes are immutable
//! original flatlib source metadata; 67 entries preserve two repeated IDs.
use horosa_ephe as ephemeris;
use horosa_ephe::chart_parameters;
use serde_json::{json,Value};
use std::collections::HashMap;
const ROSTER:[(&str,&str,&str,f64);67]=[
 ("Algenib","壁宿一","Algenib,gaPeg",2.84),
 ("Alpheratz","壁宿二","Alpheratz,alAnd",2.06),
 ("Zaur","天苑一","Zaurak,gaEri",2.94),
 ("Algol","大陵五","Algol,bePer",2.12),
 ("Alcyone","昴宿六","Alcyone,etTau",2.87),
 ("Alcyone","昴宿六","Alcyone,etTau",2.87),
 ("Aldebaran","毕宿五","Aldebaran,alTau",0.86),
 ("Rigel","参宿七","Rigel,beOri",0.13),
 ("Capella","五车二","Capella,alAur",0.08),
 ("Betelgeuse","参宿四","Betelgeuse,alOri",0.42),
 ("Sirius","天狼星","Sirius,alCMa",-1.46),
 ("Canopus","老人星","Canopus,alCar",-0.74),
 ("Castor","北河二","Castor,alGem",1.58),
 ("Pollux","北河三","Pollux,beGem",1.14),
 ("Procyon","南河三","Procyon,alCMi",0.37),
 ("Asellus Borealis","鬼宿三","Asellus Borealis,gaCnc",4.652),
 ("Asellus Australis","鬼宿四","Asellus Australis,deCnc",3.94),
 ("Alphard","星宿一","Alphard,alHya",1.97),
 ("Regulus","狮心轩辕十四","Regulus,alLeo",1.4),
 ("Denebola","五帝座一","Denebola,beLeo",2.13),
 ("Algorab","轸宿三","Algorab,deCrv",2.94),
 ("Spica","角宿一","Spica,alVir",0.97),
 ("Arcturus","大角","Arcturus,alBoo",-0.05),
 ("Alphecca","贯索四","Alphecca,alCrB",2.24),
 ("Zuben Eshamali","氐宿四","Zubeneshamali,beLib",2.62),
 ("Unuk Alhai","蜀","Unukalhai,alSer",2.63),
 ("Agena","马腹一","Agena,beCen",0.6),
 ("Rigel Kentaurus","南門二","Rigel Kentaurus,alCen",-0.1),
 ("Antares","蝎心心宿二","Antares,alSco",0.91),
 ("Lesath","尾宿九","Lesath,upSco",2.7),
 ("Vega","织女星","Vega,alLyr",0.03),
 ("Altair","牛郎星","Altair,alAql",0.76),
 ("Deneb Algedi","垒壁阵四","Deneb Algedi,deCap",2.83),
 ("Fomalhaut","北落师门","Fomalhaut,alPsA",1.16),
 ("Deneb","天津四","Deneb,alCyg",1.25),
 ("Achernar","水委一","Achernar,alEri",0.46),
 ("Alderamin","天鉤五","Alderamin,alCep",2.46),
 ("Andromeda","仙女星雲","Andromeda Galaxy,M31",3.44),
 ("Alrischa","外屏七","Alrischa,alPsc",3.82),
 ("Mirach","奎宿九","Mirach,beAnd",2.05),
 ("Almac","天大將軍一","Almac,ga-1And",2.1),
 ("Alnath","五車五","Alnath,beTau",1.65),
 ("Alnilam","參宿二","Alnilam,epOri",1.69),
 ("Menkalinan","五车三","Menkalinan,beAur",1.9),
 ("Murzim","軍市一","Murzim,beCMa",1.97),
 ("Alhena","井宿三","Alhena,gaGem",1.92),
 ("Wasat","天樽二","Wasat,deGem",3.53),
 ("Adara","弧矢七","Adara,epCMa",1.5),
 ("Wezen","弧矢一","Wezen,deCMa",1.84),
 ("Kochab","帝星，北极二","Kochab,beUMi",2.08),
 ("Acubens","柳宿增三","Acubens,alCnc",4.249),
 ("Suhail","天社","Suhail Hadar,zePup",2.25),
 ("Avior","海石一","Avior,epCar",1.953),
 ("Vindemiatrix","东次將","Vindemiatrix,epVir",2.79),
 ("Miaplacidus","南船五","Miaplacidus,beCar",1.69),
 ("Gacrux","十字架一","Gacrux,gaCru",1.64),
 ("Acrux","十字架二","Acrux,alCru",0.81),
 ("Unuk Alhai","蜀","Unukalhai,alSer",2.63),
 ("Ras Alhague","侯","Rasalhague,alOph",2.07),
 ("Shaula","尾宿八","Shaula,laSco",1.62),
 ("Sargas","尾宿五","Sargas,thSco",1.862),
 ("Apex","太陽奔赴点","Apex,Apex",999.99),
 ("Kaus Australis","箕宿三","Kaus Australis,epSgr",1.85),
 ("Peacock","孔雀十一","Peacock,alPav",1.918),
 ("Alnair","鶴一","Alnair,alGru",1.71),
 ("Nashira","壁垒阵三","Nashira,gaCap",3.67),
 ("Skat","羽林军二六","Skat,deAqr",3.28)
];
const OBJECTS:[&str;27]=[
 "Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus",
 "Neptune","Pluto","Chiron","North Node","South Node","Syzygy",
 "Pars Fortuna","Dark Moon","Purple Clouds","Pholus","Ceres","Pallas",
 "Juno","Vesta","Intp_Apog","Intp_Perg","MoonSun","SaturnMars","JupiterVenus"
];
const ANGLES:[&str;4]=["Asc","MC","Desc","IC"];
fn norm(x:f64)->f64{x.rem_euclid(360.)}
fn orb_for_magnitude(mag:f64)->f64{
 if mag<2.{7.5}else if mag<3.{5.5}else if mag<4.{3.5}
 else if mag<5.{1.5}else{0.5}
}
pub fn generate(chart:&Value,q:&Value)->Result<(Value,Value),String>{
 let jd=chart["chart"]["date"]["jd"].as_f64().ok_or("源命盘缺真实儒略日")?;
 let sidereal=chart_parameters::is_sidereal(q);
 let (_,mode)=chart_parameters::ayanamsa(q);
 let session=ephemeris::EphemerisSession::new(if sidereal{Some(mode)}else{None})?;
 let flags=ephemeris::SWIEPH|ephemeris::SPEED|
    if sidereal{ephemeris::SIDEREAL}else{0};
 let tropical_offset=if sidereal{session.apparent_ayanamsa(jd,flags)?}else{0.};
 let south=crate::western_objects::source_truthy(q.get("southchart")) &&
  chart["chart"]["geo"]["lat"].as_f64().unwrap_or(0.)<0.;
 let longitude=chart["chart"]["geo"]["lon"].as_f64().unwrap_or(0.);
 let latitude=chart["chart"]["geo"]["lat"].as_f64().unwrap_or(0.);
 let star_orb=q.get("starOrb").and_then(|v|v.as_f64().or_else(||
     v.as_str().and_then(|s|s.parse().ok()))).unwrap_or(1.);
 if !(0. ..=30.).contains(&star_orb)||!star_orb.is_finite(){
  return Err("原版恒星平轨必须为0–30度".into());
 }
 let by_mag=q["starOrbMode"]=="byMagnitude";
 let mut unique=HashMap::<&str,Value>::new();
 // Source chart.getFixedStars stores each ID only once in FixedStarList,
 // whereas PerChart.getFixedStars iterates the original 67-item list.
 for &(id,cn,source_mag,mag) in &ROSTER{
  if unique.contains_key(id){continue;}
  let pos=session.fixed_star(jd,id,flags)?;
  let eq=session.fixed_star(jd,id,(flags & !ephemeris::SIDEREAL)|ephemeris::EQUATORIAL)?;
  let hor=session.horizontal(jd,longitude,latitude,150.,norm(pos[0]+tropical_offset),pos[1]);
  let display_lon=norm(pos[0]+if south{180.}else{0.});
  let (name,within)=crate::astro_engine::get_sign_name(display_lon);
  unique.insert(id,json!({"id":id,"type":"Fixed Star","name":cn,
   "lon":display_lon,"lat":pos[1],"ra":eq[0],"decl":eq[1],
   "sign":name,"signlon":within,"mag":[mag,source_mag],
   "azimuth":hor[0],"altitudeTrue":hor[1],"altitudeAppa":hor[2]}));
 }
 let fixed=ROSTER.iter().map(|(id,_,_,_)|unique[*id].clone()).collect::<Vec<_>>();
 let objects=chart["chart"]["objects"].as_array().ok_or("原生星体不存在")?;
 let requested=q.get("objlists").and_then(Value::as_array);
 let selected=if let Some(ids)=requested{
  ids.iter().filter_map(Value::as_str).collect::<Vec<_>>()
 }else{OBJECTS.to_vec()};
 let traditional=crate::western_objects::source_truthy(q.get("tradition"));
 let mut rows=Vec::new();
 let mut items=if traditional{
  // Original tradition branch uses const.LIST_OBJECTS_TRADITIONAL.
  vec!["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"]
 }else{selected};
 items.extend_from_slice(&ANGLES);
 for id in items{
  let Some(point)=objects.iter().find(|obj|obj["id"]==id)else{continue};
  let Some(lon)=point["lon"].as_f64()else{continue};
  let mut contacts=Vec::new();
  let mut seen=std::collections::HashSet::new();
  for (star,_,_,mag) in ROSTER{
   if !seen.insert(star){continue;}
   let source=&unique[star];
   let slon=source["lon"].as_f64().unwrap();
   let delta=norm(lon-slon).min(norm(slon-lon));
   let orb=if by_mag{orb_for_magnitude(mag)}else{star_orb};
   if delta<orb{
    contacts.push(json!([star,source["sign"],source["signlon"],delta,source["name"]]));
   }
  }
  rows.push(json!({"id":id,"stars":contacts}));
 }
 Ok((json!(rows),json!(fixed)))
}

#[cfg(test)]
mod v314_tests {
 use super::*;

 #[test]
 fn derived_stars_use_physical_sky_in_both_zodiac_frames() {
  let fixture:Value=serde_json::from_str(include_str!("../test-data/coordinates-v314.json")).unwrap();
  let mut errors=Vec::new();
  for case in fixture["cases"].as_array().unwrap(){
   let case_id=case["id"].as_str().unwrap();
   let chart=crate::astro_engine::compute_western_chart(&case["params"]).unwrap();
   let (_,actual)=generate(&chart,&case["params"]).unwrap();
   let actual=actual.as_array().unwrap();
   let expected=case["fixedStars"].as_array().unwrap();
   assert_eq!(actual.len(),expected.len(),"{case_id} count");
   for (found,star) in actual.iter().zip(expected){
    let id=star["id"].as_str().unwrap();
    assert_eq!(found["id"],id,"{case_id} order");
    for key in ["lon","lat","ra","decl","azimuth","altitudeTrue"]{
     let a=found[key].as_f64().unwrap();
     let e=star[key].as_f64().unwrap();
     let delta=if ["lon","ra","azimuth"].contains(&key){
      ((a-e+180.).rem_euclid(360.)-180.).abs()
     }else{(a-e).abs()};
     if delta>0.00002{errors.push(format!("{case_id} {id}.{key}: {a} vs {e}"));}
    }
   }
  }
  assert!(errors.is_empty(),"{}",errors.join("\n"));
 }
}
