//! 神数正传 · 大定原始本地链。严格移植 StarQue zhengchuanDadingLocal.js。
//! Only deterministic, source-attested calculation. Does not assert medical truth
//! or that birth→big/small luck-year derivation is already source-complete.
use serde_json::{json,Value};
use std::sync::OnceLock;
const GAN:[&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const ZHI:[&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
fn original_nayin()->&'static Value{
 static DATA:OnceLock<Value>=OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("../test-data/shusuan-heluo-year-nayin-original-source.json"))
   .expect("Real StarQue 60-cycle NaYin source table"))
}
fn split_valid_gz(gz:&str)->Option<(usize,usize)>{
 let a:Vec<char>=gz.chars().collect();
 if a.len()!=2{return None;}
 let g=GAN.iter().position(|x|x.chars().next()==Some(a[0]))?;
 let z=ZHI.iter().position(|x|x.chars().next()==Some(a[1]))?;
 if g%2!=z%2{return None;} // Only 60 real stem-branch combinations.
 Some((g,z))
}
fn index_gz(gz:&str)->Option<i64>{
 let (g,z)=split_valid_gz(gz)?;
 (0..60i64).find(|i|*i%10==g as i64&&*i%12==z as i64)
}
fn at_gz(i:i64)->String{let r=i.rem_euclid(60) as usize;format!("{}{}",GAN[r%10],ZHI[r%12])}
fn peishu(t:&str)->Option<i64>{
 match t{
  "甲"|"己"|"子"|"午"=>Some(9),
  "乙"|"庚"|"丑"|"未"=>Some(8),
  "丙"|"辛"|"寅"|"申"=>Some(7),
  "丁"|"壬"|"卯"|"酉"=>Some(6),
  "戊"|"癸"|"辰"|"戌"=>Some(5),
  "巳"|"亥"=>Some(4),_=>None
 }
}
pub fn ce(gz:&str)->Result<Value,String>{
 let (gi,zi)=split_valid_gz(gz).ok_or_else(||format!("大定神数原版不接受非六十甲子 {gz}"))?;
 let row=original_nayin()["entries"].as_array().and_then(|a|a.iter().find(|v|v["yearPillar"]==gz))
   .ok_or("星阙原始纳音表未找到干支")?;
 let element=row["element"].as_str().ok_or("原版纳音五行缺失")?;
 let ben=match element{"水"=>1,"火"=>2,"木"=>3,"金"=>4,"土"=>5,_=>return Err("原版纳音五行无效".into())};
 let g=peishu(GAN[gi]).ok_or("原版太玄天干配数无效")?;
 let z=peishu(ZHI[zi]).ok_or("原版太玄地支配数无效")?;
 Ok(json!({"ce":g+z+ben,"gan":g,"zhi":z,"nayin":element,"ben":ben}))
}
fn number(obj:&Value,key:&str,min:i64,max:i64)->Result<i64,String>{
 let n=obj.get(key).and_then(Value::as_i64).ok_or_else(||format!("大定神数必须提供整数 {key}"))?;
 if n<min||n>max{return Err(format!("大定神数 {key} 范围非法: {n}"));}
 Ok(n)
}
fn required<'a>(obj:&'a Value,key:&str)->Result<&'a str,String>{
 obj.get(key).and_then(Value::as_str).filter(|x|!x.is_empty())
   .ok_or_else(||format!("大定神数缺少 {key} 干支"))
}
fn wu_hu(gan:&str)->Option<&'static str>{
 match gan{"甲"|"己"=>Some("丙"),"乙"|"庚"=>Some("戊"),
 "丙"|"辛"=>Some("庚"),"丁"|"壬"=>Some("壬"),"戊"|"癸"=>Some("甲"),_=>None}
}
fn wu_shu(gan:&str)->Option<&'static str>{
 match gan{"甲"|"己"=>Some("甲"),"乙"|"庚"=>Some("丙"),
 "丙"|"辛"=>Some("戊"),"丁"|"壬"=>Some("庚"),"戊"|"癸"=>Some("壬"),_=>None}
}
pub fn month_gz(year_gan:&str,month:i64)->Result<String,String>{
 if !(1..=12).contains(&month){return Err("大定正月至腊月只能是1至12".into());}
 let base=wu_hu(year_gan).ok_or("五虎遁年干无效")?;
 let i=index_gz(&format!("{base}寅")).ok_or("五虎遁原版基数不存在")?;
 Ok(at_gz(i+month-1))
}
pub fn hour_gz(day_gan:&str,zhi_idx:i64)->Result<String,String>{
 if !(0..=11).contains(&zhi_idx){return Err("五鼠遁时支索引只能0至11".into());}
 let base=wu_shu(day_gan).ok_or("五鼠遁日干无效")?;
 let i=index_gz(&format!("{base}子")).ok_or("五鼠遁原版基数不存在")?;
 Ok(at_gz(i+zhi_idx))
}
pub fn pair(birth_gz:&str,candidate_gz:&str)->Result<Value,String>{
 let a=ce(birth_gz)?;let b=ce(candidate_gz)?;
 let birth_zi=split_valid_gz(birth_gz).ok_or("原版生辰干支非法")?.1;
 let yang=birth_zi%2==0;
 let mul=if yang{7}else{8};
 let sum=a["ce"].as_i64().unwrap()+b["ce"].as_i64().unwrap();
 let prod=sum*mul;let r45=prod%45;let tripled=r45*3;let r12=tripled%12;
 Ok(json!({
    "birth":{"gz":birth_gz,"ce":a["ce"],"gan":a["gan"],"zhi":a["zhi"],"nayin":a["nayin"],"ben":a["ben"]},
    "cand":{"gz":candidate_gz,"ce":b["ce"],"gan":b["gan"],"zhi":b["zhi"],"nayin":b["nayin"],"ben":b["ben"]},
    "sum":sum,"yang":yang,"mul":mul,"prod":prod,"r45":r45,"tripled":tripled,"r12":r12,
    "exhausted":r12==0,
    "steps":[
     {"label":"二柱策和","detail":format!("{birth_gz}{}+{candidate_gz}{}",a["ce"],b["ce"]),"value":sum},
     {"label":format!("{}以{mul}乘",if yang{"阳辰"}else{"阴辰"}),"detail":format!("{sum}×{mul}"),"value":prod},
     {"label":"45 除取余","detail":format!("{prod} mod 45"),"value":r45},
     {"label":"三因","detail":format!("{r45}×3"),"value":tripled},
     {"label":"12 除取余","detail":format!("{tripled} mod 12"),"value":r12}
    ]
 }))
}
pub fn death_year(pillars:&[Value],dayun:&str,xiaoyun:&str,suijun:&str,age:i64)->Result<Value,String>{
 if pillars.len()!=4{return Err("大定死年链必须提供恰好四柱".into());}
 if !(1..=150).contains(&age){return Err("大定推算虚岁只能为1..150".into());}
 let mut seven=Vec::<String>::new();
 for v in pillars{seven.push(v.as_str().ok_or("原版四柱每项必须为干支字符串")?.to_string());}
 for gz in [dayun,xiaoyun,suijun]{seven.push(gz.to_owned());}
 let mut items=Vec::new();let mut sum=0;
 let mut details=Vec::new();
 for gz in &seven{
    let mut row=ce(gz)?;
    let n=row["ce"].as_i64().unwrap();sum+=n;
    row["gz"]=json!(gz);
    items.push(row);
    details.push(format!("{gz}{n}"));
 }
 let mut v=sum+age*17;let second=v;v+=13012;let third=v;v-=55;let fourth=v;
 let r45=v%45;let exhausted=r45==0;let tripled=if exhausted{0}else{r45*3};
 let r12=if exhausted{0}else{tripled%12};
 let mut steps=vec![
 json!({"label":"七位策积","detail":details.join("+"),"value":sum}),
 json!({"label":"每岁虚加17","detail":format!("{sum}+{age}×17"),"value":second}),
 json!({"label":"再虚加13012","detail":"+13012","value":third}),
 json!({"label":"除天数55","detail":"−55","value":fourth}),
 json!({"label":"45 除取余","detail":format!("{fourth} mod 45"),"value":r45})
 ];
 if !exhausted{steps.push(json!({"label":"不满45 故三因","detail":format!("{r45}×3"),"value":tripled}));}
 steps.push(json!({"label":"12 除取余（见绝期）","detail":format!("{tripled} mod 12"),"value":r12}));
 Ok(json!({"items":items,"sum":sum,"steps":steps,"r45":r45,"tripled":tripled,"r12":r12,"exhausted":exhausted}))
}
pub fn death_month(birth_gz:&str,year_gan:&str)->Result<Value,String>{
 ce(birth_gz)?; // Fail closed before scan.
 let mut scan=Vec::new();
 for m in 1..=12{
    let gz=month_gz(year_gan,m)?;
    let mut row=pair(birth_gz,&gz)?;
    row["monthNo"]=json!(m);row["gz"]=json!(gz);
    let hit=row["exhausted"]==true;
    scan.push(row.clone());
    if hit{return Ok(json!({"hit":row,"scan":scan}));}
 }
 Ok(json!({"hit":null,"scan":scan}))
}
pub fn death_hour(birth_gz:&str,day_gan:&str)->Result<Value,String>{
 ce(birth_gz)?;
 let mut scan=Vec::new();
 for i in 0..12{
    let gz=hour_gz(day_gan,i)?;
    let mut row=pair(birth_gz,&gz)?;
    row["zhi"]=json!(ZHI[i as usize]);row["gz"]=json!(gz);
    let hit=row["exhausted"]==true;
    scan.push(row.clone());
    if hit{return Ok(json!({"hit":row,"scan":scan}));}
 }
 Ok(json!({"hit":null,"scan":scan}))
}
/// The original \`deriveDadingYearPillars\` searches Bazi smallDirection by
/// target Gregorian year, then last mainDirection startYear <= target.
/// Here we operate only on the original source-verified Rust Bazi yun
/// directions, never accept caller-supplied GanZhi for this auto path.
/// Original baziLunarLocal::buildSmallDirection derives 岁君 from the
/// GanZhi-at-Lichun of a _birthday-anniversary solar date_, not from
/// DaYun.getLiuNian()'s indexed calendar-year cycle. It intentionally
/// compares the LiChun calendar *date* (not exact term second), and clips Feb 29 to Feb 28 in common years.
fn exact_anniversary_suijun(calendar:&Value,year:i64)->Result<String,String>{
    let apparent=&calendar["apparentParts"];
    let m=apparent["month"].as_i64().ok_or("原版真太阳出生月缺失")?;
    let mut d=apparent["day"].as_i64().ok_or("原版真太阳出生日缺失")?;
    if !(1..=12).contains(&m)||!(1..=31).contains(&d) {
        return Err("原版真太阳出生月日超出可靠范围".into());
    }
    while d>0 && chrono::NaiveDate::from_ymd_opt(year as i32,m as u32,d as u32).is_none(){d-=1;}
    if d==0{return Err("未能还原原版该年出生日".into());}
    let date=format!("{year:04}-{m:02}-{d:02}");
    // Equivalent date-level year as getYearInGanZhiByLiChun: use the end
    // of the civil date because native Bazi year pillar itself is instant-exact.
    let day=horosa_bazi::bazi_lunar::compute_ui_calendar(&json!({
        "date":date,"time":"23:59:59","zone":"+08:00",
        "timeAlg":1,"gender":1,"after23NewDay":0,
        "lateZiHourUseNextDay":1,
    }))?;
    let year_gz=day["pillars"]["year"].as_str().ok_or("真实源立春年柱不存在")?;
    ce(year_gz)?; // Must be a legitimate cycle.
    Ok(year_gz.to_owned())
}

