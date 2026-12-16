//! Source-equivalent Windows PerChart.getReceptions / _computeMutuals.
//! The source zodiacal dignities, Egyptian terms and Chaldean faces are
//! extracted unmodified from flatlib-ctrad2/flatlib/dignities/tables.py.
//! No generic 12-sign dignity approximation or guessed point is used.
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::OnceLock;

const PLANETS: [&str;10] = ["Sun","Moon","Mercury","Venus","Mars",
    "Jupiter","Saturn","Uranus","Neptune","Pluto"];
const DIG_KEYS: [&str;9] = ["ruler","exalt","dayTrip","nightTrip",
    "partTrip","term","face","exile","fall"];
const SELF_KEYS: [&str;9] = ["ruler","exalt","dayTrip","nightTrip",
    "partTrip","term","face","fall","exile"];
const ASPECTS: [f64;5] = [0.,60.,90.,120.,180.];
fn tables() -> &'static Value {
    static TABLES: OnceLock<Value> = OnceLock::new();
    TABLES.get_or_init(|| serde_json::from_str(
        include_str!("../resources/western-essential-original-tables.json"))
        .expect("Windows original essential dignities source table must parse"))
}
fn own<'a>(objects:&'a [Value], id:&str)->Option<&'a Value>{
    objects.iter().find(|p|p["id"]==id)
}
fn original_orb(id:&str)->f64{
    match id {
        "Sun"=>15.,"Moon"=>12.,"Mercury"=>7.,
        "Venus"|"Mars"=>8.,"Jupiter"|"Saturn"=>9.,
        "Uranus"|"Neptune"|"Pluto"=>5., _=>0.,
    }
}
fn effective_orb(id:&str,q:&Value)->f64{
    let override_value=q["orbs"].get(id).and_then(Value::as_f64)
        .filter(|x|x.is_finite()&&*x>=0.);
    let scale=q["orbScale"].as_f64()
        .filter(|x|x.is_finite()&&*x>0.).unwrap_or(1.);
    override_value.unwrap_or_else(||original_orb(id)*scale)
}
fn dignities(obj:&Value)->Option<BTreeMap<&'static str,String>>{
    let sign=obj["sign"].as_str()?;
    let lon=obj["signlon"].as_f64()?;
    if !lon.is_finite() || !(0.0..30.0).contains(&lon){return None;}
    let t=tables();
    let dignity=&t["ESSENTIAL_DIGNITIES"][sign];
    let face=&t["CHALDEAN_FACES"][sign];
    let terms=&t["EGYPTIAN_TERMS"][sign];
    if !dignity.is_object() {return None;}
    let string=|v:&Value|v.as_str().map(str::to_string);
    let mut map=BTreeMap::new();
    for (key,val) in [
        ("ruler",string(&dignity["ruler"])),
        ("exalt",string(&dignity["exalt"][0])),
        ("dayTrip",string(&dignity["trip"][0])),
        ("nightTrip",string(&dignity["trip"][1])),
        ("partTrip",string(&dignity["trip"][2])),
        ("term",terms.as_array().and_then(|a|a.iter().find(|item|{
            let start=item[1].as_f64().unwrap_or(-1.);
            let end=item[2].as_f64().unwrap_or(-1.);
            start<=lon && lon<end
        })).and_then(|item|string(&item[0]))),
        ("face",string(&face[(lon/10.).floor().clamp(0.,2.) as usize])),
        ("exile",string(&dignity["exile"])),
        ("fall",string(&dignity["fall"][0]))
    ]{
        if let Some(v)=val{map.insert(key,v);}
    }
    Some(map)
}
fn dignities_with_set(
    obj:&Value,
    set:Option<&crate::astroextra_engine::DignitySet>,
)->Option<BTreeMap<&'static str,String>>{
    let sign=obj["sign"].as_str()?;
    let lon=obj["signlon"].as_f64()?;
    if !lon.is_finite() || !(0.0..30.0).contains(&lon){return None;}
    if let Some(dignity_set)=set {
        if !crate::western_primitives::SIGNS.contains(&sign){return None;}
        let info=dignity_set.info(sign,lon);
        let mut map=BTreeMap::new();
        for key in DIG_KEYS {
            if let Some(v)=info.get(key).and_then(Value::as_str).filter(|s|!s.is_empty()){
                map.insert(key,v.to_owned());
            }
        }
        return Some(map);
    }
    dignities(obj)
}
fn in_dignities(
    dignities:&BTreeMap<String,BTreeMap<&'static str,String>>,
    position:&str, ruler:&str, keys:&[&'static str]
)->Vec<String>{
    let Some(info)=dignities.get(position) else{return vec![]};
    keys.iter().filter_map(|key|if info.get(key).is_some_and(|x|x==ruler){
        Some((*key).to_string())
    }else{None}).collect()
}
fn good(key:&str)->bool{key=="ruler"||key=="exalt"}
fn filtered(v:Vec<String>)->Vec<String>{
    v.into_iter().filter(|x|x!="exile"&&x!="fall").collect()
}
fn aspect_receives(obj_b:&Value,obj_a:&Value,q:&Value)->bool {
    let (Some(lon_b),Some(lon_a))=(obj_b["lon"].as_f64(),obj_a["lon"].as_f64())
        else{return false};
    if !lon_b.is_finite()||!lon_a.is_finite(){return false;}
    let id_b=obj_b["id"].as_str().unwrap_or("");
    let id_a=obj_a["id"].as_str().unwrap_or("");
    if id_b==id_a{return false;}
    let sep=(lon_b-lon_a).abs().rem_euclid(360.);
    let distance=sep.min(360.-sep);
    let orb_b=effective_orb(id_b,q);
    let orb_a=effective_orb(id_a,q);
    let mode=q["orbSystem"].as_str().unwrap_or("perObject");
    let lum_bonus=q["luminaryOrbBonus"].as_f64()
        .or_else(||q["luminaryOrbBonus"].as_str().and_then(|s|s.trim().parse().ok()))
        .map(|value|value/100.)
        .filter(|x|x.is_finite()&&(0.0..=1.).contains(x)).unwrap_or(0.);
    let light=|id:&str|if ["Sun","Moon","Asc","MC"].contains(&id){
        1.+lum_bonus
    }else{1.};
    let sign_b=obj_b["sign"].as_str().unwrap_or("");
    let sign_a=obj_a["sign"].as_str().unwrap_or("");
    let sign_order=["Aries","Taurus","Gemini","Cancer","Leo","Virgo",
        "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
    for angle in ASPECTS {
        let error=(distance-angle).abs();
        let sign_match=||{
            let Some(b)=sign_order.iter().position(|s|*s==sign_b)else{return false};
            let Some(a)=sign_order.iter().position(|s|*s==sign_a)else{return false};
            let sep=(b as i32-a as i32).abs();
            sep.min(12-sep)*30==angle as i32
        };
        let eligible=match mode{
            "byAspect"=>error<=if angle==60.{4.}else{8.},
            "wholeSign"=>sign_match(),
            "wholeSignMoiety"=>sign_match()&&
                error<=(orb_a*light(id_a)+orb_b*light(id_b))/2.,
            _=> error<=orb_a*light(id_a)||error<=orb_b*light(id_b)
        };
        // flatlib.aspects.isAspecting ultimately also requires its
        // initiating object B's own orb, strictly <, regardless of policy.
        if eligible {return error<orb_b;}
    }
    false
}
#[cfg(test)]
pub(super) fn receptions_mutuals(objects:&[Value],params:&Value)->(Value,Value){
    receptions_mutuals_impl(objects,params,false,true)
}

pub(super) fn receptions_mutuals_with_sect(objects:&[Value],params:&Value,is_diurnal:bool)->(Value,Value){
    receptions_mutuals_impl(objects,params,false,is_diurnal)
}

/// Derived charts recompute their per-object dignity table after relocation.
/// Reuse those values so reception results honor the selected bounds and
/// triplicity, including the chart's day/night variant.
pub(super) fn derived_receptions_mutuals(objects:&[Value],params:&Value)->(Value,Value){
    receptions_mutuals_impl(objects,params,true,true)
}

fn receptions_mutuals_impl(objects:&[Value],params:&Value,derived:bool,is_diurnal:bool)->(Value,Value){
    let tradition=crate::western_objects::source_truthy(params.get("tradition"));
    let strong=params.get("strongRecption")
        .map(|v|crate::western_objects::source_truthy(Some(v))).unwrap_or(true);
    let roster=&PLANETS[..if tradition&&!derived{7}else{10}];
    let dignity_set=if !derived {
        crate::astroextra_engine::DignitySet::new(params,is_diurnal).ok()
    } else { None };
    let dignities:BTreeMap<String,BTreeMap<&'static str,String>> = roster.iter()
        .filter_map(|id|own(objects,id).and_then(|obj|{
            if !derived{return dignities_with_set(obj,dignity_set.as_ref())}
            let info=obj["dignities"].as_object()?;
            Some(DIG_KEYS.iter().filter_map(|key|info.get(*key)
                .and_then(Value::as_str).map(|v|(*key,v.to_owned()))).collect())
        })
            .map(|dig|((*id).to_string(),dig))).collect();
    let mut normal=Vec::new();
    let mut abnormal=Vec::new();
    for a in roster {
        for b in roster {
            if a==b{continue;}
            let (Some(obj_a),Some(obj_b))=(own(objects,a),own(objects,b))
                else{continue};
            if !aspect_receives(obj_b,obj_a,params){continue;}
            // Original chartdynamics.receives(A,B) = inDignities(B,A)
            let rec=in_dignities(&dignities,b,a,&DIG_KEYS);
            if rec.is_empty(){continue;}
            let clean=filtered(rec.clone());
            if !clean.iter().any(|x|good(x))&&!(clean.len()>1&&!strong){continue;}
            let self_dig=in_dignities(&dignities,b,b,&SELF_KEYS);
            let item=json!({"beneficiary":b,"supplier":a,
                "beneficiaryDignity":self_dig,"supplierRulerShip":rec});
            if self_dig.iter().any(|x|x=="exile"||x=="fall"){
                abnormal.push(item);
            }else{normal.push(item);}
        }
    }
    let receptions=json!({"normal":normal,"abnormal":abnormal});
    let mut mutual_normal=Vec::new();
    let mut mutual_abnormal=Vec::new();
    for (idx,a) in roster.iter().enumerate(){
        for b in &roster[idx+1..]{
            if own(objects,a).is_none()||own(objects,b).is_none(){continue;}
            let org_ab=in_dignities(&dignities,a,b,&DIG_KEYS);
            let org_ba=in_dignities(&dignities,b,a,&DIG_KEYS);
            let ab=filtered(org_ab.clone());
            let ba=filtered(org_ba.clone());
            let abstrong=ab.iter().any(|x|good(x));
            let bastrong=ba.iter().any(|x|good(x));
            let qualifies=if strong{abstrong&&bastrong}else{
                (ab.len()>1&&ba.len()>1) || (abstrong&&bastrong)
                || (abstrong&&ba.len()>1) || (ab.len()>1&&bastrong)
            };
            if !qualifies{continue;}
            // Original stores dignity[B,A] first, then dignity[A,B].
            let (ba,ab)=if strong{(ba,ab)}else{(org_ba,org_ab)};
            let item=json!({"planetA":{"id":a,"rulerShip":ba},
                "planetB":{"id":b,"rulerShip":ab}});
            if item["planetA"]["rulerShip"].as_array().is_some_and(|v|v.iter()
                .any(|x|x=="exile"||x=="fall"))||
               item["planetB"]["rulerShip"].as_array().is_some_and(|v|v.iter()
                .any(|x|x=="exile"||x=="fall")){
                mutual_abnormal.push(item);
            }else{mutual_normal.push(item);}
        }
    }
    (receptions,json!({"normal":mutual_normal,"abnormal":mutual_abnormal}))
}

#[cfg(test)]
mod source_original_receptions_tests{
    use super::*;
    #[test]
    fn independent_original_python_perchart_methods_golden(){
        // The reference PerChart.getReceptions/_computeMutuals methods
        // were run from the Windows AST with original flatlib essential
        // and ChartDynamics; Swiss ephemeris was not mocked as an oracle.
        let signs = [
            "Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra",
            "Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"
        ];
        let data=[("Sun",10.0),("Moon",130.0),("Mercury",133.0),
            ("Venus",70.0),("Mars",155.0),("Jupiter",348.0),("Saturn",312.0)];
        let objects:Vec<Value>=data.into_iter().map(|(id,lon)| {
            let sign = signs[(lon/30.0) as usize];
            json!({"id":id,"lon":lon,"sign":sign,"signlon":lon%30.0})
        }).collect();
        let (receptions,mutuals)=receptions_mutuals(
            &objects,&json!({"tradition":true,"strongRecption":true}));
        assert_eq!(receptions,json!({"normal":[
            {"beneficiary":"Moon","supplier":"Sun",
             "beneficiaryDignity":[],"supplierRulerShip":["ruler","dayTrip"]},
            {"beneficiary":"Mercury","supplier":"Sun",
             "beneficiaryDignity":[],"supplierRulerShip":["ruler","dayTrip"]},
            {"beneficiary":"Venus","supplier":"Mercury",
             "beneficiaryDignity":[],"supplierRulerShip":["ruler","nightTrip"]},
            {"beneficiary":"Jupiter","supplier":"Venus",
             "beneficiaryDignity":["ruler","face"],"supplierRulerShip":["exalt","dayTrip"]}
        ],"abnormal":[]}));
        assert_eq!(mutuals,json!({"normal":[],"abnormal":[]}));
    }
    #[test]
    fn real_original_python_ast_strong_reception_mutual_and_abnormal_golden(){
        let signs = [
            "Aries","Taurus","Gemini","Cancer","Leo","Virgo",
            "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"
        ];
        let data=[("Sun",91.54),("Moon",146.71),("Mercury",22.87),
            ("Venus",63.71),("Mars",131.55),("Jupiter",325.87),("Saturn",15.26)];
        let objects:Vec<Value>=data.into_iter().map(|(id,lon)| {
            let sign = signs[(lon/30.0) as usize];
            json!({"id":id,"lon":lon,"sign":sign,"signlon":lon%30.0})
        }).collect();
        let (rec,mutual)=receptions_mutuals(&objects,&json!({
            "tradition":true,"strongRecption":true
        }));
        assert_eq!(mutual,json!({"normal":[
            {"planetA":{"id":"Sun","rulerShip":["ruler","dayTrip"]},
             "planetB":{"id":"Moon","rulerShip":["ruler","partTrip"]}}
        ],"abnormal":[]}));
        assert_eq!(rec,json!({"normal":[
            {"beneficiary":"Moon","supplier":"Sun","beneficiaryDignity":[],
             "supplierRulerShip":["ruler","dayTrip"]},
            {"beneficiary":"Sun","supplier":"Moon","beneficiaryDignity":[],
             "supplierRulerShip":["ruler","partTrip"]},
            {"beneficiary":"Sun","supplier":"Jupiter","beneficiaryDignity":[],
             "supplierRulerShip":["exalt"]}
        ],"abnormal":[
            {"beneficiary":"Saturn","supplier":"Mars",
             "beneficiaryDignity":["partTrip","fall"],
             "supplierRulerShip":["ruler"]}
        ]}));
    }
    #[test]
    fn original_weak_reception_matrix_has_normal_and_abnormal_mutuals(){
        let signs = [
            "Aries","Taurus","Gemini","Cancer","Leo","Virgo",
            "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"
        ];
        let data=[("Sun",329.86),("Moon",162.06),("Mercury",41.01),
            ("Venus",55.47),("Mars",84.33),("Jupiter",307.83),("Saturn",94.59)];
        let objects:Vec<Value>=data.into_iter().map(|(id,lon)| {
            let sign = signs[(lon/30.0) as usize];
            json!({"id":id,"lon":lon,"sign":sign,"signlon":lon%30.0})
        }).collect();
        let (rec,mutual)=receptions_mutuals(&objects,&json!({
            "tradition":true,"strongRecption":false
        }));
        assert_eq!(mutual,json!({"normal":[
            {"planetA":{"id":"Moon","rulerShip":["exalt","nightTrip","face"]},
             "planetB":{"id":"Mercury","rulerShip":["ruler","exalt"]}},
            {"planetA":{"id":"Venus","rulerShip":["dayTrip","face"]},
             "planetB":{"id":"Saturn","rulerShip":["term","face"]}},
            {"planetA":{"id":"Jupiter","rulerShip":["exalt"]},
             "planetB":{"id":"Saturn","rulerShip":["ruler","dayTrip"]}}
        ],"abnormal":[
            {"planetA":{"id":"Moon","rulerShip":["exalt","nightTrip"]},
             "planetB":{"id":"Venus","rulerShip":["dayTrip","term","face","fall"]}},
            {"planetA":{"id":"Mars","rulerShip":["nightTrip","term","fall"]},
             "planetB":{"id":"Saturn","rulerShip":["dayTrip","term"]}}
        ]}));
        assert_eq!(rec,json!({"normal":[
            {"beneficiary":"Mercury","supplier":"Moon",
             "beneficiaryDignity":["term"],
             "supplierRulerShip":["exalt","nightTrip","face"]},
            {"beneficiary":"Moon","supplier":"Mercury",
             "beneficiaryDignity":["nightTrip"],
             "supplierRulerShip":["ruler","exalt"]}
        ],"abnormal":[
            {"beneficiary":"Saturn","supplier":"Moon",
             "beneficiaryDignity":["exile"],
             "supplierRulerShip":["ruler","partTrip"]},
            {"beneficiary":"Sun","supplier":"Saturn",
             "beneficiaryDignity":["exile"],
             "supplierRulerShip":["ruler","dayTrip","term"]}
        ]}));
    }
    #[test]
    fn empty_real_chart_does_not_invent_receptions_or_mutuals(){
        let (r,m)=receptions_mutuals(&[],&json!({}));
        assert_eq!(r,json!({"normal":[],"abnormal":[]}));
        assert_eq!(m,json!({"normal":[],"abnormal":[]}));
    }
}
