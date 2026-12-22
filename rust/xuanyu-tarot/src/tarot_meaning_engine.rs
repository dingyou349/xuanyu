//! Real StarQue Tarot meaning source for 78 cards plus optional blank, 3 tracks, 13 reversals.
//! The live Rust logic uses only original static canonical card / degree rules.
use serde_json::{json,Value};
use std::sync::OnceLock;
fn cards()->&'static [Value]{
 static C:OnceLock<Vec<Value>>=OnceLock::new();
 C.get_or_init(||serde_json::from_str::<Value>(xuanyu_ephe::pack_str!("tarot", "tarot_core78_original.json", "tarot_core78_original.json"))
  .unwrap()["cards"].as_array().unwrap().clone())
}
pub fn source_card(id:usize)->Option<&'static Value>{
 if id==78{
   static BLANK:OnceLock<Value>=OnceLock::new();
   Some(BLANK.get_or_init(||serde_json::from_str::<Value>(
    xuanyu_ephe::pack_str!("tarot", "tarot_core78_original.json", "tarot_core78_original.json")).unwrap()["blank"].clone()))
 }else{cards().get(id)}
}
fn degree_rules()->&'static Value{
 static D:OnceLock<Value>=OnceLock::new();
 D.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_degree_rules_original.json", "tarot_degree_rules_original.json")).unwrap())
}
fn text(v:&Value)->String{
 match v{
  Value::String(s)=>s.clone(),
  Value::Array(xs)=>xs.iter().map(|x|x.as_str().map(str::to_owned)
   .unwrap_or_else(||x.to_string())).collect::<Vec<_>>().join("、"),
  Value::Null=>String::new(),_=>v.to_string(),
 }
}
use crate::tarot_reading_envelope::truthy;
fn major(c:&Value)->bool{
 c["arcana"]=="major"||c["arcana"].as_str().is_some_and(|s|s.ends_with("_trump"))
}
fn degrees(c:&Value)->Option<String>{
 let rules=degree_rules();
 if major(c){return rules["majorKeywords"][c["sid"].as_str()?].as_str().map(str::to_owned);}
 if truthy(&c["court"]){
  let suit=c["suit"].as_str()?;
  let court=c["court"].as_str()?;
  return Some(format!("{}({})",rules["courtStage"][suit][court].as_str()?,
    rules["courtStageLabel"][court].as_str()?));
 }
 let n=c["number"].as_u64()?;
 if !(1..=10).contains(&n){return None;}
 let suit=c["suit"].as_str()?;
 let index=n.to_string();
 let val=rules["degreeBySuit"][suit][&index].as_str()?;
 let danger=rules["degreeCore"][&index]["danger"].as_str()?;
 Some(format!("第{n}度·{val}(危险:{danger})"))
}
fn previous(c:&Value)->Option<&'static Value>{
 if major(c){
  let n=c["number"].as_i64()?;
  if n==0{return None;}
  return cards().iter().find(|v|v["arcana"]=="major"
    &&v["number"].as_i64()==Some(n-1));
 }
 if truthy(&c["court"]){return None;}
 let suit=c["suit"].as_str()?;
 let n=c["number"].as_i64()?;
 let prev=if n==1{10}else{n-1};
 let sid=if prev==10{format!("{suit}_10")}else{format!("{suit}_{prev:02}")};
 cards().iter().find(|v|v["sid"]==sid)
}
pub fn card_meaning(c:&Value,reversed:bool,system:&str,mode:&str)->String{
 if c.is_null(){return String::new();}
 let sys=match system{"waite"=>"waite","degrees"=>"degrees",_=>"manual"};
 let mut upright=None;
 let mut inverted=None;
 if sys=="degrees"{
  if let Some(deg)=degrees(c){
   inverted=Some(c["meaningsManual"]["rev"].as_str()
     .filter(|x|!x.is_empty()).unwrap_or(&deg).to_owned());
   upright=Some(deg);
  }
 }
 if upright.is_none()&&sys!="waite"&&truthy(&c["meaningsManual"]){
  upright=Some(text(&c["meaningsManual"]["up"]));
  inverted=Some(text(&c["meaningsManual"]["rev"]));
 }else if upright.is_none(){
  let u=if truthy(&c["meanings"]["up"]){&c["meanings"]["up"]}
       else{&c["keywords_upright"]};
  let d=if truthy(&c["meanings"]["rev"]){&c["meanings"]["rev"]}
       else{&c["keywords_reversed"]};
  upright=Some(text(u));inverted=Some(text(d));
 }
 let up=upright.unwrap_or_default();
 let down=inverted.unwrap_or_default();
 if !reversed{return up;}
 match mode{
  "retreat"=>{
   if major(c)&&c["sid"]=="justice"{
    return format!("{up}(因果之律不因倒置而改——此牌逆位照正位读)");
   }
   if major(c)&&c["number"]==0{
    return "时机未熟的开始——回到当下,先安顿脚下再启程".into();
   }
   if let Some(prev)=previous(c){
    return format!("未修完前一课「{}」:{}",
      prev["name_cn"].as_str().unwrap_or(""),
      card_meaning(prev,false,sys,"stored"));
   }
   down
  },
  "blocked"=>format!("{up}——但能量受阻、被压抑或否认"),
  "internal"=>format!("{up}——转向内在、私密地体验"),
  "opposite"=>if down.is_empty(){format!("反于正位「{up}」")}
            else{format!("反于正位「{up}」:{down}")},
  "reduced"=>format!("{up}（减弱、程度变轻）"),
  "excess"=>format!("{up}——过度、失衡、过犹不及"),
  "delayed"=>format!("{up}——但延迟、时机未熟:门将开未开,需等待与额外一把力"),
  "projection"=>format!("{up}——此能量或正被投射于他人:先在对方身上认出它,再收回自身"),
  "misuse"=>format!("{up}——但用错了方向或对象:力没少出,靶子错了,需校准"),
  "negation"=>format!("不是/没有:{up}"),
  "breakthrough"=>format!("正在挣脱与转向:与「{up}」相关的处境松动、消融或告一段落"),
  "re_words"=>format!("{up}——转入回撤与重审:回顾、重新考虑、收回、再做一次"),
  _=>down,
 }
}
pub fn compute_card_meaning(params:&Value)->Result<Value,String>{
 let id=params["cardId"].as_u64().ok_or("Tarot requires valid cardId 0..78")?;
 let card=source_card(id as usize).ok_or("Tarot source card out of range")?;
 let system=params["system"].as_str().unwrap_or("manual");
 let mode=params["reversalMode"].as_str().unwrap_or("stored");
 let reversed=params["reversed"].as_bool().unwrap_or(false);
 Ok(json!({"cardId":id,"system":system,"reversalMode":mode,
 "reversed":reversed,"meaning":card_meaning(card,reversed,system,mode),
 "card":card,"source":"Original StarQue Tarot cardSchema and Marseille rules"}))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn original_79_3_tracks_13_reverse_modes_7110_golden_texts(){
  let o:Value=serde_json::from_str(include_str!("../test-data/tarot-meaning-original-oracle.json")).unwrap();
  let cases=o["meanings"].as_array().unwrap();
  assert_eq!(cases.len(),7110);
  assert_eq!(o["reversalModes"].as_array().unwrap().len(),13);
  for c in cases{
   let card=source_card(c["cardId"].as_u64().unwrap() as usize).unwrap();
   let got=card_meaning(card,c["reversed"].as_bool().unwrap(),
      c["system"].as_str().unwrap(),c["mode"].as_str().unwrap());
   assert_eq!(got,c["expected"].as_str().unwrap(),
      "source cardId {} sys {} mode {} reverse {}",
      c["cardId"],c["system"],c["mode"],c["reversed"]);
  }
  assert!(compute_card_meaning(&json!({})).is_err());
  assert!(compute_card_meaning(&json!({"cardId":79})).is_err());
  assert_eq!(card_meaning(&Value::Null,true,"manual","stored"),"");
 }
}
