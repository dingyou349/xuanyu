//! Windows PerChart.besiegementDetail, _besiege_defense,
//! _is_strong_house, using the *already calculated* original aspect attacks,
//! natal seven-planet geometry and mutual reception structures.
//! This is a separate extended classical technique; helper.getChartObj
//! historically exposes only three basic surround categories.
use serde_json::{json,Value};
use std::collections::{BTreeMap,BTreeSet};
const SIGNS:[&str;12]=["Aries","Taurus","Gemini","Cancer","Leo","Virgo",
    "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const RULERS:[&str;12]=["Mars","Venus","Mercury","Moon","Sun","Mercury",
    "Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const ASPECTS:[i32;8]=[-120,-90,-60,0,60,90,120,180];
const GOOD:[&str;5]=["Jupiter","Sun","Venus","Moon","Mercury"];
const WEAK:[&str;4]=["House3","House6","House8","House12"];
fn lookup<'a>(objects:&'a [Value],id:&str)->Option<&'a Value>{
    objects.iter().find(|o|o["id"].as_str()==Some(id))
}
fn lon(obj:&Value)->Option<f64>{
    obj["lon"].as_f64().filter(|x|x.is_finite()&&*x>=0.&&*x<360.)
}
fn strong_house(id:&str,objects:&[Value])->bool{
    let Some(obj)=lookup(objects,id)else{return false};
    let explicitly=obj["ruleHouses"].as_array().map(|xs|
        xs.iter().filter_map(Value::as_str).collect::<Vec<_>>());
    let derived=||{
        let Some(asc)=lookup(objects,"Asc")else{return vec![];};
        let Some(asc_sign)=asc["sign"].as_str()else{return vec![];};
        let Some(base)=SIGNS.iter().position(|s|*s==asc_sign)else{return vec![];};
        (0..12).filter_map(|i|{
            if RULERS[(base+i)%12]==id{
                Some(format!("House{}",i+1))
            }else{None}
        }).collect::<Vec<String>>()
    };
    let ruled:Vec<String>=if let Some(v)=explicitly{
        v.into_iter().map(str::to_string).collect()
    }else{derived()};
    if ruled.iter().any(|s|WEAK.contains(&s.as_str())){return false;}
    if !ruled.is_empty(){return true;}
    !WEAK.contains(&obj["house"].as_str().unwrap_or(""))
}
fn signed_from(point:f64,target:f64)->f64{
    (point-target+180.).rem_euclid(360.)-180.
}
fn original_defense(target:&str,target_lon:f64,eps:&[Value],objects:&[Value])->Value{
    let mut nearest:BTreeMap<&str,(&str,f64)>=BTreeMap::new();
    for ep in eps{
        let (Some(id),Some(p))=(ep["id"].as_str(),ep["lon"].as_f64())
            else{continue};
        let d=signed_from(p,target_lon);
        let side=if d>0.{"春"}else{"秋"};
        if nearest.get(side).is_none_or(|(_,dist)|d.abs()<*dist){
            nearest.insert(side,(id,d.abs()));
        }
    }
    let mut result=vec![];
    for candidate in GOOD {
        if candidate==target{continue;}
        let Some(obj)=lookup(objects,candidate)else{continue};
        let Some(yl)=lon(obj)else{continue};
        let mut best:(i32,f64)=(0,f64::INFINITY);
        for aspect in ASPECTS {
            let d=signed_from((yl+aspect as f64+360.).rem_euclid(360.),target_lon);
            if d.abs()<best.1.abs(){best=(aspect,d);}
        }
        let side=if best.1>0.{"春"}else{"秋"};
        let Some((attacker,delta))=nearest.get(side)else{continue};
        if best.1.abs()>delta+1e-6{continue;}
        let orb=(best.1.abs()*100.).round()/100.;
        result.push(json!({"id":candidate,"aspect":best.0,"side":side,
            "against":attacker,"orb":orb,"byBody":best.0==0,
            "strong":(strong_house(candidate,objects)&&
                ["Jupiter","Sun","Venus"].contains(&candidate)),
            "selfTrap":(["Moon","Mercury"].contains(&candidate))}));
    }
    json!(result)
}
pub(super) fn calculate(objects:&[Value],attacks:&Value,mutuals:&Value)->Value{
    let Some(map)=attacks.as_object()else{return json!([])};
    if map.is_empty(){return json!([]);}
    // Windows list of normal and abnormal mutual reception pairs, with
    // Sun/Jupiter only authorized to restrain when ruling strong houses.
    let mut restrained:BTreeMap<String,Vec<String>>=BTreeMap::new();
    let mut mitems=vec![];
    if let Some(items)=mutuals["normal"].as_array(){mitems.extend(items);}
    if let Some(items)=mutuals["abnormal"].as_array(){mitems.extend(items);}
    for item in mitems {
        let a=item["planetA"]["id"].as_str();
        let b=item["planetB"]["id"].as_str();
        for authority in ["Sun","Jupiter"]{
            if !strong_house(authority,objects){continue;}
            if a==Some(authority){
                if let Some(other)=b{restrained.entry(other.into()).or_default().push(authority.into());}
            }else if b==Some(authority){
                if let Some(other)=a{restrained.entry(other.into()).or_default().push(authority.into());}
            }
        }
    }
    let mut besieged:BTreeSet<String>=BTreeSet::new();
    for (id,at) in map{
        if ["SunMoon","VenusJupiter","MarsSaturn"].iter()
            .any(|key|at[*key].as_array().is_some_and(|x|!x.is_empty())){
            besieged.insert(id.clone());
        }
    }
    // serde_json map defaults to sorted key order. Original Py dict comes
    // from Sun/Moon/Mercury/Venus/Mars/Jupiter/Saturn iteration, so restore it.
    let mut result=vec![];
    for target in ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"]{
        let Some(at)=map.get(target)else{continue};
        let Some(obj)=lookup(objects,target)else{continue};
        let (Some(sign),Some(target_lon))=(obj["sign"].as_str(),lon(obj))
            else{continue};
        let Some(tsi)=SIGNS.iter().position(|x|*x==sign)else{continue};
        for (key,kind,nature) in [
            ("MarsSaturn","围攻","凶"),
            ("VenusJupiter","围荣","富"),
            ("SunMoon","围耀","贵")
        ]{
            let Some(eps)=at[key].as_array()else{continue};
            if eps.is_empty(){continue;}
            let malefic=key=="MarsSaturn";
            let mut besiegers=vec![];
            for ep in eps{
                let Some(bid)=ep["id"].as_str()else{continue};
                let Some(b)=lookup(objects,bid)else{continue};
                let Some(bsign)=b["sign"].as_str()else{continue};
                let Some(bsi)=SIGNS.iter().position(|s|*s==bsign)else{continue};
                let off=(bsi+12-tsi)%12;
                let season=if (7..=11).contains(&off){
                    if off==9{"夏"}else{"春"}
                }else if (1..=5).contains(&off){
                    if off==3{"冬"}else{"秋"}
                }else{"中"};
                let speed=b["lonspeed"].as_f64().unwrap_or(0.);
                let d=ep["delta"].as_f64().unwrap_or(0.);
                let mut item=json!({"id":bid,"aspect":ep["aspect"].clone(),
                    "season":season,"retro":speed<0.,
                    "delta":(d*100.).round()/100.});
                if malefic{
                    item["restrained"]=json!(restrained.get(bid).cloned().unwrap_or_default());
                    item["counterBesieged"]=json!(besieged.contains(bid));
                }
                besiegers.push(item);
            }
            let severe=malefic&&besiegers.iter().any(|item:&Value|
                item["season"]=="春"||item["season"]=="夏");
            let defense=if malefic{
                original_defense(target,target_lon,eps,objects)
            }else{json!([])};
            let target_retro=obj["lonspeed"].as_f64().unwrap_or(0.)<0.;
            result.push(json!({"target":target,"type":key,"kind":kind,
                "nature":nature,"besiegers":besiegers,"targetRetro":target_retro,
                "severe":if malefic{json!(severe)}else{Value::Null},
                "defense":defense}));
        }
    }
    json!(result)
}

