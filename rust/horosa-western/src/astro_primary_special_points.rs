//! Windows perpredict.py:: _pdFixedStarPoints / _pdLotPoints:
//! explicit optional PD rosters only. The complete 67-star catalog is NOT
//! offered as 67 artificial promissors: the original filters exactly 15.
//! The original lots are read from the same calculated natal result, not
//! rebuilt using a one-size-fits-all Arc+Moon-Sun shortcut.
use super::{norm,Point};
use horosa_ephe::{EphemerisSession,SWIEPH,SPEED,SIDEREAL};
use serde_json::Value;

pub(super) const STARS:[&str;15]=[
 "Aldebaran","Regulus","Antares","Fomalhaut","Algol",
 "Alcyone","Capella","Sirius","Procyon","Algorab",
 "Spica","Arcturus","Alphecca","Vega","Deneb Algedi",
];
pub(super) fn requested(q:&Value,key:&str,item:&str)->bool{
 q[key].as_array().is_some_and(|items|
   items.iter().any(|x|x.as_str()==Some(item)))
}
pub(super) fn natal_lots(natal:&Value,prefix:&str)->Result<Vec<Point>,String>{
 let items=natal["lots"].as_array().ok_or(
  "原生本命缺少阿拉伯点全目录；拒绝以合成点代替".to_string())?;
 let mut points=vec![];
 for item in items {
  let (Some(id),Some(longitude))=(item["id"].as_str(),item["lon"].as_f64())
   else{continue};
  if id=="Pars Fortuna"||!longitude.is_finite(){continue;}
  points.push(Point{name:format!("{prefix}_{id}_0"),
   body:id.to_string(),lon:norm(longitude),lat:0.,is_angle:false});
 }
 if points.is_empty(){
  return Err("原生本命尚无可计算的附加阿拉伯点，不能生成虚假迫星".into());
 }
 Ok(points)
}
pub(super) fn fixed_stars(ep:&EphemerisSession,jd:f64,prefix:&str,
 southchart:bool,sidereal:bool)->Result<Vec<Point>,String>{
 let mut stars=vec![];
 let mut errors=vec![];
 for name in STARS{
  // Original PerChart.getFixedStars uses selected zodiacal flags.
  // The PD star roster is read from that natal fixed-star cache.
  match ep.fixed_star(jd,name,SWIEPH|SPEED|if sidereal{SIDEREAL}else{0}){
   Ok(geo)=>{
    let (lon,lat)=(geo[0],geo[1]);
    if lon.is_finite()&&lat.is_finite(){
     stars.push(Point{name:format!("{prefix}_{name}_0"),
       body:name.into(),lon:norm(lon+if southchart{180.}else{0.}),
       lat,is_angle:false});
    }
   },
   Err(reason)=>errors.push(reason),
  }
 }
 if stars.is_empty(){
  return Err(format!("Swiss 原版 15 恒星全不可用，拒绝伪造位置：{}",
   errors.first().map(String::as_str).unwrap_or("空目录")));
 }
 Ok(stars)
}
#[cfg(test)]
mod source_optional_rosters {
 use super::*;
 use serde_json::json;
 #[test]
 fn windows_pd_selected_15_stars_in_exact_roster_without_defaults(){
  assert_eq!(STARS.len(),15);
  assert_eq!(STARS[0],"Aldebaran");
  assert_eq!(STARS[14],"Deneb Algedi");
  let absent=json!({});
  assert!(!requested(&absent,"pdSignificators","Stars"));
  assert!(!requested(&absent,"pdPromissorTypes","lots"));
  let present=json!({"pdSignificators":["Stars","Lots"],"pdPromissorTypes":["stars","lots"]});
  assert!(requested(&present,"pdSignificators","Stars"));
  assert!(requested(&present,"pdSignificators","Lots"));
  assert!(requested(&present,"pdPromissorTypes","stars"));
 }
 #[test]
 fn original_33_lots_not_reduced_to_spirit_nor_fortune_duplicate(){
  let native=json!({"lots":[
   {"id":"Pars Fortuna","lon":10.},
   {"id":"Pars Spirit","lon":350.125,"lat":2.},
   {"id":"Pars Eros","lon":35.65},
   {"id":"Pars Father","lon":361.2}
  ]});
  let rows=natal_lots(&native,"LT").unwrap();
  assert_eq!(rows.len(),3);
  assert_eq!(rows[0].name,"LT_Pars Spirit_0");
  assert_eq!(rows[0].body,"Pars Spirit");
  assert_eq!(rows[0].lon,350.125);
  assert_eq!(rows[0].lat,0.0);
  assert!((rows[2].lon-1.2).abs()<1e-10);
  let sig=natal_lots(&native,"N").unwrap();
  assert_eq!(sig[1].name,"N_Pars Eros_0");
  assert!(natal_lots(&json!({"lots":[]}),"LT").is_err());
 }
}
