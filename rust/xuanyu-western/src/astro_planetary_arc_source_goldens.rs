//! Actual Windows source Python astrostudy.solararc.compute(chart, date, 1,
//! nodeRetrograde, arcSource), via original PerChart(1990-03-15 Beijing).
//! Seven natal source planets, both retrograde-node branches: these goldens
//! are independent Python process output, not Rust-generated test snapshots.
use super::*;
use serde_json::json;
fn natal()->Value{
 json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
     "lat":"39N54","lon":"116E28","hsys":3,"datetime":"2026-10-15 15:20:30",
     "dirZone":"+08:00","asporb":1.0,
     // Source Python retrieves the full PerChart roster independently;
     // partial UI-provided extras must NEVER trim its output.
     "natalObjects":[{"id":"Moon","lon":216.02148250084042}],
     "natalCusps":[],"natalLots":[]})
}
#[test]
fn original_seven_planetary_arc_sources_nine_real_python_outputs(){
 for (source,retro,arc,moon,asc,aspects) in [
  ("Sun",false,36.084306805,252.10578931,141.56672761,42),
  ("Sun",true,36.084306805,252.10578931,141.56672761,38),
  ("Moon",false,114.342650597,330.36413310,219.82507140,54),
  ("Moon",true,114.342650597,330.36413310,219.82507140,52),
  ("Mercury",false,56.596871245,272.61835375,162.07929205,41),
  ("Venus",false,36.356435283,252.37791778,141.83885608,51),
  ("Mars",false,27.279398579,243.30088108,132.76181938,41),
  ("Jupiter",false,3.949962189,219.97144469,109.43238299,50),
  ("Saturn",false,1.862227379,217.88370988,107.34464818,34),
 ]{
  let mut q=natal();
  q["arcSource"]=json!(source);
  q["nodeRetrograde"]=json!(retro);
  let result=planetary_arc_original(&q).unwrap();
  let actual=result["rotation"].as_f64().unwrap();
  assert!((actual-arc).abs()<0.0001,"{source} nodeRetrograde={retro} Windows Python true arc");
  assert_eq!(result["sourceYearLength"],json!(365.2421904));
  assert_eq!(result["arcSource"],source);
  assert_eq!(result["nodeRetrograde"],retro);
  let objs=result["chart"]["objects"].as_array().unwrap();
  assert_eq!(objs.len(),31,"{source} must not cut the source 31 objects to 10");
  assert_eq!(result["chart"]["houses"].as_array().unwrap().len(),12);
  assert_eq!(result["chart"]["lots"].as_array().unwrap().len(),33);
  let items=result["aspects"].as_array().unwrap();
  assert_eq!(items.len(),31,"original includes rows even without exact aspects");
  let actual_hits=items.iter().map(|r|r["objects"].as_array().unwrap().len()).sum::<usize>();
  assert_eq!(actual_hits,aspects,"{source} original all-object aspect matrix");
  for (id,expected) in [("Moon",moon),("Asc",asc)]{
   let found=objs.iter().find(|r|r["id"]==id).unwrap()["lon"].as_f64().unwrap();
   let delta=(found-expected+180.).rem_euclid(360.)-180.;
   assert!(delta.abs()<0.0001,"{source} original directed {id}={expected}, found {found}");
  }
 }
}
#[test]
fn source_arc_missing_real_date_invalid_sources_and_out_of_range_orb_rejected(){
 let mut q=natal();
 q.as_object_mut().unwrap().remove("datetime");
 assert!(planetary_arc_original(&q).unwrap_err().contains("目标日期"));
 q["datetime"]=json!("2026-10-15 15:20:30");
 q["arcSource"]=json!("Chiron");
 assert!(planetary_arc_original(&q).unwrap_err().contains("不支持弧源"));
 q["arcSource"]=json!("Moon");
 q["asporb"]=json!(12.5);
 assert!(planetary_arc_original(&q).unwrap_err().contains("0–12"));
 q["asporb"]=json!(1.0);
 q["targetDate"]=json!("2026/10/15");
 q["targetTime"]=json!("15:20:30");
 let with_native_date=planetary_arc_original(&q).unwrap();
 assert!((with_native_date["rotation"].as_f64().unwrap()-114.342650597).abs()<0.0001);
}
#[test]
fn source_planetary_arc_respects_explicit_orb_over_stale_natal_orb(){
 let mut q=natal();
 q["arcSource"]=json!("Moon");
 q["orb"]=json!(9.0);
 q["asporb"]=json!(1.0);
 let result=planetary_arc_original(&q).unwrap();
 assert_eq!(result["orb"],json!(1.0));
 let entries=result["aspects"].as_array().unwrap();
 let hits=entries.iter().map(|x|x["objects"].as_array().unwrap().len()).sum::<usize>();
 assert_eq!(hits,54,"original source orb 1.0, not unrelated natal value 9.0");
}
