//! Actual Windows Python 3.11 astrostudy.astroextra.py source output,
//! pyswisseph 2.10.3.2 and flatlib-ctrad2 0.2.3.post3.
//! Independent event-root timestamps: 2024 Apr local Asia/Shanghai zone.
use super::*;
use super::swiss_events_source::{events,transit_window};
use serde_json::json;
#[test]
fn windows_2024_april_all_15_ingresses_2_mercury_stations_4_phases(){
 let p=json!({"startDate":"2024/04/01","endDate":"2024/05/01",
  "startTime":"00:00:00","endTime":"00:00:00","zone":"+08:00",
  "planets":["Sun","Moon","Mercury"]});
 let r=events(&p).unwrap();
 let rows=r["ingresses"].as_array().unwrap();
 let expected=[
 ("Moon","Capricorn",2460401.67030469),
 ("Moon","Aquarius",2460403.88042563),
 ("Moon","Pisces",2460405.96711661),
 ("Moon","Aries",2460407.97553133),
 ("Moon","Taurus",2460409.97450026),
 ("Moon","Gemini",2460412.04058695),
 ("Moon","Cancer",2460414.23950789),
 ("Moon","Leo",2460416.59998131),
 ("Moon","Virgo",2460419.09056631),
 ("Sun","Taurus",2460420.08316643),
 ("Moon","Libra",2460421.63074893),
 ("Moon","Scorpio",2460424.13878078),
 ("Moon","Sagittarius",2460426.56736636),
 ("Moon","Capricorn",2460428.90102571),
 ("Moon","Aquarius",2460431.13859061)];
 assert_eq!(rows.len(),expected.len(),"all real Python original ingresses");
 for (i,(body,sign,jd)) in expected.into_iter().enumerate(){
  assert_eq!(rows[i]["body"],body);
  assert_eq!(rows[i]["toSign"],sign);
  assert!((rows[i]["jd"].as_f64().unwrap()-jd).abs()<1e-7,
   "original Python ingress item {i}");
 }
 let stations=r["stations"].as_array().unwrap();
 assert_eq!(stations.len(),2,"original Mercury Apr station both retro and direct");
 // v3.15.0 calc_stations for the same input and window.
 for (i,(body,dir,jd,lon,datetime,speed)) in [
  ("Mercury","Retrograde",2460402.4270833335,27.218618681139528,"2024-04-02 06:15:00",-4.1022754253914284e-05),
  ("Mercury","Direct",2460426.0375,15.981207502224498,"2024-04-25 20:54:00",-7.667503495481157e-06)] .into_iter().enumerate(){
  assert_eq!(stations[i]["body"],body);
  assert_eq!(stations[i]["direction"],dir);
  assert_eq!(stations[i]["datetime"],datetime);
  assert!((stations[i]["jd"].as_f64().unwrap()-jd).abs()<1e-7);
  assert!((stations[i]["lon"].as_f64().unwrap()-lon).abs()<0.00002);
  assert!((stations[i]["speed"].as_f64().unwrap()-speed).abs()<1e-8);
 }
 let phases=r["lunarPhases"].as_array().unwrap();
 assert_eq!(phases.len(),4);
 for (i,(phase,jd,moon,sun)) in [
  ("Last Quarter",2460402.63523057,282.87247874,12.87247865),
  ("New Moon",2460409.26448675,19.40044029,19.40044041),
  ("First Quarter",2460416.30077743,116.30247999,26.30247986),
  ("Full Moon",2460424.49234831,214.2996134,34.29961354)].into_iter().enumerate(){
  assert_eq!(phases[i]["phase"],phase);
  assert!((phases[i]["jd"].as_f64().unwrap()-jd).abs()<1e-7);
  assert!((phases[i]["moonLon"].as_f64().unwrap()-moon).abs()<0.00002);
  assert!((phases[i]["sunLon"].as_f64().unwrap()-sun).abs()<0.00002);
 }
 assert_eq!(r["limits"]["rangeTruncated"],false);
}
#[test]
fn original_12_day_transit_crossings_are_globally_sorted_then_limit_six(){
 let base=json!({"date":"2000/01/01","time":"12:00:00",
  "zone":"+08:00","lat":"39N54","lon":"116E24","hsys":3,
  "startDate":"2024/04/01","endDate":"2024/04/13",
  "startTime":"00:00:00","endTime":"00:00:00",
  "planets":["Moon","Mercury"],"natalPoints":["Sun","Moon","Asc"],
  "aspects":[0,60,90,120,180],"maxHits":6});
 let r=transit_window(&base).unwrap();
 assert_eq!(r["params"]["limits"]["transitTotal"],12);
 assert_eq!(r["params"]["limits"]["transitTruncated"],true);
 assert_eq!(r["params"]["limits"]["transitLimit"],6);
 let hits=r["transitAspects"].as_array().unwrap();
 assert_eq!(hits.len(),6);
 for (i,(body,natal,aspect,jd,lon)) in [
 ("Moon","Moon",60.,2460402.370563614,279.30803511),
 ("Moon","Sun",0.,2460402.424261155,280.02911289),
 ("Moon","Asc",90.,2460402.504626738,281.11029574),
 ("Moon","Moon",90.,2460404.539588886,309.30803507),
 ("Moon","Asc",60.,2460404.665896165,311.11029579),
 ("Moon","Moon",120.,2460406.595744523,339.30803507)]
 .into_iter().enumerate(){
  assert_eq!(hits[i]["transitBody"],body);
  assert_eq!(hits[i]["natalPoint"],natal);
  assert_eq!(hits[i]["aspect"],aspect);
  assert!((hits[i]["jd"].as_f64().unwrap()-jd).abs()<1e-7,
   "original Python exact transit root {i}");
  assert!((hits[i]["lon"].as_f64().unwrap()-lon).abs()<0.0001);
 }
 let mut full=base.clone();
 full["maxHits"]=json!(100);
 let all=transit_window(&full).unwrap();
 assert_eq!(all["params"]["limits"]["transitTruncated"],false);
 assert_eq!(all["transitAspects"].as_array().unwrap().len(),12);
}
#[test]
fn original_window_range_limits_and_invalid_input_are_explicit(){
 let mut q=json!({"startDate":"2024/04/01","endDate":"2024/04/15",
  "zone":"+08:00","planets":["Mercury"]});
 let normal=events(&q).unwrap();
 assert_eq!(normal["limits"]["rangeTruncated"],false);
 q["endDate"]=json!("2027/04/15");
 assert_eq!(events(&q).unwrap()["limits"]["rangeTruncated"],true);
 q["endDate"]=json!("2024/03/01");
 assert!(events(&q).is_err());
 q["endDate"]=json!("2024/04/15");
 q["planets"]=json!(["Chiron"]);
 assert!(events(&q).is_err());
}
