//! StarQue source-equivalent Tarot five timing techniques.
//! Golden: original engine/timingMethods.js + decks/correspondences.js
//! Dynamic operations in Rust; immutable static astronomical associations
//! come from original rules, never from frozen expected reading results.
use serde_json::{json,Value};
use std::collections::HashSet;
use std::sync::OnceLock;
use crate::tarot_shuffle_engine::source_tarot_shuffle;

fn rules()->&'static Value{
 static SRC:OnceLock<Value>=OnceLock::new();
 SRC.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_timing_rules_original.json", "tarot_timing_rules_original.json"))
   .expect("original StarQue timing rules must be valid"))
}
fn range(sign:&str)->Option<&'static str>{
 rules()["signRanges"][sign].as_str()
}
fn major(c:&Value)->bool{
 c["arcana"]=="major"||c["arcana"].as_str().is_some_and(|s|s.ends_with("_trump"))
}
fn str_at<'a>(c:&'a Value,key:&str)->Option<&'a str>{c[key].as_str()}
fn split_dates(value:&str)->Option<(&str,&str)>{
 value.split_once('~')
}
/// Exact StarQue tarot/engine/timingMethods.js decanTimingOf for 79 cards.
pub fn decan_timing(c:&Value)->Option<String>{
 if c.is_null(){return None;}
 let src=rules();
 if major(c){
  let astro=c["astro"].as_str().unwrap_or("");
  if let Some(cn)=src["signCn"][astro].as_str(){
   return Some(format!("{cn}座区间 {}",range(astro).unwrap_or("")));
  }
  if let Some(cn)=src["planetCn"][astro].as_str(){
   return Some(format!("{cn}主日({})",
       src["planetWeekday"][astro].as_str().unwrap_or("")));
  }
  return Some("三元素之牌:不用于计时".into());
 }
 let suit=c["suit"].as_str().unwrap_or("");
 if let Some(court)=c["court"].as_str(){
  let span=src["courtSpanSigns"][suit][court].as_array()?;
  if court=="page"{
   let first=range(span.first()?.as_str()?)?;
   let last=range(span.last()?.as_str()?)?;
   let (from,_)=split_dates(first)?;
   let (_,to)=split_dates(last)?;
   return Some(format!("宫廷跨段 {from}~{to}(一季)"));
  }
  let first=range(span.first()?.as_str()?)?;
  let second=range(span.get(1)?.as_str()?)?;
  let (_,from)=split_dates(first)?;
  let (_,to)=split_dates(second)?;
  return Some(format!("宫廷跨段 {from}前后~{to}"));
 }
 let number=c["number"].as_u64()?;
 if number==1{
  let signs=src["aceQuadrantSigns"][suit].as_array()?;
  let first=range(signs.first()?.as_str()?)?;
  let last=range(signs.last()?.as_str()?)?;
  let (from,_)=split_dates(first)?;
  let (_,to)=split_dates(last)?;
  return Some(format!("象限一季 {from}~{to}"));
 }
 if (2..=10).contains(&number){
  let sign=str_at(c,"decanSign")?;
  let date=src["decanDate"][suit][number.to_string()].as_str()?;
  let planet=c["decanPlanet"].as_str().unwrap_or("null");
  let planet_cn=src["planetCn"][planet].as_str().unwrap_or(planet);
  let sign_cn=src["signCn"][sign].as_str().unwrap_or(sign);
  return Some(format!("旬窗 {date}({planet_cn} in {sign_cn})"));
 }
 None
}
fn suit_unit(c:&Value)->String{
 if major(c){return "大牌:时机由命运定,难以精确计时".into();}
 let suit=c["suit"].as_str().unwrap_or("");
 let unit=match suit{"wands"=>"日","cups"=>"周","swords"=>"时辰/小时","pentacles"=>"月",_=>return "—".into()};
 let qty=if c["court"].as_str().is_some(){"一段时期".into()}
 else if let Some(n)=c["number"].as_u64(){if n==0{"?".into()}else{n.to_string()}}
 else{"?".into()};
 let decan=if !c["court"].is_null(){None}
  else if let Some(n)=c["number"].as_u64().filter(|n|(2..=10).contains(n)){
    rules()["decanDate"][suit][n.to_string()].as_str()
  }else{None};
 format!("约 {qty} {unit}{}",decan.map(|d|format!("(旬星日期段 {d})")).unwrap_or_default())
}
fn ace_pool<'a>(deck:&'a [Value])->Vec<&'a Value>{
 deck.iter().filter(|c|c["arcana"]=="minor" && c["court"]!="page").collect()
}
/// StarQue aceHuntTiming of original 52-card subpool, independently shuffled.
pub fn ace_hunt(seed:&str,deck:&[Value])->Value{
 let pool=ace_pool(deck);
 if pool.len()<40{return json!({"error":"此牌组结构不支持翻至王牌法(需含四花色小牌)。"});}
 let sh=source_tarot_shuffle(&format!("{seed}|timing"),pool.len(),false,0.5);
 let order=sh["order"].as_array().unwrap();
 let mut flipped=Vec::new();
 let mut ace=None;
 for idx in order{
  let c=pool[idx.as_u64().unwrap() as usize];
  flipped.push(c);
  if c["number"]==1{ace=Some(c);break;}
 }
 let Some(ace)=ace else{return json!({"error":"未翻出王牌(异常)。"})};
 let suit=ace["suit"].as_str().unwrap_or("");
 let season=rules()["seasonCn"][suit].as_str().unwrap_or("");
 let ace_name=ace["name_cn"].as_str().unwrap_or("");
 let season_suit_cn=ace_name.chars().take(2).collect::<String>();
 let mut result=json!({"flippedCount":flipped.len(),"aceName":ace_name,
     "season":season,"seasonSuitCn":season_suit_cn});
 let flipped_sids:HashSet<&str>=flipped.iter().filter_map(|c|c["sid"].as_str()).collect();
 let court_hit=rules()["seasonCourts"][suit].as_array().and_then(|choices|{
   choices.iter().find(|pair|pair[0].as_str().is_some_and(|sid|flipped_sids.contains(sid)))
 });
 let Some(hit)=court_hit else{
  result["note"]=json!(format!("王牌定季={season};已翻牌中无该季宫廷牌——一年内时点难定(或此事不在年内)。"));
  return result;
 };
 let court_sid=hit[0].as_str().unwrap_or("");
 let sign=hit[1].as_str().unwrap_or("");
 let court=pool.iter().find(|c|c["sid"]==court_sid);
 let month_name=court.and_then(|c|c["name_cn"].as_str()).unwrap_or(court_sid);
 let sign_cn=rules()["signCn"][sign].as_str().unwrap_or("");
 let range=range(sign).unwrap_or("");
 result["month"]=json!({"name":month_name,"sign":sign,"signCn":sign_cn,"range":range});
 let mut pips=Vec::<(u64,String,String)>::new();
 for suit_key in ["wands","cups","swords","pentacles"]{
  for rank in 2..=10{
   let sid=format!("{suit_key}_{rank:02}");
   if !flipped_sids.contains(sid.as_str()){continue;}
   let dr=&rules()["decan"][suit_key][rank.to_string()];
   if dr[2]!=sign{continue;}
   if let Some(c)=pool.iter().find(|c|c["sid"]==sid){
     if let Some(date)=rules()["decanDate"][suit_key][rank.to_string()].as_str(){
       pips.push((rank,c["name_cn"].as_str().unwrap_or("").into(),date.into()));
     }
   }
  }
 }
 // JS Array.sort is stable; ties keep SUITS insertion order.
 pips.sort_by_key(|p|(p.0-2)%3);
 if pips.is_empty(){
  result["note"]=json!(format!("定至月份:{sign_cn}座 {range}(已翻牌中无该座三旬小牌,不再细分旬)。"));
  return result;
 }
 result["decans"]=json!(pips.iter().map(|(_,name,date)|json!({"name":name,"date":date})).collect::<Vec<_>>());
 let joined=pips.iter().map(|(_,name,date)|format!("{name} {date}")).collect::<Vec<_>>().join("/");
 result["note"]=json!(format!("季={season}({ace_name})→月={sign_cn}座({month_name})→旬={joined}"));
 result
}
/// The true computeTimingLines method: consumption of actual native
/// reading.draws, actual source deck and actual unconsumed order.
pub fn timing_lines(seed:&str,draws:&[Value],cards:&[Value],rest_ids:&[usize],
                    deck:&[Value],method:&str,unit:&str)->Vec<String>{
 let mode=match method{
  "suit_unit"|"major_number"|"major_zodiac"|"decan_full"|"ace_hunt"=>method,
  _=>"suit_unit",
 };
 if mode=="suit_unit"||mode=="decan_full"{
  return draws.iter().zip(cards).map(|(draw,card)|{
    let pos=draw["position"]["label"].as_str().unwrap_or("undefined");
    let name=card["name_cn"].as_str().unwrap_or("undefined");
    let timing=if mode=="suit_unit"{suit_unit(card)}
       else{decan_timing(card).unwrap_or("—".into())};
    format!("{pos}:{name} → {timing}")
  }).collect();
 }
 if mode=="major_number"||mode=="major_zodiac"{
  let first=rest_ids.iter().find_map(|id|{
     deck.iter().find(|c|c["id"].as_u64()==Some(*id as u64)&&major(c))
  });
  let Some(c)=first else{return vec!["余牌中无大牌可取(异常牌组)。".into()]};
  let name=c["name_cn"].as_str().unwrap_or("");
  if mode=="major_number"{
   let u=match unit{"天"=>"天","月"=>"个月",_=>"周"};
   // Minchiate virtue/element/zodiac trumps carry number:null. The original
   // JS prints the literal `null` (it only special-cases number === 0);
   // fail-closed fidelity means reproducing that value rather than 0.
   return match c["number"].as_i64(){
    Some(0)=>vec![format!("另取大牌={name}:此事难成于期内,不必以时相待。")],
    Some(n)=>vec![format!("另取大牌={name}({n}) → 约 {n} {u}内")],
    None=>vec![format!("另取大牌={name}(null) → 约 null {u}内")],
   };
  }
  let astro=c["astro"].as_str().unwrap_or("");
  if let Some(cn)=rules()["signCn"][astro].as_str(){
   let date=range(astro).unwrap_or("");
   return vec![format!("另取大牌={name} → {cn}座区间 {date}内")];
  }
  return vec![format!("另取大牌={name}(无星座对应) → 一年内难定/未必应期")];
 }
 let v=ace_hunt(seed,deck);
 if let Some(e)=v["error"].as_str(){return vec![e.into()];}
 let n=v["flippedCount"].as_u64().unwrap_or(0);
 let ace=v["aceName"].as_str().unwrap_or("");
 let season=v["season"].as_str().unwrap_or("");
 let note=v["note"].as_str().unwrap_or("");
 vec![format!("翻牌 {n} 张至王牌「{ace}」→ 季={season}"),note.into()]
}
pub fn compute_native_timing(params:&Value)->Result<Value,String>{
 let seed=params["seed"].as_str().ok_or("Tarot timing requires seed")?;
 let deck_id=params["deckId"].as_str().unwrap_or("rws");
 if !matches!(deck_id,"rws"|"tdm"|"thoth"|"golden_dawn"){
  return Err("Source Tarot timing requires supported 78-card core deck".into());
 }
 let spread=params["spreadType"].as_str().unwrap_or("three");
 let settings=&params["settings"];
 let native=crate::tarot_draw_engine::compute_tarot_reading_core(
  &json!({"seed":seed,"deckId":deck_id,"spreadType":spread,"settings":settings}))?;
 Ok(json!({"seed":seed,"deckId":deck_id,"spreadType":spread,
  "lines":native["timingLines"],"method":native["timingMethod"],
  "fullReadingAvailable":false}))
}
#[cfg(test)]
mod tests{
 use super::*;
 use crate::tarot_meaning_engine::source_card;
 fn oracle()->Value{serde_json::from_str(include_str!("../test-data/tarot-timing-original-oracle.json")).unwrap()}
 #[test]
 fn source_all_79_decan_timing_cases_exact(){
  let o=oracle();
  let rows=o["decanCases"].as_array().unwrap();
  assert_eq!(rows.len(),79);
  for case in rows{
   let id=case["cardId"].as_u64().unwrap() as usize;
   let c=source_card(id).unwrap();
   assert_eq!(decan_timing(c),case["expected"].as_str().map(str::to_owned),
      "StarQue decanTimingOf source card {id}");
  }
 }
 #[test]
 fn source_18_ace_hunt_shuffled_52_card_methods_exact(){
  let o=oracle();
  let rows=o["aceCases"].as_array().unwrap();
  assert_eq!(rows.len(),18);
  let mut pool=(0..78).map(|id|source_card(id).unwrap().clone()).collect::<Vec<_>>();
  for case in rows{
   let seed=case["seed"].as_str().unwrap();
   if case["includeBlank"]==true{pool.push(source_card(78).unwrap().clone());}
   assert_eq!(ace_hunt(seed,&pool),case["expected"],"StarQue aceHuntTiming {seed}");
   if case["includeBlank"]==true{pool.pop();}
  }
 }
 #[test]
 fn source_640_live_readings_all_five_timing_methods_exact(){
  let o=oracle();
  let rows=o["cases"].as_array().unwrap();
  assert_eq!(rows.len(),640);
  for case in rows{
   let method=case["method"].as_str().unwrap();
   let mut settings=case["settings"].clone();
   settings["timingMethod"]=json!(method);
   let live=crate::tarot_draw_engine::compute_tarot_reading_core(
    &json!({"seed":case["seed"],"deckId":case["deckId"],
      "spreadType":case["spreadType"],"settings":settings})).unwrap();
   assert_eq!(live["timingLines"],case["expected"],
    "Source computeTimingLines {} deck {} spread {} seed {} blank {}",
      method,case["deckId"],case["spreadType"],case["seed"],
      case["settings"]["includeBlank"]);
  }
 }
 #[test]
 fn invalid_timing_decks_and_missing_seed_do_not_fabricate_result(){
  assert!(compute_native_timing(&json!({})).is_err());
  assert!(compute_native_timing(&json!({"seed":"x","deckId":"fiction"})).is_err());
  let a=compute_native_timing(&json!({"seed":"x","deckId":"rws",
      "settings":{"timingMethod":"ace_hunt"}})).unwrap();
  assert_eq!(a["lines"].as_array().unwrap().len(),2);
 }
}
