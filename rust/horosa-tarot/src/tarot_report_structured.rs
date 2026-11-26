//! Structured native Tarot report fields derived from the original JS
//! verdict.js / timingMethods.js / comboThemes.js / reportText.js logic.
//! Everything is recomputed from real draws and the actual deck card list;
//! a genuinely absent source value (e.g. Minchiate trump number 2) stays null.
use serde_json::{json,Value};
use std::sync::OnceLock;
use crate::tarot_verdict_engine::{major_by_number,original_yes_no,quintessence_card,
  theosophical_groups_for};
use crate::tarot_timing_engine::timing_lines;
use crate::tarot_report_verdict_pair_engine::{report_clarifier,structured_combo_hints};
use crate::tarot_draw_engine::summarize_source;

fn rules()->&'static Value{
 static V:OnceLock<Value>=OnceLock::new();
 V.get_or_init(||serde_json::from_str(include_str!(
   "tarot_report_verdict_rules_original.json"))
   .expect("Original StarQue report rule table"))
}
fn truthy(v:&Value)->bool{match v{
 Value::Null=>false,Value::Bool(v)=>*v,
 Value::String(v)=>!v.is_empty(),
 Value::Number(v)=>v.as_f64().is_some_and(|n|n!=0.),
 _=>true,
}}
fn js_num(v:&Value)->Option<i64>{
 match v{
  Value::Number(n)=>n.as_i64().or_else(||n.as_f64()
     .filter(|v|v.is_finite()).map(|v|v as i64)),
  Value::String(s)=>s.trim().parse::<f64>().ok()
     .filter(|v|v.is_finite()).map(|v|v as i64),
  Value::Bool(b)=>Some(if *b{1}else{0}),
  Value::Null=>Some(0),_=>None,
 }
}
fn reduce_to(mut n:i64,cap:i64)->i64{
 while n>cap{
  n=n.to_string().bytes().filter(|b|b.is_ascii_digit())
    .map(|b|i64::from(b-b'0')).sum();
 }
 n
}
fn pack(card:Option<Value>)->Value{
 match card{
  Some(c)=>json!({"cardId":c["id"],"card":c}),
  None=>Value::Null,
 }
}
fn birth_slot(number:i64,card:Option<&Value>)->Value{
 match card{
  Some(c)=>json!({"number":number,"cardId":c["id"],"card":c}),
  None=>json!({"number":number,"cardId":Value::Null,"card":Value::Null}),
 }
}
/// Original reportText.js [生命牌] lookup against the actual deck cards.
fn birth_cards(settings:&Value,deck_cards:&[Value])->Value{
 let birth=&settings["birth"];
 if !truthy(&birth["year"])||!truthy(&birth["month"])||!truthy(&birth["day"]){
  return Value::Null;
 }
 let (Some(y),Some(m),Some(d))=(js_num(&birth["year"]),js_num(&birth["month"]),
   js_num(&birth["day"]))else{return Value::Null;};
 let person=reduce_to(y+m+d,22);
 let soul=reduce_to(person,9);
 let person_n=if person<=21{person}else{0};
 let person_card=major_by_number(deck_cards,person_n);
 let soul_card=major_by_number(deck_cards,soul);
 let year=if truthy(&birth["refYear"]){
  let year_value=match &birth["refYear"]{
   Value::String(s)=>s.clone(),_=>birth["refYear"].to_string(),
  };
  match js_num(&birth["refYear"]){
   Some(ref_year)=>{
    let n=reduce_to(m+d+ref_year,22);
    let card=major_by_number(deck_cards,if n<=21{n}else{0});
    json!({"year":year_value,"number":n,
      "cardId":card.map(|c|c["id"].clone()).unwrap_or(Value::Null),
      "card":card.cloned().unwrap_or(Value::Null)})
   },
   None=>json!({"year":year_value,"number":Value::Null,
     "cardId":Value::Null,"card":Value::Null}),
  }
 }else{Value::Null};
 json!({"personality":birth_slot(person,person_card),
   "soul":birth_slot(soul,soul_card),"year":year})
}
fn timing_label(method:&str)->String{
 rules()["rules"]["timingLabels"][method].as_str()
   .unwrap_or("花色单位").to_owned()
}
/// Build the structured report block for one real reading.
/// Returns Null for an empty draw (original reportText returns before [定局]).
pub fn structured_report(reading:&Value,deck_cards:&[Value])->Result<Value,String>{
 let draws=reading["draws"].as_array().ok_or("Structured Tarot report requires draws")?;
 if draws.is_empty(){return Ok(Value::Null);}
 let settings=&reading["settings"];
 let cards=draws.iter().map(|d|d.get("card")
   .filter(|v|v.is_object()).cloned()
   .ok_or("Structured Tarot report requires source cards")).collect::<Result<Vec<_>,_>>()?;
 let swapped=settings["suitElementSwap"]==true;
 let summary=if reading["summary"].is_object(){reading["summary"].clone()}
   else{summarize_source(draws,&cards,swapped)};
 let mode=settings["verdictMode"].as_str().unwrap_or("majority");
 let yes=original_yes_no(draws,&cards,mode);
 let fool22=settings["quintMode"]=="fool22";
 let quint=quintessence_card(draws,deck_cards,true,fool22);
 let theo=if fool22&&draws.len()==3{
  theosophical_groups_for(draws,deck_cards)
 }else{Value::Null};
 let method=settings["timingMethod"].as_str().unwrap_or("suit_unit");
 let unit=settings["timingUnit"].as_str().unwrap_or("周");
 let rest=reading["restIds"].as_array().ok_or("Structured report requires restIds")?
   .iter().filter_map(Value::as_u64).map(|id|id as usize).collect::<Vec<_>>();
 let lines=timing_lines(reading["seed"].as_str().unwrap_or(""),draws,&cards,
   &rest,deck_cards,method,unit);
 let birth=birth_cards(settings,deck_cards);
 Ok(json!({
  "summary":summary,
  "verdict":{"mode":mode,
    "label":yes["verdict"],
    "score":yes["score"],
    "note":yes.get("note").cloned().unwrap_or(Value::Null),
    "quintMode":if fool22{"fool22"}else{"standard"},
    "quint":pack(quint),
    "theosophical":theo},
  "timing":{"method":method,"label":timing_label(method),
    "lines":lines},
  "comboHints":structured_combo_hints(draws),
  "birthCards":birth
 }))
}
/// Attach the structured block to a full-report wrapper, keeping every legacy
/// key untouched. Missing source values stay explicit JSON null.
pub fn attach_structured(wrapper:&mut Value,reading:&Value,deck_cards:&[Value],show_clarifier:bool)
    ->Result<(),String>{
 let s=structured_report(reading,deck_cards)?;
 let get=|key:&str|if s.is_null(){Value::Null}else{s[key].clone()};
 for key in ["summary","verdict","timing","comboHints","birthCards"]{
  wrapper[key]=get(key);
 }
 wrapper["quint"]=get("verdict")["quint"].clone();
 wrapper["clarifier"]=if show_clarifier{
  report_clarifier(reading,deck_cards).map(|extra|json!({
   "cardId":extra.card["id"],"card":extra.card,"name":extra.name,"meaning":extra.meaning,
  })).unwrap_or(Value::Null)
 }else{Value::Null};
 wrapper["structuredReportAvailable"]=json!(!s.is_null());
 Ok(())
}
#[cfg(test)]
mod tests{
 use super::*;
 use crate::tarot_historical_engine::historical_reading;
 use crate::tarot_continental_engine::continental_reading;
 fn oracle()->Value{
  serde_json::from_str(include_str!(
    "../test-data/tarot-structured-original-oracle.json")).unwrap()
 }
 fn deck_cards(deck_id:&str)->Vec<Value>{
  match deck_id{
   "visconti"|"minchiate"=>{
    static H:OnceLock<Value>=OnceLock::new();
    let data=H.get_or_init(||serde_json::from_str(include_str!(
      "tarot_historical_source.json")).unwrap());
    data["cards"][deck_id].as_array().unwrap().clone()
   },
   _=>{
    static C:OnceLock<Value>=OnceLock::new();
    let data=C.get_or_init(||serde_json::from_str(include_str!(
      "tarot_continental_source.json")).unwrap());
    data["pools"][deck_id].as_array().unwrap().clone()
   },
  }
 }
 #[test]
 fn original_50_structured_cases_match_exactly(){
  let data=oracle();
  let rows=data["cases"].as_array().unwrap();
  assert_eq!(rows.len(),50);
  for row in rows{
   let deck_id=row["deckId"].as_str().unwrap();
   let params=json!({"deckId":deck_id,"seed":row["seed"],
     "spreadType":row["spreadType"],"settings":row["settings"]});
   let reading=if matches!(deck_id,"visconti"|"minchiate"){
    historical_reading(&params).unwrap()
   }else{continental_reading(&params).unwrap()};
   assert_eq!(reading["settings"],row["expectedSettings"],
     "Original effective settings {deck_id} {}",row["seed"]);
   let got=structured_report(&reading,&deck_cards(deck_id)).unwrap();
   assert_eq!(got,row["expected"],
     "Original structured report {deck_id} {} {}",row["spreadType"],row["seed"]);
  }
 }
 #[test]
 fn empty_draws_do_not_fabricate_a_structured_report(){
  let reading=json!({"draws":[],"settings":{},"restIds":[],"seed":"x"});
  assert_eq!(structured_report(&reading,&[]).unwrap(),Value::Null);
  assert!(structured_report(&json!({}),&[]).is_err());
 }
}
