//! Source-equivalent StarQue complete 18-field reading envelope plus
//! the exact report overview section, built dynamically in native Rust.
//! Golden source results exist only in cfg(test).
use serde_json::{json,Map,Value};
use std::sync::OnceLock;
use crate::tarot_draw_engine::compute_tarot_reading_core;
use crate::tarot_meaning_engine::source_card;
fn original()->&'static Value{
 static S:OnceLock<Value>=OnceLock::new();
 S.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_reading_envelope_original.json", "tarot_reading_envelope_original.json"))
  .expect("Original deck metadata and static display names"))
}
pub(crate) use xuanyu_core::shared_primitives::truthy_js as truthy;
pub(crate) fn spreads()->&'static Value{
 static S:OnceLock<Value>=OnceLock::new();
 S.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_spreads_original.json", "tarot_spreads_original.json"))
  .expect("Original spread metadata"))
}
pub(crate) fn js_num(v:&Value,empty_zero:bool)->Option<i64>{
 match v{
  Value::Number(n)=>n.as_i64().or_else(||n.as_f64().filter(|x|x.is_finite()).map(|x|x as i64)),
  Value::String(s)=>{
   let t=s.trim();
   if empty_zero && t.is_empty(){Some(0)}else{t.parse::<f64>().ok().filter(|x|x.is_finite()).map(|x|x as i64)}
  },
  Value::Bool(b)=>Some(if *b{1}else{0}),
  Value::Null=>Some(0),_=>None,
 }
}
pub(crate) fn reduce_digits(mut n:i64,cap:i64)->i64{
 while n>cap{
  n=n.to_string().bytes().filter(|b|b.is_ascii_digit()).map(|b|i64::from(b-b'0')).sum();
 }
 n
}
fn bool_opt(s:&Value,key:&str,default:bool)->bool{
 s.get(key).map(truthy).unwrap_or(default)
}
fn enumerated(s:&Value,k:&str,allow:&[&str],default:&str)->String{
 s[k].as_str().filter(|v|allow.contains(v)).unwrap_or(default).into()
}
pub(crate) fn resolve(deck:&Value,s:&Value)->Value{
 let sig=if s["sig"].is_object(){s["sig"].clone()}else{json!({"mode":"none"})};
 let birth=if s["birth"].is_object(){s["birth"].clone()}else{Value::Null};
 let variant=enumerated(s,"variant",&["A","B","C"],deck["variant"].as_str()
    .filter(|v|["A","B","C"].contains(v)).unwrap_or("A"));
 let meaning=enumerated(s,"meaningSystem",&["manual","waite","degrees"],
   deck["meaningDefault"].as_str().unwrap_or("manual"));
 let reversal=enumerated(s,"reversalMode",&[
  "stored","blocked","internal","opposite","reduced","excess","delayed",
  "projection","misuse","negation","breakthrough","re_words","retreat"],"stored");
 json!({
 "reversals":bool_opt(s,"reversals",truthy(&deck["usesReversals"])),
 "dignities":bool_opt(s,"dignities",truthy(&deck["dignities"])),
 "variant":variant,
 "showCorrespondences":bool_opt(s,"showCorrespondences",
     deck["variant"]=="B"||deck["dignities"]==true),
 "sig":sig,"verdictMode":enumerated(s,"verdictMode",&[
  "majority","orientation","single","numeric","polarity",
  "weighted_center","anchor","single3"],"majority"),
 "birth":birth,"meaningSystem":meaning,"reversalMode":reversal,
 "suitElementSwap":bool_opt(s,"suitElementSwap",false),
 "ookTable":if s["ookTable"]=="sephira"{"sephira"}else{"standard"},
 "reversalGen":enumerated(s,"reversalGen",&["shuffle","fingers3","all"],"shuffle"),
 "crossingUpright":bool_opt(s,"crossingUpright",true),
 "quintMode":if s["quintMode"]=="fool22"{"fool22"}else{"standard"},
 "showBottomCard":bool_opt(s,"showBottomCard",false),
 "edVersion":if s["edVersion"]=="mathers"{"mathers"}else{"modern"},
 "astroModern":bool_opt(s,"astroModern",false),
 "timingMethod":enumerated(s,"timingMethod",&[
  "suit_unit","major_number","major_zodiac","decan_full","ace_hunt"],"suit_unit"),
 "timingUnit":enumerated(s,"timingUnit",&["天","周","月"],"周"),
 "majorsOverlay":bool_opt(s,"majorsOverlay",false),
 "showCutCard":bool_opt(s,"showCutCard",false),
 "includeBlank":bool_opt(s,"includeBlank",false),
 "courtElementSystem":if s["courtElementSystem"]=="alt"{"alt"}else{"gd"},
 "courtZodiacSystem":if s["courtZodiacSystem"]=="simple"{"simple"}else{"gd_span"}
 })
}
fn card(id:usize)->Result<Value,String>{
 source_card(id).cloned().ok_or_else(||format!("Tarot source card {id} unavailable"))
}
fn special_card(v:&Value)->Result<Value,String>{
 if v.is_null(){return Ok(Value::Null);}
 let id=v["cardId"].as_u64().ok_or("Bottom/cut id missing")? as usize;
 Ok(json!({"card":card(id)?,"isReversed":v["isReversed"]}))
}