fn source_year_derivation(calendar:&Value,year:i64)->Result<Value,String>{
    if year<=0{return Ok(json!({}));}
    let periods=calendar["yun"]["directions"].as_array().ok_or("原版八字大运/小运表不可用")?;
    let mut small:Option<&Value>=None;

    let mut main:Option<&Value>=None;
    for period in periods{
        if let Some(start)=period["startYear"].as_i64(){
            if start<=year { main=Some(period); }
        }
        if let Some(items)=period["xiaoYun"].as_array(){
            if let Some(item)=items.iter().find(|v|v["year"].as_i64()==Some(year)){
                small=Some(item);
                // Matching source yearGanzi can depend on the exact original
                // birth month/day (the solar anniversary), to be source-tested.

            }
        }
    }
    let Some(s)=small else{return Ok(json!({}));};
    let dayun=main.and_then(|p|p["ganzi"].as_str()).filter(|x|!x.is_empty());
    let xiao=s["ganzi"].as_str().filter(|x|!x.is_empty());
    let actual_sui=exact_anniversary_suijun(calendar,year)?;
    let sui=Some(actual_sui.as_str());
    let age=s["age"].as_i64().filter(|age|*age!=0);
    let mut ret=json!({"year":year,"beforeQiYun":dayun.is_none()});
    if let Some(age)=age{ret["age"]=json!(age);}
    if let Some(x)=xiao{ret["xiaoyun"]=json!(x);}
    if let Some(s)=sui{ret["suijun"]=json!(s);}
    if let Some(d)=dayun{ret["dayun"]=json!(d);}
    Ok(ret)
}
/// Source-native natal route: birthday and desired year are the only
/// independent inputs; all 4 birth pillars and yearly subperiods are
/// derived internally from the same authoritative Bazi algorithm.
pub fn year_from_birth(params:&Value)->Result<Value,String>{
    let year=number(params,"targetYear",1,9999)?;
    let birth=params.get("birth").ok_or("必须提供真实本地生辰 birth")?;
    if !birth.is_object(){return Err("真实生辰 birth 必须为参数对象".into());}
    let bazi=horosa_bazi::bazi_lunar::compute_ui_calendar(birth)?;
    let derived=source_year_derivation(&bazi,year)?;
    let four=&bazi["pillars"];
    let pillars=vec![four["year"].clone(),four["month"].clone(),four["day"].clone(),four["hour"].clone()];
    for p in &pillars{
        ce(p.as_str().ok_or("真实出生四柱缺失干支")?)?;
    }
    let original=if let (Some(age),Some(xiao),Some(sui))=(
       derived["age"].as_i64(),derived["xiaoyun"].as_str(),derived["suijun"].as_str()){
        // In the source caller, before original DaYun begins the monthly
        // birth pillar is the explicit fallback (not a fabricated decade).
        let da=derived["dayun"].as_str().filter(|x|!x.is_empty())
           .or_else(||pillars[1].as_str()).ok_or("大定推年生月柱不存在")?;
        Some(death_year(&pillars,da,xiao,sui,age)?)
    }else{None};
    Ok(json!({"derived":derived,"birthPillars":pillars,"yearChain":original,
       "source":"native original baziLunarLocal + zhengchuanDadingLocal",
       "fullZhengchuanAvailable":false}))
}

