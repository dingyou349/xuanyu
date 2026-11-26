//! Faithful Windows PerChart.surroundPlanets(), surroundAttacks() and
//! surroundHouses(), plus their original oriental/occidental helper geometry.
//! The original expressly uses only seven traditional planets in these paths,
//! even when the general natal chart includes outer planets.
use serde_json::{json, Value};

const SEVEN: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];
const SIGNS: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
const ASPECT_POINTS: [i32;8] = [-120,-90,-60,0,60,90,120,180];

fn lookup<'a>(objects: &'a [Value], id: &str) -> Option<&'a Value> {
    objects.iter().find(|obj| obj["id"].as_str() == Some(id))
}
fn longitude(obj: &Value) -> Option<f64> {
    obj["lon"].as_f64().filter(|lon| lon.is_finite() && *lon >= 0. && *lon < 360.)
}
fn side(reference: f64, other: f64) -> (bool, f64) {
    // Keep the Windows original's literal comparisons, including its
    // asymmetric special cases at the 0°/180° seam.
    let opposite = if reference <= 180. {reference+180.}else{reference-180.};
    let oriental = (opposite<other && other<reference)
        || (0.<=other && other<reference && opposite>180.)
        || (opposite>180. && other>opposite);
    let delta=if oriental {(reference-other).rem_euclid(360.)}
        else {(other-reference).rem_euclid(360.)};
    (oriental,delta)
}
fn closest_seven<'a>(objects:&'a [Value])->Vec<(&'static str,f64)>{
    SEVEN.iter().filter_map(|id|lookup(objects,id)
        .and_then(longitude).map(|lon|(*id,lon))).collect()
}
fn orb(id:&str)->f64{
    // source flatlib-ctrad2/flatlib/props.py::object.orb mapping:
    match id{"Sun"=>15.,"Moon"=>12.,"Mercury"=>7.,
        "Venus"|"Mars"=>8.,"Jupiter"|"Saturn"=>9.,_=>0.}
}
fn first_sides(lon:f64,roster:&[(&str,f64)],without:Option<&str>)->
    (Vec<Value>,Vec<Value>){
    let mut oriental=vec![];
    let mut occidental=vec![];
    for (id,l) in roster {
        if Some(*id)==without{continue;}
        let (is_orient,d)=side(lon,*l);
        if is_orient{oriental.push(json!({"id":id,"delta":d}));}
        else{occidental.push(json!({"id":id,"delta":d}));}
    }
    // Python stable sort and original seven-planet roster order.
    let sorted=|a:&Value,b:&Value|a["delta"].as_f64().unwrap_or(f64::INFINITY)
        .total_cmp(&b["delta"].as_f64().unwrap_or(f64::INFINITY));
    oriental.sort_by(sorted);
    occidental.sort_by(sorted);
    (oriental,occidental)
}
fn planets(objects:&[Value])->Value{
    let roster=closest_seven(objects);
    let mut result=json!({"Sun":[],"Moon":[],"BySunMoon":null});
    for (id,lon) in &roster {
        let (east,west)=first_sides(*lon,&roster,Some(id));
        if east.is_empty()||west.is_empty(){continue;}
        let first_east=&east[0];let first_west=&west[0];
        if first_east["delta"].as_f64().unwrap_or(180.)
            +first_west["delta"].as_f64().unwrap_or(180.)>90. {continue;}
        let pair=json!([first_east,first_west]);
        if *id=="Sun"||*id=="Moon"{result[*id]=pair;}
        else if (first_east["id"]=="Sun"&&first_west["id"]=="Moon")
            ||(first_east["id"]=="Moon"&&first_west["id"]=="Sun"){
            result[*id]=json!({"id":id,"SunMoon":pair});
        }
    }
    result
}
fn houses(objects:&[Value],all_houses:&[Value])->Value{
    let roster=closest_seven(objects);
    let mut result=json!({});
    for i in 0..12 {
        let id=format!("House{}",i+1);
        let Some(house)=lookup(all_houses,&id)else{continue};
        let Some(lon)=longitude(house)else{continue};
        let prev_id=format!("House{}",(i+11)%12+1);
        let next_id=format!("House{}",(i+1)%12+1);
        let (Some(prev),Some(next))=
            (lookup(all_houses,&prev_id),lookup(all_houses,&next_id))else{continue};
        let (Some(size),Some(prev_size),Some(next_size))=
            (house["size"].as_f64(),prev["size"].as_f64(),next["size"].as_f64())
            else{continue};
        let inhouse:Vec<Value>=house["planets"].as_array().into_iter().flatten()
            .filter(|v|v.as_str().is_some_and(|id|SEVEN.contains(&id)))
            .cloned().collect();
        let mut east=vec![];
        let mut west=vec![];
        for (pid,l) in &roster {
            if inhouse.iter().any(|x|x.as_str()==Some(*pid)){continue;}
            let (is_orient,delta)=side(lon,*l);
            let item=json!({"id":pid,"delta":delta});
            if is_orient{east.push(item);}else{west.push(item);}
        }
        let sorted=|a:&Value,b:&Value|a["delta"].as_f64().unwrap_or(f64::INFINITY)
            .total_cmp(&b["delta"].as_f64().unwrap_or(f64::INFINITY));
        east.sort_by(sorted);west.sort_by(sorted);
        if east.is_empty()||west.is_empty()||!inhouse.is_empty(){continue;}
        let de=east[0]["delta"].as_f64().unwrap_or(f64::INFINITY);
        let dw=west[0]["delta"].as_f64().unwrap_or(f64::INFINITY);
        if dw>size+next_size||de>prev_size{continue;}
        result[&id]=json!([
            {"id":east[0]["id"],"delta":de},
            {"id":west[0]["id"],"delta":dw-size}
        ]);
    }
    result
}
fn project(lon:f64,angle:i32)->(f64,&'static str,f64){
    let point=(lon + angle as f64 +360.).rem_euclid(360.);
    let idx=(point/30.).trunc() as usize;
    (point,SIGNS[idx%12],point%30.)
}
fn arc(a:f64,b:f64)->f64{
    let d=(a-b+360.).rem_euclid(360.);
    if d<=180.{d}else{360.-d}
}
fn atkpoint(id:&str,lon:f64,angle:i32,delta:f64)->Value{
    let (p,sign,signlon)=project(lon,angle);
    json!({"id":id,"aspect":angle,"lon":p,"sign":sign,
        "signlon":signlon,"delta":delta})
}
fn attack_for(target:&str,lon:f64,roster:&[(&str,f64)])->Value{
    let mut all:Vec<(f64,[Value;2])>=vec![];
    for (a,la) in roster {
        if *a==target{continue;}
        let edge_a=orb(a);
        for aa in ASPECT_POINTS {
            let (pa,_,_)=project(*la,aa);
            let da=arc(pa,lon);
            if da>27.{continue;}
            for (b,lb) in roster {
                if *a==*b||*b==target{continue;}
                let edge_b=orb(b);
                let pair_orb=edge_a+edge_b;
                for ab in ASPECT_POINTS {
                    let (pb,_,_)=project(*lb,ab);
                    let db=arc(pb,lon);
                    if da>pair_orb||db>pair_orb{continue;}
                    if arc(pa,pb)>pair_orb||da>edge_a||db>edge_b{continue;}
                    let opposite=(lon+180.).rem_euclid(360.);
                    let a_before=(pa<=lon && lon<=pb && pb<=opposite)
                        ||(opposite<=pa && pa<=lon && lon<=pb)
                        ||(360.-pair_orb<=pa && pa<=lon && lon<=360. && pb<=pair_orb)
                        ||(360.-pair_orb<=pa && lon<=pb && pb<=pair_orb);
                    let b_before=(pb<=lon && lon<=pa && pa<=opposite)
                        ||(opposite<=pb && pb<=lon && lon<=pa)
                        ||(360.-27.<=pb && pb<=lon && lon<=360. && pa<=27.)
                        ||(360.-27.<=pb && lon<=pa && pa<=27.);
                    if a_before {
                        all.push(((pb-pa+360.).rem_euclid(360.),
                            [atkpoint(a,*la,aa,da),atkpoint(b,*lb,ab,db)]));
                    }else if b_before{
                        all.push(((pa-pb+360.).rem_euclid(360.),
                            [atkpoint(b,*lb,ab,db),atkpoint(a,*la,aa,da)]));
                    }
                }
            }
        }
    }
    // Source takeAttackDelta = (right.lon - left.lon + 360) % 360.
    all.sort_by(|x,y|x.0.total_cmp(&y.0));
    let mut result=json!({"SunMoon":[],"VenusJupiter":[],
        "MarsSaturn":[],"MinDelta":[]});
    if let Some((_,items))=all.first(){result["MinDelta"]=json!(items);}
    for (_,items) in all {
        let a=items[0]["id"].as_str().unwrap_or("");
        let b=items[1]["id"].as_str().unwrap_or("");
        let key=if (a=="Sun"&&b=="Moon")||(a=="Moon"&&b=="Sun"){
            "SunMoon"
        } else if (a=="Venus"&&b=="Jupiter")||(a=="Jupiter"&&b=="Venus"){
            "VenusJupiter"
        }else if (a=="Mars"&&b=="Saturn")||(a=="Saturn"&&b=="Mars"){
            "MarsSaturn"
        }else{continue};
        // Source overwrites each named pair with the LAST occurrence
        // after sorting, even though MinDelta takes the FIRST.
        result[key]=json!(items);
    }
    result
}
fn attacks(objects:&[Value])->Value{
    let roster=closest_seven(objects);
    let mut result=json!({});
    for (id,lon) in &roster {
        let value=attack_for(id,*lon,&roster);
        if ["SunMoon","VenusJupiter","MarsSaturn","MinDelta"]
            .iter().any(|k|value[*k].as_array().is_some_and(|arr|!arr.is_empty())){
            result[*id]=value;
        }
    }
    result
}
pub(super) fn calculate(objects:&[Value],houses:&[Value])->Value{
    json!({"planets":planets(objects),"houses":self::houses(objects,houses),
        "attacks":attacks(objects)})
}

