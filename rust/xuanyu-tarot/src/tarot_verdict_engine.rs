//! Exact original StarQue tarot/verdict.js pure yesNo, quintessence and
//! theosophicalGroups. Tests compare output of executable original JavaScript.
use serde_json::{json,Value};
use crate::tarot_meaning_engine::source_card;
fn card_numerical(card:&Value,include_courts:bool)->i64{
 let arcana=card["arcana"].as_str().unwrap_or("");
 let trump=arcana=="major"||arcana.ends_with("_trump");
 if trump{return card["number"].as_i64().unwrap_or(0);}
 if card["number"].is_number()&&card["court"].is_null(){
     return card["number"].as_i64().unwrap_or(0);
 }
 if !include_courts{return 0;}
 match card["court"].as_str(){
    Some("page")=>11,Some("knight")=>12,
    Some("queen")=>13,Some("king")=>14,_=>0,
 }
}
fn is_trump(card:&Value)->bool{
 card["arcana"]=="major"||card["arcana"].as_str().is_some_and(|s|s.ends_with("_trump"))
}
/// Original verdict.js majorByNumber: first trump of the *actual deck* with
/// this number (Minchiate has no number 2, Visconti uses *_trump arcana).
pub fn major_by_number<'a>(cards:&'a [Value], n:i64)->Option<&'a Value>{
 cards.iter().find(|c|is_trump(c)&&c["number"].as_i64()==Some(n))
}
/// Original quintessence(draws, deckCards, includeCourts, mode) returning the
/// real deck card, not a CORE78 id. Null is a genuine source result (e.g.
/// Minchiate number 2 is absent from its trump sequence).
pub fn quintessence_card(draws:&[Value],deck_cards:&[Value],
     include_courts:bool,fool22:bool)->Option<Value>{
 let mut sum=draws.iter().map(|d|{
    let c=&d["card"];
    if fool22&&is_trump(c)&&c["number"].as_i64()==Some(0){22}
    else{card_numerical(c,include_courts)}
 }).sum::<i64>();
 let cap=if fool22{22}else{21};
 while sum>cap{
    sum=sum.to_string().chars().filter_map(|c|c.to_digit(10))
       .map(i64::from).sum();
 }
 if fool22{
    if sum==22||sum==0{return major_by_number(deck_cards,0).cloned();}
    return major_by_number(deck_cards,sum).cloned();
 }
 if sum==0||sum==22{sum=0;}
 major_by_number(deck_cards,sum).cloned()
}
/// Structured TP2 theosophical groups against the real deck; each slot is
/// null when the source deck has no trump with that reduced number.
pub fn theosophical_groups_for(draws:&[Value],deck_cards:&[Value])->Value{
 if draws.len()!=3{return Value::Null;}
 let calc=|indices:&[usize]|{
    let subset=indices.iter().map(|i|draws[*i].clone()).collect::<Vec<_>>();
    match quintessence_card(&subset,deck_cards,true,true){
     Some(c)=>json!({"cardId":c["id"],"card":c}),
     None=>Value::Null,
    }
 };
 json!({"total":calc(&[0,1,2]),"outer":calc(&[0,2]),
       "left":calc(&[0,1]),"right":calc(&[1,2])})
}
fn polarity(card:&Value)->i64{card["polarity"].as_i64().unwrap_or(0)}
fn orientation(draw:&Value)->i64{if draw["isReversed"]==true{-1}else{1}}
pub fn original_yes_no(draws:&[Value],cards:&[Value],mode:&str)->Value{
 let m=if mode.is_empty(){"majority"}else{mode};
 if draws.is_empty(){return json!({"verdict":"MAYBE 未定","score":0,"mode":m});}
 let score;
 let note:Option<String>;
 match m{
  "weighted_center"=>{
    let mid=draws.len()/2;
    score=draws.iter().enumerate().map(|(i,d)|
      orientation(d)*if draws.len()%2==1&&i==mid{2}else{1}).sum();
    note=if score==0{Some("平手三义:结果尚未定形/此刻不宜作答/问题欠清晰".into())}
      else{None};
    return json!({"verdict":verdict(score),"score":score,"mode":m,"note":note});
  },
  "anchor"=>{
    let center=draws.iter().position(|d|d["position"]["anchor"]==true)
       .unwrap_or((draws.len()-1)/2);
    let a=&draws[center];
    let c=&cards[center];
    let last=draws.len()-1;
    let o=&draws[last];
    let o_card=&cards[last];
    let okay=|d:&Value,card:&Value|d["isReversed"]!=true&&polarity(card)>=0;
    if a["isReversed"]==true&&c["number"]==1
        &&c["court"].is_null()&&c["arcana"]=="minor"{
      return json!({"verdict":"NO 否","score":-2,"mode":m,
       "note":"答案位为逆位王牌——因延迟而否(时机未熟)"});
    }
    score=okay(a,c) as i64+okay(o,o_card) as i64;
    let label=if score==2{"YES 是"}else if score==1{"MAYBE 未定"}else{"NO 否"};
    return json!({"verdict":label,"score":score-1,"mode":m,
      "note":format!("答案位={}·结果位={}(两位皆正且不凶方为是)",
       c["name_cn"].as_str().unwrap_or(""),
       o_card["name_cn"].as_str().unwrap_or(""))});
  },
  "single3"=>{
    if draws[0]["isReversed"]==true{
      return json!({"verdict":"NO 否","score":-1,"mode":m});
    }
    if polarity(&cards[0])>0{
      return json!({"verdict":"YES 是","score":1,"mode":m});
    }
    return json!({"verdict":"是,但需努力","score":0,"mode":m,
      "note":"正立而属艰难之牌——可成,须加倍经营"});
  },
  "orientation"=>score=draws.iter().map(orientation).sum(),
  "single"=>score=polarity(&cards[0])*orientation(&draws[0]),
  "numeric"=>score=cards.iter().map(|c|card_numerical(c,true)).sum::<i64>()-
      (draws.len() as i64)*5,
  "polarity"=>score=cards.iter().map(polarity).sum(),
  _=>score=draws.iter().zip(cards).map(|(d,c)|polarity(c)*orientation(d)).sum(),
 }
 json!({"verdict":verdict(score),"score":score,"mode":m})
}
fn verdict(score:i64)->&'static str{
 if score>0{"YES 是"}else if score<0{"NO 否"}else{"MAYBE 未定"}
}
pub fn original_quintessence(draws:&[Value],cards:&[Value],
     include_courts:bool,fool22:bool)->Option<usize>{
 let mut sum=cards.iter().map(|c|{
    if fool22&&c["arcana"]=="major"&&c["number"]==0{22}
    else{card_numerical(c,include_courts)}
 }).sum::<i64>();
 let cap=if fool22{22}else{21};
 // Source digit reduction does not replace numbers smaller than cap.
 while sum>cap{
    sum=sum.to_string().chars().filter_map(|c|c.to_digit(10))
       .map(i64::from).sum();
 }
 if sum==0||sum==22{sum=0;}
 let _=draws;
 source_card(sum as usize)
    .filter(|card|card["arcana"]=="major"&&card["number"]==sum)
    .and_then(|card|card["id"].as_u64()).map(|n|n as usize)
}
pub fn original_theosophical_groups(draws:&[Value],cards:&[Value])->Value{
 if draws.len()!=3{return Value::Null;}
 let calc=|indices:&[usize]|{
    let (d,c):(Vec<_>,Vec<_>)=indices.iter()
       .map(|i|(draws[*i].clone(),cards[*i].clone())).unzip();
    json!(original_quintessence(&d,&c,true,true))
 };
 json!({"total":calc(&[0,1,2]),"outer":calc(&[0,2]),
       "left":calc(&[0,1]),"right":calc(&[1,2])})
}
pub fn source_verdicts(draws:&[Value],cards:&[Value])->Result<Value,String>{
 if draws.len()!=cards.len(){return Err("Tarot draws and source cards are not aligned".into());}
 let yesno=["majority","orientation","single","numeric","polarity",
   "weighted_center","anchor","single3"].into_iter()
   .map(|m|json!({"mode":m,"result":original_yes_no(draws,cards,m)}))
   .collect::<Vec<_>>();
 let mut quint=Vec::new();
 for mode in ["standard","fool22"]{
  for include in [true,false]{
   quint.push(json!({"mode":mode,"includeCourts":include,
     "cardId":original_quintessence(draws,cards,include,mode=="fool22")}));
  }
 }
 Ok(json!({"yesNo":yesno,"quint":quint,
  "theosophical":original_theosophical_groups(draws,cards)}))
}
pub fn compute_tarot_verdict(params:&Value)->Result<Value,String>{
 // Only accept actual source card ids and user-specified orientation/position,
 // never silently assign dummy cards to incomplete input.
 let rows=params["draws"].as_array()
    .ok_or("Tarot verdict requires source-id draws array")?;
 let mut cards=Vec::new();
 for row in rows{
  let id=row["cardId"].as_u64().ok_or("Tarot verdict draw missing cardId")?;
  cards.push(source_card(id as usize).ok_or("Tarot verdict cardId out of range")?.clone());
 }
 Ok(json!({"ResultCode":0,"Result":source_verdicts(rows,&cards)?,
   "source":"Original StarQue tarot/verdict.js"}))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn all_800_original_real_readings_eight_yesno_and_quint_methods(){
  let o:Value=serde_json::from_str(include_str!("../test-data/tarot-meaning-original-oracle.json"))
    .unwrap();
  let cases=o["verdictCases"].as_array().unwrap();
  assert_eq!(cases.len(),800);
  for c in cases{
   let draws=c["draws"].as_array().unwrap();
   let cards=draws.iter().map(|d|source_card(
      d["cardId"].as_u64().unwrap() as usize).unwrap().clone()).collect::<Vec<_>>();
   let actual=source_verdicts(draws,&cards).unwrap();
   for key in ["yesNo","quint","theosophical"]{
   assert_eq!(actual[key],c["expected"][key],
      "Original StarQue yesNo/quint on deck {} spread {} seed {} settings {}",
      c["deckId"],c["spreadType"],c["seed"],c["settings"]);
   }
  }
 }
 #[test]
 fn source_verdict_strict_bad_input_and_empty_semantics(){
  assert!(compute_tarot_verdict(&json!({})).is_err());
  assert!(compute_tarot_verdict(&json!({"draws":[{"cardId":1024}]})).is_err());
  let a=compute_tarot_verdict(&json!({"draws":[]})).unwrap();
  assert_eq!(a["Result"]["yesNo"][0]["result"]["verdict"],"MAYBE 未定");
 }
}
