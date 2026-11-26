//! Seven independent classical western degree techniques from original
//! Windows StarQue astrostudy/classical_tables.py.
use serde_json::{json, Value, Map};
use std::sync::OnceLock;

const SIGNS:[&str;12]=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra",
    "Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const CHALDEAN:[&str;7]=["Saturn","Jupiter","Mars","Sun","Venus","Mercury","Moon"];
const SIGN_RULERS:[&str;12]=["Mars","Venus","Mercury","Moon","Sun","Mercury",
    "Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const METHODS:[&str;7]=["mansion","gender","monomoiria","ninthPart","darijan","quality","special"];

fn tables()->&'static Value{
    static TABLES:OnceLock<Value>=OnceLock::new();
    TABLES.get_or_init(||serde_json::from_str(
        include_str!("../resources/western-classical-degree-tables.json"))
        .expect("source-extracted classical tables must be valid JSON"))
}
fn number(v:&Value,key:&str)->Result<f64,String>{
    let n=v[key].as_f64().ok_or_else(||format!("{key} must be numeric"))?;
    if !n.is_finite() || n.abs()>1e11 {return Err(format!("invalid {key}"));}
    Ok(n)
}
fn angle_mod(a:f64)->f64{a.rem_euclid(360.)}
fn idx_sign(sign:&str)->Option<usize>{SIGNS.iter().position(|s|*s==sign)}
fn run_length_match(runs:&Value,local:f64)->Option<Value>{
    let mut elapsed=0.;
    let entries=runs.as_array()?;
    for entry in entries{
        let item=entry.as_array()?;
        elapsed+=item.get(1)?.as_f64()?;
        if local<elapsed{return item.first().cloned();}
    }
    entries.last()?.get(0).cloned()
}
fn degree_in_map(table:&Value,sign:&str,degree:i64)->bool{
    table.get(sign).and_then(Value::as_array).is_some_and(|a|
        a.iter().any(|item|item.as_i64()==Some(degree)))
}
/// Keep the original Python's distinct degree-index conventions for each
/// source function. A valid caller provides a real ecliptic longitude and
/// sign + local-degree from the current chart, never canned demo coordinates.
pub fn compute(method:&str, params:&Value)->Result<Value,String>{
    if !METHODS.contains(&method) {return Err(format!("unknown original classical technique {method}"));}
    let t=tables();
    let lon=if ["mansion","monomoiria","ninthPart"].contains(&method){
        number(params,"lon")?
    }else{0.};
    let sign=if ["gender","darijan","quality","special"].contains(&method){
        params["sign"].as_str().ok_or("missing natal zodiac sign")?
    }else{""};
    let local=if ["gender","darijan","quality","special"].contains(&method){
        number(params,"signlon")?
    }else{0.};
    let answer=match method {
        "mansion"=>{
            let width=360./28.;
            let i=((angle_mod(lon)/width).trunc() as usize)%28;
            let entry=&t["lunarMansions"][i];
            if !entry.is_array(){return Err("missing real lunar mansion constant".into());}
            let start=((i as f64)*width*10000.).round()/10000.;
            json!({"idx":i+1,"name":entry[0],"cn":entry[1],
                "nature":entry[2],"use":entry[3],"startDeg":start})
        }
        "gender"=>{
            let Some(ranges)=t["masculineDegrees"].get(sign).and_then(Value::as_array) else{
                return Ok(Value::Null);
            };
            let deg=local.trunc() as i64+1;
            let masculine=ranges.iter().any(|r|{
                match (r[0].as_i64(),r[1].as_i64()){
                    (Some(lo),Some(hi))=>lo<=deg&&deg<=hi,
                    _=>false
                }
            });
            json!(if masculine{"masculine"}else{"feminine"})
        }
        "monomoiria"=>{
            let i=(lon.trunc() as i64).rem_euclid(7) as usize;
            json!(CHALDEAN[i])
        }
        "ninthPart"=>{
            let i=((lon/(10./3.)).trunc() as i64).rem_euclid(12) as usize;
            json!(SIGNS[i])
        }
        "darijan"=>{
            let Some(i)=idx_sign(sign)else{return Ok(Value::Null);};
            let decan=(local/10.).trunc().clamp(0.,2.) as usize;
            json!(SIGN_RULERS[(i+decan*4)%12])
        }
        "quality"=>{
            let Some(runs)=t["degreeQuality"].get(sign)else{return Ok(Value::Null);};
            let clamped=local.clamp(0.,29.999);
            run_length_match(runs,clamped).unwrap_or(Value::Null)
        }
        "special"=>{
            let deg=(local.trunc() as i64+1).clamp(1,30);
            let mut properties=Map::new();
            for (key,category) in [
                ("pitted","pittedDegrees"),
                ("azemene","azemeneDegrees"),
                ("fortune","fortuneDegrees")
            ]{
                if degree_in_map(&t[category],sign,deg){
                    properties.insert(key.into(),json!(true));
                }
            }
            if properties.is_empty(){Value::Null}else{Value::Object(properties)}
        }
        _=>unreachable!()
    };
    Ok(answer)
}
pub fn compute_all(params:&Value)->Result<Value,String>{
    let mut result=Map::new();
    for method in METHODS{result.insert(method.into(),compute(method,params)?);}
    Ok(Value::Object(result))
}
#[cfg(test)]
mod tests{
    use super::*;
    fn compare(a:&Value,b:&Value,path:&str){
        match b {
            Value::Object(fields)=>{
                let got=a.as_object().unwrap_or_else(||panic!("{path} expected object: {a}"));
                assert_eq!(got.len(),fields.len(),"{path} field count");
                for(k,v)in fields{compare(&got[k],v,&format!("{path}.{k}"));}
            }
            Value::Array(items)=>{
                let got=a.as_array().unwrap_or_else(||panic!("{path} expected array"));
                assert_eq!(got.len(),items.len(),"{path} array count");
                for(i,v)in items.iter().enumerate(){compare(&got[i],v,&format!("{path}[{i}]"));}
            }
            Value::Number(n)=>{
                let v=a.as_f64().unwrap_or(f64::NAN);
                assert!((v-n.as_f64().unwrap()).abs()<1e-8,"{path}: {v} != {n}");
            }
            _=>assert_eq!(a,b,"{path}")
        }
    }
    fn golden()->Value {
        serde_json::from_slice(&std::fs::read(
            std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("test-data/western-classical-degree-source-oracle.json")).unwrap()).unwrap()
    }
    #[test]
    fn seven_authentic_classical_techniques_4102_original_python_cases(){
        let golden=golden();
        let cases=golden["cases"].as_array().unwrap();
        assert_eq!(cases.len(),4102);
        let mut seen=std::collections::BTreeSet::new();
        for c in cases {
            let method=c["method"].as_str().unwrap();
            seen.insert(method);
            let real=compute(method,&c["params"])
                .unwrap_or_else(|e|panic!("{}: {e}",c["id"]));
            compare(&real,&c["expected"],c["id"].as_str().unwrap());
        }
        assert_eq!(seen.len(),7);
    }
    #[test]
    fn invalid_method_or_missing_chart_values_fails_without_fake_fallback(){
        assert!(compute("unknown",&json!({})).is_err());
        assert!(compute("mansion",&json!({})).is_err());
        assert!(compute("quality",&json!({"sign":"Aries"})).is_err());
        assert_eq!(compute("quality",&json!({"sign":"Unknown","signlon":5})).unwrap(),Value::Null);
    }
}
