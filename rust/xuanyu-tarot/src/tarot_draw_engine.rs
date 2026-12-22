//! Deterministic stage of original StarQue Tarot reading. Source corpus and
//! 71 layouts are pure rules/data extracted by executing original JS.
use serde_json::{json,Value};
use std::sync::OnceLock;
use std::collections::HashSet;
use crate::tarot_shuffle_engine::{source_cut_index, source_tarot_shuffle, source_tarot_shuffle_prefix};

fn deck_source()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_core78_original.json", "tarot_core78_original.json")).unwrap())
}
fn spread_source()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_spreads_original.json", "tarot_spreads_original.json")).unwrap())
}
fn yes(value:&Value)->bool{ match value {
 Value::Null=>false,Value::Bool(v)=>*v,
 Value::String(v)=>!v.is_empty(),Value::Number(v)=>v.as_f64().unwrap_or(0.)!=0.,
 _=>true,
}}
fn setting(settings:&Value,key:&str,default:bool)->bool{
 settings.get(key).map(yes).unwrap_or(default)
}
fn find_card(cards:&[Value],id:usize)->Result<&Value,String>{
 cards.iter().find(|v|v["id"].as_u64()==Some(id as u64))
    .ok_or_else(||format!("Missing original Tarot card {id}"))
}
fn significant_sid(settings:&Value)->Option<String>{
 let sig=&settings["sig"];
 match sig["mode"].as_str().unwrap_or("none"){
  "manual"=>sig["manualId"].as_str().map(str::to_owned),
  "etteilla"=>Some(if sig["gender"]=="female"{"the_chariot"}else{"the_fool"}.into()),
  "auto"=>{
   let sign=sig["sign"].as_str()?;
   let element=deck_source()["signElement"][sign].as_str()?;
   let suit=deck_source()["elementSuit"][element].as_str()?;
   let age=sig["age"].as_f64().or_else(||sig["age"].as_str()
      .filter(|s|!s.is_empty()).and_then(|s|s.parse::<f64>().ok()));
   let court=if age.is_some_and(|v|v<18.){"page"}
    else if sig["gender"]=="female"{"queen"}
    else if age.is_some_and(|v|v>=35.){"king"}else{"knight"};
   Some(format!("{suit}_{court}"))
  },
  _=>None,
 }
}
fn shuffled(seed:&str,size:usize,reversals:bool,prob:f64)->(Vec<usize>,Vec<bool>){
 let result=source_tarot_shuffle(seed,size,reversals,prob);
 let order=result["order"].as_array().unwrap().iter()
    .map(|v|v.as_u64().unwrap() as usize).collect();
 let reverse=result["reversed"].as_array().unwrap().iter()
    .map(|v|v.as_bool().unwrap()).collect();
 (order,reverse)
}

// Direct translation of source cardSchema.cardElement + dignities.dignify.
fn card_element(card:&Value,swap:bool)->Option<String>{
 let e=card["element"].as_str().filter(|v|!v.is_empty())
    .or_else(||{
       let astro=card["astro"].as_str()?;
       if card["arcana"]=="major" {
          deck_source()["signElement"][astro].as_str()
       }else{None}
    })?;
 let element=if swap&&!is_trump(card){
    match (card["suit"].as_str(),e){
       (Some("wands"),"fire")=>"air",
       (Some("swords"),"air")=>"fire",
       _=>e,
    }
 }else{e};
 Some(element.to_owned())
}
fn element_cn(element:&str)->&str{
 match element{"fire"=>"火","water"=>"水","air"=>"风","earth"=>"土",_=>""}
}
fn is_trump(card:&Value)->bool{
 card["arcana"]=="major"||card["arcana"].as_str().is_some_and(|s|s.ends_with("_trump"))
}
fn is_friend(a:&str,b:&str)->bool{
 matches!((a,b),("fire","air")|("air","fire")|("water","earth")|("earth","water"))
}
fn is_enemy(a:&str,b:&str)->bool{
 matches!((a,b),("fire","water")|("water","fire")|("air","earth")|("earth","air"))
}
pub fn original_element_dignity(center:Option<&str>,left:Option<&str>,
     right:Option<&str>,mathers:bool)->Value{
 let mut score=0f64;
 let mut notes=Vec::new();
 for (label,adjacent) in [("左",left),("右",right)]{
    let Some((c,nb))=center.zip(adjacent) else{
       notes.push(format!("{label}邻:中立"));continue;
    };
    if nb==c{
       score+=2.;
       notes.push(format!("{label}邻同元素·强烈强化"));
    }else if is_friend(c,nb){
       score+=1.;notes.push(format!("{label}邻{}友好·强化",element_cn(nb)));
    }else if is_enemy(c,nb){
       score-=1.;notes.push(format!("{label}邻{}敌对·削弱",element_cn(nb)));
    }else if mathers{
       score+=0.5;notes.push(format!("{label}邻{}同性·稍微支持",element_cn(nb)));
    }else{
       notes.push(format!("{label}邻{}中立",element_cn(nb)));
    }
 }
 if let Some((left,right))=left.zip(right){
    if is_enemy(left,right){notes.push("两邻相争→本牌主导".into());}
 }
 let strength=if score>=2.{"强"}else if score<0.{"弱"}else{"平"};
 let number=if score.fract()==0.0{json!(score as i32)}else{json!(score)};
 json!({"strength":strength,"score":number,"notes":notes.join("；")})
}