#[cfg(test)]
mod original_python_besiegement_golden {
    use super::*;
    #[test]
    fn source_strong_house_ascent_sign_rulership_even_when_planet_occupies_weak_house(){
        // Original PerChart.setupRulers enumerates the twelve signs from
        // Asc sign, NOT from every relocated house cusp. Aries rising:
        // Moon rules H4 (strong) despite occupying H3, whereas Jupiter
        // rules H9 and H12 and fails because H12 is weak.
        let objects=vec![
            json!({"id":"Asc","sign":"Aries"}),
            json!({"id":"Moon","house":"House3"}),
            json!({"id":"Sun","house":"House8"}),
            json!({"id":"Jupiter","house":"House9"}),
            json!({"id":"Saturn","house":"House12"}),
        ];
        assert!(strong_house("Moon",&objects));
        assert!(strong_house("Sun",&objects));
        assert!(!strong_house("Jupiter",&objects));
        // Saturn rules H10/H11, both strong, even when it occupies H12.
        assert!(strong_house("Saturn",&objects));
    }
    #[test]
    fn original_windows_ast_seven_planet_three_siege_types_with_defense_golden(){
        // Actual source original besiegementDetail / _besiege_defense AST
        // executed against explicit seven bodies, equal-size Houses and
        // empty mutuals, with all speed values positive and no ruled houses.
        let positions:[(&str,f64);7]=[("Sun",18.),("Moon",65.),("Mercury",125.),
            ("Venus",172.),("Mars",190.),("Jupiter",248.),("Saturn",302.)];
        let mut objects:Vec<Value>=positions.into_iter().map(|(id,degree)|{
            let idx=(degree/30.) as usize;
            json!({"id":id,"lon":degree,"sign":SIGNS[idx],
                "house":format!("House{}",idx+1),"ruleHouses":[],
                "lonspeed":1.})
        }).collect();
        // The original synthetic oracle has explicit empty ruleHouses.
        let surround=crate::astro_engine::original_surround::calculate(&objects,&[]);
        let answer=calculate(&objects,&surround["attacks"],&json!({"normal":[],"abnormal":[]}));
        let details=answer.as_array().unwrap();
        assert_eq!(details.len(),7);
        assert_eq!(details[0]["target"],"Moon");
        assert_eq!(details[0]["type"],"MarsSaturn");
        assert_eq!(details[0]["kind"],"围攻");
        assert_eq!(details[0]["nature"],"凶");
        assert_eq!(details[0]["severe"],true);
        assert_eq!(details[0]["defense"],json!([
            {"id":"Jupiter","aspect":180,"side":"春","against":"Mars",
             "orb":3.,"byBody":false,"strong":true,"selfTrap":false},
            {"id":"Mercury","aspect":-60,"side":"秋","against":"Saturn",
             "orb":0.,"byBody":false,"strong":false,"selfTrap":true}
        ]));
        assert_eq!(details[1]["target"],"Mercury");
        assert_eq!(details[1]["severe"],false);
        assert_eq!(details[2]["kind"],"围耀");
        assert!(details[2]["severe"].is_null());
        assert_eq!(details[4]["target"],"Jupiter");
        assert_eq!(details[4]["defense"][0]["against"],"Saturn");
        assert_eq!(details[6]["target"],"Saturn");
        objects.clear();
        assert_eq!(calculate(&objects,&json!({}),&json!({})),json!([]));
    }
}
