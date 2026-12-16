//! Original Windows astrostudy/termdirection.py TermDirection.getList.
//! Distinct pdtype=2 (clockwise) and =3 (anticlockwise). Not the same as
//! the ASC x 60 bounds framework and never a Ptolemy aspect fallback.
use crate::{astro_engine, astro_term_distributions_original as asc_time};
use xuanyu_ephe::chart_parameters;
use super::terms_source;
use serde_json::{json,Value};
const SIGNIFICATOR_OBJECTS:[&str;12]=[
 "Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
 "Pars Fortuna","North Node","South Node","Dark Moon","Purple Clouds"
];
fn dist(lat:f64,asc:f64,lon:f64,clockwise:bool)->f64{
    if clockwise {
        if asc>lon{asc_time::asc_sign_time(lat,lon,asc)}
        else{asc_time::asc_sign_time(lat,0.,asc)
            +asc_time::asc_sign_time(lat,lon,360.)}
    } else {
        if asc<lon{asc_time::asc_sign_time(lat,asc,lon)}
        else{asc_time::asc_sign_time(lat,asc,360.)
            +asc_time::asc_sign_time(lat,0.,lon)}
    }
}
fn register(out:&mut Vec<(String,f64)>,lat:f64,asc:f64,
    id:String,lon:f64,clockwise:bool){
    out.push((id,dist(lat,asc,lon.rem_euclid(360.),clockwise)));
}
pub(super) fn compute_terms(q:&Value)->Result<Value,String>{
    let aspects=super::parse_aspects(q)?;
    compute_terms_with_aspects(q,&aspects)
}

