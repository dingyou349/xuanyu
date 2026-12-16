//! Real Windows source original optional 15 stars, complete lots, cusps and
//! Spirit/Desc/IC and 3 prenatal syzygy cases; 27 authentic full natal
//! corpora (2049 rows) from PerChart + PerPredict, not Rust.
use super::*;
use serde_json::{json,Value};
fn fp(rows:&[Value])->String{
 let mut lines=rows.iter().map(|r|format!("{:.6}|{}|{}|{}|{}\n",r[0].as_f64().unwrap(),r[1].as_str().unwrap(),r[2].as_str().unwrap(),r[3].as_str().unwrap(),r[4].as_str().unwrap())).collect::<Vec<_>>();
 lines.sort();let mut h=0xcbf29ce484222325u64;
 for line in lines{for byte in line.bytes(){h=(h^byte as u64).wrapping_mul(0x100000001b3);}}
 format!("{h:016x}")
}
#[test]
fn actual_original_optional_natal_goldens(){
 for (name,sigs,proms,count,digest) in [
  ("stars_sig",vec!["Stars"],vec![],32,"e1fe715f959c5b2d"),
  ("stars_prom",vec![],vec!["stars"],34,"4d6e5ed75f955474"),
  ("lots_sig",vec!["Lots"],vec![],44,"943d05cf4ce7d940"),
  ("lots_prom",vec![],vec!["lots"],52,"9869f74ad8fbb2c0"),
  ("cusps_sig",vec!["Cusps"],vec![],26,"8ba31e493db61c08"),
  ("cusps_prom",vec![],vec!["cusps"],26,"91d316b033dbcb62"),
  ("spirit_desc_ic",vec!["Spirit","Desc","IC"],vec![],22,"b3a3584ec57f5a81"),
  ("mixed",vec!["Lots","Cusps"],vec!["stars"],115,"df2bcd7bf51ee9ad"),
 ]{
  let q=json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00","lat":"39N54","lon":"116E28","hsys":1,"pdYears":15,"pdaspects":[0],"pdDirect":true,"pdConverse":true,"pdProjection":"ptolemy","pdtype":0,"pdSignificators":sigs,"pdPromissorTypes":proms});
  let result=compute(&q).unwrap_or_else(|e|panic!("{name}: {e}"));
  let rows=result["pdlist"].as_array().expect("native five-field source events");
  assert_eq!(rows.len(),count,"original Windows natal {name}: row count");
  assert_eq!(fp(rows),digest,"original Windows natal {name}: full five-field source golden");
 }
}

#[test]
fn original_southern_2024_extra_points_full_five_field_goldens(){
 // Historical counts/fingerprints remain documented; 3.14 rows have a
 // separate independent capture with the exact same input and full dates.
 for (name,sigs,proms,_previous_count,_previous_digest) in [
 ("south_stars_sig",vec!["Stars"],vec![],37,"137b83bf11b1c7f6"),
 ("south_stars_prom",vec![],vec!["stars"],36,"ffea6afc57579ee3"),
 ("south_lots_sig",vec!["Lots"],vec![],94,"e1df347bf9f364c2"),
 ("south_lots_prom",vec![],vec!["lots"],100,"d9a45d1c310876d6"),
 ("south_cusps_sig",vec!["Cusps"],vec![],35,"4b505dfef7c48c08"),
 ("south_cusps_prom",vec![],vec!["cusps"],34,"a6bcdae0dc50d6c7"),
 ("south_spirit",vec!["Spirit","Desc","IC"],vec![],27,"00658db316b325c6"),
 ("south_mixed",vec!["Lots","Cusps"],vec!["stars"],163,"f7bd626e521236a6"),
 ]{
  let q=json!({"date":"2024/04/05","time":"05:06:00","zone":"-08:00","lat":"57S52","lon":"124W46","hsys":1,"pdYears":15,"pdaspects":[0],"pdDirect":true,"pdConverse":true,"pdProjection":"ptolemy","pdtype":0,"pdSignificators":sigs,"pdPromissorTypes":proms});
  let result=compute(&q).unwrap_or_else(|e|panic!("{name}: {e}"));
  let rows=result["pdlist"].as_array().expect("native five-field source events");
  super::geometry_v314_tests::assert_current_rows("optional-south-v314",name,&q,rows);
 }
}

