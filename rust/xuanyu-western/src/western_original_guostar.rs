//! Original Windows GuoStarSect.allTerm, sourced from
//! astrostudy/guostarsect/guostarsect.py and its 27-宿 guotables.py.
//! Native chart-only extraction: no uniform 28-mansion replacement and
//! no fallback natal longitudes or fabricated Moon life lodge.
use serde_json::{json,Value};
use std::collections::BTreeMap;
use std::sync::OnceLock;
const NONTRADITIONAL: [&str; 16] = [
    "Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
    "Uranus","Neptune","Pluto","North Node","South Node","Syzygy",
    "Pars Fortuna","Dark Moon","Purple Clouds"
];
const TRADITIONAL: [&str; 13] = [
    "Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
    "North Node","South Node","Syzygy","Pars Fortuna","Dark Moon","Purple Clouds"
];
fn tables()->&'static Value{
    static TABLES:OnceLock<Value>=OnceLock::new();
    TABLES.get_or_init(||serde_json::from_str(
        include_str!("../resources/western-guostar-27-original-tables.json"))
        .expect("Windows original GuoStar source tables are valid JSON"))
}
pub(super) fn source_su(id:&str, lon:f64)->Option<String>{
    if !lon.is_finite(){return None;}
    let t=&tables()["TERM_SU27"];
    let sign=t.get(id)?.as_array()?;
    let signlon=lon.rem_euclid(30.0);
    sign.iter().find(|entry|{
        let Some(a)=entry[1].as_f64() else{return false};
        let Some(b)=entry[2].as_f64() else{return false};
        a<=signlon&&signlon<b
    }).and_then(|entry|entry[0].as_str().map(str::to_string))
}
/// Returns the exact 27 sections, rotating so the actual natal Moon's
/// mansion begins the output. When Moon or original metadata is absent,
/// fail closed rather than declaring a dummy life mansion.
pub(super) fn calculate_guostar(objects:&[Value],traditional:bool)->Result<Value,String>{
    let t=tables();
    let list=t["LIST_SU"].as_array().ok_or("Windows 郭氏二十七宿名单缺失")?;
    if list.len()!=27{return Err("Windows 郭氏二十七宿名单不完整".into());}
    let roster:&[&str]=if traditional{&TRADITIONAL}else{&NONTRADITIONAL};
    let mut occupied:BTreeMap<String,Value>=BTreeMap::new();
    for su in list{
        let id=su.as_str().ok_or("郭氏二十七宿名称损坏")?;
        let mut term=t["SU27"][id].clone();
        if !term.is_object(){return Err("郭氏二十七宿原版资料不完整".into());}
        term["id"]=json!(id);
        term["planets"]=json!([]);
        occupied.insert(id.to_string(),term);
    }
    let mut life_su=None;
    for id in roster{
        let Some(point)=objects.iter().find(|o|o["id"]==*id)else{continue};
        let Some(lon)=point["lon"].as_f64()else{continue};
        let Some(sign)=point["sign"].as_str()else{continue};
        let Some(su)=source_su(sign,lon)else{continue};
        let Some(entry)=occupied.get_mut(&su)else{continue};
        if let Some(planets)=entry["planets"].as_array_mut(){
            planets.push(json!(id));
        }
        if *id=="Moon"{
            life_su=Some(su);
            let category=entry["category"].as_str().unwrap_or("");
            let birth=t["SU_CATEGORY"][category]["birth"].clone();
            if !birth.is_null(){
                if let Some(characters)=entry["character"].as_array_mut(){
                    characters.push(birth);
                }
            }
        }
    }
    let Some(life)=life_su else{
        return Err("缺少真实月亮黄经或原版命宿，拒绝构造郭氏二十七宿".into());
    };
    let first=list.iter().position(|x|x.as_str()==Some(life.as_str()))
        .ok_or("月亮命宿不在原版宿名单")?;
    let relations=t["LIST_SU_RELATION"].as_array()
        .ok_or("郭氏二十七宿相属表缺失")?;
    let sixhouse=t["LIST_SU_SIXHOUSE"].as_array()
        .ok_or("郭氏二十七宿五类六宫表缺失")?;
    let mut arranged=Vec::new();
    for j in 0..27 {
        let name=list[(first+j)%27].as_str().ok_or("宿名损坏")?;
        let mut item=occupied.remove(name).ok_or("缺少原版宿位")?;
        item["relation"]=relations.get(j).cloned().ok_or("缺少宿相属")?;
        item["sixhouse"]=Value::Null;
        arranged.push(item);
    }
    // Source allTerm() iterates the five definition counts (4,10,13,16,20)
    // without incrementing 's', so assignment indexes are count-1.
    for group in sixhouse{
        let count=group["count"].as_u64().ok_or("原版六宫格局计数无效")?;
        let idx=((count+26)%27) as usize;
        arranged[idx]["sixhouse"]=group["id"].clone();
    }
    Ok(json!(arranged))
}

#[cfg(test)]
mod genuine_guostar_tests{
    use super::*;
    #[test]
    fn source_real_moon_life_su_governs_27_segments(){
        let points=vec![
            json!({"id":"Moon","lon":4.0,"sign":"Aries"}),
            json!({"id":"Sun","lon":24.0,"sign":"Aries"}),
            json!({"id":"Mercury","lon":40.0,"sign":"Taurus"})
        ];
        let result=calculate_guostar(&points,false).unwrap();
        let arr=result.as_array().unwrap();
        assert_eq!(arr.len(),27);        // Actual independent Windows GuoStarSect.allTerm() AST output:
        // Moon at Aries 4° => 娄, Sun at Aries 24° => 胃,
        // Mercury at Taurus 10° => 毕; 5 original sixth-house anchors.
        assert_eq!(arr[0]["id"],"娄");
        assert_eq!(arr[1]["id"],"胃");
        assert_eq!(arr[3]["id"],"毕");
        assert_eq!(arr[26]["id"],"奎");
        assert_eq!(arr[0]["relation"],"命");
        assert_eq!(arr[0]["character"][2],"法合刚猛而捷疾有筋力。");

        assert!(arr[0]["planets"].as_array().unwrap().contains(&json!("Moon")));
        assert_eq!(arr[0]["character"].as_array().unwrap().len(),3);
        assert_eq!(arr[3]["sixhouse"],tables()["LIST_SU_SIXHOUSE"][0]["id"]);
        assert_eq!(arr[9]["sixhouse"],tables()["LIST_SU_SIXHOUSE"][1]["id"]);
        assert_eq!(arr[12]["sixhouse"],tables()["LIST_SU_SIXHOUSE"][2]["id"]);
        assert_eq!(arr[15]["sixhouse"],tables()["LIST_SU_SIXHOUSE"][3]["id"]);
        assert_eq!(arr[19]["sixhouse"],tables()["LIST_SU_SIXHOUSE"][4]["id"]);
    }
    #[test]
    fn absent_moon_must_not_make_fake_life_su(){
        assert!(calculate_guostar(&[json!({"id":"Sun","lon":45.0,"sign":"Taurus"})],false).is_err());
    }
}
