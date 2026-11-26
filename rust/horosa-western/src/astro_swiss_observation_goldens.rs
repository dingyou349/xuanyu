//! Independently executed UNMODIFIED Windows astroextra.py:calc_eclipses,
//! calc_rise_set and calc_phenomena; Python pyswisseph2.10.3.2.
use super::*;
use super::swiss_events_source::observations;
use serde_json::json;
#[test]
fn original_python_2024_spring_two_eclipses_maximum_and_exact_syzygy(){
 let mut p=json!({"startDate":"2024/03/01","endDate":"2024/05/01",
  "zone":"+08:00","startTime":"00:00:00","endTime":"00:00:00",
  "planets":["Sun","Moon"],"eclipseTimeMode":"max"});
 for (mode,lunar_jd,solar_jd) in [
    ("max",2460394.8006088505,2460409.2620413844),
    ("syzygy",2460394.7918951744,2460409.2644867636)
 ]{
  p["eclipseTimeMode"]=json!(mode);
  let r=observations(&p).unwrap();
  assert_eq!(r["eclipseTimeMode"],mode);
  let x=r["eclipses"].as_array().unwrap();
  assert_eq!(x.len(),2,"Windows lunar + solar eclipses 2024 spring {mode}");
  assert_eq!(x[0]["type"],"lunar_eclipse");
  assert_eq!(x[0]["eclipseType"],"penumbral");
  assert_eq!(x[0]["body"],"Moon");
  assert!((x[0]["jd"].as_f64().unwrap()-lunar_jd).abs()*86400. < 0.2);
  assert_eq!(x[0]["magnitude"],0.);
  assert_eq!(x[0]["digit"],0.);
  assert_eq!(x[0]["band"],"小");
  assert_eq!(x[1]["type"],"solar_eclipse");
  assert_eq!(x[1]["eclipseType"],"total");
  assert_eq!(x[1]["body"],"Sun");
  assert!((x[1]["jd"].as_f64().unwrap()-solar_jd).abs()*86400. < 0.2);
  assert_eq!(x[1]["digit"],12.3);
  assert_eq!(x[1]["band"],"全");
  assert!((x[1]["magnitude"].as_f64().unwrap()-1.0284637080919734).abs()<0.00001);
  // Windows magnitude and longitude always refer to actual eclipse
  // maximum, even in syzygy display-time mode.
  assert!((x[1]["lon"].as_f64().unwrap()-19.398036659246074).abs()<0.00001);
 }
}
#[test]
fn original_python_beijing_2024_04_08_sun_moon_mercury_venus_rise_set_transits(){
 let q=json!({"startDate":"2024/04/08","endDate":"2024/04/09",
  "zone":"+08:00","startTime":"00:00:00","endTime":"00:00:00",
  "lat":"39N54","lon":"116E24","altitude":50.,"includeRiseSet":true,
  "planets":["Sun","Moon","Mercury","Venus"]});
 let rows=observations(&q).unwrap();
 let r=rows["riseSet"].as_array().unwrap();
 assert_eq!(r.len(),4);
 let original=[
  ("Sun",2460408.40774062,2460407.94785998,2460407.6781016323,2460408.178005272),
  ("Moon",2460408.3939624685,2460407.874498225,2460407.621045063,2460408.1387437386),
  ("Mercury",2460408.4104334563,2460407.9767285315,2460407.695434053,2460408.19340752),
  ("Venus",2460408.3885638597,2460407.892030891,2460407.6403742274,2460408.140579807)
 ];
 for (i,(name,rise,set,upper,lower)) in original.into_iter().enumerate(){
  assert_eq!(r[i]["body"],name);
  for (key,jd) in [("rise",rise),("set",set),("upperTransit",upper),("lowerTransit",lower)]{
    let got=r[i][key]["jd"].as_f64().expect("no synthetic rise error");
    assert!((got-jd).abs()*86400.<0.25,"{name} {key} source Swiss real JD delta {}s",(got-jd)*86400.);
    assert_eq!(r[i][key]["retflag"],0);
  }
 }
}
#[test]
fn original_python_swiss_pheno_apparent_magnitudes_and_illuminated_fraction(){
 let q=json!({"startDate":"2024/04/08","endDate":"2024/04/09",
  "zone":"+08:00","planets":["Sun","Moon","Mercury","Venus","Jupiter"]});
 let rows=observations(&q).unwrap();
 let obs=rows["phenomena"].as_array().unwrap();
 let original=[
  ("Sun",0.,0.,0.,0.5325007687403674,-26.85741108336385),
  ("Moon",164.47929011427394,0.018233102285563962,15.483777764268927,0.5548437342711675,-4.727595437976383),
  ("Mercury",160.17346340239945,0.029638109380213273,7.737696727198029,0.0030229094034079575,4.158184809632948),
  ("Venus",21.298130645087813,0.9658515393344602,15.303681207086395,0.0028204887553238,-3.8760485466578354),
  ("Jupiter",5.826938602983639,0.9974165427497534,30.491861107906363,0.009165630885818024,-2.0458399136395355)
 ];
 for (i,(name,phase_angle,phase,elongation,diameter,magnitude)) in original.into_iter().enumerate(){
  let got=&obs[i];
  assert_eq!(got["body"],name);
  for (key,expected) in [("phaseAngle",phase_angle),("phase",phase),
   ("elongation",elongation),("apparentDiameter",diameter),("magnitude",magnitude)]{
   assert!((got[key].as_f64().unwrap()-expected).abs()<0.00001,
     "{name} {key} Windows source value={expected}");
  }
 }
}
#[test]
fn unselected_real_observer_and_illegal_eclipse_mode_are_not_silently_faked(){
 let mut q=json!({"startDate":"2024/04/08","endDate":"2024/04/09",
  "zone":"+08:00","planets":["Sun"],"includeRiseSet":true});
 assert!(observations(&q).unwrap_err().contains("经纬度"));
 q["includeRiseSet"]=json!(false);
 q["eclipseTimeMode"]=json!("invalid");
 assert!(observations(&q).unwrap_err().contains("口径"));
}
