//! BOTA (Paul Foster Case, 78) full native reading/report.
//! Original continental.js defines BOTA over the shared CORE78 deck with
//! nameKey rws, so it takes the same buildReading/reportText path as the four
//! core decks. Only deck identity/caps/defaults differ.
use serde_json::{json,Value};
use std::sync::OnceLock;
use crate::tarot_reading_envelope::{full_reading_for,overview};
use crate::tarot_meaning_engine::source_card;

fn meta()->&'static Value{
 static M:OnceLock<Value>=OnceLock::new();
 M.get_or_init(||{
  let data:Value=serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_continental_source.json", "tarot_continental_source.json"))
    .expect("Original continental deck facts");
  data["decks"]["bota"].clone()
 })
}
fn core_cards()->&'static Vec<Value>{
 static C:OnceLock<Vec<Value>>=OnceLock::new();
 C.get_or_init(||(0..78).filter_map(source_card).cloned().collect())
}
/// The actual original buildReading('bota', ...) object.
pub fn bota_reading(params:&Value)->Result<Value,String>{
 if params["deckId"].as_str().is_some_and(|id|id!="bota"){
  return Err("BOTA full reading requires deckId bota".into());
 }
 let seed=params["seed"].as_str()
   .ok_or("BOTA full reading requires an explicit seed")?;
 full_reading_for(params,"bota",meta(),"rws",seed)
}
pub fn native_bota_full_report(params:&Value)->Result<Value,String>{
 let reading=bota_reading(params)?;
 let report_overview=overview(&reading);
 let report_detail=crate::tarot_report_detail_engine::report_detail(&reading)?;
 let report_verdict_pairs=crate::tarot_report_verdict_pair_engine::verdict_pair_report(
   &reading,&params["reportOptions"])?;
 let report_tail=crate::tarot_report_tail_engine::report_tail(&reading)?;
 let report_preview=if report_detail.is_empty(){report_overview.clone()}else{
  let mut parts=vec![report_overview.as_str(),report_detail.as_str()];
  if !report_verdict_pairs.is_empty(){parts.push(report_verdict_pairs.as_str());}
  if !report_tail.is_empty(){parts.push(report_tail.as_str());}
  parts.join("\n")
 };
 let mut out=json!({"reading":reading,
  "reportOverview":report_overview,"reportDetail":report_detail,
  "reportVerdictPairs":report_verdict_pairs,"reportTail":report_tail,
  "reportPreview":report_preview,
  "completeBotaReportAvailable":true,
  "completeCoreReportAvailable":true,
  "completeReportAvailable":false,"fullReadingAvailable":true});
 crate::tarot_report_structured::attach_structured(
   &mut out,&reading,core_cards(),params["reportOptions"]["clarifier"]==true)?;
 crate::tarot_display_facts::attach_display_rows(&mut out,&reading)?;
 Ok(out)
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn bota_matches_rws_draws_but_keeps_its_own_deck_identity(){
  let bota=bota_reading(&json!({"deckId":"bota","seed":"probe-seed",
    "spreadType":"three","settings":{"reversals":true}})).unwrap();
  let rws=crate::tarot_reading_envelope::full_reading(&json!({
    "deckId":"rws","seed":"probe-seed","spreadType":"three",
    "settings":{"reversals":true}})).unwrap();
  assert_eq!(bota["deckId"],"bota");
  assert_eq!(bota["deckTitle"],meta()["title"]);
  assert_eq!(bota["draws"],rws["draws"]);
  assert_eq!(bota["summary"],rws["summary"]);
  assert_eq!(bota["settings"],rws["settings"]);
 }
 #[test]
 fn original_bota_full_report_cases_match_text_and_structured_fields(){
  let oracle:Value=serde_json::from_str(include_str!(
    "../test-data/tarot-structured-original-oracle.json")).unwrap();
  let rows=oracle["cases"].as_array().unwrap();
  let mut count=0;
  for row in rows{
   if row["deckId"]!="bota"{continue;}
   count+=1;
   let params=json!({"deckId":"bota","seed":row["seed"],
     "spreadType":row["spreadType"],"settings":row["settings"],
     "reportOptions":{"clarifier":row["clarifier"]}});
   let out=native_bota_full_report(&params).unwrap();
   assert_eq!(out["reportPreview"],row["expectedFull"],
     "Original BOTA full report {} {}",row["spreadType"],row["seed"]);
   for key in ["summary","verdict","timing","comboHints","birthCards"]{
    assert_eq!(out[key],row["expected"][key],
      "BOTA structured {key} {} {}",row["spreadType"],row["seed"]);
   }
   assert_eq!(out["quint"],row["expected"]["verdict"]["quint"]);
   assert_eq!(out["completeBotaReportAvailable"],true);
  }
  assert_eq!(count,10);
 }
 #[test]
 fn wrong_deck_and_missing_seed_fail_closed(){
  assert!(bota_reading(&json!({})).is_err());
  assert!(bota_reading(&json!({"deckId":"rws","seed":"x"})).is_err());
  assert!(bota_reading(&json!({"deckId":"bota","spreadType":"three"})).is_err());
 }
}
