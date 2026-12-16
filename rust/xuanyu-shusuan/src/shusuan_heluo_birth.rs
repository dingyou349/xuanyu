//! 河洛理数出生时刻入口：复用与星阙 baziLunarLocal.js 原版逐字段对验的 Rust lunar-javascript 内核。
//! No hand-written sexagenary approximations or fixed birth-to-pillars lookups.
use serde_json::{json,Value};
use std::sync::OnceLock;
static ORIGINAL_NAYIN_SOURCE:OnceLock<Value>=OnceLock::new();
fn original_year_nayin(year_pillar:&str)->Result<(&'static str,&'static str),String>{
    let table=ORIGINAL_NAYIN_SOURCE.get_or_init(||serde_json::from_str(
        include_str!("../test-data/shusuan-heluo-year-nayin-original-source.json")
    ).expect("60 original StarQue baziLunarLocal.js LunarUtil.NAYIN table"));
    let entry=table["entries"].as_array().ok_or("原版六十纳音真值表缺失")?
       .iter().find(|v|v["yearPillar"].as_str()==Some(year_pillar))
       .ok_or_else(||format!("原版年柱纳音缺失 {year_pillar}"))?;
    let text=entry["nayin"].as_str().ok_or("原版年纳音字符串缺失")?;
    let elem=entry["element"].as_str().ok_or("原版纳音五行缺失")?;
    if !["金","木","水","火","土"].contains(&elem)||!text.ends_with(elem){
       return Err("原版六十甲子纳音数据损坏".into());
    }
    Ok((text,elem))
}
#[path="shusuan_heluo_snapshot.rs"]
mod snapshot;

