//! Rust-native candidate-scan geometry for the Windows StarQue
//! astropy/websrv/webindiasrv.py::rectify_core contract.
//! Actual event-backed Dasha scores, historical JD and source parameter grammar are source-verified.
use horosa_ephe::{EphemerisSession,SiderealMode,SWIEPH,SIDEREAL};
use crate::india_rectification_rules::compute_india_rectification_rule as rule;
use crate::india_kp_muhurta::{kp_levels,ruling_planets_extended,sign_lord};
use crate::india_virtual_points::pranapada;
use crate::india_primitives::norm;
use serde_json::{json,Value};
use horosa_ephe::runtime_clock::MonotonicInstant;
use std::collections::HashMap;
use crate::india_rectification_event::{parse_events,signs_from_kernel,score_events,CivilTime,parse_date,source_text};

fn truthy(v:&Value)->bool{
    match v {
        Value::Null|Value::Bool(false)=>false,
        Value::Number(n)=>n.as_f64().unwrap_or(0.)!=0.,
        Value::String(s)=>!s.is_empty(),
        Value::Array(a)=>!a.is_empty(),
        Value::Object(o)=>!o.is_empty(),
        _=>true
    }
}
/// Python's str() representation for JSON-compatible gateway payloads.
fn python_repr(v:&Value)->String{
    match v{
        Value::Null=>"None".into(),
        Value::Bool(true)=>"True".into(),
        Value::Bool(false)=>"False".into(),
        Value::String(s)=>{
            // repr usually chooses single quotes, but switches to double
            // quotes if that avoids escaping a contained apostrophe.
            if s.contains('\'')&&!s.contains('"'){
                format!("{:?}",s)
            }else{
                format!("'{}'",s.replace('\\',"\\\\").replace('\'',"\\'"))
            }
        }
        Value::Number(n)=>n.to_string(),
        Value::Array(a)=>format!("[{}]",a.iter().map(python_repr)
            .collect::<Vec<_>>().join(", ")),
        Value::Object(o)=>format!("{{{}}}",o.iter()
            .map(|(k,v)|format!("{}: {}",python_repr(&json!(k)),python_repr(v)))
            .collect::<Vec<_>>().join(", ")),
    }
}
fn python_source_string(v:&Value,default:&str)->String{
    if !truthy(v){default.to_string()}
    else if let Some(s)=v.as_str(){s.to_string()}
    else{python_repr(v)}
}
fn source_float(v:&Value,default:f64)->Result<f64,String>{
    if !truthy(v){return Ok(default);}
    let result=if let Some(b)=v.as_bool(){Some(if b{1.}else{0.})}
        else{v.as_f64().or_else(||v.as_str().and_then(|s|s.trim().parse().ok()))};
    let number=result.ok_or_else(||format!("源服务 float 校时参数非法: {v}"))?;
    Ok(number)
}
fn source_int(v:&Value,default:i64)->Result<i64,String>{
    if !truthy(v){return Ok(default);}
    if let Some(b)=v.as_bool(){return Ok(if b{1}else{0});}
    if let Some(n)=v.as_i64(){return Ok(n);}
    if let Some(n)=v.as_f64(){
        if !n.is_finite()||n.abs()>i64::MAX as f64{
            return Err("校时 int 参数超界".into());
        }
        return Ok(n.trunc() as i64);
    }
    if let Some(t)=v.as_str(){
        return t.trim().parse::<i64>()
            .map_err(|_|format!("源服务 int 校时参数非法: {v}"));
    }
    Err(format!("源服务 int 校时参数非法: {v}"))
}
fn birth_datetime(p:&Value)->Result<CivilTime,String>{
    let (year,month,day)=parse_date(&p["date"],source_int(&p["ad"],1)?)?;
    let time=p.get("time").map(source_text).unwrap_or_else(||"12:0:0".into());
    let ts=time.split(':').collect::<Vec<_>>();
    let h=crate::india_varga::parse_python_int(ts[0]).ok_or("出生小时非法")?;
    let part=|index|->Result<i64,String>{
        let value=ts.get(index).unwrap_or(&"0").trim().parse::<f64>().map_err(|_|"出生时刻非法")?;
        if !value.is_finite(){return Err("出生时刻非法".into());}
        Ok(value.trunc() as i64)
    };
    CivilTime::new(year,month,day,h,part(1)?,part(2)?)
}
fn zone_hours(p:&Value)->f64{
    let Some(v)=p.get("zone")else{return 0.};
    if let Some(n)=v.as_f64(){return n;}
    let Some(s)=v.as_str()else{return 0.};
    let t=s.trim();
    let sign=if t.starts_with('-'){-1.}else{1.};
    let bare=t.trim_start_matches(['+','-']);
    if let Some((h,m))=bare.split_once(':'){
        return sign*(h.parse::<f64>().unwrap_or(0.)+m.parse::<f64>().unwrap_or(0.)/60.);
    }
    sign*bare.parse::<f64>().unwrap_or(0.)
}
fn weekday(jd:f64,zone:f64)->i64{
    (crate::india_primitives::local_weekday(jd,zone)-1).rem_euclid(7)
}
fn vara(weekday:i64)->&'static str{
    ["Moon","Mars","Mercury","Jupiter","Venus","Saturn","Sun"]
        [weekday.rem_euclid(7) as usize]
}
fn nlord(lon:f64)->Result<Value,String>{
    Ok(crate::india_dasha::nakshatra_from_lon(lon)?["lord"].clone())
}
fn kp_sub(lon:f64)->Result<Value,String>{Ok(kp_levels(lon,2)?["Sub"].clone())}
fn ctx_asc_moon(kernel:&Value)->Result<(f64,f64),String>{
    let objects=kernel["chart"]["objects"].as_array().ok_or("出生盘无行星")?;
    let get=|id:&str|objects.iter().find(|o|o["id"]==id).and_then(|o|o["lon"].as_f64())
        .ok_or_else(||format!("出生盘缺少{id}黄经"));
    Ok((get("Asc")?,get("Moon")?))
}
pub fn rectify_scan(data:&Value)->Result<Value,String>{
    let start=MonotonicInstant::now()?;
    let mut p=data.clone();
    let o=p.as_object_mut().ok_or("校时请求必须是对象")?;
    o.insert("tradition".into(),json!(false));
    o.insert("predictive".into(),json!(false));
    o.insert("zodiacal".into(),json!(1));
    let hsys=p.get("indiaHsys").or_else(||p.get("hsys")).cloned().unwrap_or(json!(0));
    let ayan=p.get("indiaAyanamsa").or_else(||p.get("ayanamsa"))
        .or_else(||p.get("siderealMode")).cloned().unwrap_or(json!("lahiri"));
    p["hsys"]=hsys;
    p["siderealMode"]=ayan;
    p.as_object_mut().unwrap().remove("chartnum");

    let raw_window=source_float(&p["rectifyWindowMinutes"],30.)?;
    // Python min(240, NaN) retains its first argument; Rust clamp propagates NaN.
    let window=if raw_window<240.{raw_window}else{240.}.max(1.);
    let step=source_int(&p["rectifyStepSeconds"],60)?.clamp(1,600);
    let top_k=source_int(&p["rectifyTopK"],3)?.clamp(1,10) as usize;
    // The source uses str(value or fallback), not JSON string extraction.
    // Numbers, booleans and lists therefore keep Python textual grammar.
    let rp_source_owned=python_source_string(&p["rectifyRpSource"],"anchor");
    let rp_source=rp_source_owned.as_str();
    let custom_raw=python_source_string(&p["rectifyCustomRp"],"");
    let custom=custom_raw.split(',').filter(|v|!v.is_empty())
        .map(|v|json!(v)).collect::<Vec<_>>();

    let lat=crate::india_kernel::coordinate(p.get("lat").ok_or("出生纬度缺失")?)?;
    let lon=crate::india_kernel::coordinate(p.get("lon").ok_or("出生经度缺失")?)?;
    // Original Windows flatlib/Swiss accepts even latitude +/-91 as an
    // input. Strict native D1 validation rejects outside -90..90. For
    // this *scanner only*, derive latitude-independent JD and geocentric
    // planets at a temporary safe latitude; subsequently recompute
    // the anchor Ascendant and all samples using the actual source lat.
    let nonphysical_lat=lat.abs()>90.;
    let mut birth_basis=p.clone();
    if nonphysical_lat {birth_basis["lat"]=json!(0.0);}
    let kernel=crate::india_kernel::compute_india_kernel(&birth_basis)?;
    let chart=&kernel["chart"];
    let jd=chart["date"]["jd"].as_f64().ok_or("出生盘无儒略日")?;
    let zone=zone_hours(&p);
    let anchor_time=birth_datetime(&p)?;
    let (events,skipped_events)=parse_events(&p)?;
    let planet_signs=signs_from_kernel(&kernel);
    let mut event_cache:HashMap<String,Value>=HashMap::new();

    let n_side=(window*60./step as f64).round_ties_even() as i64;
    let win_lo=jd-n_side as f64*step as f64/86400.;
    let mut probe=jd+n_side as f64*step as f64/86400.;
    let mut sunrises=Vec::new();
    for _ in 0..3{
        match crate::india_kernel::last_sunrise_jd(probe,lat,lon){
            Ok(sr) if probe-1.5<sr && sr<=probe+1e-9=>{
                sunrises.push(sr);
                if sr<=win_lo{break;}
                probe=sr-1e-5;
            }
            Ok(_)=>break,
            Err(_)=>{sunrises.clear();break;}
        }
    }
    sunrises.sort_by(f64::total_cmp);
    let sunrise_for=|candidate:f64|sunrises.iter().copied()
        .filter(|sr|*sr<=candidate+1e-9&&candidate-1.5<*sr).last();
    let sunrise=sunrise_for(jd);
    let civil=vara(weekday(jd,zone));
    let day_rise=vara(sunrise.map(|t|weekday(t,zone)).unwrap_or(weekday(jd,zone)));
    let ayan_mode=crate::india_kernel::normalize_ayanamsa(&p["siderealMode"])["mode"]
        .as_i64().ok_or("校时岁差模式不支持")? as i32;
    let session=EphemerisSession::new(Some(SiderealMode{mode:ayan_mode,t0:0.,ayan_t0:0.}))?;

    let (base_asc,a_moon)=ctx_asc_moon(&kernel)?;
    let a_asc=if nonphysical_lat {
        session.houses(jd,lat,lon,b'P',SIDEREAL)?.angles[0]
    }else{base_asc};
    let anchor_rp=ruling_planets_extended(
        (a_asc/30.).floor() as i64+1,&nlord(a_asc)?,
        (a_moon/30.).floor() as i64+1,&nlord(a_moon)?,
        sunrise.map(|t|weekday(t,zone)).unwrap_or(weekday(jd,zone)),
        &kp_sub(a_asc)?,&kp_sub(a_moon)?);
    let mut samples=Vec::<Value>::new();
    let mut sun_rise_lons=HashMap::<u64,f64>::new();
    for i in -n_side..=n_side{
        let offset=i*step;
        let curjd=jd+offset as f64/86400.;
        let candidate_time=anchor_time.add_seconds(offset)?;
        let mut row=json!({"offsetSeconds":offset,
            "time":candidate_time.time(),"ascLon":null,"moonLon":null,
            "cuspMode":"placidus"});
        // Source sweHousesLon already retries Porphyry internally. Its outer
        // scanner never enters the exceptional retry and still reports placidus.
        let asc=session.houses(curjd,lat,lon,b'P',SIDEREAL).ok().map(|h|norm(h.cusps[0]));
        let moon=session.planet(curjd,1,SWIEPH|256).ok().map(|v|norm(v[0]));
        if let Some(a)=asc {
            row["ascLon"]=json!(a);
            let levels=kp_levels(a,2)?;
            row["lagnaSignLord"]=json!(sign_lord((a/30.).floor() as i64+1));
            row["lagnaStarLord"]=levels["Nak"].clone();
            row["lagnaSubLord"]=levels["Sub"].clone();
        }
        if let Some(m)=moon{row["moonLon"]=json!(m);}
        if let (Some(a),Some(m))=(asc,moon){
            let candidate_rise=sunrise_for(curjd);
            let candidate_vara=vara(weekday(candidate_rise.unwrap_or(curjd),zone));
            row["varaLord"]=json!(candidate_vara);
            let pp_lon=candidate_rise.and_then(|rise|{
                if let std::collections::hash_map::Entry::Vacant(entry)=sun_rise_lons.entry(rise.to_bits()){
                    if let Ok(value)=session.planet(rise,0,SWIEPH|256){entry.insert(norm(value[0]));}
                }
                sun_rise_lons.get(&rise.to_bits()).map(|sun|pranapada(*sun,(curjd-rise)*1440.))
            });
            let pp=if let Some(v)=pp_lon{
                rule("pranapada_verdict",&json!({"pp":v,"lagna":a,"moon":m}))?
            }else{Value::Null};
            let lords=json!({"signLord":row["lagnaSignLord"],
                "starLord":row["lagnaStarLord"],"subLord":row["lagnaSubLord"]});
            let set=if rp_source=="custom"&&!custom.is_empty(){json!(custom)}
                else if rp_source=="candidate"{
                    json!([lords["signLord"],lords["starLord"],
                        sign_lord((m/30.).floor() as i64+1),nlord(m)?,
                        candidate_vara,lords["subLord"],kp_sub(m)?])
                }else{anchor_rp["set"].clone()};
            let src=if rp_source=="candidate"{"candidate"}else if rp_source=="custom"&&!custom.is_empty(){"custom"}else{"anchor"};
            let rp=rule("rp_hit_score",&json!({"candidateLords":lords,
                "rpSet":set,"rpSource":src}))?;
            let boundary=json!({"moonGandanta":null,"lagnaGandanta":null});
            let gmoon=crate::india_natal::gandanta(m);
            let glagna=crate::india_natal::gandanta(a);
            let mut boundary=boundary;
            if gmoon["inGandanta"]==true{boundary["moonGandanta"]=gmoon;}
            if glagna["inGandanta"]==true{boundary["lagnaGandanta"]=glagna;}
            let event_scores=score_events(&events,candidate_time,m,a,
                &planet_signs,&mut event_cache)?;
            let score=rule("combine_scores",&json!({"ppScore":if pp.is_null(){0.}else{pp["score"].as_f64().unwrap_or(0.)},
                "rpScore":rp["score"],"events":event_scores}))?;
            row["pranapada"]=pp;
            row["rp"]=rp;
            row["events"]=json!(event_scores);
            row["boundary"]=boundary;
            row["score"]=score;
        }else{row["score"]=Value::Null;}
        samples.push(row);
    }
    let seq=samples.iter().map(|v|v["ascLon"].clone()).collect::<Vec<_>>();
    let resolution=rule("resolution_diagnostics",&json!({"lagnaLons":seq,"stepSeconds":step}))?;
    let mut runs=rule("merge_runs",&json!({"samples":samples,"key":"lagnaSubLord"}))?;
    for row in runs.as_array_mut().unwrap(){
        let from=row["fromIndex"].as_u64().unwrap() as usize;
        let to=row["toIndex"].as_u64().unwrap() as usize;
        row["fromTime"]=samples[from]["time"].clone();
        row["toTime"]=samples[to]["time"].clone();
    }
    let mut ordered=samples.iter().enumerate()
        .filter(|(_,s)|s["score"]["total"].as_f64().is_some())
        .map(|(i,s)|(i,s["score"]["total"].as_f64().unwrap())).collect::<Vec<_>>();
    ordered.sort_by(|(i,x),(j,y)|y.total_cmp(x).then_with(||i.cmp(j)));
    let top=ordered.into_iter().take(top_k).map(|(i,_)|samples[i].clone()).collect::<Vec<_>>();
    let mut result=json!({
        "available":true,"anchorTime":anchor_time.datetime(),
        "windowMinutes":window,"stepSeconds":step,"candidates":samples.len(),
        "rpSource":rp_source,"anchorRp":anchor_rp,
        "vara":{"civil":civil,"sunrise":day_rise,"basisUsed":"sunrise",
            "note":"日界=日出;民用日口径并列回显,二者不同时以日出为准"},
        "resolution":resolution,"criteriaActive":if events.is_empty(){
            json!(["rp","pranapada","boundary"])}else{
            json!(["rp","pranapada","boundary","events"])},
        "skippedEvents":skipped_events,
        "runs":{"lagnaSubLord":runs},"top":top,"samples":samples,
        "disclaimer":"半自动校时:输出证据与排序,采信与「采用」由用户决定",
        "elapsedMs":((start.elapsed()?.as_secs_f64()*1000.)*10.).round()/10.
    });
    Ok(result.take())
}
#[cfg(test)]
mod tests {
    use super::*;
    use flate2::read::GzDecoder;
    use sha2::{Digest,Sha256};