// Exact structural summary from StarQue engine/verdict.js::synthesize.
// This is NOT human prose prediction or full tarot interpretation.
fn bump(items:&mut Vec<(String,usize)>,name:&str){
 if let Some(x)=items.iter_mut().find(|(k,_)|k==name){x.1+=1;}
 else{items.push((name.into(),1));}
}
fn bump_mode(mode:&mut Value,name:&str){
 if let Some(v)=mode[name].as_u64(){mode[name]=json!(v+1);}
}
pub(crate) fn summarize_source(draws:&[Value],cards:&[Value],swapped:bool)->Value{
 let src=deck_source();
 let mut suits=json!({"wands":0,"cups":0,"swords":0,"pentacles":0});
 let mut majors=0usize;
 let mut courts=0usize;
 let mut reversed=0usize;
 let mut ranks=std::collections::BTreeMap::<u64,usize>::new();
 for (d,c) in draws.iter().zip(cards){
    if d["isReversed"]==true{reversed+=1;}
    if is_trump(c){majors+=1;}
    else{
        if let Some(suit)=c["suit"].as_str(){
            if let Some(v)=suits[suit].as_u64(){suits[suit]=json!(v+1);}
        }
        if yes(&c["court"]){courts+=1;}
        if !yes(&c["court"]){
            if let Some(number)=c["number"].as_u64().filter(|n|*n>0){
                *ranks.entry(number).or_insert(0)+=1;
            }
        }
    }
 }
 let mut elements=json!({"fire":0,"water":0,"air":0,"earth":0});
 for suit in ["wands","cups","swords","pentacles"]{
   let element=if swapped{
      match suit{"wands"=>"air","swords"=>"fire",_=>src["suitElement"][suit].as_str().unwrap()}
   }else{src["suitElement"][suit].as_str().unwrap()};
   elements[element]=json!(elements[element].as_u64().unwrap_or(0)+suits[suit].as_u64().unwrap_or(0));
 }
 let mut dominant:Option<&str>=None;
 let mut max=0u64;
 for e in ["fire","water","air","earth"]{
    let n=elements[e].as_u64().unwrap_or(0);
    if n>max{max=n;dominant=Some(e);}
 }
 let mut repeats=serde_json::Map::new();
 for (rank,cnt) in ranks{
    if cnt>=2{repeats.insert(rank.to_string(),json!(cnt));}
 }
 let mut yang=0usize;let mut yin=0usize;
 for card in cards{
    match card_element(card,swapped).as_deref(){
        Some("fire"|"air")=>yang+=1,
        Some("water"|"earth")=>yin+=1,
        _=>{},
    }
 }
 let active_passive=json!({"yang":yang,"yin":yin,
  "verdict":if yang>yin{"主动出击期"}else if yin>yang{"接受沉淀期"}else{"动静平衡"}});
 let total=draws.len();
 let ratio=if total>0{reversed as f64/total as f64}else{0.0};
 let ratio_number=if ratio.fract()==0.0{json!(ratio as i32)}else{json!(ratio)};
 let reversal_diagnosis=if total>=3 && reversed==total{
     json!({"level":"all","ratio":ratio_number,
       "note":"全逆位阵:整体转入「受阻/内在/待突破」视角解读——逐张先读正位本义,再看它此刻被什么卡住、或正从何处松脱。"})
 }else if total>=3 && ratio>0.7{
     json!({"level":"high","ratio":ratio_number,
       "note":"逆位偏多:事态非自然展开、或当事人不愿面对、或事情在隐性推进。可:①改问「此刻什么最有帮助」重占;②整体转正只读共通主题;③以少数正位牌为能量通道。"})
 }else{Value::Null};
 let mut mode=json!({"本位":0,"固定":0,"变动":0});
 let mut planet_tally=Vec::<(String,usize)>::new();
 let mut sign_tally=Vec::<(String,usize)>::new();
 let mut odd=0usize;let mut even=0usize;
 let mut phase=json!({"上升(初发)":0,"续座(全盛)":0,"下降(收变)":0});
 for c in cards{
    if is_trump(c){
       if let Some(sign)=c["astro"].as_str(){
          if let Some(m)=src["signMode"][sign].as_str(){
             bump_mode(&mut mode,m);bump(&mut sign_tally,sign);
          }
          if !src["planetTheme"][sign].is_null(){bump(&mut planet_tally,sign);}
       }
       continue;
    }
    if let Some(court)=c["court"].as_str(){
       if let Some(m)=src["courtMode"][court].as_str(){
          bump_mode(&mut mode,m);
       }
       continue;
    }
    if let Some(n)=c["number"].as_u64().filter(|n|*n>=1 && *n<=10){
       if n%2==0{even+=1;}else{odd+=1;}
       let nkey=n.to_string();
       if let Some(p)=src["numberMeta"][&nkey]["phase"].as_str(){
          if let Some(count)=phase[p].as_u64(){phase[p]=json!(count+1);}
       }
    }
    if let Some(sign)=c["decanSign"].as_str(){
       if let Some(m)=src["signMode"][sign].as_str(){
          bump_mode(&mut mode,m);bump(&mut sign_tally,sign);
       }
    }
    if let Some(planet)=c["decanPlanet"].as_str(){
       bump(&mut planet_tally,planet);
    }
 }
 let planet_groups:Vec<Value>=planet_tally.iter().filter(|(_,count)|*count>=2)
   .map(|(planet,count)|json!({
       "planet":planet,"cn":src["planetCn"][planet].as_str().unwrap_or(planet),
       "count":count,"theme":src["planetTheme"][planet].as_str().unwrap_or("")
   })).collect();
 let sign_groups:Vec<Value>=sign_tally.iter().filter(|(_,count)|*count>=2)
   .map(|(sign,count)|json!({
       "sign":sign,"cn":src["signCn"][sign].as_str().unwrap_or(sign),
       "count":count,"brief":src["signBrief"][sign].as_str().unwrap_or("")
   })).collect();
 let major_ratio_note=if total>=5{
    if (majors as f64/total as f64)>0.4{
      Some("大牌超常态比(常态约1:2.5)——事关重大,非当事人可控的成分偏高")
    }else if majors==0{
      Some("全为小牌——日常层面,短期、可自力改变")
    }else{None}
 }else{None};
 let has=|e:&str|elements[e].as_u64().unwrap_or(0)>0;
 let mut improve=Vec::new();let mut worsen=Vec::new();
 if has("fire")&&has("air"){improve.push("火+风");}
 if has("water")&&has("earth"){improve.push("水+土");}
 if has("fire")&&has("water"){worsen.push("火+水");}
 if has("air")&&has("earth"){worsen.push("风+土");}
 let missing:Vec<&str>=["fire","water","air","earth"].into_iter()
    .filter(|e|!has(e)).collect();
 let interaction=if !improve.is_empty()||!worsen.is_empty()
     ||(!missing.is_empty()&&missing.len()<4){
    json!({"improve":improve,"worsen":worsen,"missing":missing})
 }else{Value::Null};
 json!({
    "total":total,"suitCount":suits,"elemCount":elements,"majors":majors,
    "courts":courts,"reversed":reversed,"domElement":dominant,
    "domElementCn":dominant.map(element_cn),
    "repeats":repeats,"activePassive":active_passive,
    "reversalDiagnosis":reversal_diagnosis,"modeCount":mode,
    "planetGroups":planet_groups,"signGroups":sign_groups,
    "oddEven":{"odd":odd,"even":even},"phaseTally":phase,
    "majorRatioNote":major_ratio_note,"elementInteraction":interaction,
 })
}

