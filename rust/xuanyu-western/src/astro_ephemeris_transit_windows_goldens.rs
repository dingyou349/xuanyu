//! Executed Windows astrostudy.astroextra.py reference data from actual
//! CPython3.11 + source flatlib-ctrad2 + pyswisseph 2.10.3.2.
use super::*;
use serde_json::json;
#[test]
fn real_windows_daily_april_2024_all_thirty_days_independent_swiss_goldens(){
 let data=monthly_positions(&json!({"year":2024,"month":4,
   "zone":"+08:00","startTime":"12:00:00","sampling":"daily"})).unwrap();
 let rows=data["rows"].as_array().unwrap();
 assert_eq!(data["returnedDays"],30);
 assert_eq!(rows.len(),30);
 assert_eq!(rows[0]["date"],"2024-04-01");
 assert_eq!(rows[29]["date"],"2024-04-30");
 // Python source calc_daily_positions: real noon local Sun/Mercury
 // fields checked at source-produced dates 1/2/5/15/25/30.
 for (idx,jd,sun,mercury,mspeed) in [
   (0,2460401.6666666665,11.916867877601621,27.184210648419338,0.09086816997740164),
   (1,2460402.6666666665,12.903486718803004,27.21522610099769,-0.028240744635815364),
   (4,2460405.6666666665,15.860396184527106,26.627159431606085,-0.3541143478616041),
   (14,2460415.6666666665,25.681719574914933,20.14804673047896,-0.7173011754936311),
   (24,2460425.6666666665,35.443011412032845,15.986929403661543,-0.03086985019385395),
   (29,2460430.6666666665,40.3042032399642,16.847114108685734,0.36721053381103014),
 ] {
  let r=&rows[idx];
  assert!((r["jd"].as_f64().unwrap()-jd).abs()<1e-9);
  assert_eq!(r["positions"].as_array().unwrap().len(),10);
  assert!((r["positions"][0]["lon"].as_f64().unwrap()-sun).abs()<1e-6,
      "Windows Sun day {}",idx+1);
  assert!((r["positions"][2]["lon"].as_f64().unwrap()-mercury).abs()<1e-6,
      "Windows Mercury day {}",idx+1);
  assert!((r["positions"][2]["speed"].as_f64().unwrap()-mspeed).abs()<1e-6);
  assert_eq!(r["positions"][2]["retrograde"],mspeed<0.0);
 }
 let mut q=json!({"year":2024,"month":4,"zone":"+08:00",
   "startTime":"12:00:00","sampling":"sampled"});
 let sparse=monthly_positions(&q).unwrap();
 assert_eq!(sparse["returnedDays"],7);
 assert_eq!(sparse["rows"][1]["date"],"2024-04-05");
 assert_eq!(sparse["rows"][1]["positions"][2]["lon"],rows[4]["positions"][2]["lon"]);
 q["month"]=json!(2);
 assert_eq!(monthly_positions(&q).unwrap()["returnedDays"],6);
 q["sampling"]=json!("daily");
 assert_eq!(monthly_positions(&q).unwrap()["returnedDays"],29);
}
#[test]
fn original_perchart_2000_swiss_tropical_and_lahiri_sidereal_2024_transits(){
 // Python Windows original: PerChart natal 2000-01-01 12:00 Shanghai-zone,
 // PerChart moving 2024-04-05 18:15, hsys=3; original astroextra.chart_points
 // & aspects_between([Sun..Pluto],[Sun..Pluto,Asc,MC], major five, orb1.5).
 for (sid,expected,count,asc,mc,first_orb) in [
  (false,
   [16.11685867,329.41078944,26.53165182,0.32165919,340.45581901,
    48.31170172,344.09220009,51.0023304,358.06942553,301.92745622],
   11,11.1102958,275.99397146,0.053405651541709176),
  (true,
   [351.92223029,305.21616105,2.33702343,336.1270308,316.26119062,
    24.11707333,319.8975717,26.80770201,333.87479714,277.73282784],
   10,347.25708622,252.14076188,0.08528724358706086),
 ]{
  let mut q=json!({"date":"2000/01/01","time":"12:00:00","zone":"+08:00",
   "lat":"39N54","lon":"116E24","hsys":3,"targetDate":"2024/04/05",
   "targetTime":"18:15:00","orb":1.5});
  if sid {q["zodiacal"]=json!(1);q["siderealAyanamsa"]=json!("lahiri");}
  let r=transits_original(&q).unwrap();
  let moving=r["positions"].as_array().unwrap();
  assert_eq!(moving.len(),28);
  assert_eq!(r["natal"].as_array().unwrap().len(),28);
  assert_eq!(r["zodiacal"],if sid {"Sidereal"}else{"Tropical"});
  let main=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
      "Uranus","Neptune","Pluto"];
  for (id,e) in main.iter().zip(expected){
    let lon=moving.iter().find(|x|x["id"]==*id).unwrap()["lon"].as_f64().unwrap();
    assert!((lon-e).abs()<0.0001,"{id} sid={sid}: original PerChart lon {e}, got {lon}");
  }
  for (id,e) in [("Asc",asc),("MC",mc)]{
    let lon=r["natal"].as_array().unwrap().iter()
      .find(|x|x["id"]==id).unwrap()["lon"].as_f64().unwrap();
    assert!((lon-e).abs()<0.0001,"{id} sid={sid}: original PerChart natal");
  }
  let contacts=r["aspectsToNatal"].as_array().unwrap();
  assert_eq!(contacts.len(),count,"original 12 canonical contact roster sid={sid}");
  assert!((contacts[0]["orb"].as_f64().unwrap()-first_orb).abs()<0.0001);
 }
}
#[test]
fn transit_original_accepts_explicit_nondefault_aspects_but_rejects_empty_or_invalid(){
 let q=json!({"date":"2000/01/01","time":"12:00:00","zone":"+08:00",
  "lat":"39N54","lon":"116E24","hsys":3,"targetDate":"2024/04/05",
  "targetTime":"18:15:00","orb":1.5,"aspects":[45,135]});
 let out=transits_original(&q).unwrap();
 assert_eq!(out["aspects"],json!([45.,135.]));
 assert!(out["aspectsToNatal"].as_array().unwrap().iter()
   .all(|v|v["aspect"].as_f64().is_some_and(|angle|angle==45.||angle==135.)));
 let mut bad=q.clone();
 bad["aspects"]=json!([]);
 assert!(transits_original(&bad).is_err());
 bad["aspects"]=json!([181.0]);
 assert!(transits_original(&bad).is_err());
}