#[cfg(test)]
mod original_ast_source_golden {
    use super::*;
    #[test]
    fn windows_original_perchart_surround_methods_real_ast_golden(){
        // Source reference: run the Windows original methods in Python after
        // extracting actual method AST, using seven explicit synthetic objects.
        let positions:[(&str,f64);7]=[("Sun",10.),("Moon",20.),("Mercury",30.),("Venus",72.),
            ("Mars",90.),("Jupiter",108.),("Saturn",115.)];
        let objects:Vec<Value>=positions.into_iter().map(|(id,lon)|json!({
            "id":id,"lon":lon
        })).collect();
        let houses:Vec<Value>=(0..12).map(|i|{
            let ids:Vec<&str>=positions.iter()
                .filter(|(_,lon)|(*lon/30.).floor() as usize==i)
                .map(|(id,_)|*id).collect();
            json!({"id":format!("House{}",i+1),"lon":i as f64*30.,
                "size":30.,"planets":ids})
        }).collect();
        let result=calculate(&objects,&houses);
        assert_eq!(result["planets"],json!({
            "Sun":[],"Moon":[{"id":"Sun","delta":10.},
                {"id":"Mercury","delta":10.}],"BySunMoon":null}));
        assert_eq!(result["houses"],json!({}));
        assert_eq!(result["attacks"]["Mars"]["MinDelta"],json!([
            {"id":"Mercury","aspect":60,"lon":90.,"sign":"Cancer",
                "signlon":0.,"delta":0.},
            {"id":"Sun","aspect":90,"lon":100.,"sign":"Cancer",
                "signlon":10.,"delta":10.}
        ]));
        assert_eq!(result["attacks"]["Mercury"]["MarsSaturn"],json!([
            {"id":"Saturn","aspect":-90,"lon":25.,"sign":"Aries",
                "signlon":25.,"delta":5.},
            {"id":"Mars","aspect":-60,"lon":30.,"sign":"Taurus",
                "signlon":0.,"delta":0.}
        ]));
        assert_eq!(result["attacks"]["Jupiter"]["SunMoon"],json!([
            {"id":"Sun","aspect":90,"lon":100.,"sign":"Cancer",
                "signlon":10.,"delta":8.},
            {"id":"Moon","aspect":90,"lon":110.,"sign":"Cancer",
                "signlon":20.,"delta":2.}
        ]));
        assert!(result["attacks"].get("Sun").is_none());
    }
    #[test]
    fn independent_windows_original_oriented_house_and_attack_golden(){
        let positions:[(&str,f64);7]=[("Sun",18.),("Moon",65.),("Mercury",125.),
            ("Venus",172.),("Mars",190.),("Jupiter",248.),("Saturn",302.)];
        let objects:Vec<Value>=positions.into_iter()
            .map(|(id,lon)|json!({"id":id,"lon":lon})).collect();
        let houses:Vec<Value>=(0..12).map(|i|{
            let ids:Vec<&str>=positions.iter()
                .filter(|(_,lon)|(*lon/30.).floor() as usize==i)
                .map(|(id,_)|*id).collect();
            json!({"id":format!("House{}",i+1),"lon":i as f64*30.,
                "size":30.,"planets":ids})
        }).collect();
        let got=calculate(&objects,&houses);
        // Original Python PerChart.surroundHouses AST independently run with
        // actual original seven objects and 12 flatlib house id contracts.
        assert_eq!(got["houses"],json!({
            "House2":[{"id":"Sun","delta":12.},{"id":"Moon","delta":5.}],
            "House4":[{"id":"Moon","delta":25.},{"id":"Mercury","delta":5.}],
            "House8":[{"id":"Mars","delta":20.},{"id":"Jupiter","delta":8.}],
            "House10":[{"id":"Jupiter","delta":22.},{"id":"Saturn","delta":2.}],
            "House12":[{"id":"Saturn","delta":28.},{"id":"Sun","delta":18.}]
        }));
        assert_eq!(got["attacks"]["Jupiter"]["MarsSaturn"],json!([
            {"id":"Saturn","aspect":-60,"lon":242.,"sign":"Sagittarius",
                "signlon":2.,"delta":6.},
            {"id":"Mars","aspect":60,"lon":250.,"sign":"Sagittarius",
                "signlon":10.,"delta":2.}
        ]));
        assert_eq!(got["attacks"]["Mercury"]["MinDelta"],json!([
            {"id":"Moon","aspect":60,"lon":125.,"sign":"Leo",
                "signlon":5.,"delta":0.},
            {"id":"Jupiter","aspect":-120,"lon":128.,"sign":"Leo",
                "signlon":8.,"delta":3.}
        ]));
    }
    #[test]
    fn missing_planets_are_not_invented(){
        let p=vec![json!({"id":"Sun","lon":4.0})];
        let result=calculate(&p,&[]);
        assert_eq!(result["planets"],json!({"Sun":[],"Moon":[],"BySunMoon":null}));
        assert_eq!(result["attacks"],json!({}));
        assert_eq!(result["houses"],json!({}));
    }
}