fn attach_original_overlays(draws:&mut [Value],core:&Value,deck:&Value,
 seed:&str,settings:&Value,spread:&Value)->Result<(),String>{
 if settings["majorsOverlay"]!=true||spread["firstReversal"]==true||draws.len()<4{
  return Ok(());
 }
 let majors=draws.iter().enumerate().filter_map(|(i,d)|
  (d["card"]["arcana"]=="major").then_some(i)).collect::<Vec<_>>();
 if majors.len()<4 && majors.len()*2<=draws.len(){return Ok(());}
 let size=if spread["subset"]=="majors"{22}
    else if settings["includeBlank"]==true{79}else{78};
 let shuffle=crate::tarot_shuffle_engine::source_tarot_shuffle(seed,size,
   settings["reversals"]==true,deck["pReversed"].as_f64().unwrap_or(0.5));
 let mut order=shuffle["order"].as_array().ok_or("Overlay source shuffle order missing")?
   .iter().filter_map(Value::as_u64).collect::<Vec<_>>();
 let mut reversed=shuffle["reversed"].as_array()
   .ok_or("Overlay source shuffle orientation missing")?
   .iter().map(|v|v==true).collect::<Vec<_>>();
 if settings["reversals"]==true && settings["reversalGen"]=="all"{
  reversed.fill(true);
 }else if settings["reversals"]==true && settings["reversalGen"]=="fingers3"{
  let fof=crate::tarot_shuffle_engine::source_tarot_shuffle_prefix(
   &format!("{seed}|fof"),size,false,0.5,3);
  let three=fof["order"].as_array().ok_or("No finger shuffle for overlay")?
    .iter().take(3).filter_map(Value::as_u64)
    .collect::<std::collections::HashSet<_>>();
  reversed=order.iter().map(|id|three.contains(id)).collect::<Vec<_>>();
 }
 if let Some(sig)=core["significatorId"].as_u64(){
  let filtered=order.into_iter().zip(reversed)
    .filter(|(id,_)|*id!=sig).collect::<Vec<_>>();
  (order,reversed)=filtered.into_iter().unzip();
 }
 let left=core["restIds"].as_array().ok_or("Source overlay rest cards missing")?;
 let consumed=order.len().checked_sub(left.len()).ok_or("Bad source consumed count")?;
 let mut ptr=0usize;
 for index in majors{
  while ptr<left.len(){
   let id=left[ptr].as_u64().ok_or("Invalid overlay card id")?;
   let rev=reversed.get(consumed+ptr).copied()
     .ok_or("Missing reversal for overlay")?;
   ptr+=1;
   let c=card(id as usize)?;
   if c["arcana"]=="minor"{
    draws[index]["overlay"]=json!({"cardId":id,"card":c,"isReversed":rev});
    break;
   }
  }
 }
 Ok(())
}
/// Original deck config for non-core registered decks (BOTA / Wirth / Egyptian
/// / Visconti / Minchiate). Core decks live in the envelope metadata.
pub(crate) fn deck_meta(deck:&str)->Value{
 let core=&original()["metadata"]["decks"];
 if core.get(deck).is_some(){return core[deck].clone();}
 if deck=="etteilla"{
  static ETTEILLA:OnceLock<Value>=OnceLock::new();
  return ETTEILLA.get_or_init(||serde_json::from_str::<Value>(xuanyu_ephe::pack_str!("tarot", "tarot_etteilla_source.json", "tarot_etteilla_source.json"))
    .expect("Original Etteilla deck facts")["deck"].clone()).clone();
 }
 static CONT:OnceLock<Value>=OnceLock::new();
 let cont=CONT.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_continental_source.json", "tarot_continental_source.json"))
   .expect("Original continental deck facts"));
 if cont["decks"].get(deck).is_some(){return cont["decks"][deck].clone();}
 static HIST:OnceLock<Value>=OnceLock::new();
 let hist=HIST.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_historical_source.json", "tarot_historical_source.json"))
   .expect("Original historical deck facts"));
 if hist["decks"].get(deck).is_some(){return hist["decks"][deck].clone();}
 Value::Null
}
/// Reconstruct the complete source buildReading object, not just draws.
pub fn full_reading(p:&Value)->Result<Value,String>{
 let seed=p["seed"].as_str().ok_or("Tarot full reading requires seed")?;
 let meta=&original()["metadata"]["decks"];
 let requested=p["deckId"].as_str().unwrap_or("rws");
 let deck_id=if meta.get(requested).is_some(){requested}else{"rws"};
 let deck=&meta[deck_id];
 full_reading_for(p,deck_id,deck,deck_id,seed)
}
/// Shared buildReading implementation for any registered deck whose cards are
/// the CORE78 pool (`core_deck_id` supplies shuffle defaults: BOTA -> rws).
pub(crate) fn full_reading_for(p:&Value,deck_id:&str,deck:&Value,
    core_deck_id:&str,seed:&str)->Result<Value,String>{
 let sp=p["spreadType"].as_str().unwrap_or("three");
 let spread_id=if spreads()["spreads"].get(sp).is_some(){sp}else{"three"};
 let spread=&spreads()["spreads"][spread_id];
 let settings=resolve(deck,&p["settings"]);
 let core=compute_tarot_reading_core(&json!({
   "seed":seed,"deckId":core_deck_id,"spreadType":spread_id,"settings":settings}))?;
 let mut draws=Vec::new();
 for d in core["draws"].as_array().ok_or("Native Tarot draws missing")?{
  let id=d["cardId"].as_u64().ok_or("Native cardId missing")? as usize;
  let mut obj=Map::new();
  for k in ["position","cardId","isReversed"]{
   obj.insert(k.to_owned(),d[k].clone());
  }
  obj.insert("card".into(),card(id)?);
  if d["crossed"]==true{obj.insert("crossed".into(),json!(true));}
  if settings["dignities"]==true{obj.insert("dignity".into(),d["dignity"].clone());}
  draws.push(Value::Object(obj));
 }
 attach_original_overlays(&mut draws,&core,deck,seed,&settings,spread)?;
 let sig=if let Some(id)=core["significatorId"].as_u64(){
  let c=card(id as usize)?;json!({"sid":c["sid"],"cardId":id,"card":c})
 }else{Value::Null};
 let question=if truthy(&p["settings"]["question"]){
   p["settings"]["question"].clone()
 }else{json!("")};
 Ok(json!({
  "deckId":deck_id,"deckTitle":deck["title"],"deckCaps":deck["caps"],
  "spreadType":spread_id,"spreadTitle":spread["label"],
  "seed":seed,"question":question,"settings":settings,
  "significator":sig,"draws":draws,"summary":core["summary"],
  "lenormand":Value::Null,"ook":core["ook"],"firstReversal":core["firstReversal"],
  "pairs":core["pairs"],"bottomCard":special_card(&core["bottomCard"])?,
  "restIds":core["restIds"],"cutCard":special_card(&core["cutCard"])?
 }))
}
fn display_name(deck_id:&str,c:&Value)->String{
 crate::tarot_display_facts::name(deck_id,c)
}
pub(crate) fn orientation(reversed:bool)->&'static str{if reversed{"逆位"}else{"正位"}}
/// First source reportText.js segment [牌阵综览], no claims about report body.
pub fn overview(r:&Value)->String{
 if r["draws"].as_array().is_none_or(|d|d.is_empty()){
  return "【塔罗】尚未抽牌,请先在塔罗页抽牌后再导出。".into();
 }
 let id=r["deckId"].as_str().unwrap_or("rws");
 // BOTA / Wirth / Egyptian / Visconti / Minchiate are registered outside the
 // four core envelope decks; their source config lives in the deck corpora.
 let deck=deck_meta(id);
 let eff=&r["settings"];
 let mut lines=vec!["[牌阵综览]".to_owned(),format!("【{}】{}(种子:{})",
   r["deckTitle"].as_str().unwrap_or("塔罗"),
   r["spreadTitle"].as_str().unwrap_or(""),
   xuanyu_core::cast_random::seed_display_text(r["seed"].as_str().unwrap_or("undefined")))];
 let mut bits=vec![if eff["reversals"]==true{"逆位 ON".into()}else{"逆位 OFF".into()}];
 if eff["dignities"]==true{bits.push("元素尊位 ON".into());}
 if eff["variant"].as_str().is_some()&&deck["caps"]["variant"]!=false&&eff["showCorrespondences"]==true{
  bits.push(format!("变体 {}",eff["variant"].as_str().unwrap_or("")));
 }
 let default_meaning=deck["meaningDefault"].as_str().unwrap_or("manual");
 if let Some(sys)=eff["meaningSystem"].as_str(){
  let label=match sys{"manual"=>"逐牌义","waite"=>"Waite 1911",
      "degrees"=>"数字度",_=>""};
  if sys!=default_meaning&&!label.is_empty(){bits.push(format!("牌义 {label}"));}
 }
 if eff["reversals"]==true{
  if let Some(mode)=eff["reversalMode"].as_str().filter(|s|*s!="stored"){
   let label=original()["metadata"]["reversalModeLabels"][mode].as_str().unwrap_or(mode);
   bits.push(format!("逆位读法 {label}"));
  }
  match eff["reversalGen"].as_str(){
   Some("fingers3")=>bits.push("逆位产生 三指定牌".into()),
   Some("all")=>bits.push("逆位产生 全逆".into()),_=>{},
  }
  if eff["crossingUpright"]==false{bits.push("交叉牌不横置".into());}
 }
 if eff["showCorrespondences"]==true{
  if eff["courtElementSystem"]=="alt"{bits.push("宫廷元素 位阶制".into());}
  if eff["courtZodiacSystem"]=="simple"{bits.push("宫廷星座 单座制".into());}
 }
 lines.push(format!("设置:{}",bits.join(" · ")));
 if let Some(q)=r["question"].as_str().filter(|s|!s.is_empty()){
  lines.push(format!("所问:{q}"));
 }
 if r["significator"]["card"].is_object(){
  lines.push(format!("指示牌:{}",display_name(id,&r["significator"]["card"])));
 }
 let first=&r["firstReversal"];
 if !first.is_null(){
  if let Some(e)=first["error"].as_str(){lines.push(format!("单张逆位占卜:{e}"));}
  else{
   lines.push(format!("单张逆位占卜:翻至第{}张现逆位({})——{}",
    first["count"].as_u64().unwrap_or(0),
    first["level"].as_str().unwrap_or(""),
    first["note"].as_str().unwrap_or("")));
   if let Some(q)=first["questions"].as_array().filter(|q|!q.is_empty()){
    lines.push(format!("　可就此牌自问:{}",q.iter()
      .filter_map(Value::as_str).collect::<Vec<_>>().join("；")));
   }
  }
 }
 if r["bottomCard"]["card"].is_object(){
  let v=&r["bottomCard"];
  lines.push(format!("牌底牌(基调):{}({})——牌堆最深处亦最显明,为整局定调",
    display_name(id,&v["card"]),orientation(v["isReversed"]==true)));
 }
 if r["cutCard"]["card"].is_object(){
  let v=&r["cutCard"];
  lines.push(format!("切牌(心态):{}({})——问卜者对此问的底层心态",
    display_name(id,&v["card"]),orientation(v["isReversed"]==true)));
 }
 lines.join("\n")
}
pub fn native_full_envelope(p:&Value)->Result<Value,String>{
 let reading=full_reading(p)?;
 let report_overview=overview(&reading);
 let report_detail=crate::tarot_report_detail_engine::report_detail(&reading)?;
 let report_verdict_pairs=crate::tarot_report_verdict_pair_engine::verdict_pair_report(
   &reading,&p["reportOptions"])?;
 let report_tail=crate::tarot_report_tail_engine::report_tail(&reading)?;
 let report_preview=if report_detail.is_empty(){report_overview.clone()}else{
   let mut parts=vec![report_overview.as_str(),report_detail.as_str()];
   if !report_verdict_pairs.is_empty(){parts.push(report_verdict_pairs.as_str());}
   if !report_tail.is_empty(){parts.push(report_tail.as_str());}
   parts.join("\n")
 };
 let mut out=json!({"reportOverview":report_overview,"reportDetail":report_detail,
   "reportVerdictPairs":report_verdict_pairs,"reportTail":report_tail,
   "reportPreview":report_preview,"reading":reading,
   "completeReadingEnvelope":true,"completeCoreReportAvailable":true,
   "completeReportAvailable":false,"fullReadingAvailable":false});
 let deck_cards=(0..78).filter_map(source_card).cloned().collect::<Vec<_>>();
 crate::tarot_report_structured::attach_structured(
   &mut out,&reading,&deck_cards,p["reportOptions"]["clarifier"]==true)?;
 crate::tarot_display_facts::attach_display_rows(&mut out,&reading)?;
 Ok(out)
}
#[cfg(test)]
mod tests{
 use super::*;
 fn oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-complete-overview-original-oracle.json")).unwrap()
 }
 #[test]
 fn source_576_full_core_readings_and_overviews_exact(){
  let rows=oracle()["cases"].as_array().unwrap().clone();
  assert_eq!(rows.len(),576);
  for row in &rows{
   let result=full_reading(&json!({"deckId":row["deckId"],
     "spreadType":row["spreadType"],"seed":row["seed"],
     "settings":row["settings"]})).unwrap();
   assert_eq!(result,row["expected"],
    "StarQue complete reading {} {} {} {}",
    row["deckId"],row["spreadType"],row["seed"],row["settings"]);
   assert_eq!(overview(&result),row["overview"],
    "Original report overview {} {} {} {}",
    row["deckId"],row["spreadType"],row["seed"],row["settings"]);
  }
 }
 #[test]
 fn bad_seed_and_empty_draws_never_fabricate_report(){
  assert!(full_reading(&json!({})).is_err());
  let v=full_reading(&json!({"seed":"x","deckId":"rws",
    "spreadType":"first_reversal","settings":{"reversals":false}})).unwrap();
  assert!(v["draws"].as_array().unwrap().is_empty());
  assert_eq!(overview(&v),"【塔罗】尚未抽牌,请先在塔罗页抽牌后再导出。");
 }
}