#[test]
fn original_fagan_sidereal_extra_points_full_five_field_goldens(){
 for (name,sigs,proms,_previous_count,_previous_digest) in [
 ("sidereal_stars_sig",vec!["Stars"],vec![],30,"8793827767ea5e69"),
 ("sidereal_stars_prom",vec![],vec!["stars"],29,"51cf79d34fe2c341"),
 ("sidereal_lots_sig",vec!["Lots"],vec![],39,"717478a77e06ca93"),
 ("sidereal_lots_prom",vec![],vec!["lots"],47,"b3f65f6b40b74c05"),
 ("sidereal_cusps_sig",vec!["Cusps"],vec![],24,"e49b2e99d9c492fd"),
 ("sidereal_cusps_prom",vec![],vec!["cusps"],26,"99c0d4d5e96262a4"),
 ("sidereal_spirit",vec!["Spirit","Desc","IC"],vec![],21,"414bbaa86127d3c3"),
 ("sidereal_mixed",vec!["Lots","Cusps"],vec!["stars"],104,"e928cb22f89768fb"),
 ]{
  let q=json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00","lat":"39N54","lon":"116E28","hsys":1,"pdYears":15,"pdaspects":[0],"pdDirect":true,"pdConverse":true,"pdProjection":"ptolemy","pdtype":0,"zodiacal":1,"siderealAyanamsa":"fagan_bradley","pdSignificators":sigs,"pdPromissorTypes":proms});
  let result=compute(&q).unwrap_or_else(|e|panic!("{name}: {e}"));
  let rows=result["pdlist"].as_array().expect("native five-field source events");
  super::geometry_v314_tests::assert_current_rows("optional-sidereal-v314",name,&q,rows);
 }
}

#[test]
fn original_windows_prenatal_syzygy_three_complete_birth_goldens(){
 for (name, date,clock,zone,lat,lon,sidereal,expected,digest) in [
  ("syzygy_1990","1990/03/15","12:30:00","+08:00","39N54","116E28",false,289,"6ef3cc89e84524f7"),
  ("syzygy_2024","2024/04/05","05:06:00","-08:00","57S52","124W46",false,264,"2e75827ee9c4b05e"),
  ("syzygy_sidereal","1990/03/15","12:30:00","+08:00","39N54","116E28",true,299,"59f423d758996ed1"),
 ]{
  let mut q=json!({"date":date,"time":clock,"zone":zone,"lat":lat,"lon":lon,"hsys":1,"pdYears":40,"pdaspects":[0,60,90,120,180],"pdDirect":true,"pdConverse":true,"pdProjection":"ptolemy","pdtype":0,"pdSignificators":["Syzygy"]});
  if sidereal{q["zodiacal"]=json!(1);q["siderealAyanamsa"]=json!("fagan_bradley");}
  let result=compute(&q).unwrap_or_else(|e|panic!("{name}: {e}"));
  let rows=result["pdlist"].as_array().expect("genuine original syzygy natal events");
  assert_eq!(rows.len(),expected,"{name}: source row count");
  assert!(rows.iter().any(|row|row[2]=="N_Syzygy_0"),
    "{name}: source prenatal syzygy significator events must be present");
  assert_eq!(fp(rows),digest,"{name}: original Windows complete 5-field syzygy golden");
 }
}

