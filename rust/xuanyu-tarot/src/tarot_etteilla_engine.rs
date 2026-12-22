//! Grand Etteilla 78: source-equivalent native Rust reading of StarQue's
//! Etteilla cards, first-eight Creation Week and male/female significators.
//! Delegates deterministic shuffle/orientation to verified native Tarot core.
//! Every Etteilla card is reconstructed from source-authored static rules.
use serde_json::{json,Value};
use std::collections::{HashMap,HashSet};
use std::sync::OnceLock;
use crate::tarot_shuffle_engine::{source_tarot_shuffle, source_tarot_shuffle_prefix};
use crate::tarot_pair_engine::pair_reading;

fn src()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_etteilla_source.json", "tarot_etteilla_source.json"))
  .expect("Genuine original Grand Etteilla StarQue card corpus"))
}
fn card(cards:&[Value],id:u64)->Result<&Value,String>{
 cards.get(id as usize).ok_or_else(||format!("Grand Etteilla missing card {id}"))
}
/// Read source-selected 78 cards without emulating history that original
/// StarQue explicitly does not supply (Etteilla card-meaning restoration).
pub fn etteilla_reading(params:&Value)->Result<Value,String>{
 let seed=params["seed"].as_str().ok_or("Etteilla requires explicit seed")?;
 if params["deckId"].as_str().is_some_and(|d|d!="etteilla"){
  return Err("Use the original Etteilla deckId".into());
 }
 let spread=params["spreadType"].as_str().unwrap_or("three");
 let valid=src()["deck"]["caps"]["spreads"].as_array()
  .ok_or("Invalid source Etteilla spread caps")?;
 if !valid.iter().any(|s|s==spread){
  return Err("Etteilla spread outside original supported list".into());
 }
 let cards=src()["cards"].as_array().ok_or("Missing original Etteilla card pool")?;
 if cards.len()!=78{return Err("Etteilla original pool is not 78 cards".into());}
 let opts=&params["settings"];
 let mut forwarded=opts.as_object().cloned().unwrap_or_default();
 // Original Etteilla caps.blank is false; including a fake blank is invalid.
 forwarded.insert("includeBlank".into(),json!(false));
 let delegated=crate::tarot_draw_engine::compute_tarot_reading_core(
  &json!({"deckId":"rws","seed":seed,"spreadType":spread,"settings":forwarded}))?;
 let mut draws=Vec::new();
 for d in delegated["draws"].as_array().ok_or("Missing Rust Tarot draw core")?{
  let id=d["cardId"].as_u64().ok_or("Etteilla underlying draw without cardId")?;
  let mut output=json!({"position":d["position"],
   "cardId":id,"isReversed":d["isReversed"],"card":card(cards,id)?});
  if d["crossed"]==true{output["crossed"]=json!(true);}
  if opts["dignities"]==true{output["dignity"]=d["dignity"].clone();}
  draws.push(output);
 }
 let rest=delegated["restIds"].as_array().ok_or("Missing native Tarot rest order")?
  .iter().filter_map(Value::as_u64).collect::<Vec<_>>();
 let sign_id=delegated["significatorId"].as_u64();
 let significator=if let Some(id)=sign_id{
  let c=card(cards,id)?;
  json!({"sid":c["sid"],"cardId":id,"card":c})
 }else{Value::Null};
 let format_last=|v:&Value|->Result<Value,String>{
  if v.is_null(){return Ok(Value::Null);}
  let id=v["cardId"].as_u64().ok_or("Invalid original Etteilla bottom/cut card")?;
  Ok(json!({"card":card(cards,id)?,"isReversed":v["isReversed"]}))
 };
 let bottom=format_last(&delegated["bottomCard"])?;
 let cut=format_last(&delegated["cutCard"])?;
 // Original TP4 overlays: when a reading has >=4 cards and the number of
 // Majors is >=4 or >half, sequentially scan source restIds for minor cards.
 if opts["majorsOverlay"]==true && spread!="first_reversal" && draws.len()>=4{
  let major_indices=draws.iter().enumerate().filter(|(_,d)|d["card"]["arcana"]=="major")
   .map(|(i,_)|i).collect::<Vec<_>>();
  if major_indices.len()>=4||major_indices.len()*2>draws.len(){
   let use_reversals=opts["reversals"].as_bool().unwrap_or(true);
   let sh=source_tarot_shuffle(seed,78,use_reversals,0.5);
   let mut rev_by_id=HashMap::<u64,bool>::new();
   let order=sh["order"].as_array().ok_or("No Etteilla source shuffle")?;
   let mut reversed=sh["reversed"].as_array().ok_or("No Etteilla reversals")?
    .iter().map(|v|v==true).collect::<Vec<_>>();
   if use_reversals&&opts["reversalGen"]=="fingers3"{
    let fof=source_tarot_shuffle_prefix(&format!("{seed}|fof"),78,false,0.5,3);
    let three:HashSet<u64>=fof["order"].as_array().ok_or("No finger shuffle")?
      .iter().take(3).filter_map(Value::as_u64).collect();
    reversed=order.iter().map(|v|v.as_u64().is_some_and(|id|three.contains(&id))).collect();
   }else if use_reversals&&opts["reversalGen"]=="all"{
    reversed.fill(true);
   }
   for (v,rev) in order.iter().zip(reversed){
    if let Some(id)=v.as_u64(){rev_by_id.insert(id,rev);}
   }
   let mut ptr=0;
   for idx in major_indices{
    while ptr<rest.len(){
     let id=rest[ptr];ptr+=1;
     let c=card(cards,id)?;
     if c["arcana"]=="minor"{
      draws[idx]["overlay"]=json!({"cardId":id,"card":c,
        "isReversed":rev_by_id.get(&id).copied().unwrap_or(false)});
      break;
     }
    }
   }
  }
 }
 let chosen=draws.iter().map(|d|d["card"].clone()).collect::<Vec<_>>();
 let pairs=pair_reading(&chosen);
 Ok(json!({"deckId":"etteilla","seed":seed,"spreadType":spread,
  "draws":draws,"restIds":rest,"bottomCard":bottom,"cutCard":cut,
  "significator":significator,"firstReversal":delegated["firstReversal"],
  "pairs":pairs,"lenormand":Value::Null,"ook":Value::Null,
  "stage":"source-starque-etteilla-78-rust-native",
  "fullReadingAvailable":false}))
}
#[cfg(test)]
mod tests{
 use super::*;
 fn oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-etteilla-original-oracle.json")).unwrap()
 }
 #[test]
 fn all_462_source_etteilla_original_readings_exact(){
  let o=oracle();
  let rows=o["cases"].as_array().unwrap();
  assert_eq!(rows.len(),462);
  for row in rows{
   let r=etteilla_reading(&json!({"deckId":"etteilla","seed":row["seed"],
      "spreadType":row["spreadType"],"settings":row["settings"]})).unwrap();
   for key in ["draws","restIds","bottomCard","cutCard","significator",
      "firstReversal","pairs","ook","lenormand"]{
    assert_eq!(r[key],row["expected"][key],
      "Original Etteilla {key} seed {} spread {} settings {}",
       row["seed"],row["spreadType"],row["settings"]);
   }
  }
 }
 #[test]
 fn source_78_cards_and_creation_week_dual_significators(){
  let cards=src()["cards"].as_array().unwrap();
  assert_eq!(cards.len(),78);
  assert_eq!(src()["week"].as_array().unwrap().len(),8);
  for (i,c) in cards.iter().enumerate(){
   assert_eq!(c["id"].as_u64(),Some(i as u64));
   assert_eq!(c["etteillaNumber"].as_u64(),Some(i as u64));
   if i<8{assert_eq!(c["etteillaWeek"],src()["week"][i]);}
   else{assert!(c.get("etteillaWeek").is_none());}
  }
  assert_eq!(cards[0]["etteillaSig"],"man");
  assert_eq!(cards[7]["etteillaSig"],"woman");
 }
 #[test]
 fn original_etteilla_full_report_fixture_keeps_native_draws_equal(){
  // Original JavaScript builds the fixture. Native report parity is not yet claimed.
  let oracle:Value=serde_json::from_str(include_str!(
    "../test-data/tarot-etteilla-full-report-original-oracle.json")).unwrap();
  let rows=oracle["cases"].as_array().unwrap();
  assert_eq!(rows.len(),168);
  for row in rows{
   let native=etteilla_reading(&json!({"seed":row["seed"],"deckId":"etteilla",
     "spreadType":row["spreadType"],"settings":row["settings"]})).unwrap();
   for key in ["draws","restIds","bottomCard","cutCard",
      "significator","firstReversal","pairs","ook","lenormand"]{
    assert_eq!(native[key],row["reading"][key],
     "Etteilla source reading gap at {key}, spread {}, seed {}",
      row["spreadType"],row["seed"]);
   }
   assert!(row["expectedFull"].as_str().is_some_and(|s|s.contains("[逐牌详解]")));
  }
 }
 #[test] fn invalid_spread_deck_and_missing_seed_are_explicit_errors(){
  assert!(etteilla_reading(&json!({})).is_err());
  assert!(etteilla_reading(&json!({"seed":"x","deckId":"rws"})).is_err());
  assert!(etteilla_reading(&json!({"seed":"x","spreadType":"grand_tableau"})).is_err());
  assert!(etteilla_reading(&json!({"seed":"x","spreadType":"opening_of_key"})).is_err());
 }
}

