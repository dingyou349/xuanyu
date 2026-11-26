//! Grand Etteilla full reading/report integration from original static deck facts.
//! Frozen JavaScript oracle is loaded ONLY by tests, never by production code.
use serde_json::{json,Value};
use std::sync::OnceLock;
use crate::tarot_etteilla_engine::etteilla_reading;
use crate::tarot_reading_envelope::resolve;
use crate::tarot_draw_engine::summarize_source;

fn source()->&'static Value{
 static SOURCE:OnceLock<Value>=OnceLock::new();
 SOURCE.get_or_init(||serde_json::from_str(include_str!("tarot_etteilla_source.json"))
     .expect("Original Grand Etteilla source cards and metadata"))
}
fn spreads()->&'static Value{
 static SPREADS:OnceLock<Value>=OnceLock::new();
 SPREADS.get_or_init(||serde_json::from_str(include_str!("tarot_spreads_original.json"))
     .expect("Original tarot spread metadata"))
}
fn truthy(v:&Value)->bool{
 match v{Value::Null=>false,Value::Bool(b)=>*b,Value::String(s)=>!s.is_empty(),
 Value::Number(n)=>n.as_f64().is_some_and(|x|x!=0.),_=>true}
}
pub fn full_etteilla_reading(params:&Value)->Result<Value,String>{
 let seed=params["seed"].as_str().ok_or("Etteilla full report requires seed")?;
 if params["deckId"].as_str().is_some_and(|id|id!="etteilla"){
  return Err("Grand Etteilla full report requires etteilla deckId".into());
 }
 let requested=params["spreadType"].as_str().unwrap_or("three");
 let spread=if spreads()["spreads"].get(requested).is_some(){requested}else{"three"};
 let deck=&source()["deck"];
 let valid=deck["caps"]["spreads"].as_array().ok_or("Original Etteilla spreads missing")?;
 if !valid.iter().any(|v|v==spread){return Err("Unsupported original Etteilla spread".into());}
 let settings=resolve(deck,&params["settings"]);
 let base=etteilla_reading(&json!({"deckId":"etteilla","seed":seed,
       "spreadType":spread,"settings":settings}))?;
 let draws=base["draws"].as_array().ok_or("Missing original Grand Etteilla draws")?;
 let cards=draws.iter().map(|d|d["card"].clone()).collect::<Vec<_>>();
 let summary=summarize_source(draws,&cards,settings["suitElementSwap"]==true);
 let question=if truthy(&params["settings"]["question"]){
   params["settings"]["question"].clone()
 }else{json!("")};
 Ok(json!({"deckId":"etteilla","deckTitle":deck["title"],"deckCaps":deck["caps"],
   "spreadType":spread,"spreadTitle":spreads()["spreads"][spread]["label"],
   "seed":seed,"question":question,"settings":settings,
   "significator":base["significator"],"draws":draws,"summary":summary,
   "lenormand":base["lenormand"],"ook":base["ook"],"firstReversal":base["firstReversal"],
   "pairs":base["pairs"],"bottomCard":base["bottomCard"],
   "restIds":base["restIds"],"cutCard":base["cutCard"]}))
}
pub fn native_etteilla_full_report(params:&Value)->Result<Value,String>{
 let reading=full_etteilla_reading(params)?;
 let overview=crate::tarot_reading_envelope::overview(&reading);
 let detail=crate::tarot_report_detail_engine::report_detail(&reading)?;
 let verdict=crate::tarot_report_verdict_pair_engine::verdict_pair_report(
     &reading,&params["reportOptions"])?;
 let tail=crate::tarot_report_tail_engine::report_tail(&reading)?;
 let report=if detail.is_empty(){overview.clone()}else{
  [overview.as_str(),detail.as_str(),verdict.as_str(),tail.as_str()]
   .into_iter().filter(|x|!x.is_empty()).collect::<Vec<_>>().join("\n")
 };
 let mut out=json!({"reading":reading,"reportPreview":report,
   "completeEtteillaReportAvailable":true,
   "completeReportAvailable":false,"fullReadingAvailable":false});
 let deck_cards=source()["cards"].as_array()
   .ok_or("Original Etteilla source cards missing")?;
 crate::tarot_report_structured::attach_structured(
   &mut out,&reading,deck_cards,params["reportOptions"]["clarifier"]==true)?;
 crate::tarot_display_facts::attach_display_rows(&mut out,&reading)?;
 Ok(out)
}
#[cfg(test)]
mod tests{
 use super::*;
 fn golden()->Value{serde_json::from_str(include_str!(
  "../test-data/tarot-etteilla-full-report-original-oracle.json")).unwrap()}
 #[test]
 fn original_168_complete_readings_and_report_text_byte_identical(){
  let v=golden();
  let cases=v["cases"].as_array().unwrap();
  assert_eq!(cases.len(),168);
  for (i,row) in cases.iter().enumerate(){
   let params=json!({"deckId":"etteilla","spreadType":row["spreadType"],
    "seed":row["seed"],"settings":row["settings"],
    "reportOptions":{"clarifier":row["clarifier"]}});
   let result=native_etteilla_full_report(&params).unwrap();
   assert_eq!(result["reading"],row["reading"],"Etteilla reading {i} {params}");
   assert_eq!(result["reportPreview"],row["expectedFull"],"Etteilla report {i} {params}");
  }
 }
 #[test]
 fn original_364_extended_settings_complete_reports_exact(){
  let v:Value=serde_json::from_str(include_str!(
    "../test-data/tarot-etteilla-report-settings-original-oracle.json")).unwrap();
  let rows=v["cases"].as_array().unwrap();
  assert_eq!(rows.len(),364);
  for (i,row) in rows.iter().enumerate(){
   let p=json!({"deckId":"etteilla","seed":row["seed"],
    "spreadType":row["spreadType"],"settings":row["settings"],
    "reportOptions":{"clarifier":row["clarifier"]}});
   let out=native_etteilla_full_report(&p).unwrap_or_else(|e|panic!("case {i}: {e}"));
   if out["reading"]!=row["reading"]{
    for k in ["deckTitle","settings","draws","summary","firstReversal",
      "pairs","significator","restIds","bottomCard","cutCard"]{
      assert_eq!(out["reading"][k],row["reading"][k],"case {i} reading {k}, {p}");
    }
    panic!("case {i} reading mismatch, {p}");
   }
   let actual=out["reportPreview"].as_str().unwrap();
   let expected=row["expectedFull"].as_str().unwrap();
   if actual!=expected{
    let idx=actual.chars().zip(expected.chars())
      .position(|(a,b)|a!=b).unwrap_or(actual.len().min(expected.len()));
    let start=idx.saturating_sub(36);
    let a=actual.chars().skip(start).take(160).collect::<String>();
    let b=expected.chars().skip(start).take(160).collect::<String>();
    panic!("case {i} report character {idx}, {p}\nRust: {a}\nOriginal: {b}");
   }
  }
 }
 #[test] fn unsupported_spreads_and_wrong_deck_fail_closed(){
  assert!(full_etteilla_reading(&json!({})).is_err());
  assert!(full_etteilla_reading(&json!({"deckId":"rws","seed":"x"})).is_err());
  assert!(full_etteilla_reading(&json!({"deckId":"etteilla","seed":"x","spreadType":"grand_tableau"})).is_err());
 }
}
