//! Genuine native Rust source-parity Lenormand/Kipper 36-card full report.
//! Runtime reads only original static cards/spreads; oracle fixture is test-only.
use serde_json::{json,Value};
use std::sync::OnceLock;
use crate::tarot_oracle36_engine::compute_oracle36_reading;
use crate::tarot_draw_engine::{summarize_source,original_element_dignity};
use crate::tarot_reading_envelope::resolve;
use crate::tarot_meaning_engine::card_meaning;
use crate::tarot_report_detail_engine::synthesis;
fn data()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("tarot_oracle36_source.json"))
  .expect("Original Lenormand/Kipper source cards and deck facts"))
}
fn spreads()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("tarot_spreads_original.json"))
   .expect("Original StarQue spread dictionary"))
}
fn truthy(v:&Value)->bool{
 match v{Value::Null=>false,Value::Bool(v)=>*v,
 Value::Number(n)=>n.as_f64().is_some_and(|x|x!=0.0),
 Value::String(s)=>!s.is_empty(),_=>true}
}
fn title(c:&Value)->String{
 format!("{} {}",c["name_en"].as_str().unwrap_or(""),
 c["name_cn"].as_str().unwrap_or("")).trim().to_owned()
}
fn orientation(v:&Value)->&'static str{if v==true{"逆位"}else{"正位"}}
fn names(v:&Value)->String{
 v.as_array().map(|x|x.iter().filter_map(Value::as_str)
  .filter(|s|!s.is_empty()).collect::<Vec<_>>().join("·"))
   .filter(|s|!s.is_empty()).unwrap_or_else(||"—".into())
}
fn js_num(v:&Value)->Option<i64>{
 match v{
 Value::Number(n)=>n.as_i64().or_else(||n.as_f64().map(|v|v as i64)),
 Value::String(s)=>s.trim().parse::<f64>().ok().map(|x|x as i64),
 Value::Bool(b)=>Some(if *b{1}else{0}),Value::Null=>Some(0),_=>None
 }
}
fn reduce(mut v:i64,cap:i64)->i64{
 while v>cap{v=v.to_string().bytes().filter(|b|b.is_ascii_digit())
    .map(|b|i64::from(b-b'0')).sum();}
 v
}
/// 18 native original buildReading fields, 36-card family.
pub fn full_oracle36(params:&Value)->Result<Value,String>{
 let seed=params["seed"].as_str().ok_or("Oracle 36 report requires seed")?;
 let id=params["deckId"].as_str().ok_or("Oracle 36 report requires deckId")?;
 if !matches!(id,"lenormand"|"kipper"){return Err("Not a 36-card oracle deck".into());}
 let requested=params["spreadType"].as_str().unwrap_or("three");
 let spread_id=if spreads()["spreads"].get(requested).is_some(){
  requested
 }else{"three"};
 if !matches!(spread_id,"single"|"lenormand_3"|"lenormand_box9"|"grand_tableau"){
  return Err("Oracle 36 full report supports only original deck spreads".into());
 }
 let deck=&data()["decks"][id];
 let effective=resolve(deck,&params["settings"]);
 let underlying=compute_oracle36_reading(&json!({"deckId":id,"seed":seed,
    "spreadType":spread_id,"settings":effective}))?;
 let mut draws=underlying["draws"].as_array().ok_or("Oracle native draws absent")?.clone();
 if effective["dignities"]==true{
  for d in draws.iter_mut(){
   d["dignity"]=original_element_dignity(None,None,None,
      effective["edVersion"]=="mathers");
  }
 }
 let cards=draws.iter().map(|d|d["card"].clone()).collect::<Vec<_>>();
 let summary=summarize_source(&draws,&cards,effective["suitElementSwap"]==true);
 let question=if truthy(&params["settings"]["question"]){
  params["settings"]["question"].clone()
 }else{json!("")};
 Ok(json!({"deckId":id,"deckTitle":deck["title"],"deckCaps":deck["caps"],
  "spreadType":spread_id,"spreadTitle":spreads()["spreads"][spread_id]["label"],
  "seed":seed,"question":question,"settings":effective,"significator":Value::Null,
  "draws":draws,"summary":summary,
  "lenormand":crate::tarot_oracle36_engine::oracle36_analysis(&draws,spread_id),
  "ook":Value::Null,"firstReversal":Value::Null,"pairs":Value::Null,
  "bottomCard":underlying["bottomCard"],"restIds":underlying["restIds"],
  "cutCard":underlying["cutCard"]}))
}
pub(crate) fn birth_lines(r:&Value)->Vec<String>{
 let birth=&r["settings"]["birth"];
 if !truthy(&birth["year"])||!truthy(&birth["month"])||!truthy(&birth["day"]){return vec![];}
 let (Some(y),Some(m),Some(d))=(js_num(&birth["year"]),
    js_num(&birth["month"]),js_num(&birth["day"]))else{return vec![];};
 let p=reduce(y+m+d,22);let soul=reduce(p,9);
 let mut lines=vec!["[生命牌]".into(),format!("人格 {p} · 灵魂 {soul}")];
 if truthy(&birth["refYear"]){
  if let Some(y)=js_num(&birth["refYear"]){
   let yr=match &birth["refYear"]{Value::String(s)=>s.clone(),_=>birth["refYear"].to_string()};
   lines.push(format!("{yr} 流年牌:{}",reduce(m+d+y,22)));
  }
 }
 lines
}
fn combinations(r:&Value)->Vec<String>{
 let len=&r["lenormand"];
 let mut lines=Vec::new();
 if len["kind"]=="pair"{
  if let Some(p)=len["pair"].as_str().filter(|s|!s.is_empty()){
   lines.push(format!("◆ 成句(名词×修饰)：{p}"));
  }
 }else if len["kind"]=="box9" &&len["box9"].is_object(){
  let b=&len["box9"];
  lines.push("◆ 9 宫盒".into());
  lines.push(format!("焦点：{}",b["center"]["name_cn"].as_str().unwrap_or("—")));
  let around=b["around"].as_array().map(|v|v.iter()
   .filter_map(|c|c["name_cn"].as_str()).collect::<Vec<_>>().join("、"))
   .filter(|s|!s.is_empty()).unwrap_or_else(||"—".into());
  lines.push(format!("环绕：{around}"));
 }else if len["kind"]=="gt" &&len["gt"].is_object(){
  let gt=&len["gt"];
  lines.push("◆ 指示牌定位".into());
  let person=|key:&str|->String{
   let v=&gt[key];
   if !v.is_object(){return "未在阵中".into();}
   format!("行{} 列{}",v["row"].as_u64().unwrap_or(0)+1,v["col"].as_u64().unwrap_or(0)+1)
  };
  let man=gt["manName"].as_str().filter(|x|!x.is_empty()).unwrap_or("本人");
  let woman=gt["womanName"].as_str().filter(|x|!x.is_empty()).unwrap_or("本人");
  lines.push(format!("男（{man}）：{}　女（{woman}）：{}",person("man"),person("woman")));
  if gt["manLines"].is_object(){
   lines.push("◆ 男·贯穿线".into());
   let m=&gt["manLines"];
   lines.push(format!("过去：{}",names(&m["past"])));
   lines.push(format!("未来：{}",names(&m["future"])));
   lines.push(format!("显意(上)：{}　潜意(下)：{}",names(&m["above"]),names(&m["below"])));
  }
  lines.push("◆ 跳马 / 四角".into());
  lines.push(format!("男·跳马：{}",names(&gt["manKnight"])));
  lines.push(format!("四角(结论)：{}",names(&gt["corners"])));
  let houses=gt["houses"].as_array().map(|v|v.iter().take(12)
   .filter(|h|h["read"].as_str().is_some_and(|s|!s.is_empty())).collect::<Vec<_>>())
   .unwrap_or_default();
  if !houses.is_empty(){
   lines.push("◆ 宫位叠读(前12)".into());
   for h in houses{lines.push(format!("{}. {}",h["pos"].as_u64().unwrap_or(0),
       h["read"].as_str().unwrap_or("")));}
  }
 }
 if lines.is_empty(){vec![]}else{
  let mut out=vec!["[组合读法]".into()];out.extend(lines);out
 }
}
pub fn oracle36_report(r:&Value)->Result<String,String>{
 let draws=r["draws"].as_array().ok_or("Oracle 36 report requires real draws")?;
 if draws.is_empty(){return Ok("【塔罗】尚未抽牌,请先在塔罗页抽牌后再导出。".into());}
 let eff=&r["settings"];
 let mut lines=vec!["[牌阵综览]".to_owned(),
   format!("【{}】{}(种子:{})",r["deckTitle"].as_str().unwrap_or("塔罗"),
    r["spreadTitle"].as_str().unwrap_or(""),horosa_core::cast_random::seed_display_text(r["seed"].as_str().unwrap_or("")))];
 let mut modes=vec![if eff["reversals"]==true{"逆位 ON".to_owned()}else{"逆位 OFF".to_owned()}];
 if eff["dignities"]==true{modes.push("元素尊位 ON".into());}
 lines.push(format!("设置:{}",modes.join(" · ")));
 if let Some(q)=r["question"].as_str().filter(|s|!s.is_empty()){
  lines.push(format!("所问:{q}"));
 }
 for (key,prefix,suffix) in [("bottomCard","牌底牌(基调)","——牌堆最深处亦最显明,为整局定调"),
  ("cutCard","切牌(心态)","——问卜者对此问的底层心态")]{
  let obj=&r[key];
  if obj["card"].is_object(){
   lines.push(format!("{prefix}:{}({}){suffix}",
    title(&obj["card"]),orientation(&obj["isReversed"])));
  }
 }
 lines.push("[逐牌详解]".into());
 lines.push("| 位置 | 位义 | 牌 | 正逆 | 占象 | 关键词 | 尊位 |".into());
 lines.push("| --- | --- | --- | --- | --- | --- | --- |".into());
 for d in draws{
  let pos=&d["position"];
  let mut meaning=Vec::new();
  if let Some(s)=pos["meaning"].as_str().filter(|s|!s.is_empty()){meaning.push(s.to_owned());}
  if let Some(s)=pos["slotElement"].as_str().filter(|s|!s.is_empty()){meaning.push(format!("元素{s}"));}
  let dignity=if d["dignity"].is_object(){
   format!("{}({})",d["dignity"]["strength"].as_str().unwrap_or(""),
      d["dignity"]["notes"].as_str().unwrap_or(""))
  }else{"—".into()};
  lines.push(format!("| 位置{}({}) | {} | {} | {} | — | {} | {} |",
    pos["i"].as_u64().unwrap_or(0),pos["label"].as_str().unwrap_or(""),
    if meaning.is_empty(){"—".into()}else{meaning.join("·")},
    title(&d["card"]),if d["crossed"]==true{"横置"}else{orientation(&d["isReversed"])},
    card_meaning(&d["card"],d["isReversed"]==true,
       eff["meaningSystem"].as_str().unwrap_or("manual"),
       eff["reversalMode"].as_str().unwrap_or("stored")),dignity));
 }
 if r["summary"].is_object(){
  lines.push("[综合断语]".into());
  lines.push(synthesis(&r["summary"]));
 }
 lines.extend(birth_lines(r));
 if draws.len()==1{lines.push("（单张牌阵:以上即为对所问之事的一句核心指引。）".into());}
 lines.extend(combinations(r));
 Ok(lines.join("\n"))
}
pub fn native_oracle36_full_report(p:&Value)->Result<Value,String>{
 let r=full_oracle36(p)?;
 let report=oracle36_report(&r)?;
 let mut out=json!({"reading":r,"reportPreview":report,
  "completeOracle36ReportAvailable":true,
  "completeReportAvailable":false,"fullReadingAvailable":false});
 crate::tarot_display_facts::attach_display_rows(&mut out,&r)?;
 Ok(out)
}
#[cfg(test)]
mod tests{
 use super::*;
 fn golden()->Value{serde_json::from_str(include_str!(
  "../test-data/tarot-oracle36-full-report-original-oracle.json")).unwrap()}
 fn first_difference(a:&Value,b:&Value,path:&str)->Option<String>{
  if a==b{return None;}
  if let (Some(ax),Some(bx))=(a.as_object(),b.as_object()){
   for key in ax.keys().chain(bx.keys()){
    if let Some(v)=first_difference(&a[key],&b[key],&format!("{path}.{key}")){return Some(v);}
   }
  }else if let (Some(ax),Some(bx))=(a.as_array(),b.as_array()){
   for i in 0..ax.len().max(bx.len()){
    if let Some(v)=first_difference(&a[i],&b[i],&format!("{path}[{i}]")){return Some(v);}
   }
  }
  let la=a.to_string();let lb=b.to_string();
  Some(format!("{path}: Rust {} ; JS {}",la.chars().take(250).collect::<String>(),
     lb.chars().take(250).collect::<String>()))
 }
 #[test]
 fn original_320_lenormand_kipper_complete_reports_and_readings_exact(){
  let rows=golden()["cases"].as_array().unwrap().clone();
  assert_eq!(rows.len(),320);
  for row in rows{
   let p=json!({"deckId":row["deckId"],"spreadType":row["spreadType"],
    "seed":row["seed"],"settings":row["settings"]});
   let got=full_oracle36(&p).unwrap();
   if let Some(difference)=first_difference(&got,&row["reading"],"reading"){
    panic!("Original 36 reading {} {} {} {}: {difference}",
       row["deckId"],row["spreadType"],row["seed"],row["settings"]);
   }
   let report=oracle36_report(&got).unwrap();
   assert_eq!(report,row["expectedFull"],
    "Original 36 report deck {} spread {} seed {} settings {}",
     row["deckId"],row["spreadType"],row["seed"],row["settings"]);
  }
 }
 #[test]
 fn bad_input_rejected_not_invented(){
  assert!(full_oracle36(&json!({})).is_err());
  assert!(full_oracle36(&json!({"deckId":"rws","seed":"x"})).is_err());
  assert!(full_oracle36(&json!({"deckId":"kipper","seed":"x",
      "spreadType":"celtic"})).is_err());
 }
}
