//! Source-equivalent dynamic [定局] and [对读] report paragraphs.
 //! The immutable original JSON is a compact source RULE table; it is
 //! NOT a dataset of pre-computed answers. Every draw is computed in Rust.
use serde_json::{json,Value};
use std::collections::HashSet;
use std::sync::OnceLock;
use crate::tarot_meaning_engine::card_meaning;
use crate::tarot_verdict_engine::{original_yes_no,quintessence_card,
 theosophical_groups_for};
fn rules()->&'static Value{
 static V:OnceLock<Value>=OnceLock::new();
 V.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_report_verdict_rules_original.json", "tarot_report_verdict_rules_original.json"))
 .expect("Real original StarQue court/combo/verdict static source rules"))
}
fn name(deck:&str,c:&Value)->String{
 crate::tarot_display_facts::name(deck,c)
}

pub(crate) struct Clarifier<'a> {
    pub card: &'a Value,
    pub name: String,
    pub meaning: String,
}

/// StarQue takes the lowest ID in the base deck that is absent from the draw.
pub(crate) fn report_clarifier<'a>(reading: &Value, deck_cards: &'a [Value]) -> Option<Clarifier<'a>> {
    let deck = reading["deckId"].as_str()?;
    let draws = reading["draws"].as_array()?;
    if draws.is_empty() {
        return None;
    }
    let drawn_ids: HashSet<_> = draws.iter().filter_map(|draw| draw["card"]["id"].as_u64()).collect();
    let (_, card) = deck_cards.iter()
        .filter_map(|card| card["id"].as_u64().map(|id| (id, card)))
        .filter(|(id, _)| !drawn_ids.contains(id))
        .min_by_key(|(id, _)| *id)?;
    let settings = &reading["settings"];
    Some(Clarifier {
        card,
        name: name(deck, card),
        meaning: card_meaning(card, false,
            settings["meaningSystem"].as_str().unwrap_or("manual"),
            settings["reversalMode"].as_str().unwrap_or("stored")),
    })
}

