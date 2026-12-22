//! Source-exact native Rust draws for historical Visconti and Minchiate
//! StarQue decks. Uses only original source card facts; golden read in tests.
use serde_json::{json,Value};
use std::sync::OnceLock;
use crate::tarot_shuffle_engine::{source_cut_index, source_tarot_shuffle, source_tarot_shuffle_prefix};
use crate::tarot_pair_engine::pair_reading;
use crate::tarot_draw_engine::original_element_dignity;

fn source()->&'static Value {
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_historical_source.json", "tarot_historical_source.json"))
   .expect("StarQue source historical card definitions"))
}
fn layouts()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_spreads_original.json", "tarot_spreads_original.json"))
   .expect("StarQue original spread positions"))
}
fn is_trump(c:&Value)->bool{
 c["arcana"]=="major"||c["arcana"].as_str().is_some_and(|s|s.ends_with("_trump"))
}
fn element_of(c:&Value, swap:bool)->Option<String>{
 let e=c["element"].as_str().filter(|s|!s.is_empty())
   .or_else(||{
    if !is_trump(c){return None;}
    let sign=c["astro"].as_str()?;
    match sign{
     "Aries"|"Leo"|"Sagittarius"=>Some("fire"),
     "Cancer"|"Scorpio"|"Pisces"=>Some("water"),
     "Gemini"|"Libra"|"Aquarius"=>Some("air"),
     "Taurus"|"Virgo"|"Capricorn"=>Some("earth"),
     _=>None
    }
   })?;
 let value=if swap&&!is_trump(c){
  match (c["suit"].as_str(),e){
   (Some("wands"),"fire")=>"air",
   (Some("swords"),"air")=>"fire",
   _=>e
  }
 }else{e};
 Some(value.to_owned())
}
pub fn historical_reading(params:&Value)->Result<Value,String>{
 let seed=params["seed"].as_str().ok_or("Historic source Tarot needs seed")?;
 let id=params["deckId"].as_str().ok_or("Historic Tarot needs deckId")?;
 if !matches!(id,"visconti"|"minchiate"){
  return Err("Supported historical decks are visconti or minchiate".into());
 }
 let metadata=&source()["decks"][id];
 let spread=params["spreadType"].as_str().unwrap_or("three");
 if !metadata["caps"]["spreads"].as_array()
   .ok_or("Historic source deck missing spreads")?
   .iter().any(|v|v==spread){
  return Err("This historical deck does not support selected spread".into());
 }
 let positions=layouts()["spreads"][spread]["positions"].as_array()
   .ok_or("Historic source layout does not exist")?;
 let cards=source()["cards"][id].as_array()
   .ok_or("Missing original historical deck")?;
 let size=cards.len();
 if (id=="visconti"&&size!=78)||(id=="minchiate"&&size!=97){
  return Err("Historic source has unexpected deck length".into());
 }
 let opts=&params["settings"];
 // Original buildReading always resolves settings against the deck, and the
 // resolved object is part of the saved reading/report contract.
 let effective=crate::tarot_reading_envelope::resolve(metadata,opts);
 let reverse=opts["reversals"].as_bool().unwrap_or(metadata["usesReversals"]==true);
 let prob=metadata["pReversed"].as_f64().unwrap_or(0.5);
 let shuffle=source_tarot_shuffle(seed,size,reverse,prob);
 let order=shuffle["order"].as_array().ok_or("Historic shuffle order missing")?
  .iter().map(|x|x.as_u64().unwrap() as usize).collect::<Vec<_>>();
 let mut rev=shuffle["reversed"].as_array().ok_or("Historic shuffle orientation missing")?
  .iter().map(|x|x==true).collect::<Vec<_>>();
 if reverse&&opts["reversalGen"]=="all" {rev.fill(true);}
 if reverse&&opts["reversalGen"]=="fingers3" {
  let fof=source_tarot_shuffle_prefix(&format!("{seed}|fof"),size,false,0.5,3);
  let chosen=fof["order"].as_array().ok_or("Finger shuffle missing")?
   .iter().take(3).filter_map(Value::as_u64)
   .collect::<std::collections::HashSet<_>>();
  rev=order.iter().map(|v|chosen.contains(&(*v as u64))).collect();
 }
 let get_card=|i:usize|cards.get(i).ok_or("Historic source card index outside deck");
 let mut draws=Vec::new();
 for (i,position) in positions.iter().enumerate(){
  let n=*order.get(i).ok_or("Historic spread larger than deck")?;
  let card=get_card(n)?;
  let crossed=opts["crossingUpright"]!=false && position["crossFixed"]==true;
  let mut draw=json!({"position":position,"cardId":n,
    "card":card,"isReversed":rev[i]&&position["alwaysUpright"]!=true&&!crossed});
  if crossed{draw["crossed"]=json!(true);}
  draws.push(draw);
 }
 if opts["dignities"]==true{
  let swapped=opts["suitElementSwap"]==true;
  let elems=draws.iter().map(|d|element_of(&d["card"],swapped))
   .collect::<Vec<_>>();
  for i in 0..draws.len(){
   let left=if i>0{elems[i-1].as_deref()}else{None};
   let right=elems.get(i+1).and_then(|x|x.as_deref());
   draws[i]["dignity"]=original_element_dignity(elems[i].as_deref(),
     left,right,opts["edVersion"]=="mathers");
  }
 }
 let consumed=draws.len();
 let rest_ids=order.iter().skip(consumed).copied().collect::<Vec<_>>();
 let paired=pair_reading(&draws.iter().map(|d|d["card"].clone()).collect::<Vec<_>>());
 // Original overlays do not consume the returned restIds.
 if opts["majorsOverlay"]==true&&draws.len()>=4{
  let major_indices=draws.iter().enumerate()
    .filter_map(|(i,d)|is_trump(&d["card"]).then_some(i)).collect::<Vec<_>>();
  if major_indices.len()>=4||major_indices.len()*2>draws.len(){
   let mut ptr=0usize;
   for i in major_indices{
    while ptr<rest_ids.len(){
     let n=rest_ids[ptr];let revflag=rev[consumed+ptr];ptr+=1;
     let card=get_card(n)?;
     if card["arcana"]=="minor"{
      draws[i]["overlay"]=json!({"cardId":n,"card":card,"isReversed":revflag});
      break;
     }
    }
   }
  }
 }
 let bottom=if opts["showBottomCard"]==true{
  let n=*order.last().ok_or("No source bottom card")?;
  json!({"card":get_card(n)?,"isReversed":rev[order.len()-1]})
 }else{Value::Null};
 let cut=if opts["showCutCard"]==true{
  let pos = source_cut_index(seed, size, order.len());
  json!({"card":get_card(order[pos])?,"isReversed":rev[pos]})
 }else{Value::Null};
 let question=if opts["question"].as_str().is_some_and(|s|!s.is_empty()){
  opts["question"].clone()
 }else{json!("")};
 let mut reading=json!({
  "deckId":id,"deckTitle":metadata["title"],"deckCaps":metadata["caps"],
  "seed":seed,"spreadType":spread,"question":question,
  "settings":effective,
  "draws":draws,"restIds":rest_ids,"bottomCard":bottom,"cutCard":cut,
  "significator":Value::Null,"firstReversal":Value::Null,
  "pairs":paired,"lenormand":Value::Null,"ook":Value::Null,
  "summary":Value::Null,
  "stage":"original-starque-historical-78-97-dynamic-rust",
  "fullReadingAvailable":false
 });
 // The source deck list (not the possibly blank/subset draw pool) is what
 // original reportText passes to quintessence/birth/timing.
 let structured=crate::tarot_report_structured::structured_report(&reading,cards)?;
 if !structured.is_null(){
  reading["summary"]=structured["summary"].clone();
  reading["verdict"]=structured["verdict"].clone();
  reading["quint"]=structured["verdict"]["quint"].clone();
  reading["timing"]=structured["timing"].clone();
  reading["comboHints"]=structured["comboHints"].clone();
  reading["birthCards"]=structured["birthCards"].clone();
 }
 reading["structuredReadingAvailable"]=json!(!structured.is_null());
 Ok(reading)
}
#[cfg(test)]
mod tests{
 use super::*;
 fn oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-historical-original-oracle.json")).unwrap()
 }
 #[test]
 fn source_all_720_visconti_and_minchiate_readings_exact(){
  let gold=oracle();
  let cases=gold["cases"].as_array().unwrap();
  assert_eq!(cases.len(),720);
  for row in cases{
   let got=historical_reading(&json!({
    "deckId":row["deckId"],"seed":row["seed"],
    "spreadType":row["spreadType"],"settings":row["settings"]
   })).unwrap();
   for key in ["draws","restIds","bottomCard","cutCard",
     "significator","firstReversal","pairs","lenormand","ook"]{
    assert_eq!(got[key],row["expected"][key],
      "Original historical {key}, deck {}, spread {}, seed {}, options {}",
      row["deckId"],row["spreadType"],row["seed"],row["settings"]);
   }
  }
 }
 #[test]
 fn source_historic_deck_identity_and_41_trump_structure(){
  let vis=source()["cards"]["visconti"].as_array().unwrap();
  let min=source()["cards"]["minchiate"].as_array().unwrap();
  assert_eq!(vis.len(),78);
  assert_eq!(min.len(),97);
  assert_eq!(vis.iter().filter(|c|c["arcana"]=="visconti_trump").count(),22);
  assert_eq!(min.iter().filter(|c|c["arcana"]=="minchiate_trump").count(),41);
  assert_eq!(min.iter().filter(|c|c["arcana"]=="minchiate_minor").count(),56);
  assert!(min.iter().all(|c|c["sid"]!="high_priestess"));
  for (i,c) in vis.iter().enumerate(){assert_eq!(c["id"],i);}
  for (i,c) in min.iter().enumerate(){assert_eq!(c["id"],i);}
  assert!(source()["dummettOrders"]["A"].is_object());
  assert!(source()["dummettOrders"]["B"].is_object());
  assert!(source()["dummettOrders"]["C"].is_object());
 }
 #[test]
 fn bad_history_inputs_fail_closed_and_source_deck_caps_apply(){
  assert!(historical_reading(&json!({})).is_err());
  assert!(historical_reading(&json!({"deckId":"rws","seed":"x"})).is_err());
  assert!(historical_reading(&json!({"deckId":"visconti","seed":"x","spreadType":"first_reversal"})).is_err());
  assert!(historical_reading(&json!({"deckId":"minchiate","seed":"x","spreadType":"opening_of_key"})).is_err());
 }
}
