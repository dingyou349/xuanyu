//! Original StarQue reportText.js trailing report segments for the native
//! four 78-card core decks: [生命牌], [开钥], and single-card closing line.
//! Complete reading, deck cards, OOK chains and source display names are
//! all dynamically computed upstream; test-only oracle is never loaded here.
use serde_json::Value;
fn display_name(deck:&str,c:&Value)->String{
 crate::tarot_display_facts::name(deck,c)
}
fn number(v:&Value)->Option<i64>{
 match v{
  Value::Number(n)=>n.as_i64().or_else(||n.as_f64()
    .filter(|v|v.is_finite()).map(|v|v as i64)),
  Value::String(s) => {
   if s.trim().is_empty(){Some(0)}else{s.trim().parse::<f64>().ok()
    .filter(|v|v.is_finite()).map(|v|v as i64)}
  },
  Value::Bool(b)=>Some(if *b{1}else{0}),
  Value::Null=>Some(0),_=>None
 }
}
fn truthy(v:&Value)->bool{match v{
 Value::Null=>false,Value::Bool(b)=>*b,
 Value::Number(n)=>n.as_f64().is_some_and(|v|v!=0.),
 Value::String(s)=>!s.is_empty(),_=>true,
}}
fn reduction(mut n:i64, cap:i64)->i64{
 while n>cap{n=n.to_string().bytes().filter(|b|b.is_ascii_digit())
     .map(|b|i64::from(b-b'0')).sum();}
 n
}
fn birth_section(reading:&Value,deck:&str)->Vec<String>{
 let birth=&reading["settings"]["birth"];
 if !truthy(&birth["year"])||!truthy(&birth["month"])||!truthy(&birth["day"]){
  return vec![];
 }
 let (Some(y),Some(m),Some(d))=(number(&birth["year"]),number(&birth["month"]),number(&birth["day"]))else{
  return vec![];
 };
 let person=reduction(y+m+d,22);
 let soul=reduction(person,9);
 let person_val=if person<=21{person}else{0};
 let deck_cards=crate::tarot_display_facts::deck_cards(deck).unwrap_or_default();
 let by_number=|n|crate::tarot_verdict_engine::major_by_number(&deck_cards,n);
 let personality=by_number(person_val).map(|c|display_name(deck,c))
    .unwrap_or_else(||person.to_string());
 let spiritual=by_number(soul).map(|c|display_name(deck,c))
    .unwrap_or_else(||soul.to_string());
 let mut lines=vec!["[生命牌]".into(),format!("人格 {personality} · 灵魂 {spiritual}")];
 if truthy(&birth["refYear"]){
  if let Some(ref_year)=number(&birth["refYear"]){
   let next=reduction(m+d+ref_year,22);
   let n=if next<=21{next}else{0};
   let card=by_number(n).map(|c|display_name(deck,c))
      .unwrap_or_else(||next.to_string());
   let label=match &birth["refYear"]{
     Value::String(s)=>s.clone(),_=>birth["refYear"].to_string()
   };
   lines.push(format!("{label} 流年牌:{card}"));
  }
 }
 lines
}
fn opening_section(reading:&Value,deck:&str)->Vec<String>{
 let ook=&reading["ook"];
 if ook.is_null(){return vec![];}
 let mut lines=vec!["[开钥]".to_owned()];
 if let Some(msg)=ook["error"].as_str().filter(|x|!x.is_empty()){
  lines.push(msg.into());
 }else if let Some(ops)=ook["operations"].as_array(){
  for op in ops{
   let chain=op["chain"].as_array().map(|links|links.iter().take(6)
      .filter_map(|link|{
       (link["card"].is_object()).then(||display_name(deck,&link["card"]))
      }).collect::<Vec<_>>().join(" → ")).unwrap_or_default();
   let name=op["name"].as_str().unwrap_or("undefined");
   let label=op["pileLabel"].as_str().unwrap_or("undefined");
   let opnum=op["op"].as_i64().unwrap_or(0);
   let count=op["pileSize"].as_i64().unwrap_or(0);
   lines.push(format!("操作{opnum} {name}→落「{label}」(堆{count}张)；计数链:{}",
      if chain.is_empty(){"—"}else{&chain}));
  }
  if let Some(summary)=ook["op5"]["summary"].as_str(){
   lines.push(format!("收束:{summary}"));
  }
 }
 lines
}
/// Actual native report suffix in the exact JS source ordering.
pub fn report_tail(reading:&Value)->Result<String,String>{
 let draws=reading["draws"].as_array().ok_or("Tarot report tail requires draws")?;
 if draws.is_empty(){return Ok(String::new());}
 let deck=reading["deckId"].as_str().ok_or("Tarot report missing deckId")?;
 let mut lines=birth_section(reading,deck);
 lines.extend(opening_section(reading,deck));
 if draws.len()==1{
  lines.push("（单张牌阵:以上即为对所问之事的一句核心指引。）".into());
 }
 Ok(lines.join("\n"))
}
#[cfg(test)]
mod tests{
 use super::*;
 use serde_json::json;
 use crate::tarot_reading_envelope::{full_reading,native_full_envelope};
 fn golden()->Value{serde_json::from_str(
   include_str!("../test-data/tarot-report-tail-original-oracle.json")).unwrap()}
 #[test]
 fn source_1440_original_complete_core_reports_match_full_exact_text(){
  let data=golden();
  let cases=data["cases"].as_array().unwrap();
  assert_eq!(cases.len(),1440);
  let mut birth=0;let mut ook=0;let mut single=0;
  for row in cases{
   let params=json!({"seed":row["seed"],"deckId":row["deckId"],
      "spreadType":row["spreadType"],"settings":row["settings"],
      "reportOptions":{"clarifier":row["clarifier"]}});
   let core=full_reading(&params).unwrap();
   assert_eq!(core["ook"],row["expectedOok"],
       "Real source OOK deck {} seed {} settings {}",
       row["deckId"],row["seed"],row["settings"]);
   let tail=report_tail(&core).unwrap();
   assert_eq!(tail,row["expectedTail"],"Tail source deck {} spread {} seed {} settings {}",
       row["deckId"],row["spreadType"],row["seed"],row["settings"]);
   let full=native_full_envelope(&params).unwrap();
   let text=full["reportPreview"].as_str().unwrap();
   assert_eq!(text,row["expectedFull"],
     "Full original reportText.js source deck {} spread {} seed {} settings {} clarifier {}",
     row["deckId"],row["spreadType"],row["seed"],row["settings"],row["clarifier"]);
   if tail.contains("[生命牌]"){birth+=1;}
   if tail.contains("[开钥]"){ook+=1;}
   if tail.contains("单张牌阵:"){single+=1;}
  }
  assert_eq!(birth,1176);
  assert_eq!(ook,144);
  assert_eq!(single,736);
 }
 #[test]
 fn empty_and_bad_report_cases_are_explicit(){
  assert!(report_tail(&Value::Null).is_err());
  let missing=full_reading(&json!({"deckId":"rws","spreadType":"first_reversal",
    "seed":"x","settings":{"reversals":false}})).unwrap();
  assert_eq!(report_tail(&missing).unwrap(),"");
  let good=full_reading(&json!({"deckId":"rws","spreadType":"three",
    "seed":"x","settings":{"birth":{"year":2000,"month":1,"day":1}}})).unwrap();
  assert!(report_tail(&good).unwrap().starts_with("[生命牌]\n"));
 }
}