fn cards(draws:&[Value])->Result<Vec<Value>,String>{
 draws.iter().map(|d|d.get("card").filter(|v|v.is_object()).cloned()
   .ok_or("Tarot report must have actual source cards".into())).collect()
}
fn source_pair_lines(pairs:&Value)->Vec<String>{
 if pairs.is_null(){return vec![];}
 let mut lines=Vec::<String>::new();
 if let Some(a)=pairs["majors"].as_array(){
  for x in a{
   if let Some(body)=x["text"].as_str().filter(|s|!s.is_empty()&&*s!="—"){
    lines.push(format!("{}:{body}",x["name"].as_str().unwrap_or("")));
   }
  }
 }
 if let Some(a)=pairs["adjacent"].as_array(){
  for x in a{
   let parts=["relation","couple","gaze"].into_iter().filter_map(|k|
     x[k].as_str().filter(|s|!s.is_empty())).collect::<Vec<_>>();
   if !parts.is_empty(){lines.push(format!("{}×{}:{}",x["a"].as_str().unwrap_or(""),
     x["b"].as_str().unwrap_or(""),parts.join("；")));}
  }
 }
 if let Some(a)=pairs["couples"].as_array(){
  for x in a{
   lines.push(format!("配偶对 {}×{}:{}",x["a"].as_str().unwrap_or(""),
    x["b"].as_str().unwrap_or(""),x["text"].as_str().unwrap_or("")));
  }
 }
 if lines.is_empty(){vec![]}else{
  let mut out=vec!["[对读]".into()];out.extend(lines);out
 }
}
/// Original comboThemes.comboHints: structured rule hits with matched names,
/// orientation suffix only where a rule pins orientation, and guard key.
pub fn structured_combo_hints(draws:&[Value])->Vec<Value>{
 let mut out=Vec::new();
 for rule in rules()["rules"]["comboRules"].as_array().into_iter().flatten(){
  if rule["needAll"].as_array().is_some_and(|sids|
    sids.iter().any(|sid|!draws.iter().any(|d|d["card"]["sid"]==*sid))){continue;}
  let mut matched=Vec::<Value>::new();
  for pool in rule["pool"].as_array().into_iter().flatten(){
   let found=draws.iter().find(|d|{
    d["card"]["sid"]==pool["sid"] &&
     (pool.get("rev").is_none()||(d["isReversed"]==true)==(pool["rev"]==true))
   });
   if let Some(d)=found{
    let orient=match pool.get("rev"){None=>"",Some(v)=>if v==true{"(逆)"}else{"(正)"}};
    matched.push(json!(format!("{}{}",d["card"]["name_cn"].as_str().unwrap_or(""),orient)));
   }
  }
  if matched.len()<rule["minHits"].as_u64().unwrap_or(1) as usize{continue;}
  out.push(json!({"key":rule["key"].clone(),
    "theme":rule["theme"].as_str().unwrap_or(""),
    "matched":matched,
    "hint":rule["hint"].as_str().unwrap_or(""),
    "guard":rule.get("guard").cloned().unwrap_or(Value::Null)}));
 }
 out
}
fn original_combo(draws:&[Value])->Vec<String>{
 let mut out=Vec::new();
 let mut guards=Vec::<String>::new();
 for hit in structured_combo_hints(draws){
  let matched=hit["matched"].as_array().into_iter().flatten()
    .filter_map(Value::as_str).collect::<Vec<_>>().join("、");
  out.push(format!("征象:{}({})——{}",hit["theme"].as_str().unwrap_or(""),
     matched,hit["hint"].as_str().unwrap_or("")));
  if let Some(guard)=hit["guard"].as_str(){
   if let Some(note)=rules()["rules"]["guardNotes"][guard].as_str(){
    if !guards.iter().any(|s|s==note){guards.push(note.into());}
   }
  }
 }
 out.extend(guards);out
}
fn court_lines(draws:&[Value])->Vec<String>{
 let mut lines=Vec::new();
 let sids:HashSet<&str>=draws.iter()
  .filter_map(|d|d["card"]["sid"].as_str()).collect();
 for d in draws{
  let sid=d["card"]["sid"].as_str().unwrap_or("");
  let c=&rules()["rules"]["courtBase"][sid];
  if !c.is_object(){continue;}
  let matched=rules()["rules"]["courtRuleOrder"][sid].as_array().map(|all|{
   all.iter().filter_map(|hit|{
    let via=hit["via"].as_array()?.iter()
      .filter_map(Value::as_str).filter(|s|sids.contains(s))
      .collect::<Vec<_>>();
    (!via.is_empty()).then(||hit["signCn"].as_str().unwrap_or("").to_owned())
   }).collect::<Vec<_>>()
  }).unwrap_or_default();
  let detect=if !matched.is_empty(){
   format!("伴牌检测:更似{}之人",matched.iter()
     .map(|c|format!("{c}座")).collect::<Vec<_>>().join("/"))
  }else if let Some(s)=c["baseSignCn"].as_str().filter(|s|!s.is_empty()){
   format!("单座制约{s}座")
  }else{String::new()};
  let suffix=if detect.is_empty(){String::new()}else{format!(";{detect}")};
  lines.push(format!("宫廷指认:{}={};{}{}(先人物解,不通再事件解)",
   c["name"].as_str().unwrap_or(""),
   c["age"].as_str().unwrap_or(""),
   c["appearance"].as_str().unwrap_or(""),suffix));
 }
 lines
}
fn counting_chain(draws:&[Value])->Vec<Value>{
 if draws.is_empty(){return Vec::new();}
 let max=draws.len().min(8);
 let mut seen=HashSet::from([0usize]);
 let mut at=0usize;
 let mut chain=vec![draws[0]["card"].clone()];
 for _ in 0..max{
  let n=draws[at]["card"]["countingValue"].as_i64().filter(|n|*n!=0).unwrap_or(1);
  let len=draws.len() as i64;
  at=((at as i64+n).rem_euclid(len)) as usize;
  if !seen.insert(at){break;}
  chain.push(draws[at]["card"].clone());
 }
 chain
}
pub fn verdict_pair_report(reading:&Value,report_opts:&Value)->Result<String,String>{
 let draws=reading["draws"].as_array().ok_or("Complete Tarot report requires draws")?;
 if draws.is_empty(){return Ok(String::new());}
 let deck=reading["deckId"].as_str().ok_or("Tarot report deckId required")?;
 let deck_cards=crate::tarot_display_facts::deck_cards(deck)?;
 let cards=cards(draws)?;
 let settings=&reading["settings"];
 let mode=settings["verdictMode"].as_str().unwrap_or("majority");
 let yes=original_yes_no(draws,&cards,mode);
 let mut lines=vec!["[定局]".to_owned()];
 let label=rules()["rules"]["yesNoLabels"][mode].as_str().unwrap_or(mode);
 let score=yes["score"].as_i64().unwrap_or(0);
 let mut verdict=format!("Yes/No={}({label},score {score})",
    yes["verdict"].as_str().unwrap_or("MAYBE 未定"));
 let fool22=settings["quintMode"]=="fool22";
 if let Some(q)=quintessence_card(draws,&deck_cards,true,fool22){
  verdict.push_str(&format!(" · 精华牌 {}{}",name(deck,&q),
      if fool22{"(愚人廿二口径)"}else{""}));
 }
 lines.push(verdict);
 if draws.len()>1{
  let adj=draws.windows(2).map(|d|format!("{}×{}",
    name(deck,&d[0]["card"]),name(deck,&d[1]["card"]))).collect::<Vec<_>>();
  if !adj.is_empty(){lines.push(format!("相邻串:{}",adj.join("　")));}
  let mirrors=(0..draws.len()/2).map(|i|format!("{}×{}",
    name(deck,&draws[i]["card"]),name(deck,&draws[draws.len()-1-i]["card"])))
    .collect::<Vec<_>>();
  if !mirrors.is_empty(){lines.push(format!("镜像对:{}",mirrors.join("　")));}
  lines.push(format!("桥接(首尾):{}×{}",name(deck,&draws[0]["card"]),
   name(deck,&draws[draws.len()-1]["card"])));
 }
 if report_opts["clarifier"]==true{
  if let Some(extra)=report_clarifier(reading,&deck_cards){
   lines.push(format!("澄清牌:{} — {}",extra.name,extra.meaning));
  }
 }
 if fool22&&draws.len()==3{
  let g=theosophical_groups_for(draws,&deck_cards);
  let q=|key:&str|->String{
   g[key]["card"].is_object().then(||name(deck,&g[key]["card"]))
     .unwrap_or_else(||"—".into())
  };
  if !g["total"].is_null(){lines.push(format!(
   "数值加法:底层 {} · 外显 {} · 左/承受 {} · 右/主动 {}",
   q("total"),q("outer"),q("left"),q("right")));}
 }
 let chain=counting_chain(draws);
 if chain.len()>1{
  lines.push(format!("计数链:{}",chain.iter().map(|c|name(deck,c))
     .collect::<Vec<_>>().join(" → ")));
 }
 lines.extend(original_combo(draws));
 let rest=reading["restIds"].as_array().ok_or("Original Tarot rest missing")?
   .iter().filter_map(Value::as_u64).map(|id|id as usize).collect::<Vec<_>>();
 let timing=crate::tarot_timing_engine::timing_lines(
   reading["seed"].as_str().unwrap_or(""),draws,&cards,&rest,&deck_cards,
   settings["timingMethod"].as_str().unwrap_or("suit_unit"),
   settings["timingUnit"].as_str().unwrap_or(""));
 if !timing.is_empty(){
  let method=settings["timingMethod"].as_str().unwrap_or("suit_unit");
  let label=rules()["rules"]["timingLabels"][method].as_str().unwrap_or("花色单位");
  lines.push(format!("计时({label}):{}",timing.join(" ｜ ")));
 }
 lines.extend(court_lines(draws));
 lines.extend(source_pair_lines(&reading["pairs"]));
 Ok(lines.join("\n"))
}
#[cfg(test)]
mod tests{
 use super::*;
 use crate::tarot_reading_envelope::full_reading;
 fn oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-report-verdict-pair-original-oracle.json")).unwrap()
 }
 #[test]
 fn all_2016_original_verdict_and_pair_report_strings_exact(){
  let gold=oracle();
  let rows=gold["cases"].as_array().unwrap();
  assert_eq!(rows.len(),2016);
  let mut verdicts=0;let mut pairs=0;
  for row in rows{
   let reading=full_reading(&json!({
    "seed":row["seed"],"deckId":row["deckId"],
    "spreadType":row["spreadType"],"settings":row["settings"]
   })).unwrap();
   assert_eq!(reading["settings"],row["expectedSettings"],
      "Source effective verdict settings {} {}",
      row["deckId"],row["settings"]);
   let actual=verdict_pair_report(&reading,&json!({"clarifier":row["clarifier"]})).unwrap();
   assert_eq!(actual,row["expected"],
    "Original [定局]/[对读] deck {} spread {} seed {} settings {} clarifier {}",
     row["deckId"],row["spreadType"],row["seed"],row["settings"],row["clarifier"]);
   if actual.contains("[定局]"){verdicts+=1;}
   if actual.contains("[对读]"){pairs+=1;}
  }
  assert_eq!(verdicts,1928);
  assert_eq!(pairs,1490);
 }
 #[test]
 fn bad_report_inputs_and_empty_draws_fail_closed(){
  assert!(verdict_pair_report(&json!({}),&Value::Null).is_err());
  let r=full_reading(&json!({"deckId":"rws","spreadType":"first_reversal",
    "seed":"x","settings":{"reversals":false}})).unwrap();
  assert_eq!(verdict_pair_report(&r,&Value::Null).unwrap(),"");
 }
}
