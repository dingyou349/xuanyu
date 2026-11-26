//! StarQue Lenormand/Kipper 36 card oracle reading, written in actual Rust.
//! Source golden: original lenormandReading.js and both 36 card decks.
//! No source outputs or dynamic fixtures are loaded outside #[cfg(test)].
use serde_json::{json,Map,Value};
use std::sync::OnceLock;
use crate::tarot_shuffle_engine::{source_cut_index, source_tarot_shuffle, source_tarot_shuffle_prefix};

const HOUSES:[&str;36]=[
 "骑士","三叶草","船","房子","树","云","蛇","棺材","花束","镰刀","鞭","鸟",
 "孩子","狐狸","熊","星","鹳","狗","塔","花园","山","岔路","老鼠","心",
 "戒指","书","信","男人","女人","百合","太阳","月亮","钥匙","鱼","锚","十字",
];
fn decks()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("tarot_oracle36_source.json"))
    .expect("original StarQue 36 card decks must decode"))
}
fn spreads()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("tarot_spreads_original.json"))
    .expect("original StarQue spread source"))
}
fn names(draws:&[Value])->Vec<String>{
 draws.iter().map(|d|d["card"]["name_cn"].as_str().unwrap_or("?").to_owned()).collect()
}
/// Original pairString — first card subject, remaining cards as modifiers.
pub fn pair_string(draws:&[Value])->String{
 let ns=names(draws);
 if ns.len()<2{return ns.first().cloned().unwrap_or_default();}
 format!("{}（主题）× {}（修饰)",ns[0],ns[1..].join("·"))
}
/// Original box9 — returns source cards, including empty array edge cases.
pub fn box_nine(draws:&[Value])->Value{
 if draws.len()<9{
  let mut obj=Map::new();
  if let Some(card)=draws.get(4).and_then(|d|d.get("card")){
   obj.insert("center".into(),card.clone());
  }
  obj.insert("around".into(),json!([]));
  return Value::Object(obj);
 }
 json!({"center":draws[4]["card"],
    "around":[&draws[0]["card"],&draws[1]["card"],&draws[2]["card"],
     &draws[3]["card"],&draws[5]["card"],&draws[6]["card"],
     &draws[7]["card"],&draws[8]["card"]]})
}
fn person_lines(grid:&[Value],index:Option<usize>)->Value{
 let Some(i)=index else{return Value::Null;};
 let (row,col)=(grid[i]["row"].as_u64().unwrap(),grid[i]["col"].as_u64().unwrap());
 let row_cards=grid.iter().filter(|g|g["row"]==row)
   .collect::<Vec<_>>();
 let col_cards=grid.iter().filter(|g|g["col"]==col)
   .collect::<Vec<_>>();
 let get_names=|v:Vec<&Value>|v.iter().map(|g|g["card"]["name_cn"].clone()).collect::<Vec<_>>();
 json!({"row":get_names(row_cards.clone()),"col":get_names(col_cards.clone()),
  "past":get_names(row_cards.iter().copied().filter(|g|g["col"].as_u64().unwrap()<col).collect()),
  "future":get_names(row_cards.iter().copied().filter(|g|g["col"].as_u64().unwrap()>col).collect()),
  "above":get_names(col_cards.iter().copied().filter(|g|g["row"].as_u64().unwrap()<row).collect()),
  "below":get_names(col_cards.iter().copied().filter(|g|g["row"].as_u64().unwrap()>row).collect())})
}
fn knight_moves(grid:&[Value],index:Option<usize>)->Vec<Value>{
 let Some(i)=index else{return vec![];};
 let (row,col)=(grid[i]["row"].as_i64().unwrap(),grid[i]["col"].as_i64().unwrap());
 let offsets=[(1,2),(1,-2),(-1,2),(-1,-2),(2,1),(2,-1),(-2,1),(-2,-1)];
 offsets.iter().filter_map(|(dr,dc)|grid.iter().find(|g|
    g["row"].as_i64()==Some(row+dr)&&g["col"].as_i64()==Some(col+dc))
    .map(|g|g["card"]["name_cn"].clone())).collect()
}
/// Implements source grandTableau(draws, cols) with 8x4+last4 and arbitrary
/// column count used for independent original-JS boundary tests.
pub fn grand_tableau(draws:&[Value],columns:usize)->Value{
 let c=if columns==0{8}else{columns};
 let n=draws.len();
 let mut grid=Vec::new();
 for (i,draw) in draws.iter().enumerate(){
  let mut d=draw.clone();
  if let Some(obj)=d.as_object_mut(){
    obj.insert("row".into(),json!(i/c));
    obj.insert("col".into(),json!(i%c));
    obj.insert("idx".into(),json!(i));
  }
  grid.push(d);
 }
 let first_family=grid.iter().find_map(|g|g["card"]["arcana"].as_str());
 let (male,female)=if first_family==Some("kipper"){
  ("kipper_01","kipper_02")
 }else{("lenormand_28","lenormand_29")};
 let man_idx=grid.iter().position(|g|g["card"]["sid"]==male);
 let woman_idx=grid.iter().position(|g|g["card"]["sid"]==female);
 let use_houses=first_family.is_none()||first_family==Some("lenormand");
 let house_name=|index:usize|{
  if use_houses&&index<36{HOUSES[index].to_owned()}
  else{format!("位置{}",index+1)}
 };
 let houses=grid.iter().enumerate().map(|(i,g)|{
  let card=g["card"]["name_cn"].as_str().unwrap_or("?");
  let name=house_name(i);
  let text=if g["card"].is_null(){String::new()}
      else{format!("{card} 落于「{name}」")};
  json!({"pos":i+1,"house":name,"card":card,"read":text})
 }).collect::<Vec<_>>();
 let mirroring=(0..(n/2)).map(|i|
    json!({"a":grid[i]["card"]["name_cn"],
      "b":grid[n-1-i]["card"]["name_cn"]})).collect::<Vec<_>>();
 let mut corners=Vec::new();
 if n>0{corners.push(grid[0]["card"]["name_cn"].clone());}
 if n>=c{corners.push(grid[c-1]["card"]["name_cn"].clone());}
 if n>0{
  let last_row_start=((n-1)/c)*c;
  corners.push(grid[last_row_start]["card"]["name_cn"].clone());
  corners.push(grid[n-1]["card"]["name_cn"].clone());
 }
 let man_name=man_idx.and_then(|i|grid[i]["card"]["name_cn"].as_str()).unwrap_or("");
 let woman_name=woman_idx.and_then(|i|grid[i]["card"]["name_cn"].as_str()).unwrap_or("");
 let mut result=json!({
   "cols":c,"houses":houses,"manName":man_name,"womanName":woman_name,
   "manLines":person_lines(&grid,man_idx),
   "womanLines":person_lines(&grid,woman_idx),
   "mirroring":mirroring,"manKnight":knight_moves(&grid,man_idx),
   "womanKnight":knight_moves(&grid,woman_idx),"corners":corners,
 });
 if let Some(i)=man_idx{result["man"]=grid[i].clone();}
 if let Some(i)=woman_idx{result["woman"]=grid[i].clone();}
 result
}
pub fn oracle36_analysis(draws:&[Value],spread:&str)->Value{
 match spread{
  "grand_tableau"=>json!({"kind":"gt","gt":grand_tableau(draws,8)}),
  "lenormand_box9"=>json!({"kind":"box9","box9":box_nine(draws)}),
  _=>json!({"kind":"pair","pair":pair_string(draws)}),
 }
}
pub fn compute_oracle36_reading(params:&Value)->Result<Value,String>{
 let deck_id=params["deckId"].as_str().ok_or("36-card Oracle requires deckId")?;
 if !matches!(deck_id,"lenormand"|"kipper"){
  return Err("36-card Lenormand/Kipper Oracle only; no Tarot substitution".into());
 }
 let seed=params["seed"].as_str().ok_or("36-card Oracle requires seed")?;
 let spread_type=params["spreadType"].as_str().unwrap_or("lenormand_3");
 if !matches!(spread_type,"single"|"lenormand_3"|"lenormand_box9"|"grand_tableau"){
  return Err("Original Lenormand/Kipper Oracle spread not supported".into());
 }
 let source=decks();
 let cards=source["cards"][deck_id].as_array().ok_or("Missing source Oracle 36 deck")?;
 let spread=&spreads()["spreads"][spread_type];
 let positions=spread["positions"].as_array().ok_or("Missing source Oracle 36 positions")?;
 let settings=&params["settings"];
 let uses_reverse=settings["reversals"]==true;
 let shuffle=source_tarot_shuffle(seed,36,uses_reverse,0.0);
 let order=shuffle["order"].as_array().ok_or("No original Oracle shuffle order")?;
 let mut reverse=shuffle["reversed"].as_array().ok_or("No original Oracle reverse order")?
    .iter().map(|v|v==true).collect::<Vec<_>>();
 if uses_reverse&&settings["reversalGen"]=="all"{reverse.fill(true);}
 else if uses_reverse&&settings["reversalGen"]=="fingers3"{
    let sh=source_tarot_shuffle_prefix(&format!("{seed}|fof"),36,false,0.5,3);
    let three=sh["order"].as_array().ok_or("Source finger permutation missing")?
      .iter().take(3).filter_map(Value::as_u64)
      .collect::<std::collections::HashSet<_>>();
    reverse=order.iter().map(|id|id.as_u64().is_some_and(|n|three.contains(&n))).collect();
 }
 let mut draws=Vec::new();
 for (i,position) in positions.iter().enumerate(){
  let index=order.get(i).and_then(Value::as_u64).ok_or("Original Oracle deck lacks cards")? as usize;
  let card=cards.get(index).ok_or("Invalid original Oracle draw card")?;
  let upside=position["alwaysUpright"]==true;
  draws.push(json!({"position":position,"cardId":index,
   "isReversed":reverse[i]&&!upside,"card":card}));
 }
 let rest_ids=order.iter().skip(draws.len()).cloned().collect::<Vec<_>>();
 let bottom_card=if settings["showBottomCard"]==true{
  let id=order.last().unwrap().as_u64().unwrap() as usize;
  json!({"card":cards[id],"isReversed":reverse[35]})
 }else{Value::Null};
 let cut_card=if settings["showCutCard"]==true{
  let cut = source_cut_index(seed, 36, 36);
  let id=order[cut].as_u64().unwrap() as usize;
  json!({"card":cards[id],"isReversed":reverse[cut]})
 }else{Value::Null};
 let lenormand=oracle36_analysis(&draws,spread_type);
 Ok(json!({"deckId":deck_id,"spreadType":spread_type,"seed":seed,
   "draws":draws,"restIds":rest_ids,
   "lenormand":lenormand,"bottomCard":bottom_card,"cutCard":cut_card,
   "stage":"source-starque-oracle36-native-draw-and-reading",
   "fullReadingAvailable":false}))
}
#[cfg(test)]
mod tests{
 use super::*;
 fn oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-oracle36-original-oracle.json")).unwrap()
 }
 #[test]
 fn original_112_lenormand_kipper_source_readings_with_real_draws_and_gt(){
  let src=oracle();
  let cases=src["sourceRuns"].as_array().unwrap();
  assert_eq!(cases.len(),112);
  for r in cases{
   let got=compute_oracle36_reading(&json!({
      "deckId":r["deckId"],"spreadType":r["spreadType"],
      "seed":r["seed"],"settings":r["options"]})).unwrap();
   for key in ["draws","restIds","lenormand","bottomCard","cutCard"]{
     assert_eq!(got[key],r["expected"][key],
        "Source Oracle 36 {key} deck {} spread {} seed {} opts {}",
         r["deckId"],r["spreadType"],r["seed"],r["options"]);
   }
  }
 }
 #[test]
 fn original_20_grand_tableau_custom_seating_mirroring_knight_and_anchor_guards(){
  let src=oracle();
  let cases=src["custom"].as_array().unwrap();
  assert_eq!(cases.len(),20);
  for r in cases{
   let deck=r["deckId"].as_str().unwrap();
   let cards=decks()["cards"][deck].as_array().unwrap();
   let drawn=r["ids"].as_array().unwrap().iter().map(|id|json!({
      "card":cards[id.as_u64().unwrap() as usize]})).collect::<Vec<_>>();
   let got=grand_tableau(&drawn,r["cols"].as_u64().unwrap() as usize);
   assert_eq!(got,r["expected"],"Source Grand Tableau deck {deck} cols {}",r["cols"]);
  }
 }
 #[test]
 fn original_10_box9_and_pair_grammar_boundaries(){
  let src=oracle();
  for r in src["boxCases"].as_array().unwrap(){
   let deck=r["deckId"].as_str().unwrap();
   let cards=decks()["cards"][deck].as_array().unwrap();
   let drawn=r["ids"].as_array().unwrap().iter().map(|id|json!({
      "card":cards[id.as_u64().unwrap() as usize]})).collect::<Vec<_>>();
   assert_eq!(box_nine(&drawn),r["expectedBox"],"StarQue Oracle box9 {} {}",deck,r["ids"]);
   assert_eq!(pair_string(&drawn),r["expectedPair"].as_str().unwrap(),"pairString {}",deck);
  }
 }
 #[test]
 fn unsupported_decks_spreads_and_missing_seed_fail_closed(){
  assert!(compute_oracle36_reading(&json!({})).is_err());
  assert!(compute_oracle36_reading(&json!({"seed":"x","deckId":"rws"})).is_err());
  assert!(compute_oracle36_reading(&json!({"seed":"x","deckId":"kipper","spreadType":"celtic"})).is_err());
 }
}
