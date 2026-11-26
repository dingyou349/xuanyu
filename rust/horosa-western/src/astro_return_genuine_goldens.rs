//! Genuine Windows source PerChart + dateSolarReturn / dateLunarReturn and
//! PerPredict._hellenisticSrDate executable Swiss independent reference.
//! Source returns terminate at 0.0003 degree; native tight-root expected
//! within that source error budget, not a false exact bit-for-bit JD match.
use super::*;
use serde_json::json;
#[test]
fn windows_source_real_twice_in_one_calendar_month_lunar_return_goldens(){
 // Actually executed unmodified Windows PerPredict.getLunarReturn on
 // a 1991-08-21 14:30 Shanghai natal chart, target September 2025.
 // Windows original first and second dates/JDs independently computed by
 // original Python PerChart, PerPredict and flatlib Datetime.
 let mut base=json!({"date":"1991/08/21","time":"14:30:00",
    "zone":"+08:00","lat":"31N14","lon":"121E28","hsys":1,
    "returnType":"lunar","targetDate":"2025/09/01"});
 let result=compute(&base).unwrap();
 let first=result["jd"].as_f64().unwrap();
 let second=&result["secondReturn"];
 assert!(second.is_object(),"September 2025 original has TWO lunar returns");
 assert_eq!(result["date"],"2025-09-03");
 assert_eq!(second["date"],"2025-09-30");
 for (actual,jd,label) in [(first,2460921.5559490738,"first"),
  (second["jd"].as_f64().unwrap(),2460948.915069444,"second")]{
  assert!((actual-jd).abs()*86400.0 < 30.0,
   "{label}: Windows native lunar source moment delta seconds {}",
   (actual-jd).abs()*86400.0);
 }
 assert_eq!(second["returnParams"]["date"],"2025-09-30");
 assert!(second["residual"].as_f64().is_some_and(|x| x<0.00001));
 assert!(second["jd"].as_f64().unwrap()>first);
 base["targetDate"]=json!("2025/10/01");
 let oct=compute(&base).unwrap();
 assert!(oct["secondReturn"].is_null(),
   "original October return has only one same-month crossing");
 assert_eq!(oct["date"],"2025-10-28");
}

#[test]
fn nine_independent_windows_original_solar_lunar_and_hellenistic_goldens(){
 for (label,date,time,zone,lat,lon,kind,target,return_zone,sid,variant,source) in [
 ("beijing_solar","1990/03/15","12:30:00","+08:00","39N54","116E28","solar","2025/01/01","+08:00",false,"precise",2460749.1754849977),
 ("beijing_lunar","1990/03/15","12:30:00","+08:00","39N54","116E28","lunar","2025/02/01","+08:00",false,"precise",2460725.023064309),
 ("southern_solar","2024/04/05","05:06:00","-08:00","57S52","124W46","solar","2026/01/01","+11:00",false,"precise",2461136.5310414173),
 ("southern_lunar","2024/04/05","05:06:00","-08:00","57S52","124W46","lunar","2026/02/01","+11:00",false,"precise",2461089.177511503),
 ("fagan_solar","1990/03/15","12:30:00","+08:00","39N54","116E28","solar","2025/01/01","+08:00",true,"precise",2460748.77671173),
 ("fagan_lunar","1990/03/15","12:30:00","+08:00","39N54","116E28","lunar","2025/02/01","+08:00",true,"precise",2460724.9893477093),
 ("beijing_hellenistic","1990/03/15","12:30:00","+08:00","39N54","116E28","solar","2025/01/01","+08:00",false,"hellenistic",2460752.3224411616),
 ("southern_hellenistic","2024/04/05","05:06:00","-08:00","57S52","124W46","solar","2026/01/01","+11:00",false,"hellenistic",2461143.960536968),
 ("fagan_hellenistic","1990/03/15","12:30:00","+08:00","39N54","116E28","solar","2025/01/01","+08:00",true,"hellenistic",2460752.288805989),
 ]{
  let mut q=json!({"date":date,"time":time,"zone":zone,"lat":lat,"lon":lon,"hsys":1,
   "returnType":kind,"targetDate":target,"returnZone":return_zone,"solarReturnVariant":variant});
  if sid {q["zodiacal"]=json!(1);q["siderealAyanamsa"]=json!("fagan_bradley");}
  let v=compute(&q).unwrap();
  let actual=v["jd"].as_f64().unwrap();
  let delta_s=(actual-source).abs()*86400.0;
  let tolerance_s=if kind=="solar"{30.0}else{5.0};
  assert!(delta_s<tolerance_s,"{label}: Windows source vs native root difference {delta_s:.4} seconds exceeds original 0.0003 degree allowance");
  assert!(v["residual"].as_f64().is_some_and(|x|x<1e-5),"{label}: verified original source mode residual");
  let rendered=v["renderedReturnLongitude"].as_f64().unwrap();
  let search=v["returnLongitude"].as_f64().unwrap();
  if sid {
   assert_eq!(v["searchAyanamsa"],"lahiri");
   assert!((signed(rendered-search)).abs()>0.8,"{label}: sidereal user's chart and original legacy search must remain distinct");
   assert_eq!(v["returnParams"]["siderealAyanamsa"],"fagan_bradley");
  } else {
   assert!((signed(rendered-search)).abs()<1e-9,"{label}: tropical selected/displayed longitude");
  }
 }
}
