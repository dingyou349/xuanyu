use serde_json::{json, Value};
use std::sync::OnceLock;
use crate::metaphysics_engine::{HEAVENLY_STEMS, EARTHLY_BRANCHES};

// Source: original StarQue src/utils/canpingLocal.js.
// This is the pure arithmetic and source corpus; no fake verse fallback.
const MONTH_DAY: [&str;12] = ["丑","子","亥","戌","酉","申","未","午","巳","辰","卯","寅"];
const ELEMENTS: [&str;30] = ["金","火","木","土","金","火","水","土","金","木","水","土","火","木","水","金","火","木","土","金","火","水","土","金","木","水","土","火","木","水"];
fn source_texts()->&'static Value {
    static CORPUS:OnceLock<Value>=OnceLock::new();
    CORPUS.get_or_init(||serde_json::from_str(include_str!("../test-data/shusuan-canping-original-texts.json"))
       .expect("Original StarQue canping source corpus is invalid JSON"))
}
fn text(v:&Value,key:&str)->String{v.get(key).and_then(Value::as_str).unwrap_or("").to_string()}
fn str_of<'a>(v:&'a Value,key:&str,default:&'a str)->&'a str{
    v.get(key).and_then(Value::as_str).unwrap_or(default)
}
fn int_of(v:&Value,key:&str,default:i64)->i64 {
    v.get(key).and_then(|x|x.as_i64().or_else(||x.as_str().and_then(|s|s.parse().ok()))).unwrap_or(default)
}
fn idx(list:&[&str], v:&str)->Result<usize,String> {
    list.iter().position(|x|*x==v).ok_or_else(||format!("无效的数算地支/天干参数: {v}"))
}
fn source_branch(i:i64)->String{
    EARTHLY_BRANCHES[(i-1).rem_euclid(12) as usize].into()
}
fn branch_index(b:&str)->Result<i64,String>{Ok(idx(&EARTHLY_BRANCHES,b)? as i64+1)}
fn split_branch(gz:&str)->&str{
    if gz.chars().count()==2 {gz.get(3..).unwrap_or("")} else {gz}
}
fn nayin_element(year:&str)->Result<&'static str,String>{
    let mut pair=None;
    for i in 0..60 {
        let gz=format!("{}{}",HEAVENLY_STEMS[i%10],EARTHLY_BRANCHES[i%12]);
        if gz==year {pair=Some(i/2);break;}
    }
    Ok(pair.map(|i|ELEMENTS[i]).unwrap_or(""))
}
fn compute_number(day:&str,hour:&str,element:&str)->Result<Value,String>{
    let dp=branch_index(day)?;
    let hb=branch_index(hour)?;
    let shun=(12+hb-dp).rem_euclid(12)+1;
    let ni=14-shun;
    let zi=dp+hb;
    let add=match element{"水"|"火"=>27,"土"=>50,_=>0};
    let pei=match element{"水"=>1,"火"=>2,"木"=>3,"金"=>4,"土"=>5,_=>0};
    let base=2000+zi+add+pei;
    Ok(json!({"shun":shun,"ni":ni,"ziRound":zi,
        "numShun":base+shun*100,"numNi":base+ni*100}))
}
fn lookup(el:&str, num:i64,kind:&str)->String{
    let key=num.to_string();
    let corpus=source_texts();
    let item=&corpus["parts"][el][&key][kind];
    if let Some(s)=item.as_str(){return s.into();}
    text(&corpus["special"][&key],"text")
}
fn verses(el:&str,info:&Value,kind:&str)->Value{
    let shun=info["numShun"].as_i64().unwrap();
    let ni=info["numNi"].as_i64().unwrap();
    json!({"numShun":shun,"numNi":ni,
        "textShun":lookup(el,shun,kind),"textNi":lookup(el,ni,kind)})
}
fn qiyun(lunar_month:i64,lunar_day:i64,rule:&str,qiyun_age:i64,injected:Option<&Value>)->Value {
    if let Some(bazi)=injected {
        return json!({"startAge":int_of(&bazi[0],"ageStart",1).max(1),
          "years":0,"months":0,"count":0,"usable":false,"baziSourced":true});
    }
    if rule=="mingGongOne"{
       return json!({"startAge":qiyun_age.max(1),"years":0,"months":0,"count":0,"usable":false});
    }
    if !(1..=12).contains(&lunar_month)||!(1..=30).contains(&lunar_day) {
        return json!({"startAge":1,"years":0,"months":0,"count":0,"usable":false});
    }
    let count=if lunar_month%2==1{31-lunar_day}else{lunar_day};
    let years=count/3;
    let rem=count%3;
    json!({"startAge":(years+if rem>0{1}else{0}).max(1),"years":years,
        "months":if rem==2{8}else if rem==1{4}else{0},"count":count,"usable":true})
}
fn sex(value:&Value)->(&'static str,bool) {
    let female=matches!(value,Value::Number(n) if n.as_i64()==Some(0))
      || matches!(value,Value::String(s) if s=="女"||s=="F"||s=="female");
    (if female{"female"}else{"male"},!female)
}
pub fn calculate(input:&Value)->Result<Value,String>{
    let year=str_of(input,"yearGz","");
    let month=str_of(input,"monthBranch","");
    let day=str_of(input,"dayBranch","");
    let hour=str_of(input,"hourBranch","");
    if year.chars().count()!=2 || idx(&HEAVENLY_STEMS,&year.chars().next().unwrap().to_string()).is_err(){
        return Err("邵子参评数需要有效的年柱 yearGz".into());
    }
    // Do not silently accept invented years or missing branches.
    let _=idx(&EARTHLY_BRANCHES,split_branch(year))?;
    let _=idx(&EARTHLY_BRANCHES,month)?;
    let _=idx(&EARTHLY_BRANCHES,day)?;
    let _=idx(&EARTHLY_BRANCHES,hour)?;
    let default=Value::String("男".into());
    let g=input.get("gender").unwrap_or(&default);
    let (kind,_male)=sex(g);
    let gender=str_of(input,"gender","男");
    let method=str_of(input,"method","ming");
    if method!="ming"&&method!="gu"{return Err("参评取法只支持 ming 或 gu".into());}
    let raw_rule=str_of(input,"dayunRule","mingGongQiyun");
    let rule=if ["mingGongQiyun","mingGongOne","baziStyle"].contains(&raw_rule) {raw_rule} else {"mingGongQiyun"};
    let dp=if method=="gu"{day.to_string()}else{
        MONTH_DAY[idx(&EARTHLY_BRANCHES,month)?].to_string()
    };
    let mao=branch_index("卯")?;
    let ming=source_branch(branch_index(&dp)?-(branch_index(hour)?-mao));
    let el=nayin_element(year)?;
    let part=format!("{el}部");
    let ben=compute_number(&dp,hour,el)?;
    let ben_verses=verses(el,&ben,kind);
    let qiyun_age=int_of(input,"qiyunAge",1).max(1);
    let bazi=input.get("baziYun").filter(|v|rule=="baziStyle"&&v.as_array().is_some_and(|a|!a.is_empty()&&a[0].get("branch").is_some_and(Value::is_string)));
    let q=qiyun(int_of(input,"lunarMonth",0),int_of(input,"lunarDay",0),rule,qiyun_age,bazi);
    let age=if q["usable"]==true || q["baziSourced"]==true {int_of(&q,"startAge",1)}else{qiyun_age};
    let mut dayun=vec![];
    let mut forward=true;
    let mut sourced=false;
    if let Some(source)=bazi {
        sourced=true;
        for (k,d) in source.as_array().unwrap().iter().take(9).enumerate(){
            let b=str_of(d,"branch","");
            let _=branch_index(b)?;
            let mut entry=json!({"index":k,"branch":b,"ganzi":str_of(d,"ganzi",""),
                "ageStart":d["ageStart"],"ageEnd":d["ageEnd"],"startYear":d["startYear"],"endYear":d["endYear"]});
            let numbers=compute_number(&dp,b,el)?;
            for (k,v) in numbers.as_object().unwrap(){entry[k]=v.clone();}
            entry["verses"]=verses(el,&numbers,"luck");
            dayun.push(entry);
        }
        if source.as_array().unwrap().len()>1{
          let a=str_of(&source[0],"branch","");
          let b=str_of(&source[1],"branch","");
          forward=branch_index(b)?==(branch_index(a)?%12)+1;
        }
    }else {
        if rule=="baziStyle"{
            let s=year.chars().next().unwrap().to_string();
            let yang=["甲","丙","戊","庚","壬"].contains(&s.as_str());
            forward=yang==(gender!="女");
        }
        let start=if rule=="baziStyle" {branch_index(month)?}else{branch_index(&ming)?};
        for k in 0..9i64 {
            let b=source_branch(if rule=="baziStyle"{
                start+if forward{k+1}else{-k-1}
            }else{start+k});
            let numbers=compute_number(&dp,&b,el)?;
            let mut entry=json!({"index":k,"branch":b,"ageStart":age+10*k,
                "ageEnd":age+10*k+9});
            for (key,v) in numbers.as_object().unwrap(){entry[key]=v.clone();}
            entry["verses"]=verses(el,&numbers,"luck");
            dayun.push(entry);
        }
    }
    let liunian=if let Some(v)=input.get("liunianBranch").and_then(Value::as_str).filter(|s|!s.is_empty()) {
        let branch=split_branch(v);
        let _=branch_index(branch)?;
        let cur=str_of(&dayun[0],"branch",&ming);
        let numbers=compute_number(branch,cur,el)?;
        let mut entry=json!({"taisuiBranch":branch,"dayunBranch":cur});
        for (key,v) in numbers.as_object().unwrap(){entry[key]=v.clone();}
        entry["verses"]=verses(el,&numbers,"luck");
        entry
    }else{Value::Null};
    let mut final_ben=ben;
    final_ben["verses"]=ben_verses;
    Ok(json!({"method":method,"gender":g,"element":el,"partName":part,
        "fourPillars":{"yearGz":year,"monthBranch":month,"dayBranch":day,"hourBranch":hour},
        "dayPalaceBranch":dp,"mingGong":ming,"kindMain":kind,"benming":final_ben,
        "dayun":dayun,"liunian":liunian,"qiyunAge":age,
        "dayunRule":rule,"dayunForward":forward,"qiyunDetail":q,"baziSourced":sourced}))
}
/// Birth-date entry: use the already source-aligned native lunar/Bazi
/// calendar, never the fixed 2003 example or a JS approximation.
pub fn calculate_chart(params:&Value)->Result<Value,String>{
    let mut parsed=params.clone();
    let source_pillars=if ["yearGz","monthBranch","dayBranch","hourBranch"]
       .iter().all(|k|params.get(*k).and_then(Value::as_str).is_some()) {
       Value::Null
    } else {
       let mut native_params=params.clone();
       if native_params.get("lat").is_none() {
           native_params["lat"]=params["latitude"].clone();
       }
       if native_params.get("lon").is_none() {
           native_params["lon"]=params["longitude"].clone();
       }
       // Original Bazi UI internally uses 0=female / 1=male, whereas
       // the mobile profile stores "female"/"male" strings.
       let is_female=matches!(params.get("gender"),Some(Value::String(v)) if v=="female"||v=="女"||v=="F")
          || params["gender"].as_i64()==Some(0);
       native_params["gender"]=json!(if is_female {0}else{1});
       let calendar=horosa_bazi::bazi_lunar::compute_ui_calendar(&native_params)?;
       if parsed.get("baziYun").is_none() && str_of(params,"dayunRule","mingGongQiyun")=="baziStyle" {
           let mut rows=vec![];
           if let Some(all)=calendar["yun"]["directions"].as_array() {
               for row in all.iter().skip(1).take(9){
                   let ganzi=str_of(row,"ganzi","");
                   let branch=split_branch(ganzi);
                   if !branch.is_empty(){
                       rows.push(json!({"branch":branch,"ganzi":ganzi,
                           "ageStart":row["startAge"],"ageEnd":row["endAge"],
                           "startYear":row["startYear"],"endYear":row["endYear"]}));
                   }
               }
           }
           if rows.len()!=9 {return Err("八字节气起运未返回完整九步大运，无法按星阙参评数验收".into());}
           parsed["baziYun"]=json!(rows);
       }
       let pillars=&calendar["pillars"];
       let year=str_of(pillars,"year","");
       let month=str_of(pillars,"month","");
       let day=str_of(pillars,"day","");
       let hour=str_of(pillars,"hour","");
       if year.chars().count()!=2 || month.chars().count()!=2
           || day.chars().count()!=2 || hour.chars().count()!=2 {
           return Err("本地 Rust 八字未能返回完整四柱，参评数不生成演示盘".into());
       }
       parsed["yearGz"]=json!(year);
       parsed["monthBranch"]=json!(split_branch(month));
       parsed["dayBranch"]=json!(split_branch(day));
       parsed["hourBranch"]=json!(split_branch(hour));
       // 参评诀按出生农历月日起运，与星阙档案挂载同口径。
       // 晚子时换日用于四柱，显式指定的农历月日仍优先。
       if params.get("lunarMonth").is_none() {
           parsed["lunarMonth"]=calendar["nongli"]["monthNum"].clone();
       }
       if params.get("lunarDay").is_none() {
           parsed["lunarDay"]=calendar["nongli"]["dayNum"].clone();
       }
       pillars.clone()
    };
    if parsed.get("method").is_none() {
        if let Some(method)=params.get("canpingMethod") { parsed["method"]=method.clone(); }
    }
    let mut result=calculate(&parsed)?;
    if source_pillars.is_object(){
        result["nativePillars"]=source_pillars;
    }
    Ok(result)
}
/// Exact Rust port of original canpingLocal.js::liunianSeries.
fn annual_from_calculated(base: &Value, options: &Value) -> Result<Value, String> {
    let birth_year = int_of(options, "birthYear", 0);
    let start_age = int_of(options, "startAge", 1);
    let end_age = int_of(options, "endAge", 120);
    let effective_start = int_of(base, "qiyunAge", 1);
    let dayun = base["dayun"].as_array().ok_or("参评本命未能算出原版大运序列")?;
    let element = str_of(base, "element", "");
    let day_branch = str_of(&base["fourPillars"], "dayBranch", "");
    let ming_gong = str_of(base, "mingGong", "");
    let count = end_age.saturating_sub(start_age).saturating_add(1);
    if count > 10_000 {
        return Err("参评流年区间过大，拒绝无限制生成".into());
    }
    let mut rows = Vec::with_capacity(count.max(0) as usize);
    for age in start_age..=end_age {
        let year = if birth_year == 0 { 0 } else {
            birth_year.checked_add(age).and_then(|sum| sum.checked_sub(1))
                .ok_or("参评流年公历年溢出")?
        };
        let (taisui, ganzhi) = if year == 0 {
            ("", String::new())
        } else {
            let branch = EARTHLY_BRANCHES[(year - 4).rem_euclid(12) as usize];
            let stem = HEAVENLY_STEMS[(year - 4).rem_euclid(10) as usize];
            (branch, format!("{stem}{branch}"))
        };
        // Original JS uses Math.floor((age - effectiveQiyunAge) / 10),
        // then clamps the slot, rather than trusting the caller's qiyunAge.
        let index = if dayun.is_empty() { 0 } else {
            age.saturating_sub(effective_start).div_euclid(10)
                .max(0).min(dayun.len() as i64 - 1) as usize
        };
        let slot = dayun.get(index);
        let branch = slot.map(|v|str_of(v,"branch",ming_gong)).unwrap_or(ming_gong);
        let range = slot.map(|v|format!("{}-{}", js_age(&v["ageStart"]), js_age(&v["ageEnd"])))
            .unwrap_or_else(||"1-10".to_string());
        let numbers = compute_number(if taisui.is_empty() { day_branch } else { taisui }, branch, element)?;
        let mut row = json!({
            "age":age, "year":year, "ganzhi":ganzhi, "taisuiBranch":taisui,
            "dayunBranch":branch, "dayunRange":range
        });
        for (key, value) in numbers.as_object().unwrap() { row[key] = value.clone(); }
        row["verses"] = verses(element, &numbers, "luck");
        rows.push(row);
    }
    Ok(json!({
        "element":base["element"], "partName":base["partName"], "dayun":base["dayun"],
        "rows":rows, "qiyunAge":base["qiyunAge"], "dayunRule":base["dayunRule"],
        "qiyunDetail":base["qiyunDetail"]
    }))
}

