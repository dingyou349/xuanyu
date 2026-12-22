//! 星阙年/月/日家整条「时空干支 → 符头／冬夏至 → 取元定局」原生 Rust。
//! 原版非金函模式源自 DunJiaCalc.js 的 calcYearJiaMeta/calcYueJiaMeta/calcDayJiaMeta
//! 和全盘入口的数字报数覆局；所有真实期待值来自未修改 Windows 完整 calcDunJia。
use crate::civil_time::Date as NaiveDate;
use serde_json::{json,Value};
const GAN:[&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const ZHI:[&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
const NUM:[&str;9]=["一","二","三","四","五","六","七","八","九"];
fn s(v:&Value)->&str{v.as_str().unwrap_or("")}
fn ni(v:&Value,d:i64)->i64{v.as_i64().or_else(||v.as_str().and_then(|x|x.parse().ok())).unwrap_or(d)}
fn gzidx(gz:&str)->usize{(0..60).find(|i|format!("{}{}",GAN[i%10],ZHI[i%12])==gz).unwrap_or(0)}
fn b(gz:&str)->&str{gz.get(3..).filter(|x|ZHI.contains(x)).unwrap_or("子")}
fn month_ju(z:&str)->i64{match z{"子"|"午"|"卯"|"酉"=>7,"寅"|"申"|"巳"|"亥"=>1,_=>4}}
fn month_start(z:&str)->i64{match z{"子"|"午"|"卯"|"酉"=>8,"寅"|"申"|"巳"|"亥"=>2,_=>5}}
fn yuan(d:&str)->usize{(gzidx(d)%15)/5}
fn y_jieqi(jq:&str)->bool{
 let terms="冬至小寒大寒立春雨水惊蛰春分清明谷雨立夏小满芒种";
 (0..terms.chars().count()/2).any(|i|terms.chars().skip(i*2).take(2).collect::<String>()==jq)
}
fn datekey(key:&str)->Option<NaiveDate>{
 NaiveDate::parse(key)
}
fn dkey(d:&str)->Option<NaiveDate>{NaiveDate::parse(d)}
fn day_half(seeds:&Value,date:&str)->Option<(bool,Value)>{
 let d=dkey(date)?;
 let arr=seeds.as_object()?;
 let mut solstices:Vec<(&str,NaiveDate,Value)>=Vec::new();
 let mut seen=std::collections::HashSet::new();
 for entry in arr.values(){
  for term in ["冬至","夏至"]{
   let t=&entry[term];
   let key=s(&t["dateKey"]);
   if key.is_empty()||!seen.insert(key.to_string()){continue}
   if let Some(dt)=datekey(key){solstices.push((term,dt,t.clone()))}
  }
 }
 solstices.sort_by_key(|(_,dt,_)|dt.num_days_from_ce());
 let mut last:Option<(&str,Value)>=None;
 for (term,dt,seed) in &solstices{
  if *dt<=d{last=Some((*term,seed.clone()))}
 }
 if let Some((term,seed))=last{return Some((term=="冬至",seed))}
 if solstices.iter().any(|(term,dt,_)|*term=="夏至"&&*dt>d){return Some((true,Value::Null))}
 None
}
fn pillar_year(year:i32,year_gz:&str)->i32{
 if year_gz.chars().count()!=2{return year}
 let Some(idx)=(0..60).find(|i|format!("{}{}",GAN[i%10],ZHI[i%12])==year_gz) else {return year};
 let n=(year as i64-4).rem_euclid(60) as usize;
 if idx==n{return year}
 if idx==(n+59)%60{return year-1}
 if idx==(n+1)%60{return year+1}
 year
}
fn format_ju(yang:bool,number:i64,source_yuan:&str)->String{
 let prefix=if yang{"阳遁"}else{"阴遁"};
 format!("{prefix}{}局{source_yuan}",NUM[(number-1).rem_euclid(9) as usize])
}
fn term_yuan(k:usize)->&'static str{["上元","中元","下元"][k%3]}
pub fn calculate(p:&Value)->Result<Value,String>{
 let opts=&p["options"];
 let ty=ni(&opts["paiPanType"],3);
 if !(0..=2).contains(&ty){return Err("仅支持已完成的年/月/日家完整 Rust 起局计算".into())}
 let day=s(&p["ganzhi"]["day"]);let year=s(&p["ganzhi"]["year"]);let month=s(&p["ganzhi"]["month"]);
 if day.chars().count()!=2 || year.chars().count()!=2 || month.chars().count()!=2 {
  return Err("年/月/日家必须提供真实公历来源的三柱干支".into())
 }
 let jq=s(&p["jieqi"]);let date=s(&p["date"]);
 let (ju,base_yang,yuan_label,override_ju) = match ty{
  0=>{
   let civil_y=dkey(date).ok_or("真实出生公历日期无效")?.year();
   let y=pillar_year(civil_y,year);
   let (start,yl)=if (0..=3).contains(&y){(4,"中元")}
   else{
    let cyc=((y as i64-4).div_euclid(60)).rem_euclid(3);
    match cyc{0=>(7,"下元"),1=>(1,"上元"),_=>(4,"中元")}
   };
   let count=(y as i64-4).rem_euclid(60);
   let j=if opts["yearJiaJu"]=="yinian" && !(0..=3).contains(&y) {(start-1-count).rem_euclid(9)+1}else{start};
   (j,false,yl.to_string(),false)
  },
  1=>{
   let kind=ni(&opts["yueJiaQiJuType"],0);
   if kind==2{
    let zi=ZHI.iter().position(|x|*x==b(month)).unwrap_or(0) as i64;
    let m=(zi-2).rem_euclid(12);
    let j=(month_start(b(year))-1-m).rem_euclid(9)+1;
    (j,false,String::new(),true)
   }else{
    let i=gzidx(year);
    let k=if kind==1{i}else{i-(i%5)};
    let j=month_ju(ZHI[k%12]);
    let yl=match j{7=>"上元",1=>"中元",_=>"下元"};
    (j,false,yl.into(),false)
   }
  },
  _=>{
   let half=day_half(&p["solstices"],date);
   let yy=half.as_ref().map(|x|x.0).unwrap_or(y_jieqi(jq));
   let (block,days_since)=if opts["dayJiaJu"]=="shitian"{
    (yuan(day),None)
   }else if let (Some(d),Some((_,seed)))=(dkey(date),half.as_ref()){
    let zi=s(&seed["dateKey"]);let zg=s(&seed["dayGanzhi"]);
    if let Some(z)=datekey(zi){
     if !zg.is_empty(){
      let gz=gzidx(zg) as i64;
      let jiazi=z.num_days_from_ce() as i64 - gz + if gz>30{60}else{0};
      let diff=d.num_days_from_ce() as i64-jiazi;
      if diff>=0{((diff/60).rem_euclid(3) as usize,Some(diff))}
      else{(yuan(day),None)}
     }else{(yuan(day),None)}
    }else{(yuan(day),None)}
   }else{(yuan(day),None)};
   let j=if opts["dayJiaJu"]=="yitian"{
    let d=days_since.unwrap_or(gzidx(day) as i64);
    if yy{(d).rem_euclid(9)+1}else{(8-d).rem_euclid(9)+1}
   }else{if yy{[1,7,4][block]}else{[9,3,6][block]}};
   (j,yy,term_yuan(block).into(),false)
  }
 };
 let yuan_display=if override_ju{String::new()}else{yuan_label.clone()};
 let mut result=format_ju(base_yang,ju,&yuan_display);
 if opts["qijuMethod"]=="shuzi"{
  let digits=s(&opts["shuziReportNumber"]).chars().filter_map(|x|x.to_digit(10)).collect::<Vec<_>>();
  if !digits.is_empty(){
   let total:i64=digits.into_iter().map(i64::from).sum();
   let j=if total%9==0{9}else{total%9};
   let sy=if yuan_label.is_empty(){"上元"}else{&yuan_label};
   result=format_ju(y_jieqi(jq),j,sy);
  }
 }
 Ok(json!({"juText":result,"yinYangDun":if base_yang{"阳遁"}else{"阴遁"},
  "juShu":ju,"sanYuan":yuan_label}))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn original_windows_year_month_day_three_complete_ju_chains_and_schools(){
  let q:Value=serde_json::from_str(include_str!("../test-data/qimen-original-native-nine-planes.json")).unwrap();
  let mut count=0usize;let mut by=[0usize;3];
  for (idx,c) in q["cases"].as_array().unwrap().iter().enumerate(){
   let ty=ni(&c["options"]["paiPanType"],-1);
   if !(0..=2).contains(&ty){continue}
   let got=calculate(c).unwrap_or_else(|e|panic!("real calendar {idx}: {e}"));
   assert_eq!(got["juText"],c["ju"],"original full Windows Ju case {idx}");
   assert_eq!(got["yinYangDun"],c["paiPanYy"],"original source YinYangDu case {idx}");
   count+=1;by[ty as usize]+=1;
  }
  assert_eq!(by,[330,495,330]);
  assert_eq!(count,1155);
 }
}
