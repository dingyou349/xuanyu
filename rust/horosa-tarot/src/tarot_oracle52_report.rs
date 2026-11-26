//! 星阙源码等价的 Cartomancy / Sibilla 52 张排盘与完整原生报告。
//! 运行时只依赖原始静态规则；真实原版报告结果仅保存在测试集。
use serde_json::{json,Value};
use std::collections::HashSet;
use std::sync::OnceLock;
use crate::tarot_oracle52_engine::compute_oracle52_reading;
use crate::tarot_draw_engine::{summarize_source,original_element_dignity};
use crate::tarot_reading_envelope::resolve;
use crate::tarot_meaning_engine::card_meaning;
use crate::tarot_report_detail_engine::synthesis;
use crate::tarot_report_verdict_pair_engine::report_clarifier;
use crate::tarot_verdict_engine::{original_yes_no,original_quintessence,original_theosophical_groups};
use crate::tarot_timing_engine::timing_lines;
use crate::tarot_oracle36_report::birth_lines;

fn decks()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("tarot_oracle52_source.json"))
     .expect("原版 Sibilla 与 Cartomancy 静态牌表"))
}
fn spreads()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("tarot_spreads_original.json"))
    .expect("星阙原始牌阵表"))
}
fn labels()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("tarot_report_verdict_rules_original.json"))
   .expect("星阙定局和计时静态标签"))
}
fn truthy(v:&Value)->bool{match v{
 Value::Null=>false,Value::Bool(b)=>*b,Value::String(s)=>!s.is_empty(),
 Value::Number(n)=>n.as_f64().is_some_and(|n|n!=0.),_=>true,
}}
fn name(c:&Value)->String{
 format!("{} {}",c["name_en"].as_str().unwrap_or(""),
   c["name_cn"].as_str().unwrap_or("")).trim().to_owned()
}
fn orient(v:&Value)->&'static str{if v==true{"逆位"}else{"正位"}}
/// 返回与原始 engine/reading.buildReading 一致的完整18字段。
pub fn full_oracle52(params:&Value)->Result<Value,String>{
 let seed=params["seed"].as_str().ok_or("52 张完整排盘需要 seed")?;
 let deck_id=params["deckId"].as_str().ok_or("52 张完整排盘需要 deckId")?;
 if !matches!(deck_id,"sibilla"|"cartomancy"){
  return Err("仅支持原版 Sibilla 与 Cartomancy 牌组".into());
 }
 let raw_spread=params["spreadType"].as_str().unwrap_or("three");
 let spread=if spreads()["spreads"].get(raw_spread).is_some(){raw_spread}else{"three"};
 let caps=&decks()["decks"][deck_id]["caps"]["spreads"];
 if !caps.as_array().is_some_and(|a|a.iter().any(|v|v==spread)){
  return Err("所选牌阵不在原版 52 张牌组能力范围内".into());
 }
 let deck=&decks()["decks"][deck_id];
 let settings=resolve(deck,&params["settings"]);
 let underlying=compute_oracle52_reading(&json!({
  "seed":seed,"deckId":deck_id,"spreadType":spread,"settings":settings
 }))?;
 let mut draws=underlying["draws"].as_array().ok_or("52张原生抽牌不存在")?.clone();
 if settings["dignities"]==true{
  for d in &mut draws{
   d["dignity"]=original_element_dignity(None,None,None,settings["edVersion"]=="mathers");
  }
 }
 let cards=draws.iter().map(|d|d["card"].clone()).collect::<Vec<_>>();
 let summary=summarize_source(&draws,&cards,settings["suitElementSwap"]==true);
 let question=if truthy(&params["settings"]["question"]){
  params["settings"]["question"].clone()
 }else{json!("")};
 Ok(json!({
  "deckId":deck_id,"deckTitle":deck["title"],"deckCaps":deck["caps"],
  "spreadType":spread,"spreadTitle":spreads()["spreads"][spread]["label"],
  "seed":seed,"question":question,"settings":settings,
  "significator":Value::Null,"draws":draws,"summary":summary,
  "lenormand":Value::Null,"ook":Value::Null,"firstReversal":Value::Null,
  "pairs":Value::Null,"bottomCard":underlying["bottomCard"],
  "restIds":underlying["restIds"],"cutCard":underlying["cutCard"]
 }))
}
fn counting_chain(draws:&[Value])->Vec<Value>{
 if draws.is_empty(){return Vec::new();}
 let max=draws.len().min(8);
 let mut seen=HashSet::from([0usize]);let mut idx=0usize;
 let mut chain=vec![draws[0]["card"].clone()];
 for _ in 0..max{
  let n=draws[idx]["card"]["countingValue"].as_i64().filter(|n|*n!=0).unwrap_or(1);
  idx=((idx as i64+n).rem_euclid(draws.len() as i64)) as usize;
  if !seen.insert(idx){break;}
  chain.push(draws[idx]["card"].clone());
 }
 chain
}
fn verdict_lines(r:&Value,clarifier:bool)->Result<Vec<String>,String>{
 let draws=r["draws"].as_array().ok_or("缺失52张抽牌阵列")?;
 let deck_id=r["deckId"].as_str().ok_or("缺失牌组标识")?;
 let source_cards=decks()["cards"][deck_id].as_array().ok_or("原版52张牌数据缺失")?;
 let cards=draws.iter().map(|d|d["card"].clone()).collect::<Vec<_>>();
 let eff=&r["settings"];
 let mode=eff["verdictMode"].as_str().unwrap_or("majority");
 let yes=original_yes_no(draws,&cards,mode);
 let mode_label=labels()["rules"]["yesNoLabels"][mode].as_str().unwrap_or(mode);
 let score=yes["score"].as_i64().unwrap_or(0);
 let mut first=format!("Yes/No={}({mode_label},score {score})",
   yes["verdict"].as_str().unwrap_or("MAYBE 未定"));
 // source majorByNumber(52-card pool) is null: never fabricate a Tarot major.
 if let Some(idx)=original_quintessence(draws,&cards,true,eff["quintMode"]=="fool22"){
  if let Some(card)=source_cards.get(idx).filter(|c|c["arcana"]=="major"){
   first.push_str(&format!(" · 精华牌 {}{}",name(card),
    if eff["quintMode"]=="fool22"{"(愚人廿二口径)"}else{""}));
  }
 }
 let mut lines=vec!["[定局]".into(),first];
 if draws.len()>1{
  lines.push(format!("相邻串:{}",draws.windows(2).map(|w|
    format!("{}×{}",name(&w[0]["card"]),name(&w[1]["card"])))
    .collect::<Vec<_>>().join("　")));
  let mirrored=(0..draws.len()/2).map(|i|format!("{}×{}",
    name(&draws[i]["card"]),name(&draws[draws.len()-1-i]["card"])))
    .collect::<Vec<_>>();
  if !mirrored.is_empty(){lines.push(format!("镜像对:{}",mirrored.join("　")));}
  lines.push(format!("桥接(首尾):{}×{}",name(&draws[0]["card"]),
     name(&draws[draws.len()-1]["card"])));
 }
 if clarifier{
  if let Some(extra)=report_clarifier(r,source_cards){
   lines.push(format!("澄清牌:{} — {}",extra.name,extra.meaning));
  }
 }
 if eff["quintMode"]=="fool22"{
  let sums=original_theosophical_groups(draws,&cards);
  if sums["total"].as_u64().and_then(|id|source_cards.get(id as usize))
    .is_some_and(|c|c["arcana"]=="major"){
   // Original only displays this line for actual majors in the source deck.
  }
 }
 let chain=counting_chain(draws);
 if chain.len()>1{lines.push(format!("计数链:{}",chain.iter().map(name)
    .collect::<Vec<_>>().join(" → ")));}
 let rest=r["restIds"].as_array().ok_or("原版剩余牌池缺失")?
   .iter().filter_map(Value::as_u64).map(|n|n as usize).collect::<Vec<_>>();
 let method=eff["timingMethod"].as_str().unwrap_or("suit_unit");
 let unit=eff["timingUnit"].as_str().unwrap_or("周");
 let time=timing_lines(r["seed"].as_str().unwrap_or(""),draws,&cards,&rest,
     source_cards,method,unit);
 if !time.is_empty(){
  let label=labels()["rules"]["timingLabels"][method].as_str().unwrap_or("花色单位");
  lines.push(format!("计时({label}):{}",time.join(" ｜ ")));
 }
 Ok(lines)
}
pub fn oracle52_report(reading:&Value,clarifier:bool)->Result<String,String>{
 let draws=reading["draws"].as_array().ok_or("52张报告需要真实抽牌")?;
 if draws.is_empty(){return Ok("【塔罗】尚未抽牌,请先在塔罗页抽牌后再导出。".into());}
 let eff=&reading["settings"];
 let mut lines=vec!["[牌阵综览]".into(),
  format!("【{}】{}(种子:{})",reading["deckTitle"].as_str().unwrap_or("塔罗"),
     reading["spreadTitle"].as_str().unwrap_or(""),
     horosa_core::cast_random::seed_display_text(reading["seed"].as_str().unwrap_or("")))];
 let mut modes=vec![if eff["reversals"]==true{"逆位 ON"}else{"逆位 OFF"}];
 if eff["dignities"]==true{modes.push("元素尊位 ON");}
 lines.push(format!("设置:{}",modes.join(" · ")));
 if let Some(q)=reading["question"].as_str().filter(|s|!s.is_empty()){
  lines.push(format!("所问:{q}"));
 }
 for (k,prefix,suffix) in [
  ("bottomCard","牌底牌(基调)","——牌堆最深处亦最显明,为整局定调"),
  ("cutCard","切牌(心态)","——问卜者对此问的底层心态")]{
  let v=&reading[k];
  if v["card"].is_object(){
   lines.push(format!("{prefix}:{}({}){suffix}",name(&v["card"]),orient(&v["isReversed"])));
  }
 }
 lines.extend(["[逐牌详解]".into(),
  "| 位置 | 位义 | 牌 | 正逆 | 占象 | 关键词 | 尊位 |".into(),
  "| --- | --- | --- | --- | --- | --- | --- |".into()]);
 for d in draws{
  let pos=&d["position"];
  let mut positional=Vec::new();
  if let Some(s)=pos["meaning"].as_str().filter(|s|!s.is_empty()){positional.push(s.to_owned());}
  if let Some(s)=pos["slotElement"].as_str().filter(|s|!s.is_empty()){
   positional.push(format!("元素{s}"));
  }
  let dignity=if d["dignity"].is_object(){
   format!("{}({})",d["dignity"]["strength"].as_str().unwrap_or(""),
    d["dignity"]["notes"].as_str().unwrap_or(""))
  }else{"—".into()};
  let card=&d["card"];
  // 52 张扑克牌在原版 cardSchema.astroLine 的异构牌组入口返回 —。
  let astro="—";
  lines.push(format!("| 位置{}({}) | {} | {} | {} | {} | {} | {} |",
   pos["i"].as_u64().unwrap_or(0),pos["label"].as_str().unwrap_or(""),
   if positional.is_empty(){"—".into()}else{positional.join("·")},
   name(card),if d["crossed"]==true{"横置"}else{orient(&d["isReversed"])},
   astro,card_meaning(card,d["isReversed"]==true,
      eff["meaningSystem"].as_str().unwrap_or("manual"),
      eff["reversalMode"].as_str().unwrap_or("stored")),dignity));
 }
 if reading["summary"].is_object(){
  lines.push("[综合断语]".into());
  lines.push(synthesis(&reading["summary"]));
 }
 lines.extend(verdict_lines(reading,clarifier)?);
 lines.extend(birth_lines(reading));
 if draws.len()==1{
  lines.push("（单张牌阵:以上即为对所问之事的一句核心指引。）".into());
 }
 Ok(lines.join("\n"))
}
pub fn native_oracle52_full_report(params:&Value)->Result<Value,String>{
 let reading=full_oracle52(params)?;
 let clarifier=params["reportOptions"]["clarifier"]==true;
 let report=oracle52_report(&reading,clarifier)?;
 let mut out=json!({"reading":reading,"reportPreview":report,
  "completeOracle52ReportAvailable":true,
  "completeReportAvailable":false,"fullReadingAvailable":false});
 // Original buildReadingText computes [定局]/timing for cartomancy/sibilla
 // (only the Lenormand family is excluded), so expose the same structured
 // values. quint stays null because the 52-card pool has no Tarot trumps.
 let reading_view=out["reading"].clone();
 let deck_id=reading_view["deckId"].as_str().unwrap_or("");
 let deck_cards=decks()["cards"][deck_id].as_array()
   .ok_or("Original 52-card deck missing")?;
 crate::tarot_report_structured::attach_structured(&mut out,&reading_view,deck_cards,clarifier)?;
 crate::tarot_display_facts::attach_display_rows(&mut out,&reading_view)?;
 Ok(out)
}
#[cfg(test)]
mod tests{
 use super::*;
 fn golden()->Value{serde_json::from_str(include_str!(
    "../test-data/tarot-oracle52-full-report-original-oracle.json")).unwrap()}
 fn difference(a:&Value,b:&Value,path:&str)->Option<String>{
  if a==b{return None;}
  if let (Some(x),Some(y))=(a.as_object(),b.as_object()){
   for k in x.keys().chain(y.keys()){
    if let Some(d)=difference(&a[k],&b[k],&format!("{path}.{k}")){return Some(d);}
   }
  }else if let (Some(x),Some(y))=(a.as_array(),b.as_array()){
   for i in 0..x.len().max(y.len()){
    if let Some(d)=difference(&a[i],&b[i],&format!("{path}[{i}]")){return Some(d);}
   }
  }
  Some(format!("{path}: Rust={} JS={}",a.to_string().chars().take(360).collect::<String>(),
   b.to_string().chars().take(360).collect::<String>()))
 }
 #[test]
 fn all_720_cartomancy_sibilla_source_complete_readings_reports_exact(){
  let data=golden();
  let rows=data["cases"].as_array().unwrap();
  assert_eq!(rows.len(),720);
  for row in rows{
   let params=json!({"seed":row["seed"],"deckId":row["deckId"],
       "spreadType":row["spreadType"],"settings":row["settings"]});
   let reading=full_oracle52(&params).unwrap();
   if let Some(d)=difference(&reading,&row["reading"],"reading"){
    panic!("52张排盘 {} {} {} {}: {d}",row["deckId"],row["spreadType"],row["seed"],row["settings"]);
   }
   let text=oracle52_report(&reading,row["clarifier"]==true).unwrap();
   assert_eq!(text,row["expectedFull"],
    "52张报告 {} {} {} {} 澄清{}",
     row["deckId"],row["spreadType"],row["seed"],row["settings"],row["clarifier"]);
  }
 }
 #[test]
 fn structured_block_for_52_card_report_is_real_not_placeholder(){
  let params=json!({"seed":"gold-cartomancy-three-0","deckId":"cartomancy",
    "spreadType":"three","settings":{"birth":{"year":"1990","month":"5",
      "day":"17","refYear":"2026"},"timingMethod":"suit_unit"}});
  let out=native_oracle52_full_report(&params).unwrap();
  let reading=&out["reading"];
  assert_eq!(out["structuredReportAvailable"],true);
  assert_eq!(out["summary"],reading["summary"]);
  // No Tarot trumps in a 52-card pool: source quintessence is genuinely null.
  assert_eq!(out["quint"],Value::Null);
  assert_eq!(out["verdict"]["quint"],Value::Null);
  let cards=reading["draws"].as_array().unwrap().iter()
    .map(|d|d["card"].clone()).collect::<Vec<_>>();
  let draws=reading["draws"].as_array().unwrap();
  let expected=crate::tarot_verdict_engine::original_yes_no(
    draws,&cards,"majority");
  assert_eq!(out["verdict"]["label"],expected["verdict"]);
  assert_eq!(out["verdict"]["score"],expected["score"]);
  // suit_unit emits one line per draw; non-Tarot suits have no unit -> —.
  assert_eq!(out["timing"]["lines"].as_array().unwrap().len(),draws.len());
  assert!(out["timing"]["lines"][0].as_str().unwrap().ends_with("→ —"));
  // Standard CORE78 combo sids cannot match 52-card sids.
  assert_eq!(out["comboHints"].as_array().unwrap().len(),0);
  let birth=&out["birthCards"];
  assert_eq!(birth["personality"]["number"],5);
  assert_eq!(birth["personality"]["cardId"],Value::Null);
  assert_eq!(birth["personality"]["card"],Value::Null);
  assert_eq!(birth["soul"]["number"],5);
  assert_eq!(birth["year"]["number"],14);
 }
 #[test]
 fn invalid_deck_and_spread_fail_closed(){
  assert!(full_oracle52(&json!({})).is_err());
  assert!(full_oracle52(&json!({"seed":"x","deckId":"rws"})).is_err());
  assert!(full_oracle52(&json!({"seed":"x","deckId":"sibilla","spreadType":"celtic"})).is_err());
  assert!(full_oracle52(&json!({"seed":"x","deckId":"cartomancy","spreadType":"grand_tableau"})).is_err());
 }
}