fn birth_request(params:&Value)->Result<(),String>{
    for name in ["date","time","zone"]{
        if params.get(name).is_none()||params[name].is_null()
            ||params[name].as_str()==Some(""){
            return Err(format!("河洛原生四柱需要明确提供出生 {name}"));
        }
    }
    // In the original JS zone parser "UTC"/"Z" silently fell back to Beijing.
    // Never claim UTC while applying +8 hours in this dedicated new interface.
    if matches!(params["zone"].as_str(),Some("UTC"|"Z")){
        return Err("河洛出生 UTC 零时区请输入 +00:00，避免沿用旧版默认为北京时间".into());
    }
    let (Some(date),Some(time))=(params["date"].as_str(),params["time"].as_str())
    else{return Err("河洛出生 date/time 必须为字符串".into())};
    if !date.contains('-')||time.split(':').count()!=3{
        return Err("河洛出生日期应为 YYYY-MM-DD，时间应为 HH:mm:ss".into());
    }
    let alg=params.get("timeAlg").and_then(Value::as_i64).unwrap_or(1);
    if ![0,1,3].contains(&alg){
        return Err("河洛出生时间取法仅支持 0真太阳时、1钟表时、3平太阳时".into());
    }
    if (alg==0||alg==3)
        &&params.get("lon").filter(|v|!v.is_null()&&v.as_str()!=Some("")).is_none()
        &&params.get("gpsLon").filter(|v|!v.is_null()&&v.as_str()!=Some("")).is_none(){
        return Err("真太阳时或平太阳时需要出生经度 lon/gpsLon，禁止静默回退到钟表时".into());
    }
    let sex=params["gender"].as_i64().ok_or("河洛性别必须是 0 女 / 1 男")?;
    if sex!=0&&sex!=1{return Err("河洛性别仅支持 0 女 / 1 男".into());}
    for name in ["after23NewDay","lateZiHourUseNextDay"]{
        if let Some(v)=params.get(name){
            if !v.is_null()&&!matches!(v,Value::Bool(_))
                &&v.as_i64()!=Some(0)&&v.as_i64()!=Some(1)
                &&v.as_str()!=Some("0")&&v.as_str()!=Some("1"){
                return Err(format!("河洛出生分歧参数 {name} 只支持 0/1"));
            }
        }
    }
    Ok(())
}
pub fn derive(params:&Value)->Result<Value,String>{
    birth_request(params)?;
    let calc=xuanyu_bazi::bazi_lunar::compute_ui_calendar(params)?;
    let pillars=&calc["pillars"];
    for key in ["year","month","day","hour"]{
        let text=pillars[key].as_str().ok_or_else(||format!("原生八字缺失{key}干支"))?;
        if text.chars().count()!=2{
            return Err(format!("原生八字{key}干支不合法"));
        }
    }
    Ok(json!({
        "fourPillars":pillars,
        "rawParts":calc["rawParts"],
        "apparentParts":calc["apparentParts"],
        "nongli":calc["nongli"],
        "dayPillarShift":calc["dayPillarShift"],
        "lateZiHourUseNextDay":calc["lateZiHourUseNextDay"],
        "source":"native StarQue baziLunarLocal exact calendar"
    }))
}
/// Native solar-term precision is offered only with explicit canonical
/// numeric UTC offsets; legacy JS recognizes prefix values with junk suffix.
fn canonical_date(date:&Value)->bool{
    let Some(s)=date.as_str()else{return false;};
    let b=s.as_bytes();
    b.len()==10&&b[4]==b'-'&&b[7]==b'-'&&
        [0usize,1,2,3,5,6,8,9].iter().all(|i|b[*i].is_ascii_digit())
}
fn canonical_zone(zone:&Value)->bool{
    let Some(s)=zone.as_str()else{return false;};
    let b=s.as_bytes();
    if b.len()!=6||!matches!(b[0],b'+'|b'-')||b[3]!=b':'||
       ![1,2,4,5].iter().all(|i|b[*i].is_ascii_digit()){return false;}
    let h=(b[1]-b'0')*10+b[2]-b'0';
    let m=(b[4]-b'0')*10+b[5]-b'0';
    h<=14&&m<60&&(h<14||m==0)
}
/// Read a selected Gregorian wall-clock DATE from the source-exact original
/// lunar-javascript native kernel. This is display-only calendar metadata,
/// NOT a fabricated correspondence between Gregorian dates and HeLuo's
/// original twelve branch months / 5×6 schematic days.
pub fn inspect_lunar_date(date:&str,zone:&Value)->Result<Value,String>{
    if !canonical_date(&json!(date)){return Err("河洛日历查询公历日期应为 YYYY-MM-DD".into());}
    chrono::NaiveDate::parse_from_str(date,"%Y-%m-%d")
        .map_err(|_|"河洛日历查询不存在这个真实公历日期")?;
    if !canonical_zone(zone){return Err("河洛日历查询时区必须为明确的 ±HH:MM".into());}
    // Noon is intentional: the Gregorian DATE (not a natal Zi-hour) is queried.
    // It must not inherit after23NewDay / true-solar time / southern month rules.
    let calendar=xuanyu_bazi::bazi_lunar::compute_ui_calendar(&json!({
        "date":date,"time":"12:00:00","zone":zone,
        "gender":1,"timeAlg":1,"after23NewDay":0,
        "lateZiHourUseNextDay":0,"southMonth":"none"
    }))?;
    let lunar=&calendar["lunar"];
    let lunar_year=lunar["year"].as_i64().ok_or("原版农历年不可用")?;
    let lunar_month=lunar["month"].as_i64().ok_or("原版农历月不可用")?;
    let lunar_day=lunar["day"].as_i64().ok_or("原版农历日不可用")?;
    let year_data=xuanyu_bazi::bazi_lunar::compute_lunar_year(
        i32::try_from(lunar_year).map_err(|_|"农历年超出 Rust 原版年域")?
    )?;
    let months=year_data["months"].as_array().ok_or("原版农历月份表不存在")?;
    let month_row=months.iter().find(|row|
        row["year"].as_i64()==Some(lunar_year) &&
        row["month"].as_i64()==Some(lunar_month)
    ).ok_or("未找到与源原版农历年月相同的真实大小月")?;
    let days=month_row["dayCount"].as_i64().ok_or("原版农历月没有大小月天数")?;
    if !(29..=30).contains(&days)||lunar_day<1||lunar_day>days{
        return Err("农历日期超出原始大小月长度，不能冒充真实日期".into());
    }
    Ok(json!({
       "gregorianDate":date,"zone":zone,
       "lunarYear":lunar_year,"lunarMonth":lunar_month,
       "lunarDay":lunar_day,"isLeap":lunar_month<0,
       "monthLength":days,"isSmallMonth":days==29,
       "lunarYearText":calendar["nongli"]["year"],
       "lunarMonthText":calendar["nongli"]["month"],
       "lunarDayText":calendar["nongli"]["day"],
       "source":"native original lunar-javascript 1.7.7",
       "heLuoIndexMapped":false
    }))
}
/// Exact port of StarQue utils/ganzhiYearBase.js: the HeLuo birth-year
/// anchor follows the year-pillar solar-term boundary, not January 1.
fn ganzhi_year_base(approx:i64,year_pillar:&str)->i64{
    const GAN:[&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
    const ZHI:[&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
    if approx==0{return 0;}
    for delta in [0i64,-1,1]{
        let candidate=approx+delta;
        let gz=format!("{}{}",GAN[(candidate-4).rem_euclid(10) as usize],
            ZHI[(candidate-4).rem_euclid(12) as usize]);
        if gz==year_pillar{return candidate;}
    }
    approx
}
pub fn calculate(params:&Value)->Result<Value,String>{
    let mut birth=derive(params)?;
    let raw=&birth["rawParts"];
    let year=raw["year"].as_i64().ok_or("原生出生年月未返回年份")?;
    let pillars=birth["fourPillars"].clone();
    let month=pillars["month"].as_str().ok_or("缺少月柱")?;
    let hour=pillars["hour"].as_str().ok_or("缺少时柱")?;
    let mz=month.chars().nth(1).ok_or("月柱地支不存在")?.to_string();
    let hz=hour.chars().nth(1).ok_or("时柱地支不存在")?.to_string();
    let solar_year_base=ganzhi_year_base(year,
        pillars["year"].as_str().ok_or("缺少年柱干支")?);
    birth["ganzhiYearBase"]=json!(solar_year_base);
    // StarQue HeLuoMain.getModel uses fc.year.naying (full original
    // year-column NaYin) and extracts its last character for 本位判断.
    let (year_nayin,year_element)=original_year_nayin(
       pillars["year"].as_str().ok_or("生年干支缺失")?)?;
    birth["yearNaYin"]=json!(year_nayin);
    birth["yearNaYinElement"]=json!(year_element);
    let sex=params["gender"].as_i64().ok_or("需要明确性别")?;
    let mut native=params.clone();
    native["fourPillars"]=pillars.clone();
    native["birthYear"]=json!(solar_year_base);
    native["monthZhi"]=json!(mz);
    native["hourZhi"]=json!(hz);
    native["gender"]=json!(if sex==1{"男"}else{"女"});
    // Recalculate the complete selected period from *derived* original Bazi.
    // A caller-supplied fourPillars or birthYear must never override these values.
    let full=crate::shusuan_heluo::calculate_selected(&native)?;
    let texts=crate::shusuan_heluo::selected_original_texts(&full["selected"])?;
    // StarQue original 24-terms Huagong & 命运篇 must be derived
    // from this same original Bazi + Helo chart, never client-only guesses.
    // The native Swiss solar-term port was source-exact verified for
    // 1801..=2398; outside this range expose explicit unavailable state.
    let (solar_term,judgement,analysis_status)=if (1801..=2398).contains(&year) && canonical_date(&native["date"]) && canonical_zone(&native["zone"]){
        let st=crate::shusuan_heluo_solar_term::from_params(&native)?;
        let override_rules=if let Some(user)=native.get("hgOverride"){
            user.clone()
        }else{
            json!({"hg":st["hg"],"fh":st["fh"]})
        };
        let ages=full["daYun"]["all"].as_array().ok_or("缺少河洛原生十二大限")?;
        let segments=[0usize,3,6].iter().map(|i|
            ages.get(*i).ok_or("河洛起命缺少判断大限").map(|x|x["lines"].clone())
        ).collect::<Result<Vec<_>,_>>()?;
        let jreq=json!({
            "chart":full["reading"],"fourPillars":pillars,
            "monthZhi":mz,"override":override_rules,
            "opts":native.get("judgementOptions").unwrap_or(&Value::Null),
            "birthYear":solar_year_base,
            "jiOpts":native.get("jiNianOptions").unwrap_or(&Value::Null),
            "segments":segments
        });
        let mut j=crate::shusuan_heluo_judgement::calculate(&jreq)?;
        // Actual HeLuoMain source recomputes chartExtras with both the
        // original year naying element and solar-term sanhou. Never preserve
        // the earlier empty-nayin snapshot fallback as successful completeness.
        let mut extras_options=native.get("judgementOptions").cloned()
            .filter(Value::is_object).unwrap_or_else(||json!({}));
        extras_options["nayin"]=json!(year_element);
        extras_options["sanhou"]=st["houLabel"].clone();
        j["extras"]=crate::shusuan_heluo_judgement::extras(
            &full["reading"],&mz,&j["judge"],&extras_options)?;
        (st,j,"verified")
    }else{
        (Value::Null,Value::Null,if !(1801..=2398).contains(&year){"outside_verified_solar_term_range_1801_2398"}else if !canonical_date(&native["date"]){"unsupported_nonstandard_birth_date"}else{"unsupported_nonstandard_zone"})
    };
    // Only publish a FULL original snapshot when the original seasonal
    // judgement was actually computed. No placeholder or demo successes.
    let report=if analysis_status=="verified"{
        let mut detail_extras=judgement["extras"].clone();
        detail_extras["sanhou"]=solar_term["houLabel"].clone();
        let report_extra=json!({
            "season":judgement["extras"]["season"],
            "opts":native.get("opts").unwrap_or(&Value::Null),
            "detail":{"fourPillars":pillars,"monthZhi":mz,
              "st":solar_term,"nayin":year_nayin,"birthYear":solar_year_base,
              "extras":detail_extras}
        });
        Some(snapshot::build(&full["reading"],&judgement,&full["daYun"],&report_extra)?)
    }else{None};
    let lunar_inspection=if let Some(selected)=params.get("inspectionDate"){
        let gregorian=selected.as_str().ok_or("农历查询日期必须是 YYYY-MM-DD 字符串")?;
        inspect_lunar_date(gregorian,&params["zone"])?
    }else{
        Value::Null
    };
    Ok(json!({
        "birth":birth,"lunarInspection":lunar_inspection,
        "solarTerm":solar_term,"judgement":judgement,"analysisStatus":analysis_status,
        "originalFullSnapshot":report,
        "reading":full["reading"],"daYun":full["daYun"],
        "selected":full["selected"],"texts":texts,
        "completeShusuanReportAvailable":false
    }))
}
#[cfg(test)]
mod tests{
 use super::*;

 fn recorded_birth(params: &Value) -> Value {
     let mut request = params.clone();
     // The captured baziLunarLocal.js generation used Exact2 for the day and
     // the next-day hour when the switches were omitted. Replay that input.
     if request["after23NewDay"].is_null() {
         request["after23NewDay"] = json!(0);
     }
     if request["lateZiHourUseNextDay"].is_null() {
         request["lateZiHourUseNextDay"] = json!(1);
     }
     request
 }

 #[test]
 fn original_135_real_civil_lunar_dates_month_lengths_and_leap_months(){
     // Generated independently by executing lunar-javascript pinned source,
     // never using Rust outputs. Does not claim native HeLuo date indexing.
     let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-lunar-civil-original-oracle.json"))
         .expect("Pinned original lunar-javascript civil date oracle");
     let cases=gold["cases"].as_array().unwrap();
     assert_eq!(cases.len(),135);
     let mut leap=0;let mut small=0;
     for (i,c) in cases.iter().enumerate(){
         let got=inspect_lunar_date(c["date"].as_str().unwrap(),&json!("+08:00"))
            .unwrap_or_else(|e|panic!("Civil lunar original day {i}: {e}"));
         for field in ["gregorianDate","lunarYear","lunarMonth","lunarDay","isLeap",
           "monthLength","isSmallMonth","lunarYearText","lunarMonthText",
           "lunarDayText","heLuoIndexMapped"]{
             assert_eq!(got[field],c["expected"][field],
               "Original source lunar-javascript day {i} field {field}");
         }
         if got["isLeap"]==true{leap+=1;}
         if got["isSmallMonth"]==true{small+=1;}
     }
     assert_eq!(leap,33);
     assert!(small>=41);
 }
 #[test]
 fn helo_civil_calendar_inspection_never_mutates_original_selected_day(){
     let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-birth-original-oracle.json")).unwrap();
     let sample=recorded_birth(&oracle["cases"][9]["request"]);
     let baseline=calculate(&sample).unwrap();
     for date in ["2023-03-21","2023-03-22","2023-04-19","2023-04-20"]{
         let mut request=sample.clone();
         request["inspectionDate"]=json!(date);
         let got=calculate(&request).unwrap();
         assert_eq!(got["selected"],baseline["selected"],
            "Civil day may never remap 5×6 original HeLuo days");
         assert_eq!(got["reading"],baseline["reading"]);
         assert_eq!(got["judgement"],baseline["judgement"]);
         assert_eq!(got["solarTerm"],baseline["solarTerm"]);
         assert_eq!(got["lunarInspection"]["gregorianDate"],date);
         assert_eq!(got["lunarInspection"]["heLuoIndexMapped"],false);
     }
     for (date,zone) in [
        ("2023-02-30",json!("+08:00")),
        ("2023-03-22",json!("UTC")),
        ("2023-03-22",json!("+15:00")),
        ("random",json!("+08:00"))
     ]{
        assert!(inspect_lunar_date(date,&zone).is_err(),
          "Cannot output a fabricated calendar date");
     }
 }
 #[test]
 fn original_958_bazi_source_birth_pillars_exact(){
    // The current source capture uses the same 958 inputs with the updated
    // civil-calendar correction and day-boundary defaults.
    let oracle:Value=serde_json::from_str(include_str!(
        "../../../web/src-tauri/test-data/bazi-lunar-current-source-oracle.json"
    )).expect("Current 星阙 baziLunarLocal.js 958 independent cases");
    let cases=oracle["cases"].as_array().unwrap();
    assert_eq!(cases.len(),958);
    let mut checked=0;
    for (i,c) in cases.iter().enumerate(){
        let params=&c["params"];
        if params["date"].as_str().is_none()||params["time"].as_str().is_none()
           ||params["zone"].is_null()||params["gender"].as_i64().is_none()
           ||c["expected"]["pillars"].is_null(){continue;}
        // The source accepts malformed/partial legacy clock strings; the
        // new UI contract requires explicit HH:mm:ss, never silent 00 defaults.
        let date=params["date"].as_str().unwrap_or("");
        let time=params["time"].as_str().unwrap_or("");
        if date.len()!=10||date.split('-').count()!=3
           ||time.len()!=8||time.split(':').count()!=3{continue;}
        // The original date parser silently maps "UTC"/"Z" to +08:00.
        // This strict native birth entry refuses ambiguous textual UTC.
        if matches!(params["zone"].as_str(),Some("UTC"|"Z")){continue;}
        let alg=params["timeAlg"].as_i64().unwrap_or(1);
        if ![0,1,3].contains(&alg){continue;}
        // The dedicated birth RPC intentionally rejects malformed/nonbinary
        // hour-switch fields, unlike the source JS's permissive legacy coercion.
        let binary=|key:&str|match params.get(key) {
           None|Some(Value::Null)=>true,
           Some(Value::Bool(_))=>true,
           Some(v)=>v.as_i64()==Some(0)||v.as_i64()==Some(1)
             ||v.as_str()==Some("0")||v.as_str()==Some("1"),
        };
        if !binary("after23NewDay")||!binary("lateZiHourUseNextDay"){continue;}
        if (alg==0||alg==3)
            && params.get("lon").filter(|v|!v.is_null()&&v.as_str()!=Some("")).is_none()
            && params.get("gpsLon").filter(|v|!v.is_null()&&v.as_str()!=Some("")).is_none(){continue;}
        let got=derive(params).unwrap_or_else(|e|panic!("StarQue bazi source {i}: {e}"));
        assert_eq!(got["fourPillars"],c["expected"]["pillars"],"Original StarQue four pillars case {i}");
                for name in ["rawParts","apparentParts"]{
           for field in ["year","month","day","hour","minute","second"]{
               let lhs=got[name][field].as_f64().unwrap();
               let rhs=c["expected"][name][field].as_f64().unwrap();
               assert!((lhs-rhs).abs()<1e-9,
                  "Original source case {i}: {name}.{field} real {lhs} expected {rhs}");
           }
        }
        checked+=1;
    }
    println!("Original full Bazi four pillar source cases passing stricter birth contract: {checked}");
    assert!(checked>100,"Bazi source corpus accidentally skipped: {checked}");
 }
 #[test]
 fn original_bazi_to_heluo_selected_chain_exact(){
    let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-birth-original-oracle.json"))
       .expect("Source Bazi four pillars + independent original Helo JavaScript selected results");
    let cases=gold["cases"].as_array().unwrap();
    assert!(cases.len()>=36);
    for (i,c) in cases.iter().enumerate(){
        let got=calculate(&recorded_birth(&c["request"]))
            .unwrap_or_else(|e|panic!("Original joint birth case {i}: {e}"));
        assert_eq!(got["birth"]["fourPillars"],c["expected"]["fourPillars"],"Four pillars case {i}");
        assert_eq!(got["birth"]["yearNaYin"],c["sourceYearNaYin"],
            "Original baziLunarLocal.js fc.year.naying exact full string {i}");
        assert_eq!(got["birth"]["yearNaYinElement"],
            c["sourceYearNaYin"].as_str().unwrap().chars().last().unwrap().to_string(),
            "Original baziLunarLocal.js full year NaYin last element {i}");
        assert_eq!(got["birth"]["ganzhiYearBase"],c["sourceGanzhiYearBase"],
            "Original 星阙 ganzhiYearBase.js source year anchor case {i}");
        assert_eq!(got["daYun"]["all"][0]["yearStart"],
            c["expected"]["daYun"]["all"][0]["yearStart"],
            "First original annual chart uses exact Ganzhi solar year case {i}");
        if [110usize,111,112,485,486,487].contains(&c["baziOracleIndex"].as_u64().unwrap_or(u64::MAX).try_into().unwrap_or(usize::MAX)){
            assert_eq!(got["birth"]["yearNaYin"],c["sourceYearNaYin"],
            "Original baziLunarLocal.js fc.year.naying exact full string {i}");
        assert_eq!(got["birth"]["yearNaYinElement"],
            c["sourceYearNaYin"].as_str().unwrap().chars().last().unwrap().to_string(),
            "Original baziLunarLocal.js full year NaYin last element {i}");
        assert_eq!(got["birth"]["ganzhiYearBase"],c["sourceGanzhiYearBase"],
                "Real original 立春 year-crossing regression case {i}");
        }
        assert_eq!(got["reading"],c["expected"]["reading"],"Original Heluo natal case {i}");
        assert_eq!(got["selected"],c["expected"]["selected"],"Original Heluo selected case {i}");
        assert_eq!(got["solarTerm"],c["expected"]["solarTerm"],
           "Original StarQue original-local-day solar terms case {i}");
        assert_eq!(got["judgement"],c["expected"]["judgement"],
           "Original 11-field judgement/土用/十吉/命格/三段大限 case {i}");
        assert_eq!(got["analysisStatus"],c["expected"]["analysisStatus"],
           "Original supported solar range case {i}");
        assert_eq!(got["completeShusuanReportAvailable"],false);
    }
 }
 #[test]
 fn full_birth_to_solar_judgement_original_both_chemical_schools(){
    let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-birth-original-oracle.json"))
       .expect("Original JS source four pillar + 2 化工 variants golden");
    let mut verified=0;let mut soil=0;
    for (i,c) in oracle["cases"].as_array().unwrap().iter().enumerate(){
       if c["expected"]["analysisStatus"]!="verified"{
          assert!(c["expected"]["alternate"].is_null());continue;
       }
       let mut req=recorded_birth(&c["request"]);
       req["quHuaGong"]=json!("siFangBoOnly");
       let actual=calculate(&req).unwrap_or_else(|e|panic!("Original alternate 化工 case {i}: {e}"));
       let alt=&c["expected"]["alternate"];
       assert_eq!(actual["analysisStatus"],"verified");
       assert_eq!(actual["solarTerm"],alt["solarTerm"],"Original strict 四方仅取化工 case {i}");
       assert_eq!(actual["judgement"]["judge"],alt["judge"],"Original alternate judge case {i}");
       assert_eq!(actual["judgement"]["mingGe"],alt["mingGe"],"Original alternate mingGe case {i}");
       assert_eq!(actual["judgement"]["shiJi"],alt["shiJi"],"Original alternate shiJi case {i}");
       if c["expected"]["solarTerm"]["tuyong"]==true{
          assert_eq!(actual["solarTerm"]["tuyong"],false);
          soil+=1;
       }
       verified+=1;
    }
    assert_eq!(verified,56,"Every original source supported birth was checked, including 春界");
    assert_eq!(soil,19,"Original 土用 cases including corrected 节气立春 were exercised");
 }
 #[test]
 fn original_all_sixty_nayin_priority_and_two_yuan_benwei_from_source(){
     // These are independent source constants, NOT Rust-generated fixtures:
     // StarQue baziLunarLocal.js prioritizes LunarUtil.NAYIN over ZWConst.NaYin.
     let table:Value=serde_json::from_str(include_str!(
        "../test-data/shusuan-heluo-year-nayin-original-source.json"
     )).expect("Actual source LunarUtil.NAYIN and StarQue ZWConst differences");
     let sixty=table["entries"].as_array().unwrap();
     assert_eq!(sixty.len(),60,"全六十甲子必须齐备");
     assert_eq!(table["differentSpellings"].as_array().unwrap().len(),6,
        "不能把原版纳音优先表与备用六十甲子写法混同");
     for (i,row) in sixty.iter().enumerate(){
         let year=row["yearPillar"].as_str().unwrap();
         let (name,element)=original_year_nayin(year)
             .unwrap_or_else(|e|panic!("Year NaYin source {i} {year}: {e}"));
         assert_eq!(name,row["nayin"]);
         assert_eq!(element,row["element"]);
     }
     for invalid in ["","甲丑","XYZ","乙", "天河水"]{
         assert!(original_year_nayin(invalid).is_err(),"Invalid Year NaYin cannot silently succeed: {invalid}");
     }
     // True original JS chartExtras(source natal, source judge, opts)
     // covers five elements on all 56 seasonally verified real births:
     // 280 original source oracle parameter executions, including 101
     // positive 元气/纳音居本位 branches.
     let gold:Value=serde_json::from_str(include_str!(
         "../test-data/shusuan-heluo-snapshot-original-oracle.json"
     )).unwrap();
     let cases=gold["cases"].as_array().unwrap();
     assert_eq!(cases.len(),56);
     let bazi:Value=serde_json::from_str(include_str!(
         "../test-data/shusuan-heluo-birth-original-oracle.json"
     )).unwrap();
     let mut checked=0usize;let mut ben_wei_hit=0usize;
     for c in cases{
         let id=&c["baziOracleIndex"];
         let natal=bazi["cases"].as_array().unwrap().iter()
            .find(|row|row["baziOracleIndex"]==*id).expect("Same original natal source ID");
         assert_eq!(c["expected"]["sourceYearNaYin"],natal["sourceYearNaYin"]);
         let chart=&natal["expected"]["reading"];
         let judge=&natal["expected"]["judgement"]["judge"];
         let month=natal["expected"]["fourPillars"]["month"].as_str().unwrap();
         let zhi=month.chars().nth(1).unwrap().to_string();
         for element in ["金","木","水","火","土"]{
             let got=crate::shusuan_heluo_judgement::extras(chart,&zhi,judge,
                 &json!({"sanhou":natal["expected"]["solarTerm"]["houLabel"],"nayin":element}))
                 .unwrap();
             let expected=&c["expected"]["elementExtras"][element];
             assert_eq!(&got,expected,
                 "True original StarQue chartExtras 56 real births × 5 elemental modes, birth {id}, {element}");
             if !got["benWei"].as_array().unwrap().is_empty(){ben_wei_hit+=1;}
             checked+=1;
         }
     }
     assert_eq!(checked,280);
     assert_eq!(ben_wei_hit,101,
         "Real original StarQue year naying 五行 causes source-correct 本位命中");
 }
 #[test]
 fn original_full_lifetime_snapshot_all_source_sections_exact(){
    let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-snapshot-original-oracle.json"))
       .expect("Exact original StarQue buildSnapshotText source golden");
    let entries=gold["cases"].as_array().unwrap();
    assert_eq!(entries.len(),56);
    let mut all=0usize;
    for row in entries{
       let id=&row["baziOracleIndex"];
       for mode in ["base","alternate","annual"]{
           let mut req=recorded_birth(&row["request"]);
           if mode=="alternate"{req["quHuaGong"]=json!("siFangBoOnly");}
           if mode=="annual"{
               req["opts"]["liuNianStep2"]=json!("sequential");
               req["opts"]["liunianStep2"]=json!("sequential");
               req["opts"]["huangdiOffset"]=json!(2701);
           }
           let got=calculate(&req).unwrap_or_else(|e|panic!("Original StarQue full report case {id} mode {mode}: {e}"));
           let actual=got["originalFullSnapshot"].as_str().expect("Missing actual native full-life original report");
           let expected=row["expected"][mode].as_str().unwrap();
           if actual!=expected{
               let ab=actual.as_bytes();let bb=expected.as_bytes();
               let at=ab.iter().zip(bb.iter()).position(|(a,b)|a!=b).unwrap_or(ab.len().min(bb.len()));
               let start=at.saturating_sub(130);
               panic!("Original source report differs at byte {at}, case {id}, mode {mode}:
native={:?}
starque={:?}",String::from_utf8_lossy(&ab[start..ab.len().min(at+280)]),
                 String::from_utf8_lossy(&bb[start..bb.len().min(at+280)]));
           }
           for header in ["[起命]","[先天卦·元堂爻辞]","[后天卦·元堂爻辞]","[命运篇]",
               "[起卦详情]","[大限·岁运]","[流年·岁运]","[断验]"]{
               assert!(actual.contains(header),"Original report section {header} missing {id} {mode}");
           }
           all+=1;
       }
    }
    assert_eq!(all,168);
 }
 #[test]
 fn source_exact_lichun_crossing_is_not_gregorian_new_year(){
     let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-birth-original-oracle.json")).unwrap();
     let cases=gold["cases"].as_array().unwrap();
     for (id,expected) in [(110u64,2033i64),(111,2033),(112,2033),
                           (485,2025),(486,2026),(487,2026)]{
         let case=cases.iter().find(|c|c["baziOracleIndex"]==id)
             .unwrap_or_else(||panic!("Missing actual original StarQue boundary {id}"));
         let result=calculate(&recorded_birth(&case["request"])).unwrap();
         assert_eq!(result["birth"]["ganzhiYearBase"],expected,
             "Actual original Ganzhi source year at boundary {id}");
         assert_eq!(result["daYun"]["all"][0]["yearStart"],expected,
             "Actual original HeLuo first age begins at GanZhi year {id}");
         assert_eq!(result["selected"],case["expected"]["selected"],
             "Original first/last second of 立春 switches entire annual selected reading {id}");
         assert_eq!(result["judgement"]["jiNian"],
                    case["expected"]["judgement"]["jiNian"],
             "Original 黄帝纪年 also follows 立春基准 {id}");
     }
 }
 #[test]
 fn native_birth_rpc_full_recomputation_and_fail_closed(){
    let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-birth-original-oracle.json")).unwrap();
    for i in [0usize,4,9,18,24,35]{
      let Some(c)=gold["cases"].get(i)else{continue};
      let expected=&c["expected"];
      let mut req=recorded_birth(&c["request"]);
      req["fourPillars"]=json!({"year":"甲子","month":"甲子","day":"甲子","hour":"甲子"});
      req["birthYear"]=json!(9999);
      let rpc=crate::chart_rpc("shusuan/heluo-from-birth",Some(json!({"params":req})))
         .unwrap_or_else(|e|panic!("Original native birth RPC case {i}: {e}"));
      assert_eq!(rpc["ResultCode"],0);
      assert_eq!(rpc["Result"]["birth"]["fourPillars"],expected["fourPillars"]);
      assert_eq!(rpc["Result"]["reading"],expected["reading"]);
      assert_eq!(rpc["Result"]["selected"],expected["selected"]);
      assert_eq!(rpc["Result"]["completeShusuanReportAvailable"],false);
    }
    for bad in [json!({}),json!({"date":"2026-02-04","time":"23:30:00","gender":1}),
      json!({"date":"2026-02-04","time":"23:30:00","zone":"+08:00","gender":1,"timeAlg":0}),
      json!({"date":"2026-02-30","time":"12:00:00","zone":"+08:00","gender":1})]{
      assert!(crate::chart_rpc("shusuan/heluo-from-birth",Some(json!({"params":bad}))).is_err());
    }
 }
}