/// Both source protocols accept numeric aspects and retain duplicates; TD's
/// independent adapter preserves its own validation and response envelope.
pub(crate) fn compute_terms_with_aspects(q:&Value,aspects:&[(f64,String)])->Result<Value,String>{
    let clockwise=q["pdtype"].as_i64()==Some(2);
    let time=chart_parameters::chart_time(q)?;
    let latitude=chart_parameters::coordinate(
        q.get("lat").or_else(||q.get("latitude")),0.,90.)?;
    let turn=if latitude<0. && crate::western_objects::source_truthy(q.get("southchart")){180.}else{0.};
    let mut physical=q.clone();
    if turn!=0. {physical["southchart"]=json!(false);}
    let q=&physical;
    if q.get("lon").or_else(||q.get("longitude")).is_none(){
        return Err("界限向运必须有真实出生经纬度".into());
    }
    let natal=astro_engine::compute_western_chart(q)?;
    let objects=natal["chart"]["objects"].as_array()
        .ok_or("界限向运需要原生本命星体")?;
    let find=|name:&str|->Result<f64,String>{
        objects.iter().find(|o|o["id"]==name)
            .and_then(|o|o["lon"].as_f64())
            .ok_or(format!("原版本命缺少 {name} 的真实黄经"))
    };
    let asc=find("Asc")?;
    let variant=q["termsVariant"].as_i64().unwrap_or(0);
    let boundaries=terms_source::term_direction_boundaries(
        variant,q,natal["isDiurnal"].as_bool().unwrap_or(true))?;
    let mut sig=Vec::<(String,f64)>::with_capacity(14);
    let mut prom=Vec::<(String,f64)>::with_capacity(180);
    for name in SIGNIFICATOR_OBJECTS{
        let lon=find(name)?;
        register(&mut sig,latitude,asc,format!("N_{name}_0"),lon,clockwise);
    }
    for name in ["Asc","MC"]{
        let lon=find(name)?;
        register(&mut sig,latitude,asc,format!("N_{name}_0"),lon,clockwise);
    }
    for (asp,label) in aspects {
        for name in SIGNIFICATOR_OBJECTS {
            let lon=find(name)?;
            if *asp==0.||*asp==180. {
                register(&mut prom,latitude,asc,format!("N_{name}_{label}"),
                    lon+*asp,clockwise);
            }else{
                register(&mut prom,latitude,asc,format!("D_{name}_{label}"),
                    lon-*asp,clockwise);
                register(&mut prom,latitude,asc,format!("S_{name}_{label}"),
                    lon+*asp,clockwise);
            }
        }
    }
    // In the original TermDirection._buildTerms clockwise chooses the
    // *start* of each boundary, anticlockwise the *end* of the same term.
    let mut term_promissors=Vec::<(String,f64)>::new();
    for (i,(ruler,sign,start)) in boundaries.iter().enumerate(){
        let end=if (i+1)%5==0 {
            (i/5+1) as f64*30.
        }else{boundaries[i+1].2};
        let lon=(if clockwise{*start}else{end})-turn;
        let id=format!("T_{ruler}_{sign}");
        // Python's per-sign dict replaces an earlier boundary when a custom
        // table repeats a ruler, while keeping that ruler's first insertion.
        if let Some(existing)=term_promissors.iter_mut().find(|(key,_)|*key==id){
            existing.1=lon;
        }else{
            term_promissors.push((id,lon));
        }
    }
    for (id,lon) in term_promissors {
        register(&mut prom,latitude,asc,id,lon,clockwise);
    }
    for name in SIGNIFICATOR_OBJECTS {
        let lon=find(name)?;
        for (prefix,reflected) in [
            ("A",360.-lon+180.),("C",360.-lon)
        ]{
            register(&mut prom,latitude,asc,format!("{prefix}_{name}"),
                reflected,clockwise);
        }
    }
    // TermDirection._arc: if significator.dist < promissor.dist => 100,
    // strictly 0 < arc < MAX_ARC(100). The original getList ignores
    // ordinary pdYears, direct/converse flags and extended PD rosters.
    let mut rows=Vec::<(f64,String,String,String)>::new();
    for (prom_id,prom_dist) in &prom{
        for (sig_id,sig_dist) in &sig{
            if prom_id==sig_id{continue;}
            let arc=if sig_dist>=prom_dist {sig_dist-prom_dist} else {100.};
            if arc>0.&&arc<100.{
                rows.push((arc,prom_id.clone(),sig_id.clone(),"T".into()));
            }
        }
    }
    rows.sort_by(|a,b|a.0.total_cmp(&b.0)
        .then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2)));
    let values=rows.into_iter().map(|(arc,prom,sig,cat)|{
        let when=asc_time::local_date_for_arc(
            time.jd,time.zone_offset,arc)?;
        Ok(json!([arc,prom,sig,cat,when]))
    }).collect::<Result<Vec<_>,String>>()?;
    Ok(json!({
        "pdlist":values,"count":values.len(),
        "pdFramework":"aspect",
        "pdtype":if clockwise{2}else{3},
        "projection":q["pdProjection"].as_str().unwrap_or("ptolemy"),
        "termsVariant":variant,
        "scope":"Original TermDirection: 12 natal objects × aspects, 60 bounds, 12 antiscia and 12 contra; clockwise or anticlockwise signasc-time",
        "limitations":[
         "TermDirection is its own ASC-sign-time algorithm; not Ptolemy sphere",
         "Complete independently recorded original birth-case event-set goldens pending"
        ]
    }))
}

