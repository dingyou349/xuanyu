//! 时家、刻家、隐藏综合的原版定局核心：真正 Rust 日表/节气/刻柱算法。
use chrono::Duration;
use crate::civil_time::{Date as NaiveDate,DateTime as NaiveDateTime};
use serde_json::{json,Value};
const GAN:[&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const ZHI:[&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
const NUM:[&str;9]=["一","二","三","四","五","六","七","八","九"];
const TERMS:[&str;24]=["春分","清明","谷雨","立夏","小满","芒种","夏至","小暑","大暑","立秋","处暑","白露","秋分","寒露","霜降","立冬","小雪","大雪","冬至","小寒","大寒","立春","雨水","惊蛰"];
fn s(v:&Value)->&str{v.as_str().unwrap_or("")}
fn n(v:&Value,d:i64)->i64{v.as_i64().or_else(||v.as_str().and_then(|x|x.parse().ok())).unwrap_or(d)}
fn on(v:&Value)->bool{match v{Value::Bool(x)=>*x,Value::Number(x)=>x.as_i64()!=Some(0),Value::String(x)=>!x.is_empty()&&x!="0",_=>false}}
fn gz(i:usize)->String{format!("{}{}",GAN[i%10],ZHI[i%12])}
fn gi(g:&str)->usize{(0..60).find(|i|gz(*i)==g).unwrap_or(0)}
fn yuan(g:&str)->usize{gi(g)%15/5}
fn yuan_name(i:usize)->&'static str{["上元","中元","下元"][i%3]}
fn gnum(i:usize)->&'static str{NUM[(i-1)%9]}
fn yy(j:&str)->bool{TERMS.iter().position(|x|*x==j).is_some_and(|i|(i+6)%24<12)}
fn code(j:&str)->&'static str{match j{
 "冬至"|"惊蛰"=>"一七四","小寒"=>"二八五","大寒"|"春分"=>"三九六",
 "雨水"=>"九六三","清明"|"立夏"=>"四一七","立春"=>"八五二",
 "谷雨"|"小满"=>"五二八","芒种"=>"六三九","夏至"|"白露"=>"九三六",
 "小暑"=>"八二五","寒露"|"立冬"=>"六九三","处暑"=>"一四七",
 "霜降"|"小雪"=>"五八二","大雪"=>"四七一","大暑"|"秋分"=>"七一四",
 "立秋"=>"二五八",_=>"一七四"}}