fn compare_parameter_source_cases(group: &str) {
 let fixture: Value = serde_json::from_str(include_str!("../test-data/backend-pd-parameters-original.json"))
  .expect("direct reference parameter fixture");
 let mut count=0;
 for case in fixture["cases"].as_array().unwrap().iter().filter(|c|c["group"]==group){
  count+=1;
  let name=case["name"].as_str().unwrap();
  let actual=compute(&case["params"]);
  if case.get("sourceException").is_some(){
   assert!(actual.is_err(), "{group}/{name}: reference rejected but native returned {actual:?}");
   continue;
  }
  let actual=actual.unwrap_or_else(|e|panic!("{group}/{name}: {e}"));
  let got=actual["pdlist"].as_array().expect("real native direction rows");
  let want=case["rows"].as_array().expect("recorded reference direction rows");
  super::mundane_alcabitius_v313_tests::assert_rows(&format!("{group}/{name}"),got,want);
 }
 assert!(count>0,"missing independently captured source group {group}");
}

#[test]
fn backend_pd_parameter_rosters_match_original_source() { compare_parameter_source_cases("rosters"); }
#[test]
fn backend_pd_parameter_years_match_original_source() { compare_parameter_source_cases("years"); }
#[test]
fn backend_pd_parameter_aspects_match_original_source() { compare_parameter_source_cases("aspects"); }
#[test]
fn backend_pd_parameter_switches_match_original_source() { compare_parameter_source_cases("switches"); }
#[test]
fn backend_pd_parameter_defaults_match_original_source() { compare_parameter_source_cases("defaults"); }

#[test]
fn backend_pd_parameter_cap_rejects_oversized_lists_in_every_framework() {
 let base=json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
  "lat":"39N54","lon":"116E28","pdYears":1,"pdaspects":vec![0;257]});
 for (framework,kind,projection) in [
  ("aspect",0,"ptolemy"),("aspect",1,"ptolemy"),("aspect",2,"ptolemy"),
  ("aspect",0,"horosa_legacy"),("aspect",8,"ptolemy"),
  ("bounds",0,"ptolemy"),("release",0,"ptolemy"),
 ] {
  let mut params=base.clone();
  params["pdFramework"]=json!(framework);params["pdtype"]=json!(kind);params["pdProjection"]=json!(projection);
  match compute(&params) {
   Err(error)=>assert!(error.contains("256"),"{framework}/{kind}/{projection}: {error}"),
   Ok(_)=>panic!("{framework}/{kind}/{projection}: oversized aspects must be rejected"),
  }
 }
 let mut nested=base.clone();
 nested.as_object_mut().unwrap().remove("pdaspects");
 nested["options"]=json!({"pdaspects":vec![0;257]});
 match compute(&nested) {
  Err(error)=>assert!(error.contains("256"),"nested options: {error}"),
  Ok(_)=>panic!("nested options must not bypass the limit"),
 }
 // Top-level options take precedence and are deliberately not merged with
 // the nested list: a harmless invalid list falls back to major aspects.
 nested["pdaspects"]=json!([]);
 assert!(compute(&nested).is_ok(),"top-level empty selection should use normal source fallback");
}

#[test]
fn backend_pd_parameter_cap_preserves_duplicate_rows_below_limit() {
 let base=json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
  "lat":"39N54","lon":"116E28","pdYears":15,"pdaspects":[45]});
 let one=compute(&base).unwrap();
 let mut duplicate=base;duplicate["pdaspects"]=json!([45,45]);
 let two=compute(&duplicate).unwrap();
 assert_eq!(two["pdlist"].as_array().unwrap().len(),2*one["pdlist"].as_array().unwrap().len());
}

#[test]
fn backend_pd_parameter_cap_also_applies_to_the_separate_td_api() {
 let mut params=json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
  "lat":"39N54","lon":"116E28","pdaspects":vec![0;257]});
 match crate::term_direction_api::calculate(&params) {
  Err(error)=>assert!(error.contains("256"),"TD: {error}"),
  Ok(_)=>panic!("TD must reject oversized aspects"),
 }
 // Non-array values use the source default rather than counting their bytes.
 params["pdaspects"]=json!("not-a-list");
 assert!(crate::term_direction_api::calculate(&params).is_ok());
}
