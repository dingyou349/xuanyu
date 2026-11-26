//! Unmodified Windows Python astrostudy.astroextra.build_relative_score
//! on two real birth profiles, Pyswisseph and flatlib-ctrad2. Golden output:
//! 2000-01-01 Beijing 12:00 +8 vs 2000-08-12 Shanghai 06:30 +8.
use super::*;
use super::original_derived_source::relative_score_auto;
use serde_json::json;
#[path = "astro_current_derived_fixture.rs"]
mod current_derived_fixture;
fn pair()->Value{
 json!({"hsys":3,"zodiacal":0,
  "inner":{"date":"2000/01/01","time":"12:00:00","zone":"+08:00",
    "lat":"39N54","lon":"116E24"},
  "outer":{"date":"2000/08/12","time":"06:30:00","zone":"+08:00",
    "lat":"31N14","lon":"121E28"}})
}
#[test]
fn windows_v3132_two_real_natal_full_chartcomp_score_and_aspect_goldens(){
 let r=relative_score_auto(&pair()).unwrap();
 assert_eq!(r["score"],56.9);
 assert_eq!(r["aspects"].as_array().unwrap().len(),34);
 assert_eq!(r["highlights"].as_array().unwrap().len(),20);
 assert_eq!(r["challenges"].as_array().unwrap().len(),8);
 assert_eq!(r["raw"]["outToInAsp"].as_array().unwrap().len(),31);
 assert_eq!(r["raw"]["inToOutAsp"].as_array().unwrap().len(),31);
 let leading=&r["aspects"][0];
 assert_eq!(leading["a"],"IC");assert_eq!(leading["b"],"Venus");
 assert_eq!(leading["aspect"],0);
 assert!((leading["orb"].as_f64().unwrap()-0.5958736085938483).abs()<0.0005);
 assert!((leading["impact"].as_f64().unwrap()-2.42475834843691).abs()<0.0005);
 let keys=["inner","outer","outToInAsp","inToOutAsp","inToOutAnti",
  "outToInAnti","inToOutCAnti","outToInCAnti",
  "inToOutMidpoint","outToInMidpoint"];
 for key in keys{assert!(!r["raw"][key].is_null(),"original key {key}");}
 assert_eq!(r["raw"]["outToInAnti"].as_array().unwrap().len(),11);
 assert_eq!(r["raw"]["inToOutAnti"].as_array().unwrap().len(),11);
 assert_eq!(r["raw"]["outToInCAnti"].as_array().unwrap().len(),5);
 assert_eq!(r["raw"]["inToOutCAnti"].as_array().unwrap().len(),5);
 assert_eq!(r["raw"]["outToInMidpoint"].as_object().unwrap().len(),31);
 assert_eq!(r["raw"]["inToOutMidpoint"].as_object().unwrap().len(),31);
 // Genuine 2000-01-01 vs 2000-08-12 Windows Python contact golden.
 let anti=r["raw"]["outToInAnti"].as_array().unwrap();
 assert!(anti.iter().any(|v|v["idA"]=="Sun"&&v["idB"]=="Saturn"&&
  (v["delta"].as_f64().unwrap()-0.06495533640602957).abs()<0.0001));
 let mids=r["raw"]["outToInMidpoint"]["Sun"].as_array().unwrap();
 assert!(mids.iter().any(|v|v["midpoint"]["idA"]=="Mercury"
   &&v["midpoint"]["idB"]=="Purple Clouds"
   &&(v["midpoint"]["lon"].as_f64().unwrap()-230.04839321619104).abs()<0.0001));
}
#[test]
fn original_full_chartcomp_denies_missing_real_birth_data(){
 let mut p=pair();p["outer"].as_object_mut().unwrap().remove("zone");
 assert!(relative_score_auto(&p).unwrap_err().contains("zone"));
 assert!(relative_score_auto(&json!({"inner":{},"outer":{}})).is_err());
}

#[test]
fn windows_compare_honors_ayanamsa_classical_and_both_chart_options(){
 let fixtures:Value=serde_json::from_str(include_str!("../test-data/relative-compare-options-v313.json")).unwrap();
 for case in fixtures["results"].as_array().unwrap(){
  let name=case["name"].as_str().unwrap();
  let actual=calculate("relative_compare",&case["params"]).unwrap_or_else(|e|panic!("{name}: {e}"));
  let expected=&case["expected"];
  for side in ["inner","outer"]{
   let objects=actual[side]["chart"]["objects"].as_array().unwrap();
   for id in ["Sun","Moon","North Node","Pars Fortuna"]{
    let obj=objects.iter().find(|item|item["id"]==id).unwrap_or_else(||panic!("{name} {side} missing {id}"));
    let want=&expected[side][id];
    assert!((obj["lon"].as_f64().unwrap()-want["lon"].as_f64().unwrap()).abs()<0.0001,
      "{name} {side} {id} lon {} != {}",obj["lon"],want["lon"]);
    assert_eq!(obj["house"],want["house"],"{name} {side} {id} house");
    if !want["term"].is_null(){assert_eq!(obj["dignities"]["term"],want["term"],"{name} {side} {id} term");}
   }
  }
  for (field,id,key) in [("inToOutAsp","Sun","inToOutSun"),("outToInAsp","Moon","outToInMoon")]{
   let row=actual[field].as_array().unwrap().iter().find(|row|row["id"]==id).unwrap();
   let rows=row["objects"].as_array().unwrap();let wants=expected[key]["objects"].as_array().unwrap();
   assert_eq!(rows.len(),wants.len(),"{name} {field} {id}");
   for (a,b) in rows.iter().zip(wants){
    assert_eq!(a["id"],b["id"],"{name} {field} {id}");assert_eq!(a["aspect"],b["aspect"]);
    assert!((a["delta"].as_f64().unwrap()-b["delta"].as_f64().unwrap()).abs()<0.0001,"{name} {field} {id}");
   }
  }
 }
}

