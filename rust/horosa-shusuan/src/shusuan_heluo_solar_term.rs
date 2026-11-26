//! 河洛理数真实日期节气 -> 四立土用/化工/反化工/三候.
//! Original logic from 星阙 heluoLocal.js, astronomical boundary solved by native Swiss Ephemeris.
//! Verified domain: 1800..2399. This does not claim source parity outside this domain.
use serde_json::{json,Value};
use std::sync::{Mutex,OnceLock};
use std::collections::HashMap;
use horosa_ephe as ephemeris;
use horosa_bazi::traditional_solar_terms;
const TERMS:[&str;24]=[
 "小寒","大寒","立春","雨水","惊蛰","春分","清明","谷雨",
 "立夏","小满","芒种","夏至","小暑","大暑","立秋","处暑",
 "白露","秋分","寒露","霜降","立冬","小雪","大雪","冬至"
];
fn quarter(name:&str)->Option<&'static str>{
   match name{
    "春分"|"清明"|"穀雨"|"谷雨"|"立夏"|"小滿"|"小满"|"芒種"|"芒种"=>Some("震"),
    "夏至"|"小暑"|"大暑"|"立秋"|"處暑"|"处暑"|"白露"=>Some("離"),
    "秋分"|"寒露"|"霜降"|"立冬"|"小雪"|"大雪"=>Some("兌"),
    "冬至"|"小寒"|"大寒"|"立春"|"雨水"|"驚蟄"|"惊蛰"=>Some("坎"),
    _=>None
   }
}
pub fn huagong(term:&str,tuyong:bool,method:&str)->Result<Value,String>{
    if method!="tuWangKunGen"&&method!="siFangBoOnly"{
       return Err("河洛取化工法仅支持 tuWangKunGen / siFangBoOnly".into());
    }
    let q=quarter(term);
    let (mut hg,mut fh) = match q {
        Some("震")=>(vec!["震"],vec!["巽"]),
        Some("離")=>(vec!["離"],vec!["坎"]),
        Some("兌")=>(vec!["兌"],vec!["艮"]),
        Some("坎")=>(vec!["坎"],vec!["離"]),
        _=>(vec![],vec![]),
    };
    let tu=method!="siFangBoOnly"&&tuyong;
    if tu{hg.extend(["坤","艮"]);fh.extend(["乾","兌"]);}
    Ok(json!({"hg":hg,"fh":fh,"quarter":q,"tuyong":tu}))
}
fn date_parts(date:&str)->Result<(i32,u32,u32),String>{
    let text=date.split_whitespace().next().unwrap_or("");
    let normalized=text.replace('/',"-");
    let fields=normalized.split('-').collect::<Vec<_>>();
    if fields.len()!=3||fields[0].len()!=4||
      !fields[0].chars().all(|c|c.is_ascii_digit()){
      return Err("河洛节气日期必须是 YYYY-MM-DD 或 YYYY/MM/DD".into());
    }
    let y:i32=fields[0].parse().map_err(|_|"河洛节气年份无效")?;
    let m:u32=fields[1].parse().map_err(|_|"河洛节气月份无效")?;
    let d:u32=fields[2].parse().map_err(|_|"河洛节气日期无效")?;
    if !(1801..=2398).contains(&y)||!(1..=12).contains(&m)||!(1..=31).contains(&d){
       return Err("河洛节气公历年或月日超出本次可靠计算范围".into());
    }
    let jd=ephemeris::julian_day(y,m,d,0.,true);
    let (actual_y,actual_m,actual_d,_)=ephemeris::reverse_julian_day(jd,true);
    if (actual_y,actual_m,actual_d)!=(y,m,d){
       return Err("河洛节气日期不是有效的公历日期".into());
    }
    Ok((y,m,d))
}
fn zone_hours(z:&Value)->Result<f64,String>{
    if z.is_null(){return Ok(8.);}
    if let Some(f)=z.as_f64(){
        if f.is_finite()&&(-14.0..=14.0).contains(&f){return Ok(f);}
        return Err("河洛节气时区须位于 -14 至 +14 小时".into());
    }
    let s=z.as_str().ok_or("河洛节气不支持此种时区格式")?.trim();
    if s.is_empty(){return Ok(8.);}
    if s=="UTC"||s=="Z"{return Ok(0.);}
    let sign=if s.starts_with('-'){-1.}else{1.};
    let body=s.trim_start_matches(['+','-']);
    let (hour,min)=if let Some((h,m))=body.split_once(':'){
        (h,m)
    }else if body.len()>=3 && body.chars().all(|c|c.is_ascii_digit()){
        let n=body.len()-2;
        (&body[..n],&body[n..])
    }else{(body,"0")};
    let h:f64=hour.parse().map_err(|_|"时区小时不是整数")?;
    let m:f64=min.parse().map_err(|_|"时区分钟不是整数")?;
    if !h.is_finite()||!m.is_finite()||h>14.||h<0.||m>=60.||m<0.||
       (h==14.&&m>0.){return Err("河洛时区不在有效范围".into());}
    Ok(sign*(h+m/60.))
}
fn terms_of_year(year:i32)->Result<Vec<(&'static str,f64)>,String>{
    static CACHE:OnceLock<Mutex<HashMap<i32,Vec<(&'static str,f64)>>>>=OnceLock::new();
    let cache=CACHE.get_or_init(||Mutex::new(HashMap::new()));
    if let Some(t)=cache.lock().map_err(|_|"节气缓存不可用")?.get(&year).cloned(){
        return Ok(t);
    }
    let out=traditional_solar_terms::compute_solar_terms(&json!({"year":year,"zone":8}))?;
    let rows=out["fenzhi"]["terms"].as_array().ok_or("瑞士星历返回的节气表缺失")?;
    if rows.len()!=24{return Err("瑞士星历二十四节气不全".into());}
    let list=rows.iter().enumerate().map(|(i,row)|{
        row["jd"].as_f64().map(|jd|(TERMS[i],jd))
            .ok_or_else(||format!("瑞士星历缺少第 {} 节气时刻",i+1))
    }).collect::<Result<Vec<_>,_>>()?;
    cache.lock().map_err(|_|"节气缓存不可用")?.insert(year,list.clone());
    Ok(list)
}
/// Converts a native ephemeris timestamp into original lunar-javascript's
/// "Beijing wall-clock JD" (both source and port use that for day arithmetic).
pub fn calculate(date:&str,zone:&Value,method:&str)->Result<Value,String>{
    let (year,month,day)=date_parts(date)?;
    let hours=zone_hours(zone)?;
    let shift=(8.-hours)*60.;
    let shift_mins=shift.round();
    // The original bjShiftMinutes rounds the number of minutes.
    let jd_beijing=ephemeris::julian_day(year,month,day,0.,true)+shift_mins/1440.;
    let end_local_utc=ephemeris::julian_day(year,month,day,0.,true)
        +1.-1./86400.-hours/24.;
    let mut all=Vec::with_capacity(72);
    for y in [year-1,year,year+1]{
        all.extend(terms_of_year(y)?);
    }
    let prev=all.iter().filter(|(_,jd)|*jd<=end_local_utc)
        .max_by(|a,b|a.1.total_cmp(&b.1))
        .ok_or("未找到出生当地日期的上一节气")?;
    // JS getJulianDay in Beijing-local wall-clock; the original source
    // compares it to the date's locally shifted Beijing midnight.
    let tuyong=all.iter().filter(|(name,_)|["立春","立夏","立秋","立冬"].contains(name))
       .any(|(_,jd)|{
           let diff=jd+8./24.-jd_beijing;
           diff>=0.&&diff<=18.
       });
    let jdprev_beijing=prev.1+8./24.;
    let days_in=((jd_beijing-jdprev_beijing).floor() as i64).max(0);
    let hou=((days_in/5+1).min(3)) as usize;
    let suffix=["初候","二候","三候"][hou-1];
    let mut result=huagong(prev.0,tuyong,method)?;
    result["term"]=json!(prev.0);
    result["hou"]=json!(hou);
    result["houLabel"]=json!(format!("{}{suffix}·{}後",prev.0,prev.0));
    Ok(result)
}
pub fn from_params(p:&Value)->Result<Value,String>{
    let date=p["date"].as_str().ok_or("河洛节气需要出生当地日期 date")?;
    let method=p["quHuaGong"].as_str().unwrap_or("tuWangKunGen");
    calculate(date,&p["zone"],method)
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn pure_original_68_quarter_and_tuyong_cases(){
   let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-solar-term-original-oracle.json")).unwrap();
   let cases=gold["pure"].as_array().unwrap();
   assert_eq!(cases.len(),68);
   for (i,c) in cases.iter().enumerate(){
       let got=huagong(c["term"].as_str().unwrap(),c["tu"].as_bool().unwrap(),c["method"].as_str().unwrap()).unwrap();
       assert_eq!(got,c["expected"],"real source pure solar huagong case {i}");
   }
 }
 #[test]
 fn source_date_9120_actual_astro_and_timezone_cases(){
   let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-solar-term-original-oracle.json")).unwrap();
   let cases=gold["cases"].as_array().unwrap();
   assert_eq!(cases.len(),9120);
   for (i,c) in cases.iter().enumerate(){
     let got=calculate(c["date"].as_str().unwrap(),&c["zone"],c["method"].as_str().unwrap())
         .unwrap_or_else(|e|panic!("Case {i} date {}: {e}",c["date"]));
     assert_eq!(got,c["expected"],"Original Helo JD/date/soil use case {i}: {}",c["date"]);
   }
 }
 #[test]
 fn real_rust_judgement_rpc_exact_57_combined_original_source_cases(){
    let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-solar-term-original-oracle.json"))
        .expect("Full real JS source golden");
    let joint=gold["joint"].as_array().expect("Original joint natal/terms/judge");
    assert_eq!(joint.len(),57);
    for (i,c) in joint.iter().enumerate(){
       let params=c["request"].clone();
       let rpc=crate::chart_rpc("shusuan/heluo-judgement",
           Some(json!({"params":params}))).unwrap_or_else(|e|panic!("source joint {i}: {e}"));
       assert_eq!(rpc["ResultCode"],0);
       assert_eq!(rpc["Result"]["solarTerm"],c["expected"]["solarTerm"],
          "Original solar term source joint case {i}");
       assert_eq!(rpc["Result"]["judgement"]["judge"],c["expected"]["judge"],
          "Original judgement source joint case {i}");
       assert_eq!(rpc["Result"]["completeShusuanReportAvailable"],false);
    }
 }
 #[test]
 fn explicit_huaghong_override_precedes_automatic_solar_term(){
    let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-solar-term-original-oracle.json")).unwrap();
    let mut req=gold["joint"][0]["request"].clone();
    let a=crate::chart_rpc("shusuan/heluo-judgement",
       Some(json!({"params":req}))).unwrap();
    req["hgOverride"]=json!({"hg":[],"fh":[]});
    let b=crate::chart_rpc("shusuan/heluo-judgement",
       Some(json!({"params":req}))).unwrap();
    assert_eq!(b["Result"]["judgement"]["judge"]["huagong"]["guas"],json!([]));
    assert_eq!(b["Result"]["judgement"]["judge"]["fanhua"]["guas"],json!([]));
    assert_ne!(a["Result"]["judgement"]["judge"]["huagong"]["guas"],
       b["Result"]["judgement"]["judge"]["huagong"]["guas"]);
    assert_eq!(a["Result"]["solarTerm"],b["Result"]["solarTerm"]);
 }
 #[test]
 fn formal_native_heluo_solar_rpc_and_invalid_requests(){
    let req=json!({"date":"2023-01-17","zone":"-08:00","quHuaGong":"tuWangKunGen"});
    let got=crate::chart_rpc("shusuan/heluo-solar-term",
       Some(json!({"params":req}))).unwrap();
    let direct=calculate("2023-01-17",&json!("-08:00"),"tuWangKunGen").unwrap();
    assert_eq!(got["Result"]["solarTerm"],direct);
    assert!(got["Result"]["solarTerm"]["tuyong"].as_bool().unwrap());
    assert_eq!(got["Result"]["completeShusuanReportAvailable"],false);
    for bad in [json!({}),json!({"date":"invalid"}),json!({"date":"2023-01-17","zone":"+25:00"})]{
       assert!(crate::chart_rpc("shusuan/heluo-solar-term",
           Some(json!({"params":bad}))).is_err());
    }
 } #[test]
 fn invalid_date_zone_and_method_are_rejected(){
   for (d,z,m) in [
     ("2026-02-30",json!("+08:00"),"tuWangKunGen"),
     ("2026-02-04",json!("+19:00"),"tuWangKunGen"),
     ("2026-02-04",json!("+08:00"),"unknown"),
     ("2026-02-04",json!({"invalid":"zone"}),"tuWangKunGen"),
   ]{
       assert!(calculate(d,&z,m).is_err());
   }
 }
}