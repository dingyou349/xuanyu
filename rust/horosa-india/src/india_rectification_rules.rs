//! Source-faithful pure scoring rules from Windows StarQue
//! astropy/astrostudy/india/rectification.py. Not the full scanning service.
use serde_json::{json,Map,Value};
use std::collections::BTreeSet;

fn number(v:&Value)->Result<f64,String>{
    v.as_f64().or_else(||v.as_str().and_then(|s|s.parse::<f64>().ok()))
        .ok_or_else(||format!("Rectification expected numeric value, got {v}"))
}
fn get_number(v:&Value,k:&str)->Result<f64,String>{number(&v[k])}
fn round(x:f64,n:i32)->f64{
    let f=10f64.powi(n);
    (x*f).round_ties_even()/f
}
fn house_between(from:f64,to:f64)->i64{
    let a=(from.rem_euclid(360.)/30.).floor() as i64;
    let b=(to.rem_euclid(360.)/30.).floor() as i64;
    (b-a).rem_euclid(12)+1
}
fn verdict(reference:&Value,pp:f64,key:&str)->Value{
    let Some(lon)=reference.as_f64() else {
        return json!({"ref":key,"house":null,"verdict":"unknown"});
    };
    let h=house_between(lon,pp);
    let v=if [1,2,4,5,7,9,10,11].contains(&h){"good"}
       else if [6,8,12].contains(&h){"suspect"}else{"neutral"};
    json!({"ref":key,"house":h,"verdict":v})
}
fn pranapada(p:&Value)->Result<Value,String>{
    let pp=get_number(p,"pp")?;
    let a=verdict(&p["lagna"],pp,"lagna");
    let b=verdict(&p["moon"],pp,"moon");
    let severity=|v:&Value|match v.as_str().unwrap_or("unknown"){
        "suspect"=>0,"neutral"|"unknown"=>1,_=>2
    };
    let overall=if severity(&a["verdict"])<=severity(&b["verdict"]){
        a["verdict"].as_str().unwrap_or("unknown")
    }else{b["verdict"].as_str().unwrap_or("unknown")};
    let score=match overall{"good"=>1.,"suspect"=>-1.,_=>0.};
    let neutral=a["verdict"]=="neutral"||b["verdict"]=="neutral";
    Ok(json!({"fromLagna":a,"fromMoon":b,"overall":overall,"score":score,
        "neutralNote":if neutral{Some("第 3 宫权威未列吉疑,判中性得 0 分")}else{None}}))
}
fn truthy(v:&Value)->bool{match v{
    Value::Null|Value::Bool(false)=>false,
    Value::Number(n)=>n.as_f64().unwrap_or(0.)!=0.,
    Value::String(s)=>!s.is_empty(),
    Value::Array(a)=>!a.is_empty(),
    Value::Object(o)=>!o.is_empty(),_=>true
}}
fn rp_hit(p:&Value)->Result<Value,String>{
    let candidates=&p["candidateLords"];
    let original=p["rpSet"].as_array().ok_or("RP list must be array")?;
    let src=match p["rpSource"].as_str().unwrap_or("anchor"){
        "anchor"=>"anchor","candidate"=>"candidate","custom"=>"custom",_=>"anchor"
    };
    let mut compared=original.iter().filter(|v|truthy(v)).cloned().collect::<Vec<_>>();
    let mut excluded=Vec::new();
    if src=="candidate"{
        let self_set=["signLord","starLord","subLord"].iter()
            .map(|k|candidates[*k].clone()).collect::<Vec<_>>();
        for lord in &compared{if self_set.contains(lord){excluded.push(lord.clone());}}
        compared.retain(|v|!self_set.contains(v));
    }
    let mut hits=Map::new();
    let mut score=0.;
    for (key,weight) in [("subLord",3.),("starLord",2.),("signLord",1.)]{
        let lord=&candidates[key];
        let yes=truthy(lord)&&compared.contains(lord);
        hits.insert(key.into(),json!({"lord":lord,"hit":yes,"weight":weight}));
        if yes {score+=weight;}
    }
    Ok(json!({"rpSource":src,"rpCompared":compared,"rpSelfExcluded":excluded,
        "hits":hits,"score":score,"maxScore":6.}))
}
fn event_group(kind:&str)->Option<(&'static [i64],&'static str)>{
    match kind{
        "marriage"=>Some((&[2,7,11],"婚姻")),
        "wealth"=>Some((&[2,6,10,11],"财务")),
        "children"=>Some((&[2,5,11],"子女")),
        "career"=>Some((&[2,6,10,11],"事业")),
        "illness"=>Some((&[6,8,12],"疾病")),
        "travel"=>Some((&[3,9,12],"外出/移居")),
        _=>None
    }
}
fn event(p:&Value)->Result<Value,String>{
    let kind=p["kind"].as_str().unwrap_or("custom");
    let (houses,label):(BTreeSet<i64>,&str)=if kind=="custom"{
        (p["customHouses"].as_array().unwrap_or(&Vec::new()).iter()
            .filter_map(|v|v.as_i64().or_else(||v.as_str().and_then(|s|s.parse().ok())))
            .filter(|i|(1..=12).contains(i)).collect(),
            "自定义(非权威宫组)")
    }else if let Some((group,label))=event_group(kind){
        (group.iter().cloned().collect(),label)
    }else{return Ok(json!({"available":false,"reason":"unknown_event_kind"}))};
    if houses.is_empty(){return Ok(json!({"available":false,"reason":"empty_house_group"}));}
    let mut levels=Map::new();
    let mut score=0.;
    for (key,weight) in [("maha",3.),("antar",2.),("pratyantar",1.)]{
        let source=p["lordHouses"][key].as_array().cloned().unwrap_or_default();
        let overlap=source.iter().filter_map(Value::as_i64)
            .collect::<BTreeSet<_>>().intersection(&houses).copied().collect::<Vec<_>>();
        if !overlap.is_empty(){score+=weight;}
        levels.insert(key.into(),json!({"overlap":overlap,"weight":weight}));
    }
    Ok(json!({"available":true,"kind":kind,"label":label,
        "houses":houses.iter().copied().collect::<Vec<_>>(),
        "levels":levels,"score":score,"maxScore":6.}))
}
fn resolution(p:&Value)->Result<Value,String>{
    let rows=p["lagnaLons"].as_array().ok_or("Lagna series must be array")?;
    let seconds=get_number(p,"stepSeconds")?;
    let narrow=(360./27.)*6./120.;
    let mut max_delta=0f64;
    for pair in rows.windows(2){
        if pair[0].is_null()||pair[1].is_null(){continue;}
        let prev=number(&pair[0])?;
        let next=number(&pair[1])?;
        let delta=((next-prev+180.).rem_euclid(360.)-180.).abs();
        max_delta=max_delta.max(delta);
    }
    let adequate=max_delta<=narrow;
    let suggested=if !adequate&&max_delta>0.{
        (seconds*narrow/max_delta).trunc().max(1.)
    }else{seconds};
    Ok(json!({"maxLagnaDeltaDeg":round(max_delta,4),
        "narrowestSubDeg":round(narrow,4),"adequate":adequate,
        "stepSeconds":seconds as i64,"suggestedStepSeconds":suggested as i64}))
}
fn merge_runs(p:&Value)->Result<Value,String>{
    let rows=p["samples"].as_array().ok_or("Samples must be array")?;
    let key=p["key"].as_str().ok_or("Runs require key")?;
    let mut runs=Vec::<Value>::new();
    for (i,row) in rows.iter().enumerate(){
        let value=row.get(key).cloned().unwrap_or(Value::Null);
        if let Some(last)=runs.last_mut(){
            if last["value"]==value{
                last["toIndex"]=json!(i);let count=last["count"].as_u64().unwrap();
                last["count"]=json!(count+1);continue;
            }
        }
        runs.push(json!({"value":value,"fromIndex":i,"toIndex":i,"count":1}));
    }
    Ok(json!(runs))
}
fn combine(p:&Value)->Result<Value,String>{
    let pp=get_number(p,"ppScore")?;
    let rp=get_number(p,"rpScore")?;
    let mut weights=json!({"pranapada":1.,"rp":2.,"events":2.});
    if let Some(overrides)=p["weights"].as_object(){
        for (k,v) in overrides{weights[k]=v.clone();}
    }
    let mut total_event=0.;
    if let Some(events)=p["events"].as_array(){
        for e in events {
            if truthy(&e["available"]){
                total_event+=e["score"].as_f64().unwrap_or(0.);
            }
        }
    }
    let total=get_number(&weights,"pranapada")?*pp+
        get_number(&weights,"rp")?*rp+
        get_number(&weights,"events")?*total_event;
    Ok(json!({"total":round(total,3),"weights":weights,
        "parts":{"pranapada":pp,"rp":rp,"events":round(total_event,3)}}))
}
pub fn compute_india_rectification_rule(method:&str,p:&Value)->Result<Value,String>{
    match method{
        "ishta_kaal"=>{
            let minutes=get_number(p,"minutes")?;
            let ghati=minutes/24.;
            let trunc=ghati.trunc() as i64;
            Ok(json!({"totalMinutes":minutes,"ghati":trunc,
                "pala":round((ghati-trunc as f64)*60.,2),
                "beforeSunrise":minutes<0.}))
        }
        "pranapada_verdict"=>pranapada(p),
        "rp_hit_score"=>rp_hit(p),
        "event_score"=>event(p),
        "resolution_diagnostics"=>resolution(p),
        "merge_runs"=>merge_runs(p),
        "combine_scores"=>combine(p),
        _=>Err(format!("Unknown original Rectification pure rule: {method}"))
    }
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]
    fn source_windows_python_rectification_1011_cases_full_json(){
        let path=std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("test-data/india-rectification-rules-source-oracle.json");
        let oracle:Value=serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
        let cases=oracle["cases"].as_array().unwrap();
        assert_eq!(cases.len(),1011);
        for case in cases{
            let method=case["method"].as_str().unwrap();
            let result=compute_india_rectification_rule(method,&case["params"])
                .unwrap_or_else(|e|panic!("{} failed: {e}",case["id"]));
            compare(&result,&case["expected"],case["id"].as_str().unwrap());
        }
    }
    fn compare(actual:&Value,source:&Value,key:&str){
        match source{
            Value::Number(n)=>{
                let x=actual.as_f64().unwrap_or(f64::NAN);
                assert!((x-n.as_f64().unwrap()).abs()<=1e-8,
                    "{key}: {actual} != {source}");
            }
            Value::Array(a)=>{
                let b=actual.as_array().unwrap_or_else(||panic!("{key}: not array"));
                assert_eq!(b.len(),a.len(),"{key}");
                for (i,v) in a.iter().enumerate(){compare(&b[i],v,&format!("{key}[{i}]"));}
            }
            Value::Object(a)=>{
                let b=actual.as_object().unwrap_or_else(||panic!("{key}: not object"));
                assert_eq!(b.len(),a.len(),"{key} fields actual={b:?}");
                for (field,v) in a{compare(&b[field],v,&format!("{key}.{field}"));}
            }
            _=>assert_eq!(actual,source,"{key}")
        }
    }
    #[test]
    fn real_rpc_guard_and_dynamic_inputs(){
        let a=crate::test_shim::universal_backend_rpc(
            "india/rectification/rule".into(),
            Some(json!({"method":"resolution_diagnostics",
                "lagnaLons":[359.7,0.3,0.9],"stepSeconds":60}))).unwrap();
        assert_eq!(a["ResultCode"],0);
        assert_eq!(a["completeRectificationAvailable"],false);
        assert!(a["Result"]["adequate"].as_bool().unwrap());
        assert_eq!(a["Result"]["maxLagnaDeltaDeg"],json!(0.6));
        let b=crate::test_shim::universal_backend_rpc(
            "india/rectification/rule".into(),
            Some(json!({"method":"resolution_diagnostics",
                "lagnaLons":[0.,10.,20.],"stepSeconds":60}))).unwrap();
        assert_eq!(b["Result"]["adequate"],false);
        assert!(b["Result"]["suggestedStepSeconds"].as_i64().unwrap()<60);
        assert!(compute_india_rectification_rule("scanner",&json!({})).is_err());
    }
}