/// Matches actual original buildReading's deterministic draw/selection stage,
/// NOT the meaning synthesis, dignity, or other advanced Tarot technique.
pub fn compute_tarot_reading_core(params:&Value)->Result<Value,String>{
 let seed=params["seed"].as_str().ok_or("Source Tarot reading requires a seed")?;
 let dsrc=deck_source();
 let name=params["deckId"].as_str().unwrap_or("rws");
 let deck_id=if dsrc["coreDecks"].get(name).is_some(){name}else{"rws"};
 let deck=&dsrc["coreDecks"][deck_id];
 let ssrc=spread_source();
 let selected=params["spreadType"].as_str().unwrap_or("three");
 let spread_type=if ssrc["spreads"].get(selected).is_some(){selected}else{"three"};
 let spread=&ssrc["spreads"][spread_type];
 let opts=&params["settings"];
 let reverse_setting=setting(opts,"reversals",yes(&deck["usesReversals"]));
 let crossing_upright=setting(opts,"crossingUpright",true);
 let with_blank=setting(opts,"includeBlank",false);
 let source_cards=dsrc["cards"].as_array().ok_or("Invalid original card data")?;
 let subset=spread["subset"]=="majors";
 let mut cards:Vec<Value>=if subset{
    source_cards.iter().filter(|c|c["arcana"]=="major").cloned().collect()
 }else{source_cards.clone()};
 if !subset&&with_blank{cards.push(dsrc["blank"].clone());}
 let pool_size=cards.len();
 let sig_sid=significant_sid(opts);
 let sig_id=sig_sid.as_deref().and_then(|sid|cards.iter().find(|c|c["sid"]==sid))
    .and_then(|c|c["id"].as_u64()).map(|v|v as usize);
 let (mut order,mut rev)=shuffled(seed,pool_size,reverse_setting,
    deck["pReversed"].as_f64().unwrap_or(0.5));
 if reverse_setting&&opts["reversalGen"]=="fingers3"{
   let fof = source_tarot_shuffle_prefix(&format!("{seed}|fof"), pool_size, false, 0.5, 3);
   let selected: HashSet<_> = fof["order"].as_array().unwrap().iter().take(3)
      .filter_map(Value::as_u64).map(|value| value as usize).collect();
   rev=order.iter().map(|id|selected.contains(id)).collect();
 }else if reverse_setting&&opts["reversalGen"]=="all"{
   rev.iter_mut().for_each(|v|*v=true);
 }
 if let Some(sig)=sig_id{
   let pairs:Vec<_>=order.into_iter().zip(rev).filter(|(id,_)|*id!=sig).collect();
   (order,rev)=pairs.into_iter().unzip();
 }
 let positions=spread["positions"].as_array().ok_or("Invalid original spread")?;
 let mut draws=Vec::new();
 let mut full_cards=Vec::new();
 let mut first_reversal=Value::Null;
 let consumed:usize;
 if spread["firstReversal"]==true{
  if !reverse_setting{
   consumed=0;
   first_reversal=json!({"error":"此占法以「第一张逆位牌」为讯息载体,须先在左栏开启逆位。"});
  }else if let Some(idx)=rev.iter().position(|v|*v){
   consumed=idx+1;
   let id=order[idx];
   let card=find_card(&cards,id)?;
   draws.push(json!({"position":positions[0],"cardId":id,"isReversed":true,
       "crossed":false,"cardIdFromSource":id,"cardSid":card["sid"]}));
   full_cards.push(card.clone());
   let (level,note)=if consumed<=2{
    ("强而活跃","前两张即现逆位:此议题能量很强、当前非常活跃。")
   }else if consumed<=5{
    ("中等在场","数张内现逆位:议题在场,可正常展开解读。")
   }else if consumed<=10{
    ("深藏无意识","翻过五张方见逆位:内容深藏于无意识,或机会窗尚远。")
   }else{
    ("意义有限","翻过十张才见逆位:此问当下意义不大——改日再问,或换个问法。")
   };
   first_reversal=json!({"count":consumed,"level":level,"note":note,
     "questions":spread["questions"].as_array().cloned().unwrap_or_default()});
  }else{
   consumed=0;
   first_reversal=json!({"error":"整副皆正位——此次没有逆位讯息,可视为能量通畅,或换个问题再占。"});
  }
 }else{
  for (i,position) in positions.iter().enumerate(){
   let id=*order.get(i).ok_or("Original spread requires more cards than deck")?;
   let card=find_card(&cards,id)?;
   let crossed=crossing_upright&&yes(&position["crossFixed"]);
   let reversed=rev[i]&&!yes(&position["alwaysUpright"])&&!crossed;
   draws.push(json!({"position":position,"cardId":id,"isReversed":reversed,
     "crossed":crossed,"cardIdFromSource":id,"cardSid":card["sid"]}));
   full_cards.push(card.clone());
  }
  consumed=draws.len();
 }
 // Dignity is optional. Real source computes it AFTER crossing normalization.
 let dignities=setting(opts,"dignities",yes(&deck["dignities"]));
 let swapped=setting(opts,"suitElementSwap",false);
 let mathers=opts["edVersion"]=="mathers";
 let elements:Vec<Option<String>>=full_cards.iter()
     .map(|c|card_element(c,swapped)).collect();
 for i in 0..draws.len(){
   let dignity=if dignities{
     let left=if i>0{elements[i-1].as_deref()}else{None};
     let right=elements.get(i+1).and_then(|v|v.as_deref());
     original_element_dignity(elements[i].as_deref(),left,right,mathers)
   }else{Value::Null};
   draws[i]["dignity"]=dignity;
 }
 // Source reading.js uses a distinct 4-shuffle, 5-phase method only on GD/Thoth.
 let ook=if spread_type=="opening_of_key"&&matches!(deck_id,"golden_dawn"|"thoth"){
  crate::tarot_opening_engine::opening_of_key_pool(
    seed,sig_id,opts["ookTable"]=="sephira",pool_size)
 }else{Value::Null};
 let pairs=crate::tarot_pair_engine::pair_reading(&full_cards);
 let summary=summarize_source(&draws,&full_cards,swapped);
 // The source meaning and yes/no engines consume these actual computed
 // positions and source cards. No demonstration / fixture interpretations.
 let sys=match opts["meaningSystem"].as_str(){
    Some("manual"|"waite"|"degrees")=>opts["meaningSystem"].as_str().unwrap(),
    _=>deck["meaningDefault"].as_str().unwrap_or("manual"),
 };
 let reversal_mode=match opts["reversalMode"].as_str(){
    Some("stored"|"blocked"|"internal"|"opposite"|"reduced"|"excess"|
      "delayed"|"projection"|"misuse"|"negation"|"breakthrough"|
      "re_words"|"retreat")=>opts["reversalMode"].as_str().unwrap(),
    _=>"stored",
 };
 let card_meanings=draws.iter().zip(&full_cards)
   .map(|(draw,card)|json!({"cardId":draw["cardId"],
      "system":sys,"reversalMode":reversal_mode,
      "isReversed":draw["isReversed"],
      "meaning":crate::tarot_meaning_engine::card_meaning(
         card,draw["isReversed"]==true,sys,reversal_mode)}))
   .collect::<Vec<_>>();
 let verdicts=crate::tarot_verdict_engine::source_verdicts(&draws,&full_cards)?;
 let rest_ids=order.iter().skip(consumed).copied().collect::<Vec<_>>();
 let timing_method=match opts["timingMethod"].as_str(){
   Some("major_number"|"major_zodiac"|"decan_full"|"ace_hunt")=>
     opts["timingMethod"].as_str().unwrap(),
   _=>"suit_unit",
 };
 let timing_unit=opts["timingUnit"].as_str().unwrap_or("周");
 let timing_lines=crate::tarot_timing_engine::timing_lines(
   seed,&draws,&full_cards,&rest_ids,&cards,timing_method,timing_unit);

 let bottom_card=if setting(opts,"showBottomCard",false)&&!order.is_empty(){
  let last=order.len()-1;json!({"cardId":order[last],"isReversed":rev[last]})
 }else{Value::Null};
 let cut_card=if setting(opts,"showCutCard",false)&&!order.is_empty(){
  let idx = source_cut_index(seed, pool_size, order.len());
  json!({"cardId":order[idx],"isReversed":rev[idx]})
 }else{Value::Null};
 Ok(json!({
  "deckId":deck_id,"spreadType":spread_type,"seed":seed,
  "significatorId":sig_id,"draws":draws,"firstReversal":first_reversal,
  "bottomCard":bottom_card,"cutCard":cut_card,"restIds":rest_ids,
  "fullCards":full_cards,"spread":spread,"summary":summary,
  "cardMeanings":card_meanings,"verdicts":verdicts,"ook":ook,"pairs":pairs,
  "timingMethod":timing_method,"timingLines":timing_lines,
  "stage":"original-StarQue-tarot-draw-meaning-and-verdict-core",
  "interpretationReady":false,
 }))
}

