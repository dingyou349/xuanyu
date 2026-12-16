//! The five graha dasha families, retaining their original D1/display bases.
use crate::{india_basics as basics, india_dasha as dasha, india_primitives as p};
use chrono::NaiveDateTime;
use xuanyu_ephe::stable_order::sort_number_then;
use serde_json::{json, Map, Value};
use std::{cmp::{Ordering, Reverse}, collections::BTreeMap};

pub fn compute_india_graha_dasha_method(method:&str,display:&Value,params:&Value,
        d1:Option<&Value>,now_local:&str)->Result<Value,String> {
    let d1=d1.unwrap_or(display);
    let year=dasha::normalized_dasha_year_length(params);
    let birth=dasha::source_birth(display["params"]["birth"].as_str());
    match method {
        "naisargika"=>naisargika(d1,params,birth,year),
        "mula"=>Ok(mula(display,d1,birth,year).unwrap_or_else(|reason|unavailable(&reason))),
        "sudarshanaChakra"=>Ok(sudarshana(d1,birth,year,now_local).unwrap_or_else(|reason|unavailable(&reason))),
        "taraDasha"=>Ok(tara(display,d1,birth,year,now_local,dasha::zone_minutes(&params["zone"])).unwrap_or_else(|_|unavailable("tara_dasha_failed"))),
        "akkg"=>Ok(akkg(display,d1,params,birth,year).unwrap_or_else(|_|unavailable("akkg_failed"))),
        _=>Err(format!("Unsupported India graha dasha method {method}")),
    }
}
fn unavailable(reason:&str)->Value {json!({"available":false,"reason":reason})}
fn object<'a>(chart:&'a Value,id:&str)->Option<&'a Value> {
    chart["chart"]["objects"].as_array()?.iter().find(|o|o["id"]==id)
}
fn sign_index(o:&Value)->Result<usize,String> {
    let raw=o["sign"].as_str().ok_or_else(||match &o["sign"] {
        Value::Null=>"None".into(), Value::Bool(true)=>"True".into(), Value::Bool(false)=>"False".into(),
        Value::Array(_)=>"unhashable type: 'list'".into(), Value::Object(_)=>"unhashable type: 'dict'".into(),
        v=>v.to_string(),
    })?;
    p::SIGNS.iter().position(|s|*s==raw).ok_or_else(||format!("'{raw}'"))
}
fn cn(pid:&str)->&str {
    match pid {"Sun"=>"日","Moon"=>"月","Mars"=>"火","Mercury"=>"水","Jupiter"=>"木",
        "Venus"=>"金","Saturn"=>"土","North Node"=>"罗","South Node"=>"计",_=>pid}
}
fn vims(pid:&str)->i64 {
    match pid {"Sun"=>6,"Moon"=>10,"Mars"=>7,"Mercury"=>17,"Jupiter"=>16,"Venus"=>20,
        "Saturn"=>19,"North Node"=>18,"South Node"=>7,_=>0}
}
fn odd_footed(si:usize)->bool {[0,1,2,6,7,8].contains(&si)}
fn dates(birth:Option<NaiveDateTime>,start:f64,end:f64,year:f64)->(Value,Value) {
    let Some(birth)=birth else {return(Value::Null,Value::Null);};
    match(dasha::add_days(birth,start*year),dasha::add_days(birth,end*year)) {
        (Ok(a),Ok(b))=>(json!(dasha::date_string(a)),json!(dasha::date_string(b))),
        _=>(Value::Null,Value::Null),
    }
}
#[derive(Clone)]
struct Entry {pid:&'static str,si:usize,house:usize,degree:f64,dignity:&'static str}
fn dignity_rank(dig:&str)->i64 {
    match dig {"deep_exaltation"|"exaltation"=>5,"moolatrikona"=>4,"own_sign"=>3,"debilitation"=>1,_=>2}
}
fn ordered(chart:&Value,reference:usize,stable_degree_ties:bool)->Result<Vec<Entry>,String> {
    let mut entries=Vec::new();
    for pid in p::JYOTISH_PLANETS {
        let Some(o)=object(chart,pid) else{continue;};
        let si=sign_index(o)?;
        let degree=p::source_number(&o["signlon"]).map_err(|_|p::python_float_error(&o["signlon"]))?;
        let dignity=basics::source_dignity(pid,&o["sign"],&o["signlon"]).unwrap_or("neutral");
        entries.push(Entry{pid,si,house:(si+12-reference)%12+1,degree,dignity});
    }
    let odd=reference%2==0;
    let group=|house:usize|match house%3 {1=>0,2=>if odd{1}else{2},_=>if odd{2}else{1}};
    let rank = |entry: &Entry| (group(entry.house), Reverse(dignity_rank(entry.dignity)));
    if stable_degree_ties {
        let mut ranked = BTreeMap::<_, Vec<Entry>>::new();
        for entry in entries {
            ranked.entry(rank(&entry)).or_default().push(entry);
        }
        return Ok(ranked.into_values()
            .flat_map(|rows| sort_number_then(rows, |entry| -entry.degree, |_, _| Ordering::Equal))
            .collect());
    }
    entries.sort_by(|a,b|rank(a).cmp(&rank(b)).then_with(||b.degree.total_cmp(&a.degree)));
    Ok(entries)
}
fn naisargika(d1:&Value,params:&Value,birth:Option<NaiveDateTime>,year:f64)->Result<Value,String> {
    let Some(birth)=birth else{return Ok(unavailable("birth_date_outside_python_datetime_range"));};
    let variants=dasha::normalize_dasha_variants(&params["dashaVariants"]);
    let mode=variants["naisargikaOrder"].as_str().unwrap();
    let mut order=vec![("Moon",1),("Mars",2),("Mercury",9),("Venus",20),("Jupiter",18),("Sun",20),("Saturn",50)];
    if mode=="kendra_strength" {
        if let Some(asc)=object(d1,"Asc") {
            if let Ok(lagna)=sign_index(asc) {
                let mut ranks=Vec::new(); let mut valid=true;
                for (pid,_) in &order[1..] {
                    let rank=if let Some(o)=object(d1,pid) {
                        match sign_index(o) {Ok(si)=>{let h=(si+12-lagna)%12+1;((h-1)%3,h)},Err(_)=>{valid=false;(3,99)}}
                    }else{(3,99)};
                    ranks.push((*pid,rank));
                }
                if valid {order[1..].sort_by_key(|(pid,_)|ranks.iter().find(|x|x.0==*pid).unwrap().1);}
            }
        }
    }
    let mut periods=Vec::new();let mut age=0;
    for (pid,years) in order {
        let (start,end)=dates(Some(birth),age as f64,(age+years) as f64,year);
        periods.push(json!({"planet":pid,"planetCN":cn(pid),"years":years,"startAge":age,"endAge":age+years,"start":start,"end":end}));
        age+=years;
    }
    Ok(json!({"available":true,"mode":"varahamihira","totalYears":120,"orderMode":mode,
        "note":if mode=="fixed_natural"{"Varahamihira 成熟序(月→火→水→金→木→日→土);年龄段通行"}
            else{"kendra 强度序(自月亮起,余曜按 kendra→panaphara→apoklima·组内宫距升序;年数不变)"},
        "antardashaNote":"中运按相位加权(对望 1/7·四八位 1/4·强相更高),完整权值表待原典,暂不输出","periods":periods}))
}
fn mula(display:&Value,d1:&Value,birth:Option<NaiveDateTime>,year:f64)->Result<Value,String> {
    let Some(asc)=object(display,"Asc") else{return Ok(unavailable("missing_lagna"));};
    let lagna=sign_index(asc)?;
    // v3.15 counts near-equal sign degrees as ties within each house group and dignity.
    let entries=ordered(d1,lagna,true)?;
    let mt=[4,1,0,5,8,6,10,10,7];
    let years_for=|en:&Entry| {
        let i=p::JYOTISH_PLANETS.iter().position(|pid|*pid==en.pid).unwrap();
        let n=if odd_footed(en.si){(mt[i]+12-en.si)%12+1}else{(en.si+12-mt[i])%12+1} as i64;
        let adjust=match en.dignity{"exaltation"|"deep_exaltation"=>1,"debilitation"=>-1,_=>0};
        let years=vims(en.pid)-((n-1)+adjust);
        if years==0{vims(en.pid)}else{years.abs()}
    };
    let mut maha=Vec::new();let mut age=0.0;
    for round in [1,2] {
        for en in &entries {
            let first=years_for(en);
            let years=if round==1{first as f64}else{(vims(en.pid)-first).max(0) as f64};
            let(start,end)=dates(birth,age,age+years,year);
            let sign=p::SIGNS[en.si];
            maha.push(json!({"planet":en.pid,"planetCN":cn(en.pid),"sign":sign,"signLabel":basics::sign_label(sign),
                "house":en.house,"years":years,"round":round,"start":start,"end":end}));
            age+=years;
        }
    }
    Ok(json!({"available":true,"system":"Mula","totalYears":120,"lagna":p::SIGNS[lagna],
        "order":entries.iter().map(|en|cn(en.pid)).collect::<Vec<_>>(),"mahadashas":maha,
        "note":"Mūla=Lagna Kendrādi Graha;期长由数到本三角座±庙旺得;二轮补足 120(Sārāvalī 系)。"}))
}
fn sudarshana(d1:&Value,birth:Option<NaiveDateTime>,year:f64,now_local:&str)->Result<Value,String> {
    let(Some(sun),Some(moon),Some(asc))=(object(d1,"Sun"),object(d1,"Moon"),object(d1,"Asc")) else {
        return Ok(unavailable("missing_sun_moon_or_lagna"));
    };
    let(sun,moon,asc)=(sign_index(sun)?,sign_index(moon)?,sign_index(asc)?);
    let current=birth.and_then(|birth| {
        let now=NaiveDateTime::parse_from_str(now_local,"%Y-%m-%d %H:%M:%S%.f").ok()?;
        let duration=now.signed_duration_since(birth);
        let seconds=duration.num_microseconds()? as f64/1_000_000.0;
        let age=seconds/86400.0/year;
        Some((age.trunc() as i64).rem_euclid(12)+1)
    });
    let rows:Vec<Value>=(1..=12).map(|n| {
        let sl=p::SIGNS[(sun+n-1)%12];let cl=p::SIGNS[(moon+n-1)%12];let jl=p::SIGNS[(asc+n-1)%12];
        json!({"year":n,"sl":sl,"slLabel":basics::sign_label(sl),"cl":cl,"clLabel":basics::sign_label(cl),
            "jl":jl,"jlLabel":basics::sign_label(jl),"current":current==Some(n as i64)})
    }).collect();
    Ok(json!({"available":true,"system":"SudarshanaChakra","cycleYears":12,"currentYear":current,"rows":rows,
        "wheels":{"SL":"太阳(灵)","CL":"月(心)","JL":"上升(身)"},
        "note":"每宫 1 太阳年、12 年循环;三轮(日 SL/月 CL/升 JL)并读,全 3 合→最强。固定-Lagna 标准式。"}))
}
fn tara(display:&Value,d1:&Value,birth:Option<NaiveDateTime>,year:f64,now_local:&str,zone:Option<i64>)->Result<Value,String> {
    let Some(asc)=object(display,"Asc") else{return Ok(unavailable("missing_lagna"));};
    let Some(birth)=birth else{return Ok(unavailable("birth_date_outside_python_datetime_range"));};
    let entries=ordered(display,sign_index(asc)?,false)?;
    if entries.is_empty(){return Ok(unavailable("missing_planets"));}
    let order:Vec<&str>=entries.iter().map(|en|en.pid).collect();
    let first=order[0];
    let nak=object(d1,first).map(|o|p::source_number(&o["lon"]).and_then(dasha::nakshatra_from_lon)).transpose()?;
    let remaining=nak.as_ref().and_then(|n|n["remainingRatio"].as_f64()).unwrap_or(1.0);
    let now=NaiveDateTime::parse_from_str(now_local,"%Y-%m-%d %H:%M:%S%.f").map_err(|e|e.to_string())?;
    let mut result=dasha::build_ordered_vimshottari_periods(&order,birth,now,year,remaining,zone)?;
    let first_lord=result["mahadashas"][0]["lord"].clone();
    let applicable=entries.iter().any(|en|[1,4,7,10].contains(&en.house));
    for(k,v) in json!({"available":true,"system":"TaraDasha","label":"Tara 大运(kendra 强度序 · Vimshottari 年表)",
        "applicable":applicable,"applicabilityNote":if applicable{"至少一行星在 kendra 时适用"}else{"kendra 无行星:条件未满足(仍可备览)"},
        "totalYears":120,"yearLengthDays":year,"orderPlanets":order,"seedNakshatra":nak,"firstLord":first_lord}).as_object().unwrap() {
        result[k]=v.clone();
    }
    Ok(result)
}
fn akkg(display:&Value,d1:&Value,params:&Value,birth:Option<NaiveDateTime>,year:f64)->Result<Value,String> {
    let Some(birth)=birth else{return Ok(unavailable("birth_date_outside_python_datetime_range"));};
    let mut longitudes=Map::new();
    for pid in p::KARAKA_PLANETS {if let Some(o)=object(d1,pid){longitudes.insert(pid.into(),o["lon"].clone());}}
    let karakas=p::chara_karakas(&Value::Object(longitudes),&params["karakaScheme"])?;
    let Some(ak)=karakas[0]["planet"].as_str().and_then(|pid|object(d1,pid).map(|o|(pid,o))) else {
        return Ok(unavailable("missing_atmakaraka"));
    };
    let reference=sign_index(ak.1)?;
    let entries=ordered(display,reference,false)?;
    let firsts:Vec<Value>=entries.iter().map(|en| {
        let own=match en.pid {"North Node"=>&["Aquarius"][..],"South Node"=>&["Scorpio"][..],pid=>p::own_signs(pid)};
        let count=own.iter().map(|sg| {
            let oi=p::SIGNS.iter().position(|s|s==sg).unwrap();
            if odd_footed(en.si){(oi+12-en.si)%12+1}else{(en.si+12-oi)%12+1}
        }).min().unwrap_or(1) as i64;
        let mut years=if count==1{12}else{count-1};
        years+=match en.dignity{"exaltation"|"deep_exaltation"=>1,"debilitation"=>-1,_=>0};
        json!({"planet":en.pid,"planetCN":cn(en.pid),"sign":p::SIGNS[en.si],"house":en.house,
            "years":years.clamp(1,12),"count":count,"dignity":en.dignity})
    }).collect();
    let mut maha=Vec::new();let mut age=0.0;
    for cycle in [1,2] {
        for first in &firsts {
            let f=first["years"].as_i64().unwrap();
            let years=if cycle==1||f==12{f}else{12-f};
            let(start,end)=dates(Some(birth),age,age+years as f64,year);
            let mut row=first.clone();
            row["years"]=json!(years);row["cycle"]=json!(cycle);row["start"]=start;row["end"]=end;
            row["startAge"]=json!(p::round_decimal(age,2));row["endAge"]=json!(p::round_decimal(age+years as f64,2));
            maha.push(row);age+=years as f64;
        }
    }
    Ok(json!({"available":true,"system":"AKKG","label":"Karaka Kendradi Graha(AK 播种)","atmakaraka":ak.0,
        "seedSign":p::SIGNS[reference],"yearLengthDays":year,"mahadashas":maha,
        "note":"年=(数到所主之座−1)·自座12·庙旺±1·钳1-12;二轮=12−首轮(12 仍 12);双主取沿数向近者"}))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::OnceLock;
    fn oracle()-> &'static Value {
        static DATA:OnceLock<Value>=OnceLock::new();
        DATA.get_or_init(||serde_json::from_str(include_str!("../test-data/india-graha-dasha-oracle.json")).unwrap())
    }
    fn compare(got:&Value,want:&Value,path:&str) {
        match (got,want) {
            (Value::Object(a),Value::Object(b))=> {
                assert_eq!(a.len(),b.len(),"{path} fields");
                for (k,v) in b {compare(&a[k],v,&format!("{path}/{k}"));}
            },
            (Value::Array(a),Value::Array(b))=> {
                assert_eq!(a.len(),b.len(),"{path} length");
                for (i,(a,b)) in a.iter().zip(b).enumerate(){compare(a,b,&format!("{path}/{i}"));}
            },
            (Value::Number(a),Value::Number(b))=> {
                let(a,b)=(a.as_f64().unwrap(),b.as_f64().unwrap());
                assert!((a-b).abs()<=2e-8,"{path}: {a} != {b}");
            },
            _=>assert_eq!(got,want,"{path}"),
        }
    }
    #[test]
    fn india_mula_v315_keeps_graha_order_when_node_degrees_tie() {
        for (offset, order) in [
            (-1e-11, ["North Node", "South Node"]),
            (0.0, ["North Node", "South Node"]),
            (1e-11, ["North Node", "South Node"]),
            (1e-7, ["South Node", "North Node"]),
        ] {
            let chart = json!({"params": {"birth": "1990-01-01 12:00:00"}, "chart": {"objects": [
                {"id": "Asc", "sign": "Aries", "signlon": 5.0},
                {"id": "North Node", "sign": "Aries", "lon": 10.0, "signlon": 10.0},
                {"id": "South Node", "sign": "Libra", "lon": 190.0 + offset, "signlon": 10.0 + offset},
            ]}});
            let result = compute_india_graha_dasha_method("mula", &chart, &json!({}), None, "2026-01-01 12:00:00").unwrap();
            assert_eq!(result["available"], true);
            let periods = result["mahadashas"].as_array().unwrap();
            assert_eq!(periods.iter().map(|row| row["planet"].as_str().unwrap()).collect::<Vec<_>>(),
                [order[0], order[1], order[0], order[1]]);
            let ends = if offset <= 1e-9 {
                ["1998-01-01", "2004-01-02", "2014-01-01", "2015-01-01"]
            } else {
                ["1996-01-02", "2004-01-02", "2005-01-01", "2015-01-01"]
            };
            assert_eq!(periods.iter().map(|row| row["end"].as_str().unwrap()).collect::<Vec<_>>(), ends);
            assert_eq!(periods[0]["end"], periods[1]["start"]);
            assert_eq!(periods[1]["end"], periods[2]["start"]);
        }
    }

    #[test]
    fn india_graha_dasha_independent_review_source_dignity_boundaries() {
        let data:Value=serde_json::from_str(include_str!("../test-data/india-natal-review-boundary-oracle.json")).unwrap();
        for case in data["cases"].as_array().unwrap() {
            for (method,expected) in case["expectedGraha"].as_object().unwrap() {
                let actual=compute_india_graha_dasha_method(method,&case["display"],&case["params"],
                    (!case["d1"].is_null()).then_some(&case["d1"]),case["nowLocal"].as_str().unwrap()).unwrap_or(Value::Null);
                compare(&actual,expected,&format!("review/{}/{}",case["id"],method));
            }
        }
    }
    #[test]
    fn india_graha_dasha_all_original_five_families() {
        for case in oracle()["cases"].as_array().unwrap() {
            for (method,expected) in case["expected"].as_object().unwrap() {
                let actual=compute_india_graha_dasha_method(method,&case["display"],&case["params"],
                    (!case["d1"].is_null()).then_some(&case["d1"]),case["nowLocal"].as_str().unwrap()).unwrap_or(Value::Null);
                compare(&actual,expected,&format!("{}/{}",case["id"],method));
            }
        }
    }
    #[test]
    fn india_graha_dasha_native_actual_kernel_compounds() {
        for case in oracle()["cases"].as_array().unwrap().iter().filter(|c|c["native"]==true) {
            let d1=crate::india_kernel::compute_india_kernel(&case["params"]).unwrap();
            let mut display=d1.clone();
            let chartnum=case["chartnum"].as_i64().unwrap();
            if chartnum!=1 {crate::india_kernel::apply_india_varga(&mut display,chartnum,case["variant"].as_str()).unwrap();}
            for (method,expected) in case["expected"].as_object().unwrap() {
                let actual=compute_india_graha_dasha_method(method,&display,&case["params"],Some(&d1),
                    case["nowLocal"].as_str().unwrap()).unwrap_or(Value::Null);
                compare(&actual,expected,&format!("native/{}/{}",case["id"],method));
            }
        }
    }
}
