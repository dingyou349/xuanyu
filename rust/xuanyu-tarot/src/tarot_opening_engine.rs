//! Source-equivalent Golden Dawn / Thoth Opening of the Key (all five phases).
//! Real JS: astrostudyui/src/components/tarot/engine/openingOfKey.js.
//! No stored prediction fixtures: each stage runs original SHA256
//! Mulberry32 shuffle, four dealing pools, anchored circular chains/pairing.
use serde_json::{json,Value};
use std::collections::HashSet;
use std::sync::OnceLock;
use crate::tarot_shuffle_engine::source_tarot_shuffle;
use crate::tarot_draw_engine::original_element_dignity;
fn corpus()->&'static Value{
 static SRC:OnceLock<Value>=OnceLock::new();
 SRC.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_core78_original.json", "tarot_core78_original.json")).unwrap())
}
fn card(id:usize)->&'static Value{
 crate::tarot_meaning_engine::source_card(id).expect("original card pool id 0..78")
}
fn element(c:&Value)->Option<&str>{
 if let Some(e)=c["element"].as_str().filter(|e|!e.is_empty()){return Some(e);}
 if c["arcana"]=="major"{
  return c["astro"].as_str().and_then(|a|corpus()["signElement"][a].as_str());
 }
 None
}
fn count_value(c:&Value,sephira:bool)->usize{
 if sephira {
   if let Some(v)=match c["court"].as_str(){
     Some("king")=>Some(2),Some("queen")=>Some(3),
     Some("knight")=>Some(6),Some("page")=>Some(9),_=>None,
   }{return v;}
 }
 c["countingValue"].as_u64().filter(|n|*n!=0).unwrap_or(1) as usize
}
fn facing(c:&Value,rev:bool)->i64{
 let normal=match c["court"].as_str(){
   Some("king"|"knight")=>-1,_=>1,
 };
 if rev{-normal}else{normal}
}
fn pile_chain(pile:&[(usize,bool)],start:usize,sephira:bool)->Vec<Value>{
 if pile.is_empty(){return Vec::new();}
 let n=pile.len();
 let mut seen=HashSet::new();
 seen.insert(start);
 let mut cursor=start;
 let mut chain=vec![json!({"card":card(pile[start].0),"isReversed":pile[start].1})];
 for _ in 0..n.min(13){
  let (id,rev)=pile[cursor];
  let steps=count_value(card(id),sephira) as i64 * facing(card(id),rev);
  cursor=(cursor as i64+steps).rem_euclid(n as i64) as usize;
  if !seen.insert(cursor){break;}
  let (id,rev)=pile[cursor];
  chain.push(json!({"card":card(id),"isReversed":rev}));
 }
 chain
}
fn pile_pairs(pile:&[(usize,bool)])->Vec<Value>{
 let mut pairs=Vec::new();
 if pile.is_empty(){return pairs;}
 let mut i=0;
 let mut j=pile.len()-1;
 while i<j{
  let (a,ar)=pile[i];
  let (b,br)=pile[j];
  let dig=original_element_dignity(element(card(a)),element(card(b)),None,false);
  pairs.push(json!({"a":card(a),"b":card(b),"aRev":ar,
      "bRev":br,"strength":dig["strength"],"notes":dig["notes"]}));
  i+=1;j-=1;
 }
 if i==j{
  pairs.push(json!({"a":card(pile[i].0),"b":null,
    "aRev":pile[i].1,"bRev":false,"strength":null,
    "notes":"","center":true}));
 }
 pairs
}
const SIZES:[usize;4]=[4,12,36,10];
const NAMES:[&str;4]=[
 "四元素 / YHVH 四界","黄道十二宫","三十六旬(Decan)","生命之树 10 质点",
];
const FOUR_LABELS:[&str;4]=[
 "火·权杖界(Yod)","水·圣杯界(Heh)","风·宝剑界(Vav)","土·钱币界(Heh末)",
];
const TEN_LABELS:[&str;10]=[
 "Kether 王冠","Chokmah 智慧","Binah 理解","Chesed 仁慈","Geburah 严厉",
 "Tiphareth 美","Netzach 胜利","Hod 荣耀","Yesod 根基","Malkuth 王国",
];
/// Mirrors JS openingOfKey(deckCards,sigId,seed,{table}) using the
/// canonical CORE78 or its original 79th blank-card extension.
/// Error object for missing/invalid sig mirrors original JS.
pub fn opening_of_key(seed:&str,sig_id:Option<usize>,sephira:bool)->Value{
 opening_of_key_pool(seed,sig_id,sephira,78)
}
pub fn opening_of_key_pool(seed:&str,sig_id:Option<usize>,sephira:bool,pool_size:usize)->Value{
 let Some(sig)=sig_id else{return json!({"error":
  "开钥必须选定指示牌（Significator），它是全部五操作的锚点。"})};
 if sig>=pool_size{return json!({"error":"指示牌不在此牌组。"});}
 let mut operations=Vec::new();
 let mut summaries=Vec::new();
 for op in 1..=4{
  let size=SIZES[op-1];
  let sh=source_tarot_shuffle(&format!("{seed}|ook{op}"),pool_size,true,0.5);
  let order=sh["order"].as_array().unwrap();
  let rev=sh["reversed"].as_array().unwrap();
  let mut piles=vec![Vec::<(usize,bool)>::new();size];
  for i in 0..pool_size{
   let id=order[i].as_u64().unwrap() as usize;
   piles[i%size].push((id,rev[i]==true));
  }
  let mut found=None;
  for (idx,p) in piles.iter().enumerate(){
   if let Some(at)=p.iter().position(|(id,_)|*id==sig){
    found=Some((idx,at));break;
   }
  }
  let (pile_idx,start)=found.expect("complete shuffled 78 contains sig");
  let pile=&piles[pile_idx];
  let label=match op{
    1=>FOUR_LABELS[pile_idx].to_owned(),
    4=>TEN_LABELS[pile_idx].to_owned(),
    _=>format!("第 {} 宫/旬",pile_idx+1),
  };
  let chain=pile_chain(pile,start,sephira);
  let pairs=pile_pairs(pile);
  summaries.push(format!("{}→落「{}」(链{}·配对{})",
      NAMES[op-1],label,chain.len(),pairs.len()));
  operations.push(json!({"op":op,"name":NAMES[op-1],
    "pileLabel":label,"pileIndex":pile_idx,
    "pileSize":pile.len(),"chain":chain,"pairs":pairs}));
 }
 let op5=json!({"op":5,"name":"细化 / 收束","summary":summaries.join("；")});
 json!({"sigId":sig,"operations":operations,"op5":op5})
}
/// Test projection only, excludes verbose source full card objects from
/// golden oracle while requiring them in actual runtime response.
#[allow(dead_code)]
fn projection(r:&Value)->Value{
 if r.is_null()||r["error"].is_string(){return r.clone();}
 let operations=r["operations"].as_array().unwrap().iter().map(|op|{
  let chains=op["chain"].as_array().unwrap().iter()
   .map(|x|json!({"cardId":x["card"]["id"],"isReversed":x["isReversed"]}))
   .collect::<Vec<_>>();
  let pairs=op["pairs"].as_array().unwrap().iter().map(|p|{
   let mut val=json!({"aId":p["a"]["id"],"bId":p["b"]["id"],
     "aRev":p["aRev"],"bRev":p["bRev"],
     "strength":p["strength"],"notes":p["notes"]});
   if p["center"]==true{val["center"]=json!(true);}
   val
  }).collect::<Vec<_>>();
  json!({"op":op["op"],"name":op["name"],"pileLabel":op["pileLabel"],
    "pileIndex":op["pileIndex"],"pileSize":op["pileSize"],
    "chain":chains,"pairs":pairs})
 }).collect::<Vec<_>>();
 json!({"sigId":r["sigId"],"operations":operations,"op5":r["op5"]})
}
pub fn compute_opening_of_key(params:&Value)->Result<Value,String>{
 let deck=params["deckId"].as_str().ok_or("Tarot Opening of Key needs explicit deckId")?;
 if !matches!(deck,"golden_dawn"|"thoth"){
    return Err("Opening of the Key only supports source Golden Dawn / Thoth decks".into());
 }
 let seed=params["seed"].as_str().ok_or("Opening of the Key needs explicit seed")?;
 // JavaScript distinguishes a missing/null significator from a present
 // but invalid one. In particular false, negative and numeric strings are
 // NOT null (and do not match any strict numeric original card id).
 let sig_id=match params.get("sigId"){
   None|Some(Value::Null)=>None,
   Some(v)=>{
     let valid=v.as_u64().or_else(||v.as_f64()
        .filter(|n|n.is_finite() && *n>=0.0 && *n<=78.0 && n.fract()==0.0)
        .map(|n|n as u64));
     Some(valid.filter(|n|*n<=78).map(|n|n as usize).unwrap_or(usize::MAX))
   }
 };
 let table=params["table"].as_str()==Some("sephira");
 let pool_size=if params["includeBlank"]==true{79}else{78};
 Ok(opening_of_key_pool(seed,sig_id,table,pool_size))
}
#[cfg(test)]
mod tests{
 use super::*;
 fn oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-opening-original-oracle.json")).unwrap()
 }
 #[test]
 fn original_140_source_opening_five_ops_standard_and_sephira(){
  let gold=oracle();
  let cases=gold["cases"].as_array().unwrap();
  assert_eq!(cases.len(),140);
  for c in cases{
   let seed=c["seed"].as_str().unwrap();
   let sig=c["sigId"].as_u64().unwrap() as usize;
   let sephira=c["table"]=="sephira";
   let actual=projection(&opening_of_key(seed,Some(sig),sephira));
   assert_eq!(actual,c["expected"],
       "StarQue Opening Key sig {} seed {} table {}",c["sigId"],c["seed"],c["table"]);
  }
 }
 #[test]
 fn starque_24_79_card_blank_pool_cases_match_exact(){
  let source=oracle();
  let rows=source["blankCases"].as_array().unwrap();
  assert_eq!(rows.len(),24);
  for row in rows{
   let actual=projection(&opening_of_key_pool(row["seed"].as_str().unwrap(),
      row["sigId"].as_u64().map(|x|x as usize),row["table"]=="sephira",79));
   assert_eq!(actual,row["expected"],
     "StarQue 79-card Opening of the Key seed {} sig {} table {}",
     row["seed"],row["sigId"],row["table"]);
  }
 }
 #[test]
 fn original_errors_and_empty_guards_source_semantics(){
  let gold=oracle();
  for c in gold["guards"].as_array().unwrap(){
   let actual=compute_opening_of_key(&json!({
     "deckId":"golden_dawn","seed":c["seed"],"sigId":c["sigId"],
     "table":c["table"]})).unwrap();
   assert_eq!(actual,c["expected"]);
  }
  assert_eq!(gold["guards"].as_array().unwrap().len(),7);
  assert!(compute_opening_of_key(&json!({"deckId":"rws","seed":"x","sigId":0})).is_err());
  assert!(compute_opening_of_key(&json!({"deckId":"thoth","sigId":0})).is_err());
  let a=compute_opening_of_key(&json!({"deckId":"golden_dawn","seed":"x","sigId":77})).unwrap();
  assert_eq!(a["operations"].as_array().unwrap().len(),4);
  assert_eq!(a["op5"]["op"],5);
 }
 #[test]
 fn original_source_reading_integration_covers_both_decks_and_guard_modes(){
  let src=oracle();
  for c in src["integrated"].as_array().unwrap(){
   let wanted=&c["expected"];
   let cap=c["deckId"]=="golden_dawn"||c["deckId"]=="thoth";
   let mode=c["settings"]["sig"]["mode"].as_str().unwrap_or("none");
   let count=if c["settings"]["includeBlank"]==true{79}else{78};
   let result=if !cap{Value::Null}
     else if mode=="none"{opening_of_key_pool(c["seed"].as_str().unwrap(),None,
       c["settings"]["ookTable"]=="sephira",count)}
     else{
       let sig=corpus()["cards"].as_array().unwrap().iter()
         .find(|card|card["sid"]=="wands_king")
         .and_then(|v|v["id"].as_u64()).unwrap() as usize;
       opening_of_key_pool(c["seed"].as_str().unwrap(),Some(sig),
          c["settings"]["ookTable"]=="sephira",count)
     };
   let native=crate::tarot_draw_engine::compute_tarot_reading_core(
     &json!({"deckId":c["deckId"],"seed":c["seed"],
       "spreadType":"opening_of_key","settings":c["settings"]})).unwrap();
   assert_eq!(projection(&native["ook"]),*wanted,
     "Rust source reading opening {} {} {}",
       c["deckId"],c["seed"],c["settings"]);
   assert_eq!(projection(&result),*wanted,
       "source opening integration {} {} {}",
       c["deckId"],c["seed"],c["settings"]);
  }
 }
}