fn mk(j:&str,y:bool,k:usize)->String{
 format!("{}遁{}局{}",if y{"阳"}else{"阴"},code(j).chars().nth(k%3).unwrap_or('一'),yuan_name(k))
}
fn d(s:&str)->Option<NaiveDate>{NaiveDate::parse(s)}
fn dt(s:&str)->Option<NaiveDateTime>{NaiveDateTime::parse(s)}
fn t(p:&Value)->Result<NaiveDateTime,String>{dt(&format!("{} {}",s(&p["date"]),s(&p["time"]))).ok_or("缺少有效奇门公历时刻".into())}
fn seed<'a>(seeds:&'a Value,year:i32,j:&str)->&'a Value{&seeds[year.to_string()][j]}
fn latest(seeds:&Value,t:NaiveDateTime)->Option<(String,NaiveDateTime)>{
 let mut best:Option<(String,NaiveDateTime)>=None;
 for year in [t.year()-1,t.year(),t.year()+1]{
  if let Some(obj)=seeds[year.to_string()].as_object(){
   for (name,v) in obj{if let Some(moment)=dt(s(&v["time"])){
    if moment<=t&&best.as_ref().is_none_or(|(_,b)|moment>*b){best=Some((name.clone(),moment))}
   }}
  }
 }
 best
}
fn next(j:&str)->&str{TERMS.iter().position(|x|*x==j).map(|i|TERMS[(i+1)%24]).unwrap_or("冬至")}
fn sxtwl_simplified(name:&str)->&'static str{
 match name{
  "小寒"=>"小寒","大寒"=>"大寒","立春"=>"立春","雨水"=>"雨水","驚蟄"=>"惊蛰","春分"=>"春分",
  "清明"=>"清明","穀雨"=>"谷雨","立夏"=>"立夏","小滿"=>"小满","芒種"=>"芒种","夏至"=>"夏至",
  "小暑"=>"小暑","大暑"=>"大暑","立秋"=>"立秋","處暑"=>"处暑","白露"=>"白露","秋分"=>"秋分",
  "寒露"=>"寒露","霜降"=>"霜降","立冬"=>"立冬","小雪"=>"小雪","大雪"=>"大雪","冬至"=>"冬至",
  _=>"冬至"
 }
}
fn maoshan(seeds:&Value,date:&str,time:&str,now:NaiveDateTime,j:&str,day:&str,kinqimen:bool)->String{
 // 参考 `vendor/kinqimen/config.py::qimen_ju_name_maoshan`：year < 2 || year > 9998 统一落拆补。
 if kinqimen && !(2..=9998).contains(&now.year()){
  return mk(j,yy(j),yuan(day))
 }
 // 原版茅山法用输入分钟的起点定局，并保留交节时刻的秒数。
 let now=now.start_of_minute();
 if (2..=9998).contains(&now.year()){
  if let Ok(inst)=xuanyu_bazi::sxtwl_jieqi::current_term(date,time){
   let start_text=format!("{} {:02}:{:02}:{:02}",inst.date,inst.minute/60,inst.minute%60,inst.second);
   if let Some(start)=dt(&start_text){
    let shichen=(now-start).num_seconds().div_euclid(7200).max(0);
    let k=shichen/60;
    let term=sxtwl_simplified(xuanyu_bazi::sxtwl_jieqi::TERM_NAMES[inst.index]);
    let (active,block)=if k>=3{(next(term),0)}else{(term,k as usize)};
    return mk(active,yy(active),block)
   }
  }
 }
 if let Some((term,start))=latest(seeds,now){
  let shichen=(now-start).num_seconds().div_euclid(7200);
  if shichen>=0{
   let k=shichen/60;let (active,block)=if k>=3{(next(&term),0)}else{(term.as_str(),k as usize)};
   return mk(active,yy(active),block)
  }
 }
 mk(j,yy(j),yuan(day))
}
fn solstice<'a>(seeds:&'a Value,year:i32,term:&str,month:u32)->Option<&'a Value>{
 for y in [year-1,year,year+1]{
  let row=seed(seeds,y,term);
  if d(s(&row["dateKey"])).is_some_and(|x|x.year()==year&&x.month()==month){return Some(row)}
 }
 None
}
fn solstice_start(v:&Value,no_leap:bool,threshold:i64)->Option<NaiveDate>{
 let day=d(s(&v["dateKey"]))?;let gz=s(&v["dayGanzhi"]);if gz.is_empty(){return None}
 let off=gi(gz)%15;let gap=if off==0{15}else{off as i64};
 Some(day-Duration::days(gap)+Duration::days(if !no_leap&&gap>=threshold{15}else{0}))
}
fn advance(day:&mut NaiveDate,index:&mut usize,term:&str,target:NaiveDate,result:&mut Option<String>){
 if *day==target{*result=Some(term.to_owned());}
 *day+=Duration::days(1);*index=(*index+1)%60;
}
// Unmodified Windows JS: buildYinyangdunMap traverses from last year's 大雪
// through three solstice anchors; 15-day repeated blocks can shift the active term.
fn yin_label_js(now:NaiveDateTime,seeds:&Value,no_leap:bool,threshold:i64,after23:bool)->Option<String>{
 let yr=now.year();let prev=seed(seeds,yr-1,"大雪");
 let mz=seed(seeds,yr,"芒种");let dx=seed(seeds,yr,"大雪");
 if s(&prev["dateKey"]).is_empty()||s(&mz["dateKey"]).is_empty()||s(&dx["dateKey"]).is_empty(){return None}
 let d0=solstice(seeds,yr-1,"冬至",12);let xz=solstice(seeds,yr,"夏至",6);let d1=solstice(seeds,yr,"冬至",12);
 let mut date=d(s(&prev["dateKey"]))?;let first=gi(s(&prev["dayGanzhi"]));
 let mut index=first;let target=now.date()+Duration::days(if after23&&now.hour()==23{1}else{0});
 let mut hit=None;
 for _ in first..(first/15*15+15){advance(&mut date,&mut index,"大雪",target,&mut hit)}
 let mut term="冬至";
 if let Some(start)=d0.and_then(|x|solstice_start(x,no_leap,threshold)){
  if !no_leap&&date<start{term="大雪"}
 }else if !no_leap&&(first%15) as i64>=threshold{term="大雪"}
 let mut days=0;
 for _ in 0..300{
  advance(&mut date,&mut index,term,target,&mut hit);days+=1;
  if days==15{days=0;term=next(term);
   if term=="芒种"{for _ in 0..15{advance(&mut date,&mut index,term,target,&mut hit)}break}
  }
 }
 term="夏至";
 if let Some(start)=xz.and_then(|x|solstice_start(x,no_leap,threshold)){
  if !no_leap&&date<start{term="芒种"}
 }else if !no_leap{
  if d(s(&mz["dateKey"])).is_some_and(|v|v>=date-Duration::days(15)+Duration::days(threshold)){term="芒种"}
 }
 days=0;
 for _ in 0..300{
  advance(&mut date,&mut index,term,target,&mut hit);days+=1;
  if days==15{days=0;term=next(term);
   if term=="大雪"{for _ in 0..15{advance(&mut date,&mut index,term,target,&mut hit)}break}
  }
 }
 term="冬至";
 if let Some(start)=d1.and_then(|x|solstice_start(x,no_leap,threshold)){
  if !no_leap&&date<start{term="大雪"}
 }else if !no_leap{
  if d(s(&dx["dateKey"])).is_some_and(|v|v>=date-Duration::days(15)+Duration::days(threshold)){term="大雪"}
 }
 days=0;
 for _ in 0..300{
  advance(&mut date,&mut index,term,target,&mut hit);days+=1;
  if days==15{days=0;term=next(term);
   if term=="立春"{advance(&mut date,&mut index,term,target,&mut hit);break}
  }
 }
 hit
}
// 参考 `vendor/kinqimen/jieqi.py::{_anchor_solstice, zhirun_jieqi, zhirun_jieqi_noleap}`：
// 直接找管辖目标日的至点（其严格前置上元符头 F* <= target），按 (target - F*) // 5 // 3 定位节气。
// 置闰(no_leap=false) 在 dgap >= threshold 时重复大雪/芒种；无闰(no_leap=true) 跳过重复。
fn yin_label_kinqimen(now:NaiveDateTime,seeds:&Value,no_leap:bool,threshold:i64,after23:bool)->Option<String>{
 let yr=now.year();
 if !(2..=9998).contains(&yr){return None}
 let target=now.date()+Duration::days(if after23&&now.hour()==23{1}else{0});
 const WINTER_SEQ:[&str;12]=["冬至","小寒","大寒","立春","雨水","惊蛰","春分","清明","谷雨","立夏","小满","芒种"];
 const SUMMER_SEQ:[&str;12]=["夏至","小暑","大暑","立秋","处暑","白露","秋分","寒露","霜降","立冬","小雪","大雪"];
 let candidates=[
  (yr-1,"夏至",6u32),
  (yr-1,"冬至",12u32),
  (yr,"夏至",6u32),
  (yr,"冬至",12u32),
  (yr+1,"夏至",6u32),
 ];
 let mut best:Option<(&str,NaiveDate,NaiveDate)>=None;
 for (cy,term_name,month) in candidates{
  let Some(row)=solstice(seeds,cy,term_name,month) else{continue};
  let Some(zday)=d(s(&row["dateKey"])) else{continue};
  let zgz=s(&row["dayGanzhi"]);
  if zgz.is_empty(){continue}
  let off=gi(zgz)%15;
  let gap=if off==0{15}else{off as i64};
  let fstar=zday-Duration::days(gap);
  if fstar<=target && best.as_ref().is_none_or(|(_,_,bf)|fstar>*bf){
   best=Some((term_name,zday,fstar));
  }
 }
 let (znm,zday,fstar)=best?;
 let dgap=zday.num_days_from_ce()-fstar.num_days_from_ce();
 let mut seq:Vec<&str>=if znm=="冬至"{WINTER_SEQ.to_vec()}else{SUMMER_SEQ.to_vec()};
 if !no_leap && dgap>=threshold{
  seq.insert(0,if znm=="冬至"{"大雪"}else{"芒种"});
 }
 let n=(target.num_days_from_ce()-fstar.num_days_from_ce()).div_euclid(5);
 let g=(n/3).clamp(0,(seq.len() as i64)-1) as usize;
 Some(seq[g].to_owned())
}
fn ju_num(j:&str)->usize{j.chars().find_map(|c|NUM.iter().position(|n|n.starts_with(c))).map(|i|i+1).unwrap_or(1)}
fn yu(j:&str)->&str{if j.contains("上元"){"上元"}else if j.contains("中元"){"中元"}else{"下元"}}
fn base(p:&Value,day:&str,now:NaiveDateTime,jq:&str)->(String,String,String,usize){
 let opts=&p["options"];let mut selected=jq.to_owned();
 let method=s(&opts["qijuMethod"]);
 let kinqimen=on(&opts["kinqimenAnchor"]);
 let ju=match method{
  "zhirun"|"wurun"=>{
   let found=if kinqimen{
    yin_label_kinqimen(now,&p["seeds"],method=="wurun",n(&opts["zhirunLeapDays"],9),on(&opts["after23NewDay"]))
   }else{
    yin_label_js(now,&p["seeds"],method=="wurun",n(&opts["zhirunLeapDays"],9),on(&opts["after23NewDay"]))
   };
   if let Some(found)=found{
    selected=found;mk(&selected,yy(&selected),yuan(day))
   }else{mk(jq,yy(jq),yuan(day))}
  },
  "maoshan"=>maoshan(&p["seeds"],s(&p["date"]),s(&p["time"]),now,jq,day,kinqimen),
  _=>mk(jq,yy(jq),yuan(day))
 };
 let yy=if ju.contains("阴遁"){"阴遁"}else{"阳遁"}.to_owned();
 let number=ju_num(&ju);(ju,yy,selected,number)
}
fn previous(g:&str)->String{gz((gi(g)+59)%60)}
fn hour_gz(day:&str,h:u32)->String{
 let st=[0,2,4,6,8][gi(day)%10%5];let br=if h==23{0}else{((h+1)/2%12) as usize};
 format!("{}{}",GAN[(st+br)%10],ZHI[br])
}
fn shuzi(opts:&Value,jq:&str,base:&str)->String{
 if opts["qijuMethod"]!="shuzi"{return base.to_owned()}
 let digits=s(&opts["shuziReportNumber"]).chars().filter_map(|x|x.to_digit(10)).collect::<Vec<_>>();
 if digits.is_empty(){return base.to_owned()}
 let sum=digits.iter().map(|x|*x as usize).sum::<usize>();
 format!("{}遁{}局{}",if yy(jq){"阳"}else{"阴"},gnum(if sum%9==0{9}else{sum%9}),yu(base))
}
pub fn calculate(p:&Value)->Result<Value,String>{
 let opts=&p["options"];let family=n(&opts["paiPanType"],3);
 if ![3,4,5].contains(&family){return Err("仅适用于时家/刻家/原版隐藏综合起局".into())}
 let now=t(p)?;let day=s(&p["ganzhi"]["day"]);let time=s(&p["ganzhi"]["time"]);let jq=s(&p["jieqi"]);
 if (gi(day)==0&&day!="甲子")||(gi(time)==0&&time!="甲子"){return Err("缺少真实日柱时柱".into())}
 if jq.is_empty(){return Err("缺少原版节气，拒绝伪造盘".into())}
 let mut ke_time=String::new();let mut ke_gz=String::new();let mut ke_index=Value::Null;
 let (initial,yy0,term,num)=if family==4&&on(&opts["keZiZhengHuanShi"]){
  let day2=if now.hour()==23&&on(&opts["after23NewDay"]){previous(day)}else{day.to_owned()};
  ke_time=hour_gz(&day2,(now.hour()/2)*2);
  base(p,&day2,now,jq)
 }else{if family==4{ke_time=time.to_owned();}base(p,day,now,jq)};
 let active=if family==4{
  let shift=if on(&opts["keZiZhengHuanShi"]){0}else{1};
  let k=((((now.hour()+shift)%2)*60+now.minute())/12).min(9) as usize;
  ke_index=json!(k+1);ke_gz=gz((gi(&ke_time)+k)%60);
  let is_yang=if opts["keJiaFenDun"]=="jieqi"{yy0=="阳遁"}
  else{ke_time.chars().nth(1).is_some_and(|z|"子丑寅卯辰巳".contains(z))};
  let j=if is_yang{(num-1+k)%9+1}else{(num as i64-1-k as i64).rem_euclid(9) as usize+1};
  format!("{}遁{}局{}",if is_yang{"阳"}else{"阴"},gnum(j),yu(&initial))
 }else{initial.clone()};
 let y=if active.contains("阴遁"){"阴遁"}else{"阳遁"};
 Ok(json!({"juText":shuzi(opts,jq,&active),"sanYuan":yu(&initial),"yinYangDun":y,
  "juShu":gnum(ju_num(&active)),"dingjuJieqi":term,"keIndex":ke_index,
  "keGanZhi":ke_gz,"keTimeGanZhi":ke_time}))
}
#[cfg(test)]
mod tests{
 use super::*;

