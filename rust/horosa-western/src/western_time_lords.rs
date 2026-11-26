//! Independent source-faithful Windows StarQue traditional time-lords.
//! Sources: astrostudy/firdaria.py, yearsystem129.py, zreleasing.py.
//! Actual original Python execution is frozen in western-time-lords-source-oracle.json.
use serde_json::{json,Value};

const F_SUB:[&str;7]=["Sun","Venus","Mercury","Moon","Saturn","Jupiter","Mars"];
const F_DAY:[&str;9]=["Sun","Venus","Mercury","Moon","Saturn","Jupiter","Mars","North Node","South Node"];
const F_NIGHT:[&str;9]=["Moon","Saturn","Jupiter","Mars","North Node","South Node","Sun","Venus","Mercury"];
const M_SUB:[&str;7]=["Sun","Moon","Saturn","Jupiter","Mars","Venus","Mercury"];
const F_YEARS:[f64;9]=[10.,8.,13.,9.,11.,12.,7.,3.,2.];
const M_YEARS:[f64;7]=[19.,25.,30.,12.,15.,8.,20.];
const SIGNS:[&str;12]=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const Z_YEARS:[f64;12]=[15.,8.,20.,25.,19.,20.,8.,15.,12.,27.,30.,12.];
const Z_UNITS:[f64;4]=[360.,30.,2.5,2.5/12.];
const TROPICAL_YEAR:f64=365.2421904;

