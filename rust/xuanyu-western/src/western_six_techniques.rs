//! Six authentic original Windows StarQue western techniques.
//! thirteenthchart.py (four systems), symbolicdir.py, agepoint.py.
//! All compare against actual executed Python source, not test stand-ins.
use xuanyu_ephe::EphemerisSession;
use serde_json::{json,Value};

use crate::western_primitives::norm360 as norm;
fn number(p:&Value,key:&str)->Result<f64,String>{
    let x=p[key].as_f64().ok_or_else(||format!("missing {key}"))?;
    if x.is_finite(){Ok(x)}else{Err(format!("non-finite {key}"))}
}
fn rounded(x:f64)->f64{(x*100.).round()/100.}
fn point_lon(q:&Value,id:&str)->Result<f64,String>{
    q.as_array().ok_or("invalid object list")?.iter()
        .find(|a|a["id"]==id).and_then(|a|a["lon"].as_f64())
        .ok_or_else(||format!("missing chart point {id}"))
}
fn objects(q:&Value)->Result<Vec<Value>,String>{
    let mut out=Vec::new();
    for v in q.as_array().ok_or("expected chart points")?{
        let lon=number(v,"lon")?;
        let id=v["id"].as_str().ok_or("point without id")?;
        out.push(json!({"id":id,"lon":norm(lon),"house":v["house"].as_str().unwrap_or("House1")}));
    }
    Ok(out)
}
fn object_map(q:&Value,mut transform:impl FnMut(&str,f64)->f64)->Result<Vec<Value>,String>{
    Ok(objects(q)?.into_iter().map(|mut o|{
        let s=o["id"].as_str().unwrap().to_string();
        let lon=o["lon"].as_f64().unwrap();
        o["lon"]=json!(norm(transform(&s,lon)));
        o
    }).collect())
}
fn derived(kind:&str,p:&Value)->Result<Value,String>{
    let asc=point_lon(&p["angles"],"Asc")?;
    let mc=point_lon(&p["angles"],"MC")?;
    let ratio=if kind=="thirteenth"{
        let sun=number(p,"sunSpeed")?;
        let moon=number(p,"moonSpeed")?;
        if sun==0.||moon==0.{return Err("thirteenth requires nonzero solar/lunar speeds".into());}
        moon/sun
    }else{0.};
    let h=if kind=="harmonic" {
        number(p,"harmonic")?.trunc().clamp(1.,360.)
    }else{0.};
    let node=if kind=="draconic"{point_lon(&p["objects"],"North Node")?}else{0.};
    let mut f=|_:&str,lon:f64|->f64{
        match kind{
            "dodecatemoria"=>{
                let sg=(norm(lon)/30.).floor();
                let d=norm(lon)-sg*30.;
                let part=(d/2.5).floor();
                ((sg+part).rem_euclid(12.))*30.+(d*12.).rem_euclid(30.)
            }
            "harmonic"=>norm(lon*h),
            "draconic"=>norm(lon-node),
            "thirteenth"=>{
                let sg=(norm(lon)/30.).floor();
                let within=norm(lon)-sg*30.;
                let interval=30./ratio;
                let step=(within/interval).trunc().min(12.);
                ((sg+step).rem_euclid(12.))*30.+(within-interval*step)/interval*30.
            }
            _=>lon
        }
    };
    if !["dodecatemoria","harmonic","draconic","thirteenth"].contains(&kind){
        return Err("unknown source derived chart".into());
    }
    let converted_asc=norm(f("Asc",asc));
    let converted_mc=norm(f("MC",mc));
    let transformed=object_map(&p["objects"],&mut f)?;
    let pars=object_map(&p["pars"],&mut f)?;
    let mut angles=objects(&p["angles"])?;
    for a in &mut angles{
        let lon=match a["id"].as_str().unwrap(){
            "Asc"=>converted_asc,"MC"=>converted_mc,
            "Desc"=>norm(converted_asc+180.),"IC"=>norm(converted_mc+180.),
            _=>return Err("unknown derived angle".into())
        };
        a["lon"]=json!(lon);
    }
    let house1=(converted_asc/30.).floor()*30.;
    let houses=(0..12).map(|i|json!({
        "id":format!("House{}",i+1),
        "lon":norm(house1+30.*(i as f64)),
        "size":30,
        "hsysDerived":"wholeFromAsc"})).collect::<Vec<_>>();
    Ok(json!({"objects":transformed,"pars":pars,"angles":angles,"houses":houses}))
}
fn sign_house(houses:&[f64;12],longitude:f64)->usize{
    for i in 0..12 {
        if norm(longitude-houses[i])<norm(houses[(i+1)%12]-houses[i]){
            return i+1;
        }
    }
    1
}
fn symbolic(p:&Value)->Result<Value,String>{
    let age=number(p,"ageYears")?;
    let rate=match p["rateKey"].as_str().unwrap_or("persian"){
        "naibod"=>0.9856473,"prophected"=>30.,_=>1.
    };
    let mut arc=age*rate;
    if p["direction"]=="converse"{arc= -arc;}
    let retro=p["nodeRetrograde"].as_bool().unwrap_or(false);
    let requested_orb=number(p,"asporb")?;
    let orb=if requested_orb<0.{1.}else{requested_orb};
    let houses=p["houses"].as_array().ok_or("missing natal houses")?;
    if houses.len()!=12{return Err("expected 12 natal houses".into());}
    let mut cusps=[0.;12];
    for (i,v) in houses.iter().enumerate(){cusps[i]=v.as_f64().ok_or("non numeric natal cusp")?;}
    let natal=objects(&p["objects"])?;
    let mut nat_with_angles=natal.clone();
    nat_with_angles.extend(objects(&p["angles"])?);
    let changed=object_map(&p["objects"],|id,lon|{
        if retro && (id=="North Node"||id=="South Node"){lon-arc}
        else{lon+arc}
    })?;
    let mut changed=changed;
    for o in &mut changed {
        o["house"]=json!(format!("House{}",sign_house(&cusps,o["lon"].as_f64().unwrap())));
    }
    let pars=object_map(&p["pars"],|_,lon|lon+arc)?;
    let angles=objects(&p["angles"])?;
    let houses_out=(0..12).map(|i|json!({
        "id":format!("House{}",i+1),"lon":norm(cusps[i]),
        "size":30,"hsysDerived":Value::Null
    })).collect::<Vec<_>>();
    let mut aspects=Vec::new();
    for dir in &changed{
        let mut hits=Vec::new();
        for source in &nat_with_angles {
            let a=dir["lon"].as_f64().unwrap();
            let b=source["lon"].as_f64().unwrap();
            let delta=(a-b).abs();
            let mut selected=None;
            if delta<orb || delta>360.-orb {
                selected=Some((0,if delta<orb{delta}else{360.-delta}));
            }else {
                for (target,other) in [(45.,315.),(90.,270.),(135.,225.)]{
                    if (delta-target).abs()<orb || (delta-other).abs()<orb{
                        let mut d=(delta-target).abs();
                        if d>orb{d=(delta-other).abs();}
                        selected=Some((target as u32,d));break;
                    }
                }
                if selected.is_none() && (delta-180.).abs()<orb{
                    selected=Some((180,(delta-180.).abs()));
                }
            }
            if let Some((aspect,d))=selected{
                hits.push(json!({"natalId":source["id"],"aspect":aspect,"delta":d}));
            }
        }
        aspects.push(json!({"directId":dir["id"],"objects":hits}));
    }
    Ok(json!({"objects":changed,"pars":pars,"angles":angles,
        "houses":houses_out,"aspects":aspects}))
}
fn agepoint(p:&Value)->Result<Value,String>{
    let jd=number(p,"jd")?;
    let lat=number(p,"lat")?;
    let lon=number(p,"geoLon")?;
    let max_age=p["maxAge"].as_i64().ok_or("invalid maxAge")?;
    if !(0..=200).contains(&max_age){return Err("maxAge outside supported range".into());}
    let session=EphemerisSession::new(None)?;
    let source=session.houses(jd,lat,lon,b'K',0)?;
    let mut cusps=source.cusps;
    let mut asc=norm(source.angles[0]);
    // Source chart may have a different zodiac. Derive its shift from
    // the actual chart Asc instead of fabricating a tropical adjustment.
    let offset=if let Some(chart_asc)=p["chartAsc"].as_f64(){
        let delta=norm(asc-chart_asc);
        if delta>180.{delta-360.}else{delta}
    }else{number(p,"offset")?};
    if offset.abs()>1e-6 {
        asc=norm(asc-offset);
        for v in &mut cusps {*v=norm(*v-offset);}
    }
    drop(session);
    let ids=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];
    let mut natal=Vec::new();
    for id in ids{
        if let Ok(v)=point_lon(&p["objects"],id){natal.push((id,v));}
    }
    let mut points=Vec::new();
    for age in 0..=max_age {
        let house=(age/6)%12;
        let frac=(age%6) as f64/6.;
        let start=cusps[house as usize];
        let span=norm(cusps[(house as usize+1)%12]-start);
        let longitude=norm(start+frac*span);
        let sign=["Aries","Taurus","Gemini","Cancer","Leo","Virgo",
            "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"]
            [(longitude/30.).floor() as usize%12];
        points.push(json!({
            "age":age,"apLon":rounded(longitude),"sign":sign,
            "signlon":rounded(longitude%30.),"house":house+1,
            "aspectTo":Value::Null,"aspect":Value::Null,"cuspCrossing":frac==0.
        }));
    }
    let mut crossings=Vec::<Value>::new();
    for hi in 0..12 {
        let start=cusps[hi];
        let span=norm(cusps[(hi+1)%12]-start);
        if span<=0.{continue;}
        for (id,plon) in &natal {
            let rel=norm(*plon-start);
            if rel>=span{continue;}
            let base=hi as f64*6.+6.*rel/span;
            let mut k=0;
            loop {
                let age=base+72.*k as f64;
                if age>max_age as f64{break;}
                crossings.push(json!({"age":rounded(age),"aspectTo":id,
                    "apLon":rounded(norm(*plon))}));
                k+=1;
            }
        }
    }
    crossings.sort_by(|a,b|{
        a["age"].as_f64().unwrap().total_cmp(&b["age"].as_f64().unwrap())
            .then_with(||a["aspectTo"].as_str().unwrap().cmp(b["aspectTo"].as_str().unwrap()))
    });
    for c in &crossings{
        let idx=c["age"].as_f64().unwrap() as usize;
        if idx>=points.len(){continue;}
        let entry=&mut points[idx];
        if entry.get("aspects").is_none(){entry["aspects"]=json!([]);}
        entry["aspects"].as_array_mut().unwrap().push(json!({
            "aspectTo":c["aspectTo"],"aspectAge":c["age"]}));
        if entry["aspectTo"].is_null(){
            entry["aspectTo"]=c["aspectTo"].clone();
            entry["aspect"]=json!("合");
            entry["aspectAge"]=c["age"].clone();
        }
    }
    Ok(json!({"asc":rounded(asc),"kochCusps":cusps.iter().map(|v|rounded(*v)).collect::<Vec<_>>(),
        "maxAge":max_age,"points":points,"crossings":crossings}))
}
pub fn compute(method:&str,p:&Value)->Result<Value,String>{
    match method{
        "thirteenth"|"dodecatemoria"|"harmonic"|"draconic"=>derived(method,p),
        "symbolic"=>symbolic(p),
        "agepoint"=>agepoint(p),
        _=>Err(format!("unknown six-technique method {method}"))
    }
}
#[cfg(test)]
mod tests{
    use super::*;
    fn cmp(a:&Value,b:&Value,path:&str){
        match b{
            Value::Object(map)=>{
                let obj=a.as_object().unwrap_or_else(||panic!("{path} expected object: {a}"));
                assert_eq!(obj.len(),map.len(),"{path} object size");
                for (key,v) in map{cmp(&obj[key],v,&format!("{path}.{key}"));}
            }
            Value::Array(vec)=>{
                let arr=a.as_array().unwrap_or_else(||panic!("{path} expected array"));
                assert_eq!(arr.len(),vec.len(),"{path} array length");
                for(i,v)in vec.iter().enumerate(){cmp(&arr[i],v,&format!("{path}[{i}]"));}
            }
            Value::Number(n)=>{
                let aa=a.as_f64().unwrap_or(f64::NAN);
                assert!((aa-n.as_f64().unwrap()).abs()<1e-7,
                    "{path}: {aa} vs {n}");
            }
            _=>assert_eq!(a,b,"{path}")
        }
    }
    #[test]
    fn six_source_techniques_61_real_python_chart_and_swiss_goldens(){
        let data:Value=serde_json::from_slice(&std::fs::read(
            std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("test-data/western-six-techniques-source-oracle.json")).unwrap()).unwrap();
        assert_eq!(data["cases"].as_array().unwrap().len(),61);
        for c in data["cases"].as_array().unwrap(){
            let out=compute(c["method"].as_str().unwrap(),&c["params"])
                .unwrap_or_else(|e|panic!("{} {e}",c["id"]));
            cmp(&out,&c["expected"],c["id"].as_str().unwrap());
        }
    }
    #[test]
    fn rpc_input_validation_and_no_fabricated_full_compatibility(){
        let q=json!({"method":"dodecatemoria","objects":[],"pars":[],"angles":[],
            "houses":[]});
        assert!(compute("missing-technique",&q).is_err());
        assert!(compute("agepoint",&q).is_err());
    }
}
