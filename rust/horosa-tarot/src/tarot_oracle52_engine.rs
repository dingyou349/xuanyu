//! Native source-equivalent 52-card Cartomancy/Sibilla reading selection.
//! Original XingQue engine/reading.js and decks/cartomancy.js/decks/sibilla.js.
//! Runtime uses only source deck data; source computed results in cfg(test).
use serde_json::{json,Value};
use std::collections::HashSet;
use std::sync::OnceLock;
use crate::tarot_shuffle_engine::{source_cut_index, source_tarot_shuffle, source_tarot_shuffle_prefix};
fn source()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("tarot_oracle52_source.json"))
  .expect("Original 52-card source rules"))
}
fn spreads()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("tarot_spreads_original.json"))
  .expect("Original Tarot 71-spread source"))
}
fn allowed(deck:&str,spread:&str)->bool{
 match deck{
  "cartomancy"=>matches!(spread,"single"|"three"|"three_sit"|"celtic"|"lenormand_box9"),
  "sibilla"=>matches!(spread,"single"|"three"|"three_sit"|"lenormand_box9"),
  _=>false
 }
}
/// Execute original generic buildReading draw orchestration with 52-card
/// source pools and 52-card seeded shuffle; no static golden answers loaded.
pub fn compute_oracle52_reading(params:&Value)->Result<Value,String>{
 let deck_id=params["deckId"].as_str().ok_or("52-card oracle requires explicit deckId")?;
 if !matches!(deck_id,"cartomancy"|"sibilla"){
  return Err("Source oracle52 requires cartomancy or sibilla; unsupported deck".into());
 }
 let seed=params["seed"].as_str().ok_or("Source oracle52 requires explicit seed")?;
 let spread=params["spreadType"].as_str().unwrap_or("three");
 if !allowed(deck_id,spread){
  return Err("This 52-card source deck does not support the selected spread".into());
 }
 let positions=spreads()["spreads"][spread]["positions"].as_array()
  .ok_or("Missing original source spread positions")?;
 let cards=source()["cards"][deck_id].as_array()
  .ok_or("Missing original 52-card deck")?;
 if cards.len()!=52{return Err("Original 52-card deck has invalid length".into());}
 let settings=&params["settings"];
 let reversals=settings["reversals"]==true;
 let shuffled=source_tarot_shuffle(seed,52,reversals,0.5);
 let order=shuffled["order"].as_array()
  .ok_or("Source shuffle failed to yield order")?;
 let mut reversed=shuffled["reversed"].as_array()
  .ok_or("Source shuffle failed to yield orientation")?
  .iter().map(|v|v==true).collect::<Vec<_>>();
 if reversals && settings["reversalGen"]=="fingers3"{
  let fof=source_tarot_shuffle_prefix(&format!("{seed}|fof"),52,false,0.5,3);
  let selected=fof["order"].as_array()
   .ok_or("Source finger-shuffle failed")?
   .iter().take(3).filter_map(Value::as_u64).collect::<HashSet<_>>();
  reversed=order.iter().map(|v|v.as_u64().is_some_and(|id|selected.contains(&id))).collect();
 }else if reversals && settings["reversalGen"]=="all"{
  reversed.iter_mut().for_each(|v|*v=true);
 }
 let crossing_upright=settings["crossingUpright"]!=false;
 let mut draws=Vec::new();
 for (i,pos) in positions.iter().enumerate(){
  let id=order.get(i).and_then(Value::as_u64)
   .ok_or("Not enough cards for original source spread")? as usize;
  let card=cards.get(id).ok_or("Original source draw index outside deck")?;
  let crossed=pos["crossFixed"]==true&&crossing_upright;
  let flipped=reversed[i]&&pos["alwaysUpright"]!=true;
  let mut draw=json!({
   "position":pos,
   "cardId":id,
   "isReversed":if crossed{false}else{flipped},
   "card":card
  });
  if crossed{draw["crossed"]=json!(true);}
  draws.push(draw);
 }
 let rest_ids=order.iter().skip(draws.len()).cloned().collect::<Vec<_>>();
 let bottom=if settings["showBottomCard"]==true{
  let id=order.last().unwrap().as_u64().unwrap() as usize;
  json!({"card":cards[id],"isReversed":reversed[51]})
 }else{Value::Null};
 let cut=if settings["showCutCard"]==true{
  let pos = source_cut_index(seed, 52, order.len());
  let id=order[pos].as_u64().unwrap() as usize;
  json!({"card":cards[id],"isReversed":reversed[pos]})
 }else{Value::Null};
 Ok(json!({
  "deckId":deck_id,"seed":seed,"spreadType":spread,
  "draws":draws,"restIds":rest_ids,"bottomCard":bottom,"cutCard":cut,
  "lenormand":Value::Null,"pairs":Value::Null,"ook":Value::Null,
  "firstReversal":Value::Null,
  "stage":"original-XingQue-52-card-source-draw-native",
  "fullReadingAvailable":false
 }))
}
#[cfg(test)]
mod tests{
 use super::*;
 fn oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-oracle52-original-oracle.json")).unwrap()
 }
 #[test]
 fn original_378_source_cartomancy_and_sibilla_52_readings_exact(){
  let src=oracle();
  let cases=src["cases"].as_array().unwrap();
  assert_eq!(cases.len(),378);
  for case in cases{
   let actual=compute_oracle52_reading(&json!({
    "deckId":case["deckId"],"spreadType":case["spreadType"],
    "seed":case["seed"],"settings":case["settings"]
   })).unwrap();
   for k in ["draws","restIds","bottomCard","cutCard","lenormand",
     "pairs","ook","firstReversal"]{
    assert_eq!(actual[k],case["expected"][k],
      "Original oracle52 {k} deck {} spread {} seed {} options {}",
       case["deckId"],case["spreadType"],case["seed"],case["settings"]);
   }
  }
 }
 #[test]
 fn original_all_104_cards_are_unmodified_source_deck_entities(){
  for deck in ["cartomancy","sibilla"]{
   let cards=source()["cards"][deck].as_array().unwrap();
   assert_eq!(cards.len(),52);
   for (i,c) in cards.iter().enumerate(){
    assert_eq!(c["id"].as_u64(),Some(i as u64));
    assert_eq!(c["arcana"].as_str(),Some(deck));
    assert!(c["name_cn"].as_str().is_some());
    assert!(c["meanings"]["up"].is_array());
    assert_eq!(c["keywords_upright"],c["keywords_reversed"]);
   }
  }
 }
 #[test]
 fn source_card_pool_and_spread_constraints_are_strict(){
  assert!(compute_oracle52_reading(&json!({})).is_err());
  assert!(compute_oracle52_reading(&json!({"deckId":"rws","seed":"x"})).is_err());
  assert!(compute_oracle52_reading(&json!({"deckId":"sibilla","seed":"x","spreadType":"celtic"})).is_err());
  assert!(compute_oracle52_reading(&json!({"deckId":"cartomancy","seed":"x","spreadType":"grand_tableau"})).is_err());
  let a=compute_oracle52_reading(&json!({"deckId":"sibilla","seed":"same"})).unwrap();
  let b=compute_oracle52_reading(&json!({"deckId":"cartomancy","seed":"same"})).unwrap();
  assert_eq!(a["draws"][0]["cardId"],b["draws"][0]["cardId"]);
  assert_ne!(a["draws"][0]["card"]["sid"],b["draws"][0]["card"]["sid"]);
 }
}
