//! Three source-faithful Continental tarot variants: Wirth(22), BOTA(78),
//! Egyptian(22). Actual per-call Rust seeded draws; source JS oracle test-only.
use serde_json::{json, Value};
use std::collections::HashSet;
use std::sync::OnceLock;
use crate::tarot_shuffle_engine::{source_cut_index, source_tarot_shuffle, source_tarot_shuffle_prefix};
use crate::tarot_pair_engine::pair_reading;

fn src()->&'static Value{
 static V:OnceLock<Value>=OnceLock::new();
 V.get_or_init(||serde_json::from_str(include_str!("tarot_continental_source.json"))
   .expect("Genuine original StarQue continental cards/decks"))
}
fn spreads()->&'static Value{
 static V:OnceLock<Value>=OnceLock::new();
 V.get_or_init(||serde_json::from_str(include_str!("tarot_spreads_original.json"))
   .expect("Genuine StarQue 71 spread corpus"))
}
fn sign_suit(sign:&str)->Option<&'static str>{
 Some(match sign{
  "Aries"|"Leo"|"Sagittarius"=>"wands",
  "Cancer"|"Scorpio"|"Pisces"=>"cups",
  "Gemini"|"Libra"|"Aquarius"=>"swords",
  "Taurus"|"Virgo"|"Capricorn"=>"pentacles",
  _=>return None
 })
}
fn sig_sid(sig:&Value)->Option<String>{
 match sig["mode"].as_str().unwrap_or("none"){
  "manual"=>sig["manualId"].as_str().filter(|s|!s.is_empty()).map(str::to_owned),
  "etteilla"=>Some(if sig["gender"]=="female"{"the_chariot"}else{"the_fool"}.into()),
  "auto"=>{
   let suit=sign_suit(sig["sign"].as_str()?)?;
   let age=sig["age"].as_f64().or_else(||sig["age"].as_str()
     .filter(|s|!s.is_empty()).and_then(|s|s.parse::<f64>().ok()));
   let rank=if age.is_some_and(|a|a<18.){"page"}
     else if sig["gender"]=="female"{"queen"}
     else if age.is_some_and(|a|a>=35.){"king"}
     else{"knight"};
   Some(format!("{suit}_{rank}"))
  }
  _=>None
 }
}
pub fn continental_reading(params:&Value)->Result<Value,String>{
 let seed=params["seed"].as_str().ok_or("Continental tarot requires an explicit seed")?;
 let deck_id=params["deckId"].as_str().ok_or("Continental tarot requires an explicit deckId")?;
 if !matches!(deck_id,"wirth"|"bota"|"egyptian"){
  return Err("Supported Continental StarQue decks: wirth,bota,egyptian".into());
 }
 let meta=&src()["decks"][deck_id];
 let requested=params["spreadType"].as_str().unwrap_or("three");
 let caps_spreads=meta["caps"]["spreads"].as_array()
   .ok_or("Invalid original Continental deck spread caps")?;
 if !caps_spreads.iter().any(|s|s==requested){
  return Err("This Continental deck does not support the selected spread".into());
 }
 let spread=&spreads()["spreads"][requested];
 let positions=spread["positions"].as_array().ok_or("Original spread lacks positions")?;
 let opts=&params["settings"];
 // Original buildReading resolves every setting against the deck and stores
 // the effective object in reading.settings (verdict/quint/timing depend on it).
 let effective=crate::tarot_reading_envelope::resolve(meta,opts);
 let uses_reverse=opts["reversals"].as_bool()
  .unwrap_or(meta["usesReversals"]==true);
 let mut cards=src()["pools"][deck_id].as_array()
  .ok_or("Missing original Continental deck cards")?.clone();
 let subset=spread["subset"]=="majors";
 if subset{cards.retain(|card|card["arcana"]=="major");}
 else if deck_id=="bota"&&opts["includeBlank"]==true{
  cards.push(src()["blank"].clone());
 }
 let pool_size=cards.len();
 let sig=if meta["caps"]["significator"]==true{
  sig_sid(&opts["sig"]).and_then(|sid|
   cards.iter().find(|c|c["sid"]==sid).cloned())
 }else{None};
 let sig_id=sig.as_ref().and_then(|v|v["id"].as_u64());
 let shuffle=source_tarot_shuffle(seed,pool_size,uses_reverse,
      meta["pReversed"].as_f64().unwrap_or(0.5));
 let mut order=shuffle["order"].as_array().ok_or("Missing original shuffle order")?
  .iter().filter_map(Value::as_u64).collect::<Vec<_>>();
 let mut rev=shuffle["reversed"].as_array().ok_or("Missing original reversal flags")?
  .iter().map(|v|v==true).collect::<Vec<_>>();
 if uses_reverse&&opts["reversalGen"]=="fingers3"{
  let fof=source_tarot_shuffle_prefix(&format!("{seed}|fof"),pool_size,false,0.5,3);
  let three:HashSet<u64>=fof["order"].as_array().ok_or("Missing finger shuffle")?
   .iter().take(3).filter_map(Value::as_u64).collect();
  rev=order.iter().map(|id|three.contains(id)).collect();
 }else if uses_reverse&&opts["reversalGen"]=="all"{
  rev.iter_mut().for_each(|r|*r=true);
 }
 if let Some(sig)=sig_id{
  let pairs=order.into_iter().zip(rev)
    .filter(|(id,_)|*id!=sig).collect::<Vec<_>>();
  (order,rev)=pairs.into_iter().unzip();
 }
 let resolve=|id:u64|cards.iter().find(|c|c["id"].as_u64()==Some(id)).cloned();
 let mut draws=Vec::new();
 let mut first_reversal=Value::Null;
 let mut consumed=0usize;
 if spread["firstReversal"]==true{
  if !uses_reverse{
   first_reversal=json!({"error":"此占法以「第一张逆位牌」为讯息载体,须先在左栏开启逆位。"});
  }else if let Some(i)=rev.iter().position(|r|*r){
   let id=order[i];
   let card=resolve(id).ok_or("Invalid original first-reversed card")?;
   draws.push(json!({"position":positions[0],"cardId":id,
     "isReversed":true,"card":card}));
   consumed=i+1;
   let (level,note)=if consumed<=2{
    ("强而活跃","前两张即现逆位:此议题能量很强、当前非常活跃。")
   }else if consumed<=5{
    ("中等在场","数张内现逆位:议题在场,可正常展开解读。")
   }else if consumed<=10{
    ("深藏无意识","翻过五张方见逆位:内容深藏于无意识,或机会窗尚远。")
   }else{
    ("意义有限","翻过十张才见逆位:此问当下意义不大——改日再问,或换个问法。")
   };
   first_reversal=json!({"count":consumed,"level":level,"note":note,
       "questions":spread["questions"].as_array().cloned().unwrap_or_default()});
  }else{
   first_reversal=json!({"error":"整副皆正位——此次没有逆位讯息,可视为能量通畅,或换个问题再占。"});
  }
 }else{
  let crossing=opts["crossingUpright"]!=false;
  for (i,pos) in positions.iter().enumerate(){
   let id=*order.get(i).ok_or("Continental spread exceeds the source pool")?;
   let card=resolve(id).ok_or("Continental draw lacks source card")?;
   let mut draw=json!({"position":pos,"cardId":id,
    "isReversed":rev[i]&&pos["alwaysUpright"]!=true,"card":card});
   if pos["crossFixed"]==true&&crossing{
    draw["crossed"]=json!(true);
    draw["isReversed"]=json!(false);
   }
   draws.push(draw);
  }
  consumed=draws.len();
 }
 let pairs_cards=draws.iter().map(|d|d["card"].clone()).collect::<Vec<_>>();
 // Original TP4 overlays: only when requested AND major count threshold is met.
 if opts["majorsOverlay"]==true && spread["firstReversal"]!=true && draws.len()>=4{
  let major_indices=draws.iter().enumerate().filter(|(_,d)|
    d["card"]["arcana"]=="major").map(|(i,_)|i).collect::<Vec<_>>();
  if major_indices.len()>=4||major_indices.len()*2>draws.len(){
   let mut ptr=consumed;
   for i in major_indices{
    while ptr<order.len(){
     let id=order[ptr];let rv=rev[ptr];ptr+=1;
     if let Some(c)=resolve(id).filter(|c|c["arcana"]=="minor"){
       draws[i]["overlay"]=json!({"cardId":id,"card":c,"isReversed":rv});
       break
     }
    }
   }
  }
 }
 let pair=pair_reading(&pairs_cards);
 let rest=order.iter().skip(consumed).copied().collect::<Vec<_>>();
 let bottom=if opts["showBottomCard"]==true&&!order.is_empty(){
  let i=order.len()-1;json!({"card":resolve(order[i]),"isReversed":rev[i]})
 }else{Value::Null};
 let cut=if opts["showCutCard"]==true&&!order.is_empty(){
  let i = source_cut_index(seed, pool_size, order.len());
  json!({"card":resolve(order[i]),"isReversed":rev[i]})
 }else{Value::Null};
 let significator=sig.map(|card|json!({"sid":card["sid"],"cardId":card["id"],"card":card}));
 let question=if opts["question"].as_str().is_some_and(|s|!s.is_empty()){
  opts["question"].clone()
 }else{json!("")};
 let mut reading=json!({"deckId":deck_id,"deckTitle":meta["title"],
   "deckCaps":meta["caps"],"seed":seed,"spreadType":requested,
   "question":question,"settings":effective,
   "draws":draws,"restIds":rest,
   "bottomCard":bottom,"cutCard":cut,"significator":significator,
   "firstReversal":first_reversal,"pairs":pair,
   "lenormand":Value::Null,"ook":Value::Null,"summary":Value::Null,
   "stage":"source-original-continental-22-78-dynamic",
   "fullReadingAvailable":false});
 // Original reportText/verdict always uses getDeckCards(deckId), i.e. the
 // base deck list without the optional blank or major-subset pool.
 let base_cards=src()["pools"][deck_id].as_array()
   .ok_or("Missing original Continental base deck")?;
 let structured=crate::tarot_report_structured::structured_report(&reading,base_cards)?;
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
  serde_json::from_str(include_str!("../test-data/tarot-continental-original-oracle.json")).unwrap()
 }
 #[test]
 fn all_1080_original_continental_22_78_source_readings_match(){
  let o=oracle();
  let rows=o["cases"].as_array().unwrap();
  assert_eq!(rows.len(),1080);
  for row in rows{
   let result=continental_reading(&json!({
    "deckId":row["deckId"],"seed":row["seed"],"spreadType":row["spreadType"],
    "settings":row["settings"]})).unwrap();
   for key in ["draws","restIds","bottomCard","cutCard","significator",
     "firstReversal","pairs","lenormand","ook"]{
    assert_eq!(result[key],row["expected"][key],
      "Continental {key} deck {} spread {} seed {} settings {}",
      row["deckId"],row["spreadType"],row["seed"],row["settings"]);
   }
  }
 }
 #[test]
 fn all_three_continental_source_pools_are_real_and_separate(){
  for (name,size) in [("wirth",22),("bota",78),("egyptian",22)]{
   let deck=src()["pools"][name].as_array().unwrap();
   assert_eq!(deck.len(),size);
   for (idx,c) in deck.iter().enumerate(){
    assert_eq!(c["id"].as_u64(),Some(idx as u64));
   }
  }
 }
 #[test]
 fn unsupported_spreads_inputs_fail_not_fake_fallback(){
  assert!(continental_reading(&json!({})).is_err());
  assert!(continental_reading(&json!({"deckId":"rws","seed":"x"})).is_err());
  assert!(continental_reading(&json!({"deckId":"wirth","seed":"x","spreadType":"first_reversal"})).is_err());
  assert!(continental_reading(&json!({"deckId":"egyptian","seed":"x","spreadType":"opening_of_key"})).is_err());
  let one=continental_reading(&json!({"deckId":"wirth","seed":"fixed","spreadType":"three"})).unwrap();
  let two=continental_reading(&json!({"deckId":"egyptian","seed":"fixed","spreadType":"three"})).unwrap();
  assert_eq!(one["draws"],two["draws"]);
 }
}