pub fn calculate(p:&Value)->Result<Value,String>{
 let kind=required(p,"operation")?;
 let value=match kind{
 "ce"=>ce(required(p,"gz")?)?,
 "pair"=>pair(required(p,"birthGz")?,required(p,"candidateGz")?)?,
 "year"=>{
   let pillars=p.get("pillars").and_then(Value::as_array).ok_or("大定年链必须提供四柱数组")?;
   death_year(pillars,required(p,"dayun")?,required(p,"xiaoyun")?,required(p,"suijun")?,
      number(p,"age",1,150)?)?
 },
 "month"=>death_month(required(p,"birthGz")?,required(p,"yearGan")?)?,
 "hour"=>death_hour(required(p,"birthGz")?,required(p,"dayGan")?)?,
 "monthGz"=>json!(month_gz(required(p,"yearGan")?,number(p,"month",1,12)?)?),
 "hourGz"=>json!(hour_gz(required(p,"dayGan")?,number(p,"zhiIndex",0,11)?)?),
 "yearFromBirth"=>year_from_birth(p)?,
 _=>return Err(format!("大定神数操作未由原版源码实现: {kind}"))
 };
 Ok(json!({"school":"zhengchuan-dading","operation":kind,"value":value,
   "originalSource":"zhengchuanDadingLocal.js","fullZhengchuanAvailable":false}))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn real_original_bazi_birth_target_year_derivation_and_dading_chain(){
     let oracle:Value=serde_json::from_str(include_str!(
       "../test-data/shusuan-zhengchuan-dading-year-from-birth-original-oracle.json"
     )).expect("True StarQue Bazi buildLocalBaziResult + Dading direct source oracle");
     let cases=oracle["cases"].as_array().unwrap();
     assert_eq!(cases.len(),161,"Reproducible original 12 natal sources × their year axes");
     let mut chain=0usize;
     let mut before=0usize;
     let mut checked=0usize;
     let mut rejected=0usize;
     for (i,row) in cases.iter().enumerate(){
         let target=row["targetYear"].as_i64().unwrap();
         let req=json!({"operation":"yearFromBirth","birth":row["params"],"targetYear":target});
         if !(1..=9999).contains(&target){
             assert!(calculate(&req).is_err(),
                 "Cannot fabricate an unbounded original calendar-year case {i}");
             rejected+=1;
             continue;
         }
         checked+=1;
         let native=calculate(&req).unwrap_or_else(|e|panic!("Source Bazi natal auto-year {i}: {e}"));
         assert_eq!(native["value"]["birthPillars"],row["sourcePillars"],
            "True StarQue four pillars for original Dading natal case {i}");
         assert_eq!(native["value"]["derived"],row["expected"],
            "True source deriveDadingYearPillars original Bazi natal case {i}");
         assert_eq!(native["value"]["yearChain"],row["sourceYear"],
            "True original dadingDeathYear from actual Bazi large/small/year pillars case {i}");
         if !row["sourceYear"].is_null(){chain+=1;}
         if row["expected"]["beforeQiYun"]==true{before+=1;}
     }
     assert_eq!(checked,137,"Source-verifiable original birth × target-year pairs");
     assert_eq!(rejected,24,"Explicit year-domain failures cannot fabricate source readings");
     assert_eq!(chain,113,"Original seven-position year chains");
     assert_eq!(before,29,"Birth year before QiYun branches");
 }
 #[test]
 fn real_original_natal_auto_year_rpc_and_bad_dates_fail_closed(){
     let golden:Value=serde_json::from_str(include_str!(
       "../test-data/shusuan-zhengchuan-dading-year-from-birth-original-oracle.json"
     )).unwrap();
     let sample=golden["cases"].as_array().unwrap().iter()
       .find(|v|!v["sourceYear"].is_null() && v["targetYear"]==1997)
       .expect("Original valid 1997 natal luck case");
     let request=json!({"operation":"yearFromBirth","birth":sample["params"],"targetYear":1997});
     let rpc=crate::chart_rpc("shusuan/zhengchuan-dading",
       Some(json!({"params":request}))).unwrap();
     assert_eq!(rpc["ResultCode"],0);
     assert_eq!(rpc["Result"]["value"]["derived"],sample["expected"]);
     assert_eq!(rpc["Result"]["value"]["yearChain"],sample["sourceYear"]);
     assert_eq!(rpc["completeShusuanReportAvailable"],false);
     for req in [
       json!({"operation":"yearFromBirth","targetYear":1997}),
       json!({"operation":"yearFromBirth","targetYear":0,"birth":{}}),
       json!({"operation":"yearFromBirth","targetYear":1997,"birth":{"date":"invalid"}}),
       json!({"operation":"yearFromBirth","targetYear":1997,"birth":{"date":"2026-13-01","time":"12:00:00"}})
     ]{
        assert!(calculate(&req).is_err(),"must not return fake source natal year {req}");
     }
 }

 #[test]
 fn original_source_golden_all_paths(){
   let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-zhengchuan-dading-source-oracle.json"))
     .expect("Source JS original starque oracle exists");
   let cases=oracle["cases"].as_array().unwrap();
   assert_eq!(cases.len(),5220,"Every original Dading parameter path must be covered");
   for (i,row) in cases.iter().enumerate(){
     let actual=calculate(&row["request"]).unwrap_or_else(|e|panic!("Real source # {i}: {e}"));
     assert_eq!(actual["value"],row["expected"],"Exact source original dading JS # {i}");
   }
 }
 #[test]
 fn real_original_dading_native_rpc_is_routed_without_fake_full_school(){
   let request=json!({"operation":"year","pillars":["癸巳","戊午","乙巳","辛巳"],
      "dayun":"甲子","xiaoyun":"乙丑","suijun":"丙寅","age":40});
   let result=crate::chart_rpc("shusuan/zhengchuan-dading",
     Some(json!({"params":request.clone()}))).expect("Native original 大定 RPC exists");
   assert_eq!(result["ResultCode"],0);
   assert_eq!(result["Result"]["school"],"zhengchuan-dading");
   assert_eq!(result["Result"]["value"],calculate(&request).unwrap()["value"]);
   assert_eq!(result["Result"]["fullZhengchuanAvailable"],false);
   assert_eq!(result["completeShusuanReportAvailable"],false);
   assert!(crate::chart_rpc("shusuan/zhengchuan-dading",
     Some(json!({"params":{"operation":"year","age":40}}))).is_err());
 }
 #[test]
 fn invalid_input_fail_closed(){
   for req in [
      json!({"operation":"ce","gz":"甲丑"}),
      json!({"operation":"year","pillars":[],"age":40,"dayun":"甲子","xiaoyun":"乙丑","suijun":"丙寅"}),
      json!({"operation":"pair","birthGz":"甲子","candidateGz":"丙丑"}),
      json!({"operation":"month","birthGz":"甲子","yearGan":"?"}),
      json!({"operation":"hour","birthGz":"甲子","dayGan":"?"}),
      json!({"operation":"hourGz","dayGan":"甲","zhiIndex":12}),
      json!({"operation":"unknown"}),
   ]{
     assert!(calculate(&req).is_err(),"invalid original Dading must fail closed: {req}");
   }
 }
}
