//! This verifies the REAL Tauri command dispatcher, not the individual
//! direction module. It caught the historical missing ephemeris_events,
 //! ephemeris_observations and transit_window route registrations.
use super::*;
#[path = "../../../rust/xuanyu-contract/src/legacy_western_current.rs"]
mod routing_current_returns;
#[path = "../../../rust/xuanyu-contract/src/goldens_final_components.rs"]
mod routing_current_components;
#[path = "../../../rust/xuanyu-western/src/inline_current_source.rs"]
mod routing_current_inline;

#[test]
fn return_timeline_command_uses_original_clock_and_chart_time() {
 let result=astro_predictive_native("returns".into(),json!({"date":"1990/01/01",
   "time":"12:00:00","zone":"+08:00","lat":"30n00","lon":"120e00",
   "hsys":1,"zodiacal":0,"startYear":2026,"count":1})).unwrap();
 assert_eq!(result["rows"][0]["solarReturn"]["datetime"],"2027-01-01 11:37:38");
 assert_eq!(result["rows"][0]["lunarReturn"]["datetime"],"2026-01-21 12:34:58");
}
use serde_json::json;
#[test]
fn tauri_primary_poles_use_native_original_metadata(){
 let result=astro_predictive_native("pd_poles".into(),json!({
  "date":"1990/01/01","time":"12:00:00","zone":"+08:00",
  "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,
  "pdProjection":"regiomontanus","pdtype":1})).unwrap();
 assert_eq!(result["projection"],"regiomontanus");
 assert_eq!(result["poles"]["Sun"],0.6442);
 assert_eq!(result["poles"]["Asc"],30.0);
}
#[test]
fn return_command_supplies_complete_chart_and_return_location() {
 let args=json!({"date":"1990/01/01",
  "time":"12:00:00","zone":"+08:00","lat":"30n00","lon":"120e00","hsys":1,
  "zodiacal":0,"returnType":"solar","targetDate":"2026/01/01","targetTime":"12:00:00",
  "returnZone":"-05:00","returnLat":"40n43","returnLon":"74w00","solarReturnVariant":"hellenistic"});
 let result=astro_predictive_native("solar_lunar_return".into(),args.clone()).unwrap();
 // The source capture used the equivalent decimal coordinate form.
 assert_eq!(args["lat"],"30n00");assert_eq!(args["lon"],"120e00");
 let mut source_args=args;source_args.as_object_mut().unwrap().remove("lat");source_args.as_object_mut().unwrap().remove("lon");
 source_args["latitude"]=json!(30);source_args["longitude"]=json!(120);
 let expected=routing_current_returns::return_assertion("hellenistic-return-location",&source_args,"date","2027-01-11 03:10:55");
 assert_eq!(result["date"],expected);
 assert!(result["dirChart"]["chart"]["objects"].as_array().is_some_and(|objects|!objects.is_empty()));
}
#[test]
fn tauri_command_dispatches_new_swiss_event_paths_end_to_end(){
 let range=json!({"startDate":"2024/04/01","endDate":"2024/04/02",
  "startTime":"00:00:00","endTime":"00:00:00",
  "zone":"+08:00","planets":["Sun","Moon","Mercury"]});
 let a=astro_predictive_native("ephemeris_events".into(),range.clone()).unwrap();
 assert!(a["ingresses"].is_array());
 assert!(a["stations"].is_array());
 assert!(a["lunarPhases"].is_array());
 let b=astro_predictive_native("ephemeris_observations".into(),range).unwrap();
 assert!(b["eclipses"].is_array());
 assert!(b["phenomena"].is_array());
 assert!(b["heliacal"].is_array());
 let c=astro_predictive_native("transit_window".into(),json!({
   "date":"2000/01/01","time":"12:00:00","zone":"+08:00",
   "lat":"39N54","lon":"116E24","hsys":3,
   "startDate":"2024/04/01","endDate":"2024/04/03",
   "planets":["Moon"],"natalPoints":["Sun"],"aspects":[0,90],
   "maxHits":5
 })).unwrap();
 assert!(c["transitAspects"].is_array());
 assert!(c["params"]["limits"]["transitTotal"].is_u64());
}
#[test]
fn tauri_command_dispatches_all_four_new_original_cycles(){
 let a=astro_predictive_native("great_conjunctions".into(),
  json!({"startYear":2019,"endYear":2021})).unwrap();
 assert_eq!(a["conjunctions"][0]["year"],2020);
 let b=astro_predictive_native("planet_cycles".into(),
  json!({"startYear":1991,"endYear":1995,"p1":"Uranus","p2":"Neptune"})).unwrap();
 assert_eq!(b["events"].as_array().unwrap().len(),3);
 let c=astro_predictive_native("barbault".into(),
  json!({"startYear":2019,"endYear":2021,"stepMonths":6})).unwrap();
 assert_eq!(c["points"].as_array().unwrap().len(),6);
 let d=astro_predictive_native("eclipse_detail".into(),
  json!({"date":"2024/04/08","time":"18:00:00",
   "zone":"+00:00","eclipseKind":"solar"})).unwrap();
 assert_eq!(d["durationHours"],5.16);
}
#[test]
fn tauri_routes_real_original_derived_charts_and_relative_scoring(){
 let birth=json!({"date":"2000/01/01","time":"12:00:00",
  "zone":"+08:00","lat":"39N54","lon":"116E24","hsys":3});
 let mut h=birth.clone();h["harmonic"]=json!(9);
 let a=astro_predictive_native("harmonic".into(),h).unwrap();
 assert_eq!(a["harmonic"],9);
 assert_eq!(a["positions"].as_array().unwrap().len(),13);
 assert_eq!(a["chart"]["chart"]["antiscias"]["antiscia"].as_array().unwrap().len(),5);
 assert_eq!(a["chart"]["chart"]["antiscias"]["cantiscia"].as_array().unwrap().len(),2);
 assert_eq!(a["chart"]["chart"]["isDiurnal"],true);
 assert!(a["chart"].get("guoStarSect").is_none());
 let b=astro_predictive_native("draconic".into(),birth.clone()).unwrap();
 assert_eq!(b["positions"].as_array().unwrap().len(),13);
 assert_eq!(b["chart"]["chart"]["antiscias"]["antiscia"].as_array().unwrap().len(),3);
 assert_eq!(b["chart"]["chart"]["antiscias"]["cantiscia"].as_array().unwrap().len(),1);
 assert!((b["nodeLon"].as_f64().unwrap()-125.05829715315349).abs()<0.0001);
 let mut rel=birth;
 rel["relocLat"]=json!("31N14");rel["relocLon"]=json!("121E28");
 let c=astro_predictive_native("relocation".into(),rel).unwrap();
 assert_eq!(c["relocLat"],"31N14");
 assert_eq!(c["chart"]["params"]["relocation"],true);
 let score_input=json!({"comp":{
  "outToInAsp":[{"id":"Sun","objects":[{"id":"Moon","aspect":0,"orb":1.}]}],
  "inToOutAsp":[]
 }});
 let expected=routing_current_inline::raw_relative(&score_input);
 let d=astro_predictive_native("relative_score".into(),score_input).unwrap();
 assert_eq!(d["score"],expected["score"]);
}
#[test]
fn tauri_routed_derived_stars_and_magnitude_rule_match_windows_source(){
 let birth=json!({"date":"2000/01/01","time":"12:00:00",
  "zone":"+08:00","lat":"39N54","lon":"116E24","hsys":3,
  "harmonic":9,"starOrb":0.25});
 let h=astro_predictive_native("harmonic".into(),birth.clone()).unwrap();
 assert_eq!(h["chart"]["chart"]["fixedStars"].as_array().unwrap().len(),67);
 assert_eq!(h["chart"]["chart"]["stars"].as_array().unwrap().len(),31);
 let rows=h["chart"]["chart"]["stars"].as_array().unwrap();
 assert_eq!(rows.iter().map(|r|r["stars"].as_array().unwrap().len()).sum::<usize>(),1);
 assert_eq!(rows.iter().find(|r|r["id"]=="Chiron").unwrap()["stars"][0][0],"Sirius");
 let mut mag=birth;mag["starOrbMode"]=json!("byMagnitude");
 let d=astro_predictive_native("draconic".into(),mag).unwrap();
 let rows=d["chart"]["chart"]["stars"].as_array().unwrap();
 assert_eq!(rows.iter().map(|r|r["stars"].as_array().unwrap().len()).sum::<usize>(),63);
 assert_eq!(d["chart"]["chart"]["fixedStars"][0]["mag"][1],"Algenib,gaPeg");
}
#[test]
fn tauri_original_derived_orientation_and_sidereal_nakshatras_are_real(){
 let mut q=json!({"date":"2000/01/01","time":"12:00:00",
   "zone":"+08:00","lat":"39N54","lon":"116E24","hsys":3,
   "harmonic":9,"zodiacal":1});
 let h=astro_predictive_native("harmonic".into(),q.clone()).unwrap();
 let c=&h["chart"]["chart"];
 assert_eq!(c["orientOccident"].as_object().unwrap().len(),7);
 assert_eq!(c["nakshatras"].as_object().unwrap().len(),31);
 assert_eq!(c["nakshatras"]["Sun"]["name"],"Purva Phalguni");
 assert_eq!(c["nakshatras"]["Moon"]["nak28Index"],25);
 assert_eq!(c["displayCoord"],"equatorial");
 q["su28Mode"]=json!(2);
 let d=astro_predictive_native("draconic".into(),q).unwrap();
 assert_eq!(d["chart"]["chart"]["nakshatras"]["Moon"]["name"],"Pushya");
 assert_eq!(d["chart"]["chart"]["displayCoord"],"ecliptic");
}
#[test]
fn tauri_dynamic_eight_chinese_mansions_expose_true_rust_source_parameters(){
 let mut q=json!({"date":"2000/01/01","time":"12:00:00",
 "zone":"+08:00","lat":"39N54","lon":"116E24","hsys":3,
 "harmonic":9,"doubingSu28":2});
 let h=astro_predictive_native("harmonic".into(),q.clone()).unwrap();
 let c=&h["chart"]["chart"];
 assert_eq!(c["fixedStarSu28"].as_array().unwrap().len(),28);
 assert_eq!(c["fixedStarSu28"][0]["name"],"壁");
 assert_eq!(c["displayCoord"],"ecliptic");
 assert_eq!(c["objects"].as_array().unwrap().iter().find(|o|o["id"]=="Sun").unwrap()["su28"],"室");
 q["doubingSu28"]=json!(4);
 let z=astro_predictive_native("harmonic".into(),q.clone()).unwrap();
 assert_eq!(z["chart"]["chart"]["zodiacal"],"Sidereal");
 assert_eq!(z["chart"]["chart"]["objects"].as_array().unwrap()
   .iter().find(|o|o["id"]=="Sun").unwrap()["su28"],"心");
 q["doubingSu28"]=json!(8);
 q["guolaoEqTropicalAnchor"]=json!("chunfen");
 let d=astro_predictive_native("draconic".into(),q.clone()).unwrap();
 assert_eq!(d["chart"]["chart"]["fixedStarSu28"].as_array().unwrap().len(),28);
 assert_eq!(d["chart"]["chart"]["fixedStarSu28"][0]["name"],"奎");
 assert_eq!(d["chart"]["chart"]["displayCoord"],"equatorial");
 q["relocLat"]=json!("31N14");q["relocLon"]=json!("121E28");
 let l=astro_predictive_native("relocation".into(),q).unwrap();
 assert_eq!(l["chart"]["chart"]["fixedStarSu28"].as_array().unwrap().len(),28);
 assert_eq!(l["chart"]["chart"]["displayCoord"],"equatorial");
}
#[test]
fn tauri_routed_auto_chartcomp_two_real_births_matches_original_score(){
 let input=json!({
  "hsys":3,"zodiacal":0,
  "inner":{"date":"2000/01/01","time":"12:00:00","zone":"+08:00",
    "lat":"39N54","lon":"116E24"},
  "outer":{"date":"2000/08/12","time":"06:30:00","zone":"+08:00",
    "lat":"31N14","lon":"121E28"}
 });
 let expected=&routing_current_components::observation("tauri-auto-relative",None,"beijing-shanghai-2000",&input)["result"];
 let r=astro_predictive_native("relative_score_auto".into(),input).unwrap();
 assert_eq!(r["score"],expected["score"]);
 assert_eq!(r["aspects"].as_array().unwrap().len(),expected["aspects"].as_array().unwrap().len());
 assert!(r["raw"]["inToOutAnti"].is_array());
 assert!(r["raw"]["outToInMidpoint"].is_object());
}
#[test]
fn tauri_comparison_keeps_the_selected_ayanamsa(){
 let r=astro_predictive_native("relative_compare".into(),json!({"hsys":3,"zodiacal":1,"siderealAyanamsa":"fagan_bradley",
  "inner":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00","lat":"26n04","lon":"119e19"},
  "outer":{"date":"1987/03/15","time":"12:00:00","zone":"+08:00","lat":"26n04","lon":"119e19"}})).unwrap();
 let sun=r["inner"]["chart"]["objects"].as_array().unwrap().iter().find(|o|o["id"]=="Sun").unwrap();
 assert!((sun["lon"].as_f64().unwrap()-255.87052221425412).abs()<0.0001);
 assert!(r["inToOutAsp"].is_array());
}
#[test]
fn givenyear_command_uses_the_same_reference_contract_as_web() {
 let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00","lat":"30n00","lon":"120e00",
  "hsys":1,"zodiacal":1,"siderealAyanamsa":"lahiri","datetime":"2026-10-29 12:34:56",
  "dirZone":"+09:00","dirLat":"35n00","dirLon":"139e00","asporb":3});
 let expected=xuanyu_contract::astro_predictive::givenyear(&args).unwrap();
 let result=astro_predictive_native("transits".into(),args).unwrap();
 assert_eq!(result,expected);
}
#[test]
fn solar_arc_command_uses_reference_birth_location() {
 let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00","lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,"datetime":"2026-10-29 12:34","targetDate":"2026-10-29","targetTime":"12:34","dirZone":"+08:00","asporb":1});
 let result=astro_predictive_native("solar_arc".into(),args).unwrap();
 let sun=result["chart"]["objects"].as_array().unwrap().iter().find(|v|v["id"]=="Sun").unwrap();
 assert!((sun["lon"].as_f64().unwrap()-317.93756009200445).abs()<1e-8);
 assert_eq!(sun["house"],"House10");
}
#[test]
fn planetary_arc_command_returns_reference_chart_and_natal_location() {
 let result=astro_predictive_native("planetary_arc".into(),json!({
  "date":"1990/01/01","time":"12:00:00","zone":"+08:00",
  "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,
  "targetDate":"2026-10-30","targetTime":"12:00","dirZone":"+08:00","arcSource":"Moon"
 })).unwrap();
 assert!(result["chart"]["aspects"].is_array());
 let sun=result["natalChart"]["chart"]["objects"].as_array().unwrap().iter().find(|v|v["id"]=="Sun").unwrap();
 assert_eq!(sun["house"],"House10");
}

#[test]
fn profection_command_uses_reference_flat_birth_and_target() {
 let result=astro_predictive_native("profection".into(),json!({
  "date":"1990/01/01","time":"12:00:00","zone":"+08:00","lat":"30n00","lon":"120e00",
  "hsys":1,"zodiacal":0,"datetime":"2026-10-29 12:34","dirZone":"+08:00","asporb":1
 })).unwrap();
 let sun=result["chart"]["objects"].as_array().unwrap().iter().find(|x|x["id"]=="Sun").unwrap();
 assert!((sun["lon"].as_f64().unwrap()-305.22088459035695).abs()<1e-8);
 assert_eq!(sun["house"],"House10");
}
#[test]
fn persianchart_routes_to_reference_contract() {
 let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00","lat":"30n00","lon":"120e00",
  "hsys":1,"zodiacal":0,"datetime":"2026-10-30 12:00","dirZone":"+08:00","rateKey":"persian","direction":"direct"});
 let result=astro_predictive_native("persianchart".into(),args).unwrap();
 let sun=result["chart"]["objects"].as_array().unwrap().iter().find(|v|v["id"]=="Sun").unwrap();
 assert!((sun["lon"].as_f64().unwrap()-317.3020505245488).abs()<1e-8);
}