    fn current_golden()->Value{
        let bytes=include_bytes!("../test-data/india-rectification-full-source-oracle.json");
        assert_eq!(format!("{:x}",Sha256::digest(bytes)),
            "7dc991f8a958d397b29966bf6c048a214a7c08f7371540eb5a7fd6e4ce925559");
        let mut golden:Value=serde_json::from_slice(bytes).unwrap();
        let bytes=include_bytes!("../../horosa-contract/test-data/technique-http-python-india-final.json.gz");
        assert_eq!(format!("{:x}",Sha256::digest(bytes)),
            "479185853df102a950707a51e6e8ed5d8f691baa764deef790d4c5213d36fd29");
        let source:Value=serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap();
        assert_eq!(source["meta"]["source"],"python-direct");
        for flag in ["complete","sourceUnchanged","runtimeUnchanged","inputsUnchanged"]{
            assert_eq!(source["meta"][flag],true);
        }
        assert_eq!(source["meta"]["faults"],0);
        assert_eq!(source["meta"]["sourceHashes"]["astropy/websrv/webindiasrv.py"],
            "a038c99da1b88f6c996f0bba9b3693f0b25550df17f2ecb994a632494f400db1");
        assert_eq!(source["meta"]["sourceHashes"]["astropy/astrostudy/civil_calendar.py"],
            "119239c7e03047518d3cb2a1fc22cd5c568a4d7937bbfd723450ddc55982ea07");
        for (index,case) in golden["cases"].as_array_mut().unwrap().iter_mut().enumerate(){
            let id=format!("india-rectify/source-rectify-full-{index:02}");
            let rows=source["cases"].as_array().unwrap().iter().filter(|row|row["id"]==id).collect::<Vec<_>>();
            assert_eq!(rows.len(),1,"source identity {id}");
            let row=rows[0];
            let input:Value=serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
            assert_eq!(input,case["data"],"source exact input {id}");
            assert_eq!(row["httpStatus"],200);
            let mut expected:Value=serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
            if index==63{
                assert_eq!(input["date"],"1582/10/10");
                assert_eq!(expected,json!({"err":"param error"}));
                case["expected"]=expected;
                continue;
            }
            expected.as_object_mut().unwrap().remove("elapsedMs");
            // The independent final capture maintains only reviewed source
            // changes: per-candidate Vedic day, polar sunrise rejection and
            // explicit invalid-event diagnostics. Every other historical
            // field, candidate identity and order must remain unchanged.
            overlay_source(&mut case["expected"],&expected,"");
            assert_eq!(case["expected"],expected,"unreviewed source change {id}");
        }
        golden
    }
    fn overlay_source(old:&mut Value,now:&Value,path:&str){
        if old==now{return;}
        let parts=path.trim_start_matches('/').split('/').collect::<Vec<_>>();
        let allowed=matches!(parts.as_slice(),
            ["vara","note"|"sunrise"]|["anchorRp","weekdayLord"|"set"]|
            ["samples"|"top",_,"rp","rpCompared"]|
            ["samples"|"top",_,"score","total"]|
            ["samples"|"top",_,"score","parts","pranapada"]);
        if allowed{*old=now.clone();return;}
        if matches!(parts.as_slice(),["samples"|"top",_,"pranapada"]){
            assert!(old.is_object()&&now.is_null(),"{path} unexpected PP transition");
            *old=Value::Null;return;
        }
        match (old,now){
            (Value::Object(old),Value::Object(now))=>{
                for key in old.keys(){assert!(now.contains_key(key),"{path}/{key} removed");}
                for (key,value) in now{
                    if let Some(before)=old.get_mut(key){overlay_source(before,value,&format!("{path}/{key}"));}
                    else{
                        assert!((path.is_empty()&&key=="skippedEvents")||
                            (matches!(parts.as_slice(),["samples"|"top",_])&&key=="varaLord"),
                            "{path}/{key} unexpected addition");
                        old.insert(key.clone(),value.clone());
                    }
                }
            }
            (Value::Array(old),Value::Array(now))=>{
                assert_eq!(old.len(),now.len(),"{path} length changed");
                for (index,(before,after)) in old.iter_mut().zip(now).enumerate(){
                    overlay_source(before,after,&format!("{path}/{index}"));
                }
            }
            (old,now)=>assert_eq!(old,now,"unreviewed {path}"),
        }
    }
    fn compare(a:&Value,b:&Value,p:&str){
        match b{
            Value::Object(map)=>{
                let own=a.as_object().unwrap_or_else(||panic!("{p} not object: {a:?}"));
                assert_eq!(own.len(),map.len(),"{p} keys own={:?} exp={:?}",own.keys(),map.keys());
                for (k,v) in map{compare(&a[k],v,&format!("{p}.{k}"));}
            }
            Value::Array(arr)=>{
                let own=a.as_array().unwrap_or_else(||panic!("{p} not array"));
                assert_eq!(own.len(),arr.len(),"{p}.len");
                for (i,v) in arr.iter().enumerate(){compare(&own[i],v,&format!("{p}[{i}]"));}
            }
            Value::Number(n)=>{
                let value=a.as_f64().unwrap_or(f64::NAN);
                let src=n.as_f64().unwrap();
                assert!((value-src).abs()<=1e-8,"{p} actual={value} expected={src}");
            }
            _=>assert_eq!(a,b,"{p}")
        }
    }
    #[test]
    fn original_windows_python_full_rectify_service_oracle(){
        let golden=current_golden();
        assert_eq!(golden["cases"].as_array().unwrap().len(),78);
        for case in golden["cases"].as_array().unwrap(){
            if case["expected"]["err"]=="param error"{
                assert!(rectify_scan(&case["data"]).is_err(),"reform-gap date must fail");
                continue;
            }
            let mut result=rectify_scan(&case["data"])
                .unwrap_or_else(|e|panic!("{}: {e}",case["id"]));
            result.as_object_mut().unwrap().remove("elapsedMs");
            compare(&result,&case["expected"],case["id"].as_str().unwrap());
        }
    }
    #[test]
    fn scanner_nonphysical_latitude_matches_source_and_keeps_natal_strict(){
        let golden=current_golden();
        // Unmodified Windows flatlib returns valid data at 91 and -91
        // degrees; this compatibility must NOT weaken general natal input
        // validation or silently calculate the final Asc from latitude 0.
        for idx in [57,58]{
            let case=&golden["cases"][idx];
            assert!(case["data"]["lat"].as_f64().unwrap().abs()>90.);
            assert!(crate::india_kernel::compute_india_kernel(&case["data"]).is_err());
            let response=crate::test_shim::universal_backend_rpc(
                "india/rectification/scan".into(),Some(case["data"].clone())).unwrap();
            assert_eq!(response["ResultCode"],0);
            assert_eq!(response["completeRectificationAvailable"],true);
            let mut result=response["Result"].clone();
            result.as_object_mut().unwrap().remove("elapsedMs");
            compare(&result,&case["expected"],&format!("source extreme lat={}",case["data"]["lat"]));
            let first=result["samples"][0]["ascLon"].as_f64().unwrap();
            let mut safe=case["data"].clone();
            safe["lat"]=json!(0.0);
            let safe_result=rectify_scan(&safe).unwrap();
            let safe_asc=safe_result["samples"][0]["ascLon"].as_f64().unwrap();
            assert!((first-safe_asc).abs()>0.01,"requested true latitude ignored");
        }
    }
    #[test]
    fn full_source_boundary_matrix_has_inadequate_long_windows_and_multiple_frames(){
        let golden=current_golden();
        let cases=golden["cases"].as_array().unwrap();
        assert_eq!(cases.len(),78);
        assert_eq!(cases[41]["expected"]["windowMinutes"],240.);
        assert_eq!(cases[41]["expected"]["resolution"]["adequate"],false);
        assert_eq!(cases[39]["expected"]["resolution"]["adequate"],false);
        assert_eq!(cases[38]["expected"]["top"].as_array().unwrap().len(),10);
        assert!(cases.iter().any(|c|c["data"]["indiaAyanamsa"]=="raman"));
        assert!(cases.iter().any(|c|c["data"]["indiaAyanamsa"]=="krishnamurti"));
        assert!(cases.iter().any(|c|c["data"]["zone"]=="+05:45"));
        assert!(cases.iter().any(|c|c["data"]["rectifyEvents"].as_array()
            .is_some_and(|a|a.len()>=3)));
    }
    #[test]
    fn scanner_source_historical_and_typed_rp_public_rpc_contract(){
        let golden=current_golden();
        assert_eq!(golden["cases"].as_array().unwrap().len(),78);
        // Real source output, not Rust-generated expected values: JD,
        // civil weekday and all score/ranking fields cross October 1582.
        for idx in [59,60,62,63,64,65,66,69,70,71,72,73,74,75,76,77]{
            let case=&golden["cases"][idx];
            if case["expected"]["err"]=="param error"{
                assert!(crate::test_shim::universal_backend_rpc("india/rectification/scan".into(),Some(case["data"].clone())).is_err());
                continue;
            }
            let envelope=crate::test_shim::universal_backend_rpc(
                "india/rectification/scan".into(),Some(case["data"].clone()))
                .unwrap_or_else(|err|panic!("{} RPC failed: {err}",case["id"]));
            assert_eq!(envelope["ResultCode"],0);
            assert_eq!(envelope["completeRectificationAvailable"],true);
            let mut actual=envelope["Result"].clone();
            actual.as_object_mut().unwrap().remove("elapsedMs");
            compare(&actual,&case["expected"],case["id"].as_str().unwrap());
        }
        // Non-empty typed RP parameters follow Python str(), not a
        // silent fallback to the default anchor source.
        assert_eq!(golden["cases"][69]["expected"]["rpSource"],"True");
        assert_eq!(golden["cases"][70]["expected"]["rpSource"],"123");
        assert_eq!(golden["cases"][71]["expected"]["rpSource"],"['candidate']");
        assert_eq!(golden["cases"][72]["expected"]["rpSource"],"anchor");
        assert_eq!(golden["cases"][74]["expected"]["samples"][0]["rp"]["score"],0.0);
        assert_eq!(golden["cases"][76]["expected"]["samples"][0]["rp"]["score"],6.0);
    }
    #[test]
    fn full_native_rpc_preserves_event_rankings_and_honest_results(){
        let golden=current_golden();
        let chosen=&golden["cases"][11];
        let envelope=crate::test_shim::universal_backend_rpc(
            "india/rectification/scan".into(),Some(chosen["data"].clone())).unwrap();
        assert_eq!(envelope["ResultCode"],0);
        assert_eq!(envelope["completeRectificationAvailable"],true);
        let mut result=envelope["Result"].clone();
        result.as_object_mut().unwrap().remove("elapsedMs");
        compare(&result,&chosen["expected"],"RPC full scanner event marriage/career");
        let mut with_changes=chosen["data"].clone();
        with_changes["rectifyRpSource"]=json!("candidate");
        with_changes["rectifyWindowMinutes"]=json!(2);
        let dynamic=crate::test_shim::universal_backend_rpc(
            "india/rectification/scan".into(),Some(with_changes)).unwrap();
        assert_eq!(dynamic["ResultCode"],0);
        assert_eq!(dynamic["Result"]["candidates"],5);
        assert_ne!(dynamic["Result"]["top"][0]["score"]["total"],
            envelope["Result"]["top"][0]["score"]["total"]);
    }
    #[test]
    fn python_scanner_rejects_bad_integer_text_without_fallback_to_defaults(){
        for (key,raw) in [
            ("rectifyStepSeconds",json!("1.5")),
            ("rectifyTopK",json!("bad")),
            ("rectifyWindowMinutes",json!("bad")),
        ]{
            let mut params=json!({"date":"1987/9/4","time":"23:48:51",
                "zone":"+05:30","lat":19.076,"lon":72.8777});
            params[key]=raw;
            assert!(rectify_scan(&params).is_err(),"{key} must not become default");
        }
    }
    #[test]
    fn invalid_event_dates_are_excluded_without_fabrication(){
        let (events,skipped)=parse_events(&json!({"rectifyEvents":[{"kind":"marriage","date":"wrong"}]})).unwrap();
        assert!(events.is_empty());
        assert_eq!(skipped,json!([{"index":0,"date":"wrong",
            "reason":"invalid literal for int() with base 10: 'wrong'"}]).as_array().unwrap().clone());
    }
}