 #[test]
 fn real_windows_24_term_seeds_are_independently_reproduced_by_native_lunar_port(){
  let fixture:Value=serde_json::from_str(include_str!("../test-data/qimen-original-native-nine-planes.json")).unwrap();
  let mut years=std::collections::HashSet::new();
  for row in fixture["cases"].as_array().unwrap(){
   if row["options"]["paiPanType"]!=3{continue}
   let map=row["seeds"].as_object().unwrap();
   for (key,expected) in map{
    let year=key.parse::<i32>().unwrap();
    if years.insert(year){
     let actual=xuanyu_bazi::bazi_lunar::qimen_original_jieqi_seed(year).unwrap();
     for (term,original) in expected.as_object().unwrap(){
      for key in ["dateKey","time","dayGanzhi"]{
       assert_eq!(actual[term][key],original[key],"original Qimen lunar term seed year {year}, term {term}, key {key}");
      }
     }
    }
   }
  }
  assert!(years.len()>=6);
 }
 #[test]
 fn original_shike_all_660_complete_ju_variants(){
  let fixture:Value=serde_json::from_str(include_str!("../test-data/qimen-original-native-nine-planes.json")).unwrap();
  let mut counts=[0usize;3];
  for (i,r) in fixture["cases"].as_array().unwrap().iter().enumerate(){
   let k=n(&r["options"]["paiPanType"],-1);
   if !(3..=5).contains(&k){continue}
   let got=calculate(r).unwrap_or_else(|e|panic!("case {i} {e}"));
   for field in ["juText","sanYuan","yinYangDun","juShu","dingjuJieqi","keIndex","keGanZhi","keTimeGanZhi"]{
    let expected=if field=="juText"{&r["ju"]}else{&r["originalMeta"][field]};
    assert_eq!(&got[field],expected,"Windows source case {i} family {k}, {field}, mode {}",s(&r["options"]["qijuMethod"]));
   }
   counts[(k-3) as usize]+=1;
  }
  assert_eq!(counts,[165,330,165]);
 }
}