/// flatlib `Datetime.toCNString()` 的**日期部分**（三个技法共用同一口径）。
///
/// 原版链路（`project/flatlib-ctrad2/flatlib/datetime.py:55-60 sweJdnDate` →
/// `:253-280 getLocalGregoDate/toCNString`）：
/// ```text
/// localJD = jd + utcoffset.value/24
/// geoflag = 1 if jd >= Datetime('1582/10/15','00:00').jd else 0
/// (y,m,d,h,mi,sec) = swisseph.jdut1_to_utc(localJD, geoflag)   # 含 leap-second/ΔT 表
/// date = '%02d-%02d-%02d' % (y,m,d)                            # 秒按 '%02d' 截断
/// ```
/// **不能用裸 JD 反算**：`swe_jdut1_to_utc` 在 UT1→UTC 换算里带约 −0.18 秒的偏移，
/// 本地午夜整点会整体判早一天（金标 `zodiacalrelease` b20：请求 2025-01-01 00:00 +08:00
/// 的 jd=2460676.1666666665，`jd + 8/24` 在 f64 里恰好等于 2460676.5，裸
/// `revjul`/`floor` 给 2025-01-01，而原版给 `2024-12-31 23:59:59` → date 2024-12-31）。
/// 同一口径的既有实现见 `astro_predictive.rs` 的 `ut1_to_utc` 用法与
/// `astro_primary_direction_original.rs:258-274`。
///
/// 注意：这里刻意用 `horosa_ephe::ut1_to_utc_no_session`（无会话、无需 `.se1`），
/// 因为法达/年岁 129/黄道释放都可能在已持有 `EphemerisSession` 的调用栈里被调用。
fn civil_date(jd:f64,zone_hours:f64)->Result<String,String>{
    if !jd.is_finite() || !zone_hours.is_finite() || zone_hours.abs()>24. {
        return Err("invalid Julian day or UTC offset".into());
    }
    let local_jd=jd+zone_hours/24.0;
    if (local_jd-2_440_587.5).abs()>2_800_000. {
        return Err("calendar date outside supported range".into());
    }
    // flatlib: 1582-10-15 之前用儒略历（geoflag=0），之后用格里历（geoflag=1）。
    let (year,month,day,_hour,_minute,_second)=
        horosa_ephe::ut1_to_utc_no_session(local_jd,local_jd>=2_299_160.5);
    // flatlib Date.toCNString: 天文年 0 映射到历史年 -1；'%02d' 只补到 2 位。
    let year=if year<=0 {year-1} else {year};
    Ok(format!("{year:02}-{month:02}-{day:02}"))
}
fn zone_hours(text:&str)->Result<f64,String>{
    let s=text.trim();
    if s.len()!=6 || !s.is_ascii() || &s[3..4]!=":"{
        return Err("expected source timezone ±HH:MM".into());
    }
    let sign=match &s[..1] {"+"=>1., "-"=>-1., _=>return Err("invalid zone sign".into())};
    let h=s[1..3].parse::<u32>().map_err(|_|"invalid zone hours")?;
    let m=s[4..6].parse::<u32>().map_err(|_|"invalid zone minutes")?;
    if h>23||m>59 {return Err("invalid timezone offset".into());}
    Ok(sign*(h as f64+m as f64/60.))
}
fn main_periods(jd:f64,zone:f64,day:bool,firdaria:bool)->Result<Value,String>{
    let mut date=jd;
    let main:Vec<&str>=if firdaria{
        if day{F_DAY.to_vec()}else{F_NIGHT.to_vec()}
    }else{
        let offset=if day{0}else{1};
        (0..7).map(|i|M_SUB[(i+offset)%7]).collect()
    };
    let subs=if firdaria{&F_SUB[..]}else{&M_SUB[..]};
    let mut all=Vec::new();
    for owner in main {
        let mut children=Vec::new();
        if firdaria && ["North Node","South Node"].contains(&owner){
            children.push(json!({"subDirect":owner,"date":civil_date(date,zone)?}));
            date+=F_YEARS[if owner=="North Node"{7}else{8}]*TROPICAL_YEAR;
        }else{
            let idx=subs.iter().position(|&s|s==owner).ok_or("invalid lord")?;
            let years=if firdaria {F_YEARS[idx]}else{M_YEARS[idx]};
            let delta=years*TROPICAL_YEAR/7.;
            for i in 0..7 {
                children.push(json!({"subDirect":subs[(idx+i)%7],
                    "date":civil_date(date,zone)?}));
                date+=delta;
            }
        }
        all.push(json!({"mainDirect":owner,"subDirect":children}));
    }
    Ok(json!(all))
}
fn clip_level(node:&mut Value,max:f64){
    if !node.is_object(){return;}
    if node["days"].as_f64().is_some_and(|v|v>max) {
        node["days"]=json!(max);
        node["truncated"]=json!(true);
    }
    let Some(children)=node.get_mut("sublevel").and_then(Value::as_array_mut) else{return;};
    if children.is_empty(){return;}
    let mut elapsed=0.;
    let mut count=0;
    for child in children.iter_mut(){
        if elapsed>=max {break;}
        let mut span=child["days"].as_f64().unwrap_or(0.);
        if elapsed+span>max {
            clip_level(child,max-elapsed);
            span=child["days"].as_f64().unwrap_or(0.);
        }
        count+=1; elapsed+=span;
    }
    children.truncate(count);
}
fn level(sign_idx:usize,jd:f64,zone:f64,index:usize,stop:usize)->Result<Value,String>{
    if index>stop||stop>3||index>3 {return Ok(Value::Null);}
    let duration=Z_UNITS[index]*Z_YEARS[sign_idx];
    let mut item=json!({"sign":SIGNS[sign_idx],"level":index+1,
        "date":civil_date(jd,zone)?,"days":duration});
    if index==stop{return Ok(item);}
    let mut idx=sign_idx;
    let mut elapsed=0.;
    let mut date=jd;
    let mut children=Vec::new();
    while elapsed<duration {
        let mut child=level(idx,date,zone,index+1,stop)?;
        let span=child["days"].as_f64().ok_or("invalid releasing duration")?;
        let delta=if elapsed+span<duration{span}else{duration-elapsed+1.};
        if elapsed+span>=duration {
            clip_level(&mut child,(duration-elapsed).max(0.));
        }
        date+=delta;
        elapsed+=delta;
        children.push(child);
        idx=(idx+1)%12;
        if idx==sign_idx{idx=(idx+6)%12;}
        if children.len()>2500{return Err("releasing recursion exceeded source-safe limit".into());}
    }
    item["sublevel"]=json!(children);
    Ok(item)
}
pub fn compute_western_time_lord(method:&str,params:&Value)->Result<Value,String>{
    let jd=params["jd"].as_f64().ok_or("missing original Julian day")?;
    if !jd.is_finite(){return Err("non-finite Julian day".into());}
    // Flat Python PerChart accepts numeric offsets with sub-minute precision.
    // Preserve that value when supplied; keep the historical string parser
    // unchanged for existing callers and their accepted +/-HH:MM contract.
    let zone=match params.get("zone") {
        Some(Value::Number(value)) => value.as_f64().filter(|v| v.is_finite() && v.abs()<24.)
            .ok_or("invalid timezone offset")?,
        Some(Value::String(value)) => zone_hours(value)?,
        _ => return Err("missing UTC offset".into()),
    };
    match method{
        "firdaria"=>main_periods(jd,zone,
            params["diurnal"].as_bool().ok_or("missing diurnal sect")?,true),
        "year129"=>main_periods(jd,zone,
            params["diurnal"].as_bool().ok_or("missing diurnal sect")?,false),
        "zr-level"=>{
            let sign=params["sign"].as_str().ok_or("missing releasing sign")?;
            let sign_idx=SIGNS.iter().position(|&s|s==sign).ok_or("unknown sign")?;
            let index=params["levelIdx"].as_u64().ok_or("missing starting level")? as usize;
            let stop=params["stopLevelIdx"].as_u64().ok_or("missing ending level")? as usize;
            level(sign_idx,jd,zone,index,stop)
        },
        _=>Err(format!("unsupported original time-lord technique {method}"))
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn compare(actual:&Value,want:&Value,path:&str){
        match want{
            Value::Object(obj)=>{
                let map=actual.as_object().unwrap_or_else(||panic!("{path}: expected object, got {actual}"));
                assert_eq!(map.len(),obj.len(),"{path} field count");
                for(k,v) in obj{compare(&map[k],v,&format!("{path}.{k}"));}
            }
            Value::Array(arr)=>{
                let got=actual.as_array().unwrap_or_else(||panic!("{path}: expected array"));
                assert_eq!(got.len(),arr.len(),"{path} array count");
                for(i,v) in arr.iter().enumerate(){compare(&got[i],v,&format!("{path}[{i}]"));}
            }
            Value::Number(n)=>{
                let a=actual.as_f64().unwrap_or(f64::NAN);
                assert!((a-n.as_f64().unwrap()).abs()<=1e-8,"{path}: {a} != {n}");
            }
            _=>assert_eq!(actual,want,"{path}")
        }
    }
    #[test]
    fn source_original_three_lord_techniques_76_cases(){
        let oracle:Value=serde_json::from_slice(&std::fs::read(
            std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("test-data/western-time-lords-source-oracle.json")).unwrap()).unwrap();
        let cases=oracle["cases"].as_array().unwrap();
        assert_eq!(cases.len(),76);
        for case in cases{
            let method=case["method"].as_str().unwrap();
            let out=compute_western_time_lord(method,&case["params"])
                .unwrap_or_else(|e|panic!("{} failed: {e}",case["id"]));
            compare(&out,&case["expected"],case["id"].as_str().unwrap());
        }
    }

}
