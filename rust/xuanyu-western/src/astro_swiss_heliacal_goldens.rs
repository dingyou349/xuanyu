//! Independent UNMODIFIED Windows astrostudy.astroextra.calc_heliacal with
//! Python swisseph 2.10.3.2, plus Python swe.heliacal_ut custom atmosphere.
use super::*;
use super::swiss_events_source::observations;
use serde_json::json;
fn base()->Value{
 json!({"startDate":"2024/04/08","endDate":"2024/04/09",
  "startTime":"00:00:00","endTime":"00:00:00",
  "zone":"+08:00","lat":"39N54","lon":"116E24","altitude":50,
  "includeHeliacal":true,
  "planets":["Venus","Mercury","Jupiter","Mars","Saturn","Sun"]})
}
#[test]
fn original_windows_all_five_classical_heliacal_first_last_visibility_goldens(){
 let r=observations(&base()).unwrap();
 let rows=r["heliacal"].as_array().unwrap();
 assert_eq!(rows.len(),5,"source skips Sun/non-visible candidates");
 assert_eq!(r["heliacalParameters"]["flags"],"SWIEPH|HELFLAG_HIGH_PRECISION");
 assert_eq!(r["heliacalParameters"]["atmosphere"]["pressure"],1013.25);
 assert_eq!(r["heliacalParameters"]["atmosphere"]["temperature"],15.);
 assert_eq!(r["heliacalParameters"]["atmosphere"]["humidity"],40.);
 assert_eq!(r["heliacalParameters"]["atmosphere"]["extinction"],0.25);
 assert_eq!(r["heliacalParameters"]["observer"]["age"],36.);
 assert_eq!(r["heliacalParameters"]["observer"]["snellen"],1.);
 for (name,rising,setting) in [
  ("Venus",2460758.404633944,2460753.9467989192),
  ("Mercury",2460554.363420308,2460509.016358949),
  ("Jupiter",2460473.335568022,2460431.9833812374),
  ("Mars",2461193.326824998,2460915.9866730766),
  ("Saturn",2460413.3654969,2460726.947501011),
 ]{
  let item=rows.iter().find(|x|x["body"]==name).unwrap();
  for (key,expected) in [("rising",rising),("setting",setting)]{
   let found=item[key]["jd"].as_f64().expect("Swiss genuine high-precision heliacal time");
   assert!((found-expected).abs()*86400.<0.6,
    "{name} {key} original Windows Python discrepancy {} seconds",
    (found-expected).abs()*86400.);
   assert!(item[key]["datetime"].as_str().unwrap().len()>12);
   assert!(item[key]["visibilityOptimum"]["jd"].as_f64().unwrap()>found,
    "{name} {key} Swiss optically optimal moment must not be made up");
   assert!(item[key]["visibilityEnd"]["jd"].as_f64().unwrap()>
     item[key]["visibilityOptimum"]["jd"].as_f64().unwrap());
  }
 }
}
#[test]
fn python_swiss_custom_atmo_observer_venus_full_three_stage_visibility_window(){
 let mut p=base();
 p["planets"]=json!(["Venus"]);
 p["heliacalAtmosphere"]=json!({"pressure":950.,"temperature":8.,
    "humidity":60.,"extinction":0.3});
 p["heliacalObserver"]=json!({"age":50.,"snellen":0.8});
 let r=observations(&p).unwrap();
 let item=&r["heliacal"][0];
 assert_eq!(r["heliacalParameters"]["atmosphere"]["pressure"],950.);
 assert_eq!(r["heliacalParameters"]["observer"]["snellen"],0.8);
 for (name,first,optimum,end) in [
 ("rising",2460760.4001648664,2460760.4030699576,2460760.4066116232),
 ("setting",2460752.9475889616,2460752.9526815526,2460752.957762569)
 ]{
  for (field,expected) in [("jd",first),("visibilityOptimum",optimum),
    ("visibilityEnd",end)]{
   let value=if field=="jd"{item[name]["jd"].as_f64().unwrap()}
     else{item[name][field]["jd"].as_f64().unwrap()};
   assert!((value-expected).abs()*86400.<0.6,
     "independent Python custom atmosphere {name} {field} delta {} sec",
      (value-expected).abs()*86400.);
  }
 }
}
#[test]
fn original_polar_latitude_and_missing_observer_errors_not_faked(){
 let mut q=base();
 q["planets"]=json!(["Venus"]);
 q["lat"]=json!("89N00");
 let out=observations(&q).unwrap();
 assert!((out["heliacal"][0]["rising"]["jd"].as_f64().unwrap()
   -2460749.8357804036).abs()*86400.<0.6);
 assert!((out["heliacal"][0]["setting"]["jd"].as_f64().unwrap()
   -2460750.969738984).abs()*86400.<0.6);
 q.as_object_mut().unwrap().remove("lat");
 assert!(observations(&q).unwrap_err().contains("经纬度"));
 q["lat"]=json!("39N54");
 q["heliacalAtmosphere"]=json!({"humidity":101});
 assert!(observations(&q).unwrap_err().contains("humidity"));
 q["heliacalAtmosphere"]=json!({});
 q["heliacalObserver"]=json!({"snellen":0});
 assert!(observations(&q).unwrap_err().contains("snellen"));
}