fn js_age(v: &Value) -> String {
    v.as_str().map(str::to_string).unwrap_or_else(||v.to_string())
}

/// Pure original four-pillar input, independently checked against the JS oracle.
pub fn liunian_series(input: &Value) -> Result<Value, String> {
    annual_from_calculated(&calculate(input)?, input)
}

/// Native birth profile entry, using the same Rust lunar/Bazi pillars as the natal chart.
pub fn calculate_series_chart(params: &Value) -> Result<Value, String> {
    annual_from_calculated(&calculate_chart(params)?, params)
}

#[cfg(test)]
mod tests {
 use super::*;
 #[test]
 fn source_original_annual_14_cases_full_json() {
     let golden: Value = serde_json::from_str(
         include_str!("../test-data/shusuan-canping-annual-source-oracle.json")
     ).unwrap();
     for (i, case) in golden["cases"].as_array().unwrap().iter().enumerate() {
         let actual = liunian_series(&case["request"]).unwrap();
         assert_eq!(actual, case["expected"], "original StarQue liunianSeries case #{i}");
     }
 }
 #[test]
 fn annual_birth_and_rpc_use_real_native_pillars() {
     let args = json!({"date":"1990-03-15","time":"14:23:00","zone":"+08:00",
       "latitude":31.2,"longitude":121.47,"gender":"female",
       "canpingMethod":"gu","dayunRule":"baziStyle","startAge":3,"endAge":7,
       "birthYear":1990});
     let direct = calculate_series_chart(&args).unwrap();
     assert_eq!(direct["rows"].as_array().unwrap().len(),5);
     assert_eq!(direct["rows"][0]["age"],json!(3));
     assert_eq!(direct["rows"][0]["year"],json!(1992));
     let routed=crate::chart_rpc("shusuan/canping-liunian-series",Some(args)).unwrap();
     assert_eq!(routed["ResultCode"],json!(0));
     assert_eq!(routed["Result"],direct);
 }
 #[test]
 fn late_zi_birth_lunar_qiyun_matches_reference_mount_for_natal_and_annual() {
     // 星阙档案挂载以冬月廿七推得 31 - 27 = 4 日，四柱仍按次日排。
     let args = json!({"date":"2026-01-15","time":"23:30:00","zone":"+08:00",
       "lon":120,"lat":30,"gender":0,"timeAlg":1,
       "after23NewDay":1,"lateZiHourUseNextDay":1,"canpingMethod":"gu",
       "dayunRule":"mingGongQiyun","birthYear":2025,"startAge":11,"endAge":12});
     let natal = calculate_chart(&args).unwrap();
     assert_eq!(natal["nativePillars"], json!({"year":"乙巳","month":"己丑","day":"庚寅","hour":"丙子"}));
     assert_eq!(natal["qiyunDetail"], json!({"startAge":2,"years":1,"months":4,"count":4,"usable":true}));
     assert_eq!(natal["dayun"][0]["branch"], "巳");
     assert_eq!(natal["dayun"][0]["ageStart"], 2);
     assert_eq!(natal["dayun"][0]["ageEnd"], 11);

     let annual = calculate_series_chart(&args).unwrap();
     assert_eq!(annual["qiyunDetail"], natal["qiyunDetail"]);
     assert_eq!(annual["dayun"], natal["dayun"]);
     let last = &annual["rows"][0];
     assert_eq!(last["year"], 2035);
     assert_eq!(last["dayunBranch"], "巳");
     assert_eq!(last["dayunRange"], "2-11");
     assert_eq!(last["numShun"], 2339);
     assert_eq!(last["numNi"], 3139);
     let next = &annual["rows"][1];
     assert_eq!(next["dayunBranch"], "午");
     assert_eq!(next["dayunRange"], "12-21");
 }
 #[test]
 fn late_zi_birth_lunar_qiyun_keeps_birth_month_and_allows_explicit_override() {
     // 农历七月廿九与八月初一的推运方向不同。
     let mut args = json!({"date":"2026-09-10","time":"23:30:00","zone":"+08:00",
       "lon":113.0,"lat":23.0,"gender":"male","timeAlg":1,
       "after23NewDay":1,"lateZiHourUseNextDay":1,"canpingMethod":"ming",
       "dayunRule":"mingGongQiyun"});
     let shifted = calculate_chart(&args).unwrap();
     assert_eq!(shifted["qiyunDetail"], json!({"startAge":1,"years":0,"months":8,"count":2,"usable":true}));
     args["after23NewDay"] = json!(0);
     let civil = calculate_chart(&args).unwrap();
     assert_ne!(shifted["nativePillars"]["day"], civil["nativePillars"]["day"]);
     assert_eq!(shifted["qiyunDetail"], civil["qiyunDetail"]);
     args["after23NewDay"] = json!(1);
     args["time"] = json!("12:30:00");
     assert_eq!(calculate_chart(&args).unwrap()["qiyunDetail"], civil["qiyunDetail"]);
     args["time"] = json!("23:30:00");
     args["lunarMonth"] = json!(8);
     args["lunarDay"] = json!(1);
     assert_eq!(calculate_chart(&args).unwrap()["qiyunDetail"],
         json!({"startAge":1,"years":0,"months":4,"count":1,"usable":true}));
 }
 #[test]
 fn chart_date_routes_via_real_native_lunar_pillars_and_never_uses_example() {
    let profile=json!({"date":"2003-11-28","time":"16:30:25","zone":"+08:00",
      "latitude":28.6614,"longitude":121.4286,"gender":"male",
      "canpingMethod":"ming","dayunRule":"mingGongQiyun"});
    let actual=calculate_chart(&profile).unwrap();
    assert!(actual["benming"]["numShun"].as_i64().unwrap()>2000);
    assert_eq!(actual["method"],json!("ming"));
    let pillars=&actual["nativePillars"];
    assert_eq!(actual["fourPillars"]["yearGz"],pillars["year"]);
    let month=pillars["month"].as_str().unwrap().chars().nth(1).unwrap().to_string();
    assert_eq!(actual["fourPillars"]["monthBranch"],json!(month));
    let mut changed=profile.clone();
    changed["date"]=json!("1990-03-15");
    let other=calculate_chart(&changed).unwrap();
    assert_ne!(actual["nativePillars"]["year"],other["nativePillars"]["year"]);
    changed["canpingMethod"]=json!("gu");
    let gu=calculate_chart(&changed).unwrap();
    assert_eq!(gu["method"],json!("gu"));
    assert_eq!(gu["dayPalaceBranch"],gu["fourPillars"]["dayBranch"]);
    assert_eq!(gu["nativePillars"],other["nativePillars"]);
 }
 #[test]
 fn canping_natal_chart_rpc_routes_real_birth_and_method_changes() {
    assert!(crate::supports_chart_rpc("shusuan/canping"));
    let mut request=json!({"date":"1990-03-15","time":"14:23:00","zone":"+08:00",
      "latitude":31.2,"longitude":121.47,"gender":"female",
      "canpingMethod":"gu","dayunRule":"baziStyle"});
    let routed=crate::chart_rpc("shusuan/canping",Some(json!({"params":request}))).unwrap();
    assert_eq!(routed["ResultCode"],0);
    assert_eq!(routed["Result"],calculate_chart(&request).unwrap());
    assert_eq!(routed["Result"]["method"],"gu");
    assert_eq!(routed["Result"]["dayunRule"],"baziStyle");
    assert_eq!(routed["Result"]["kindMain"],"female");
    request["canpingMethod"]=json!("ming");
    let changed=crate::chart_rpc("shusuan/canping",Some(request.clone())).unwrap();
    assert_eq!(changed["Result"]["method"],"ming");
    assert_eq!(changed["Result"]["nativePillars"],routed["Result"]["nativePillars"]);
    request["date"]=json!("2003-11-28");
    let born_other=crate::chart_rpc("shusuan/canping",Some(request)).unwrap();
    assert_ne!(born_other["Result"]["nativePillars"],routed["Result"]["nativePillars"]);
 }
 // Local envelope adapter: the old shell test called Tauri `calculate_chart`
 // for the canping kind. The crate only owns canping; the desktop router test
 // for the remaining kinds now lives in `web/src-tauri/src/lib.rs` so this
 // crate never depends on the contract/desktop routing layers.
 fn shell_calculate_chart(kind:String,_name:String,params:Value)->Result<Value,String>{
    if kind=="canping" {
       Ok(json!({"result":super::calculate_chart(&params)?}))
    } else {
       Err(format!("Unsupported native chart kind {kind}"))
    }
 }
 #[test]
 fn canping_bazi_source_luck_and_gender_are_real_in_birth_mode() {
    let args=json!({"date":"1990-03-15","time":"14:23:00","zone":"+08:00",
       "latitude":31.2,"longitude":121.47,"gender":"female",
       "canpingMethod":"gu","dayunRule":"baziStyle"});
    let calc=shell_calculate_chart("canping".into(),"女命八字同源大运".into(),args).unwrap();
    let result=&calc["result"];
    assert_eq!(result["method"],json!("gu"));
    assert_eq!(result["kindMain"],json!("female"));
    assert_eq!(result["dayunRule"],json!("baziStyle"));
    assert_eq!(result["baziSourced"],json!(true));
    assert_eq!(result["dayun"].as_array().unwrap().len(),9);
    assert!(result["dayun"][0]["ganzi"].is_string());
    assert_eq!(result["dayun"][0]["ageStart"],result["qiyunAge"]);
    assert_eq!(result["dayPalaceBranch"],result["fourPillars"]["dayBranch"]);
 } #[test]
 fn source_original_100_cases_full_json(){
    let golden:Value=serde_json::from_str(include_str!("../test-data/shusuan-canping-source-oracle.json")).unwrap();
    for (i,c) in golden["cases"].as_array().unwrap().iter().enumerate(){
        let got=calculate(&c["request"]).unwrap();
        assert_eq!(got,c["expected"],"Original 星阙 case #{i}: {:?}",c["request"]);
    }
 }
}
