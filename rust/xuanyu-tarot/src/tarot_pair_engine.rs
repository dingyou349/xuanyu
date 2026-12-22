//! Original StarQue Tarot Marseille pair-reading rules in native Rust.
//! Tests execute all ordered 79x79 original source card combinations.
use serde_json::{json,Value};
use std::collections::HashSet;
use std::sync::OnceLock;
use crate::tarot_meaning_engine::source_card;

fn rules()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_pair_rules_original.json", "tarot_pair_rules_original.json"))
    .expect("Original StarQue pair gaze/couple table"))
}
fn major(c:&Value)->bool{
 c["arcana"]=="major"||c["arcana"].as_str().is_some_and(|s|s.ends_with("_trump"))
}
fn tdm_number(c:&Value)->Option<i64>{
 let n=c["number"].as_i64()?;
 if major(c){
  match c["sid"].as_str(){
   Some("strength")=>Some(11),
   Some("justice")=>Some(8),
   _=>Some(n),
  }
 }else{Some(n)}
}
fn major_by_tdm(n:i64)->Option<&'static Value>{
 (0..22).filter_map(source_card).find(|c|major(c)&&tdm_number(c)==Some(n))
}
fn degree(c:&Value)->Option<i64>{
 if major(c){
  let n=tdm_number(c)?;
  if (1..=10).contains(&n){Some(n)}
  else if (11..=20).contains(&n){Some(n-10)}
  else{None}
 }else if !c["court"].is_null(){None}
 else{c["number"].as_i64().filter(|v|(1..=10).contains(v))}
}
fn decade(c:&Value)->Option<(i64,String)>{
 if !major(c){return None;}
 let n=tdm_number(c)?;
 match n{
  0=>Some((21,"无限的起点与无限的终点互为一对".into())),
  21=>Some((0,"无限的终点与无限的起点互为一对".into())),
  1..=10=>Some((n+10,format!("同为第{n}度——此牌为「光明/社会」层,对牌为其「暗夜/内在」八度"))),
  11..=20=>Some((n-10,format!("同为第{}度——此牌为「暗夜/内在」层,对牌为其「光明/社会」八度",n-10))),
  _=>None,
 }
}
fn complement(c:&Value)->Option<i64>{
 if !major(c){return None;}
 // Original JS uses `21 - marseilleNumber(card)`: an explicit null
 // number on Minchiate's 20 added trumps coerces to zero (world/21),
 // whereas a missing number is undefined/NaN and has no partner.
 if c.get("number")==Some(&Value::Null){return Some(21);}
 Some(21-tdm_number(c)?)
}
fn couple(a:&Value,b:&Value)->Option<String>{
 if !major(a)||!major(b){return None;}
 let mut names=[a["sid"].as_str()?,b["sid"].as_str()?];
 names.sort_unstable();
 rules()["couples"][names.join("|")].as_str().map(str::to_owned)
}
fn relation(a:&Value,b:&Value)->Option<String>{
 let da=degree(a)?;
 let db=degree(b)?;
 if da==db{return Some(format!("同为第{da}度——彼此共振,该度主题被加倍强调"));}
 if db==da+1{
  let suffix=if da%2==0{"(偶→奇:由承受转入行动)"}else{""};
  return Some(format!("第{da}度→第{db}度:进化之序,顺流而上{suffix}"));
 }
 if da==db+1{
  let suffix=if db%2==0{"(奇→偶:由行动退回承受)"}else{""};
  return Some(format!("第{da}度→第{db}度:回落之序——或休整蓄力,或退行受阻{suffix}"));
 }
 None
}
fn gaze(a:&Value,b:&Value)->Option<String>{
 let ga=rules()["gaze"][a["sid"].as_str()?].as_str();
 let gb=rules()["gaze"][b["sid"].as_str()?].as_str();
 if ga.is_none()&&gb.is_none(){return None;}
 let an=a["name_cn"].as_str().unwrap_or("undefined");
 let bn=b["name_cn"].as_str().unwrap_or("undefined");
 let mut lines=Vec::new();
 match ga{
  Some("right")=>lines.push(format!("{an}面向右侧的{bn}——向其注入能量")),
  Some("left")=>lines.push(format!("{an}背向{bn}——正离开其所代表的处境")),
  _=>{},
 }
 match gb{
  Some("left")=>lines.push(format!("{bn}面向左侧的{an}——回望并承接其能量")),
  Some("right")=>lines.push(format!("{bn}望向更右——越过此对望向下一步")),
  _=>{},
 }
 if ga==Some("front"){lines.push(format!("{an}直视观者——邀请自省,讯息指向问者本人"));}
 if gb==Some("front"){lines.push(format!("{bn}直视观者——邀请自省,讯息指向问者本人"));}
 if lines.is_empty(){None}else{Some(lines.join("；"))}
}
/// Exact original buildPairReading for arbitrary valid source card sequences.
pub fn pair_reading(cards:&[Value])->Value{
 if cards.is_empty(){return Value::Null;}
 let present:HashSet<&str>=cards.iter().filter_map(|c|c["sid"].as_str()).collect();
 let majors=cards.iter().filter(|c|major(c)).collect::<Vec<_>>();
 let mut major_lines=Vec::new();
 for c in &majors{
  let mut parts=Vec::new();
  let mut note=Value::Null;
  let mut first_partner:Option<&str>=None;
  if let Some((number,txt))=decade(c){
   if let Some(partner)=major_by_tdm(number){
    let sid=partner["sid"].as_str().unwrap_or("");
    let here=if present.contains(sid){"(同阵相会!)"}else{""};
    parts.push(format!("十进对={}{}",partner["name_cn"].as_str().unwrap_or(""),here));
    first_partner=Some(sid);
   }
   note=json!(txt);
  }
  if let Some(n)=complement(c){
   if let Some(partner)=major_by_tdm(n){
    let sid=partner["sid"].as_str().unwrap_or("");
    if first_partner!=Some(sid){
     let here=if present.contains(sid){"(同阵相会!)"}else{""};
     parts.push(format!("和21补牌={}{}",partner["name_cn"].as_str().unwrap_or(""),here));
    }
   }
  }
  let txt=if parts.is_empty(){"—".into()}else{parts.join("；")};
  major_lines.push(json!({"sid":c["sid"],"name":c["name_cn"],"text":txt,"decNote":note}));
 }
 let mut adjacent=Vec::new();
 for ab in cards.windows(2){
  let (a,b)=(&ab[0],&ab[1]);
  let rel=relation(a,b);
  let coup=couple(a,b);
  let gz=gaze(a,b);
  if rel.is_some()||coup.is_some()||gz.is_some(){
   adjacent.push(json!({"a":a["name_cn"],"b":b["name_cn"],
      "relation":rel,"couple":coup,"gaze":gz}));
  }
 }
 let mut couples=Vec::new();
 for (i,a) in majors.iter().enumerate(){
  for b in majors.iter().skip(i+1){
   if let Some(s)=couple(a,b){
    couples.push(json!({"a":a["name_cn"],"b":b["name_cn"],"text":s}));
   }
  }
 }
 if major_lines.is_empty()&&adjacent.is_empty()&&couples.is_empty(){Value::Null}
 else{json!({"majors":major_lines,"adjacent":adjacent,"couples":couples})}
}
/// Partial API requiring source card ids.
pub fn compute_native_pair_reading(params:&Value)->Result<Value,String>{
 let rows=params["cardIds"].as_array().ok_or("StarQue Marseille pair analysis requires cardIds")?;
 if rows.len()>79{return Err("Pair reading cannot exceed original 79-card pool".into());}
 let mut cards=Vec::new();
 for r in rows{
  let id=r.as_u64().ok_or("Tarot pair cardId must be integer 0..78")? as usize;
  cards.push(source_card(id).ok_or("Tarot pair cardId outside original 79-card pool")?.clone());
 }
 Ok(json!({"pairs":pair_reading(&cards),"fullReadingAvailable":false}))
}
#[cfg(test)]
mod tests{
 use super::*;
 fn source()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-pair-original-oracle.json")).unwrap()
 }
 #[test]
 fn source_6241_all_ordered_core_and_blank_two_card_cases(){
  let oracle=source();
  let cases=oracle["dual"].as_array().unwrap();
  assert_eq!(cases.len(),6241);
  for r in cases{
   let a=r["a"].as_u64().unwrap() as usize;
   let b=r["b"].as_u64().unwrap() as usize;
   let actual=pair_reading(&[source_card(a).unwrap().clone(),source_card(b).unwrap().clone()]);
   assert_eq!(actual,r["expected"],"Original StarQue ordered pair ({a},{b})");
  }
 }
 #[test]
 fn source_special_11_arrays_include_every_major_and_all_78(){
  let oracle=source();
  for row in oracle["customCases"].as_array().unwrap(){
   let cards=row["ids"].as_array().unwrap().iter().map(|v|
     source_card(v.as_u64().unwrap() as usize).unwrap().clone()).collect::<Vec<_>>();
   assert_eq!(pair_reading(&cards),row["expected"],"Source list {}",row["ids"]);
  }
 }
 #[test]
 fn source_192_live_reading_pair_results_four_decks(){
  let oracle=source();
  let cases=oracle["integrated"].as_array().unwrap();
  assert_eq!(cases.len(),192);
  for row in cases{
   let live=crate::tarot_draw_engine::compute_tarot_reading_core(&json!({
      "deckId":row["deckId"],"spreadType":row["spreadType"],
      "seed":row["seed"],"settings":row["settings"]})).unwrap();
   assert_eq!(live["pairs"],row["expected"],
      "StarQue pair deck {} spread {} seed {} settings {}",
      row["deckId"],row["spreadType"],row["seed"],row["settings"]);
  }
 }
 #[test]
 fn invalid_input_guarded(){
  assert!(compute_native_pair_reading(&json!({})).is_err());
  assert!(compute_native_pair_reading(&json!({"cardIds":[79]})).is_err());
  assert!(compute_native_pair_reading(&json!({"cardIds":["23"]})).is_err());
  let empty=compute_native_pair_reading(&json!({"cardIds":[]})).unwrap();
  assert_eq!(empty["pairs"],Value::Null);
 }
}
