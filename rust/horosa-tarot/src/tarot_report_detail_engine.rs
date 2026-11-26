//! Native Rust source-exact Tarot [逐牌详解] and [综合断语] sections.
 //! Static per-card astronomy annotations are original cardSchema facts;
 //! reading, shuffle, meanings and synthesis are calculated at runtime.
use serde_json::Value;
use crate::tarot_meaning_engine::card_meaning;
fn js(v:&Value)->String{
 match v{Value::Null=>"null".into(),Value::String(s)=>s.to_owned(),
  Value::Number(n)=>n.to_string(),Value::Bool(b)=>b.to_string(),_=>v.to_string()}
}
fn number(v:&Value)->i64{v.as_i64().unwrap_or(0)}
fn name(deck:&str,c:&Value)->String{
 crate::tarot_display_facts::name(deck,c)
}
fn astro(deck:&str,c:&Value,settings:&Value)->Result<String,String>{
 crate::tarot_display_facts::correspondence(deck,c,settings)
}
fn orientation(rev:bool)->&'static str{if rev{"逆位"}else{"正位"}}
fn strfield<'a>(v:&'a Value,k:&str)->&'a str{v[k].as_str().unwrap_or("")}
fn elemcn(v:&str)->&'static str{
 match v{"fire"=>"火","water"=>"水","air"=>"风","earth"=>"土",_=>""}
}
fn stritems(v:&Value,sep:&str)->String{
 v.as_array().map(|a|a.iter().map(js).collect::<Vec<_>>().join(sep))
  .unwrap_or_default()
}
/// Direct translation of original verdict.synthesizeText using dynamically
/// calculated native summary object. No predicted outputs are embedded.
pub fn synthesis(s:&Value)->String{
 let total=number(&s["total"]);
 if total==0{return String::new();}
 let su=&s["suitCount"];let el=&s["elemCount"];
 let mut lines=vec![
  format!("花色:权杖{} 圣杯{} 宝剑{} 钱币{} | 大牌{} 宫廷{}",
   number(&su["wands"]),number(&su["cups"]),number(&su["swords"]),
   number(&su["pentacles"]),number(&s["majors"]),number(&s["courts"])),
  format!("元素:火{} 水{} 风{} 土{}",
   number(&el["fire"]),number(&el["water"]),number(&el["air"]),
   number(&el["earth"])),
 ];
 if let Some(dom)=s["domElement"].as_str(){
  let theme=match dom{
   "fire"=>"行动/意志","water"=>"情感/关系","air"=>"思维/沟通",
   "earth"=>"物质/现实",_=>"",
  };
  lines.push(format!("主导元素:{}({theme})",strfield(s,"domElementCn")));
 }
 lines.push(format!("正逆:正位{} 逆位{}",total-number(&s["reversed"]),number(&s["reversed"])));
 if s["reversalDiagnosis"].is_object(){
  lines.push(format!("逆位诊断:{}",strfield(&s["reversalDiagnosis"],"note")));
 }
 if s["activePassive"].is_object(){
  let ap=&s["activePassive"];
  lines.push(format!("极性:阳(火风){} 阴(水土){}→{}",
   number(&ap["yang"]),number(&ap["yin"]),strfield(ap,"verdict")));
 }
 let pct=(100*number(&s["majors"])+total/2)/total;
 lines.push(format!("大牌占比:{pct}%{}",if pct>=50{"(大牌多→命运/重大主题)"}else{""}));
 if let Some(repeats)=s["repeats"].as_object().filter(|o|!o.is_empty()){
  let mut keys=repeats.keys().collect::<Vec<_>>();
  keys.sort_by_key(|k|k.parse::<u32>().unwrap_or(u32::MAX));
  let pieces=keys.iter().map(|k|{
   let digit=match k.as_str(){"1"=>"一","2"=>"二","3"=>"三","4"=>"四",
      "5"=>"五","6"=>"六","7"=>"七","8"=>"八","9"=>"九","10"=>"十",_=>k.as_str()};
   format!("{digit}×{}",js(&repeats[*k]))
  }).collect::<Vec<_>>();
  lines.push(format!("重复数字:{}",pieces.join("、")));
 }
 if let Some(note)=s["majorRatioNote"].as_str().filter(|v|!v.is_empty()){
  lines.push(note.into());
 }
 if s["modeCount"].is_object(){
  let mc=&s["modeCount"];
  let (a,b,c)=(number(&mc["本位"]),number(&mc["固定"]),number(&mc["变动"]));
  if a+b+c>=3{
   let mode=if a>=b&&a>=c{"本位(发起)"}else if b>=c{"固定(坚持)"}else{"变动(变通)"};
   lines.push(format!("三态:本位{a} 固定{b} 变动{c}→偏{mode}"));
  }
 }
 if let Some(groups)=s["planetGroups"].as_array().filter(|a|!a.is_empty()){
  lines.push(format!("行星主题线:{}",groups.iter().map(|g|
   format!("{}×{}({})",strfield(g,"cn"),number(&g["count"]),strfield(g,"theme")))
   .collect::<Vec<_>>().join("、")));
 }
 if let Some(groups)=s["signGroups"].as_array().filter(|a|!a.is_empty()){
  lines.push(format!("星座聚集:{}",groups.iter().map(|g|
   format!("{}×{}({})",strfield(g,"cn"),number(&g["count"]),strfield(g,"brief")))
   .collect::<Vec<_>>().join("、")));
 }
 if s["elementInteraction"].is_object(){
  let ei=&s["elementInteraction"];
  let mut segs=Vec::<String>::new();
  if ei["improve"].as_array().is_some_and(|a|!a.is_empty()){
   segs.push(format!("同类同现 {}=气机相生",stritems(&ei["improve"],"/")));
  }
  if ei["worsen"].as_array().is_some_and(|a|!a.is_empty()){
   segs.push(format!("异类同现 {}=相制费力",stritems(&ei["worsen"],"/")));
  }
  if let Some(missing)=ei["missing"].as_array().filter(|a|!a.is_empty()&&a.len()<4){
   let labels=missing.iter().filter_map(Value::as_str).map(elemcn).collect::<Vec<_>>();
   segs.push(format!("缺{}=缺该性质",labels.join("、")));
  }
  if !segs.is_empty(){lines.push(format!("四要素互动(简法):{}",segs.join("；")));}
 }
 lines.join("；")
}
/// Original reportText.js first two body sections, excluding downstream
/// [定局], [对读], [生命牌] etc. These are not yet native text reports.
pub fn report_detail(reading:&Value)->Result<String,String>{
 let Some(draws)=reading["draws"].as_array()else{
  return Err("Tarot report requires original complete reading draws".into());
 };
 if draws.is_empty(){return Ok(String::new());}
 let deck=reading["deckId"].as_str().ok_or("Original deck id required")?;
 let settings=&reading["settings"];
 let sys=strfield(settings,"meaningSystem");
 let mode=strfield(settings,"reversalMode");
 let mut lines=vec![
 "[逐牌详解]".to_owned(),
 "| 位置 | 位义 | 牌 | 正逆 | 占象 | 关键词 | 尊位 |".to_owned(),
 "| --- | --- | --- | --- | --- | --- | --- |".to_owned()];
 for draw in draws{
  let card=&draw["card"];
  if !card.is_object(){continue;}
  let position=&draw["position"];
  let dignity=if draw["dignity"].is_object(){
   format!("{}({})",strfield(&draw["dignity"],"strength"),
     strfield(&draw["dignity"],"notes"))
  }else{"—".into()};
  let orient=if draw["crossed"]==true{"横置"}else{orientation(draw["isReversed"]==true)};
  let mut pos_parts=Vec::new();
  if let Some(v)=position["meaning"].as_str().filter(|x|!x.is_empty()){
   pos_parts.push(v.to_owned());
  }
  if let Some(v)=position["slotElement"].as_str().filter(|x|!x.is_empty()){
   pos_parts.push(format!("元素{v}"));
  }
  let meaning=card_meaning(card,draw["isReversed"]==true,sys,mode);
  let positionmeaning=if pos_parts.is_empty(){"—".into()}else{pos_parts.join("·")};
  lines.push(format!("| 位置{}({}) | {} | {} | {} | {} | {} | {} |",
   js(&position["i"]),strfield(position,"label"),positionmeaning,
   name(deck,card),orient,astro(deck,card,settings)?,meaning,dignity));
 }
 for draw in draws{
  if draw["overlay"]["card"].is_object(){
   let c=&draw["overlay"]["card"];
   lines.push(format!("加盖:位置{} {} → 盖 {}({}):{}",
    js(&draw["position"]["i"]),
    strfield(&draw["card"],"name_cn"),name(deck,c),
    orientation(draw["overlay"]["isReversed"]==true),
    card_meaning(c,draw["overlay"]["isReversed"]==true,sys,mode)));
  }
 }
 if reading["summary"].is_object(){
  lines.push("[综合断语]".into());
  lines.push(synthesis(&reading["summary"]));
 }
 Ok(lines.join("\n"))
}
#[cfg(test)]
mod tests{
 use super::*;
 use serde_json::json;
 use crate::tarot_reading_envelope::full_reading;
 fn oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-report-detail-original-oracle.json")).unwrap()
 }
 #[test]
 fn source_768_original_detail_synthesis_and_overlays_exact(){
  let fixture=oracle();
  let rows=fixture["cases"].as_array().unwrap();
  assert_eq!(rows.len(),768);
  let mut overlay_count=0;
  for row in rows{
   let r=full_reading(&json!({
    "deckId":row["deckId"],"spreadType":row["spreadType"],
    "seed":row["seed"],"settings":row["settings"]
   })).unwrap();
   let actual=report_detail(&r).unwrap();
   assert_eq!(actual,row["expectedDetail"],
    "Source report detail {} {} {} {}",
     row["deckId"],row["spreadType"],row["seed"],row["settings"]);
   let draws=r["draws"].as_array().unwrap();
   let actual_overlays=draws.iter().map(|d|d["overlay"].clone()).collect::<Vec<_>>();
   assert_eq!(json!(actual_overlays),row["expectedOverlays"],
    "Source overlay {} {} {} {}",row["deckId"],row["spreadType"],
    row["seed"],row["settings"]);
   if row["hasOverlay"]==true{overlay_count+=1;}
  }
  assert!(overlay_count>=4);
 }
 #[test]
 fn no_cards_does_not_fabricate_a_report_and_bad_payload_rejected(){
  assert!(report_detail(&json!({})).is_err());
  let reading=full_reading(&json!({"deckId":"rws","seed":"empty",
   "spreadType":"first_reversal","settings":{"reversals":false}})).unwrap();
  assert_eq!(report_detail(&reading).unwrap(),"");
  assert_eq!(synthesis(&Value::Null),"");
 }
}