#[test]
fn scoring_remains_on_original_default_option_path(){
 let fixtures:Value=serde_json::from_str(include_str!("../test-data/relative-compare-options-v313.json")).unwrap();
 let params=&fixtures["results"][1]["params"];
 let source=current_derived_fixture::lookup("score",1,fixtures["results"][1]["name"].as_str().unwrap(),"relative",params,params);
 let score=calculate("relative_score_auto",params).unwrap();
 let sun=score["raw"]["inner"]["chart"]["objects"].as_array().unwrap().iter().find(|o|o["id"]=="Sun").unwrap();
 assert!((sun["lon"].as_f64().unwrap()-256.7537298535043).abs()<0.0001);
 // The current source deduplicates mirrored contacts and uses cross-orb decay.
 assert_eq!(score["score"],source["expected"]["score"]);
}

// The two PerChart results provide the grouped natal aspects drawn at the
// center of the comparison wheel. Goldens are from Windows 3.13 itself.
fn compare_natal_aspects(actual:&Value,expected:&Value,path:&str){
 match (actual,expected){
  (Value::Object(a),Value::Object(e))=>{
   let ak:std::collections::BTreeSet<_>=a.keys().collect();
   let ek:std::collections::BTreeSet<_>=e.keys().collect();
   assert_eq!(ak,ek,"{path} keys");
   for (key,value) in e{compare_natal_aspects(&a[key],value,&format!("{path}.{key}"));}
  },
  (Value::Array(a),Value::Array(e))=>{
   assert_eq!(a.len(),e.len(),"{path} length; actual={a:?} expected={e:?}");
   for (i,(x,y)) in a.iter().zip(e).enumerate(){compare_natal_aspects(x,y,&format!("{path}[{i}]"));}
  },
  (Value::Number(a),Value::Number(e))=>{
   let (a,e)=(a.as_f64().unwrap(),e.as_f64().unwrap());
   assert!((a-e).abs()<0.0003,"{path}: actual={a} expected={e}");
  },
  _=>assert_eq!(actual,expected,"{path}")
 }
}
#[test]
fn windows_compare_natal_grouped_aspects_match_reference(){
 let fixture:Value=serde_json::from_str(include_str!("../test-data/relative-compare-natal-aspects-v313.json")).unwrap();
 for case in fixture["cases"].as_array().unwrap(){
  let result=calculate("relative_compare",&case["params"]).unwrap();
  for side in ["inner","outer"]{
   compare_natal_aspects(&result[side]["aspects"],&case["expected"][side],
    &format!("{}.{side}",case["name"].as_str().unwrap()));
  }
 }
}

#[test]
fn cross_chart_orbs_and_scores_match_current_reference(){
 let fixture:Value=serde_json::from_str(include_str!("../test-data/cross-orbs-v314.json")).unwrap();
 let midpoint_fixture:Value=serde_json::from_str(include_str!("../test-data/cross-orbs-v315-midpoints.json")).unwrap();
 let updated=midpoint_fixture["cases"].as_array().unwrap();
 assert_eq!(updated.len(),fixture["cases"].as_array().unwrap().len());
 for case in fixture["cases"].as_array().unwrap(){
  let name=case["id"].as_str().unwrap();
  let mut expected=case["expected"].clone();
  // The v3.15 HTTP capture matches the entire v3.14 expectation except
  // this midpoint list. Preserve all other array and score comparisons.
  let midpoint_case=updated.iter().find(|row|row["id"]==name).unwrap();
  expected["raw"]["inToOutMidpoint"]["Purple Clouds"]=midpoint_case["inToOutPurpleClouds"].clone();
  let scored=calculate("relative_score_auto",&case["request"]).unwrap();
  let compared=calculate("relative_compare",&case["request"]).unwrap();
  for key in ["outToInAsp","inToOutAsp","inToOutAnti","outToInAnti",
   "inToOutCAnti","outToInCAnti","inToOutMidpoint","outToInMidpoint"]{
   compare_natal_aspects(&scored["raw"][key],&expected["raw"][key],&format!("{name}.score.{key}"));
   compare_natal_aspects(&compared[key],&expected["raw"][key],&format!("{name}.compare.{key}"));
  }
  assert_eq!(scored["raw"].get("crossOrb"),expected["raw"].get("crossOrb"),"{name} score orb");
  assert_eq!(compared.get("crossOrb"),expected["raw"].get("crossOrb"),"{name} compare orb");
  for key in ["score","aspects","highlights","challenges"]{
   compare_natal_aspects(&scored[key],&expected[key],&format!("{name}.{key}"));
  }
 }
}