#[cfg(test)]
mod original_term_direction_tests {
    use super::*;
    fn base()->Value {
        json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
          "lat":"39N54","lon":"116E28","pdtype":2,
          "pdFramework":"aspect","pdProjection":"horosa_legacy",
          "pdYears":1,"pdTerms":0,"pdDirect":0,"pdConverse":0,
          "termsVariant":0,"pdaspects":[0,60,90,120,180]})
    }
    #[test]
    fn original_beijing_term_events_use_source_ascensional_table_in_both_directions() {
        let mut q=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
          "lat":"39n54","lon":"116e24","pdtype":2,"pdYears":50,"pdaspects":[0,90]});
        let cw=super::super::compute(&q).unwrap();
        let rows=cw["pdlist"].as_array().unwrap();
        assert_eq!(rows.len(),370);
        let r=rows.iter().find(|r|r[1]=="T_Jupiter_Capricorn" && r[2]=="N_MC_0").unwrap();
        assert!((r[0].as_f64().unwrap()-0.5955480220771676).abs()<1e-9);
        assert_eq!(r[4],"1990-08-07 00:27:44");
        q["pdtype"]=json!(3);
        q["termsVariant"]=json!(1);
        let reverse=super::super::compute(&q).unwrap();
        let rows=reverse["pdlist"].as_array().unwrap();
        assert_eq!(rows.len(),405);
        let r=rows.iter().find(|r|r[1]=="N_Pars Fortuna_0" && r[2]=="N_Purple Clouds_0").unwrap();
        assert!((r[0].as_f64().unwrap()-0.030206366291842812).abs()<1e-9);
        assert_eq!(r[4],"1990-01-12 12:46:59");
        assert_eq!(rows[64][1],"C_Pars Fortuna");
        assert_eq!(rows[64][2],"N_North Node_0");
        assert_eq!(rows[65][1],"A_South Node");
        assert_eq!(rows[65][2],"N_Pars Fortuna_0");
    }
    #[test]
    fn clockwise_and_anticlockwise_full_native_original_objects_and_bounds() {
        let q=base();
        let cw=super::super::compute(&q).expect("genuine clockwise term direction");
        let list=cw["pdlist"].as_array().unwrap();
        assert!(list.len()>50,"term-direction event set too small: {}",list.len());
        assert!(list.iter().all(|r|r.as_array().is_some_and(|a|a.len()==5)
            && r[3]=="T" && r[0].as_f64().is_some_and(|v|v>0.&&v<100.)));
        for prefix in ["T_","D_","S_","A_","C_","N_"] {
            assert!(list.iter().any(|r|r[1].as_str().unwrap().starts_with(prefix)),
                "missing original promissor {prefix}");
        }
        assert!(list.iter().any(|r|r[2]=="N_Asc_0"));
        assert!(list.iter().any(|r|r[2]=="N_MC_0"));
        let mut reverse=q.clone();
        reverse["pdtype"]=json!(3);
        let acw=super::super::compute(&reverse).unwrap();
        assert_eq!(acw["pdtype"],3);
        assert_ne!(cw["pdlist"],acw["pdlist"]);
        assert_eq!(cw["pdtype"],2);
        assert_eq!(cw["count"].as_u64().unwrap() as usize,list.len());
    }
    #[test]
    fn original_term_direction_ignores_pd_year_key_and_projection_but_uses_variant() {
        let q=base();
        let a=super::super::compute(&q).unwrap();
        let mut changed=q.clone();
        changed["pdTimeKey"]=json!("Naibod");
        changed["pdYears"]=json!(400);
        changed["pdProjection"]=json!("ptolemy");
        changed["pdTerms"]=json!(1);
        changed["pdAntiscia"]=json!(1);
        changed["pdDirect"]=json!(1);
        changed["pdConverse"]=json!(1);
        assert_eq!(a["pdlist"],super::super::compute(&changed).unwrap()["pdlist"]);
        changed["termsVariant"]=json!(2);
        assert_ne!(a["pdlist"],super::super::compute(&changed).unwrap()["pdlist"]);
    }
    #[test]
    fn source_original_custom_sect_terms_and_invalid_custom_rejects() {
        let mut q=base();
        let day=json!([["jupiter",6],["venus",6],["mercury",6],
                       ["mars",6],["saturn",6]]);
        let night=json!([["saturn",8],["jupiter",7],["mercury",6],
                         ["venus",5],["mars",4]]);
        q["time"]=json!("00:30:00"); // nocturnal source selects night table
        q["termsVariant"]=json!(4);
        q["customTermsDay"]=json!(vec![day;12]);
        q["customTermsNight"]=json!(vec![night;12]);
        let a=super::super::compute(&q).unwrap();
        assert!(a["pdlist"].as_array().unwrap().iter().any(|r|
            r[1].as_str().unwrap().starts_with("T_")));
        q["customTermsNight"]=Value::Null;
        assert_ne!(a["pdlist"],super::super::compute(&q).unwrap()["pdlist"]);
        q["customTermsDay"]=json!([]);
        assert!(super::super::compute(&q).is_err());
    }
}