/// Original drawSpread independent of a full reading; all 71 layouts covered.
pub fn compute_tarot_spread_draw(params:&Value)->Result<Value,String>{
 let seed=params["seed"].as_str().ok_or("Tarot layout needs an explicit seed")?;
 let key=params["spreadType"].as_str().ok_or("Tarot layout needs a spread type")?;
 let spread=spread_source()["spreads"].get(key)
   .ok_or("Unknown original Tarot spread")?;
 let size=params["size"].as_u64().unwrap_or(78).min(10000).max(1) as usize;
 let reversals=params["usesReversals"].as_bool().unwrap_or(true);
 let p=params["pReversed"].as_f64().unwrap_or(0.5);
 let (order,reverse)=shuffled(seed,size,reversals,p);
 let mut draws=Vec::new();
 for (i,pos) in spread["positions"].as_array().unwrap().iter().enumerate(){
  let id=order.get(i).ok_or("Original spread larger than deck")?;
  draws.push(json!({"position":pos,"cardId":id,
    "isReversed":reverse[i]&&!yes(&pos["alwaysUpright"])}));
 }
 Ok(json!({"spreadType":key,"seed":seed,"draws":draws}))
}
#[cfg(test)]
mod tests{
 use super::*;
 fn full_oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-reading-original-oracle.json")).unwrap()
 }
 fn layout_oracle()->Value{
  serde_json::from_str(include_str!("../test-data/tarot-draw-original-oracle.json")).unwrap()
 }
 #[test]
 fn all_71_original_spreads_429_real_draws(){
  let o=layout_oracle();
  let rows=o["cases"].as_array().unwrap();
  assert_eq!(rows.len(),429);
  assert_eq!(spread_source()["spreadKeys"].as_array().unwrap().len(),71);
  for row in rows{
   let res=compute_tarot_spread_draw(&json!({"seed":row["seed"],"spreadType":row["spreadType"],
     "size":row["opts"]["size"],"usesReversals":row["opts"]["usesReversals"],
     "pReversed":row["opts"]["pReversed"]})).unwrap();
   assert_eq!(res["draws"],row["expected"],
     "Original drawSpread spread {} seed {}",row["spreadType"],row["seed"]);
  }
 }
 #[test]
 fn all_four_78_card_decks_2560_original_readings_selection_exact(){
  let o=full_oracle();
  let rows=o["cases"].as_array().unwrap();
  assert_eq!(rows.len(),2560);
  assert_eq!(deck_source()["cards"].as_array().unwrap().len(),78);
  for row in rows{
   let res=compute_tarot_reading_core(&json!({"deckId":row["deckId"],
     "spreadType":row["spreadType"],"seed":row["seed"],
     "settings":row["settings"]})).unwrap();
   for key in ["deckId","spreadType","seed","significatorId","draws",
       "firstReversal","bottomCard","cutCard","restIds","summary"]{
     assert_eq!(res[key],row["expected"][key],
       "StarQue buildReading field {key} deck {} spread {} seed {} settings {}",
       row["deckId"],row["spreadType"],row["seed"],row["settings"]);
   }
  }
 }
 #[test]
 fn starque_full_reading_800_cases_match_meaning_and_verdict_selection(){
  let original:Value=serde_json::from_str(include_str!("../test-data/tarot-meaning-original-oracle.json"))
      .unwrap();
  let cases=original["verdictCases"].as_array().unwrap();
  assert_eq!(cases.len(),800);
  for case in cases{
   let out=compute_tarot_reading_core(&json!({
     "deckId":case["deckId"],"spreadType":case["spreadType"],
     "seed":case["seed"],"settings":case["settings"]
   })).unwrap();
   assert_eq!(out["cardMeanings"],case["expected"]["cardMeanings"],
      "Real StarQue cardMeaning deck {} spread {} seed {} settings {}",
      case["deckId"],case["spreadType"],case["seed"],case["settings"]);
   for k in ["yesNo","quint","theosophical"]{
    assert_eq!(out["verdicts"][k],case["expected"][k],
      "Real StarQue verdict field {k} deck {} spread {} seed {} settings {}",
      case["deckId"],case["spreadType"],case["seed"],case["settings"]);
   }
  }
 }
 #[test]
 fn incomplete_interpretation_must_be_declared(){
  assert!(compute_tarot_reading_core(&json!({})).is_err());
  assert!(compute_tarot_spread_draw(&json!({"seed":"test","spreadType":"unknown"})).is_err());
  let r=compute_tarot_reading_core(&json!({"seed":"same","spreadType":"celtic"})).unwrap();
  assert_eq!(r["interpretationReady"],false);
  assert_eq!(r["draws"].as_array().unwrap().len(),10);
 }
}
