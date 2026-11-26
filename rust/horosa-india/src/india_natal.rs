//! Original natal analyses, keeping source displayed-chart and D1 distinctions.
use crate::{india_basics, india_dasha, india_primitives as p, india_varga};
use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime};
use serde_json::{json, Map, Value};
use std::sync::OnceLock;

const LORDS: [&str;12] = ["Mars","Venus","Mercury","Moon","Sun","Mercury",
    "Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
fn object<'a>(data: &'a Value,id: &str) -> Option<&'a Value> {
    data.get("chart").unwrap_or(data)["objects"].as_array()?.iter().find(|o|o["id"]==id)
}
fn sign(o: &Value) -> Result<&str,String> { o["sign"].as_str().ok_or("Planet sign is not a string".into()) }
fn lon(o: &Value) -> Result<f64,String> {
    p::source_number(&o["lon"]).map_err(|_|p::python_float_error(&o["lon"]))
}
fn sidx(s: &str) -> Option<usize> { p::SIGNS.iter().position(|v|*v==s) }
fn sign_of(v: f64) -> &'static str { p::SIGNS[((p::norm(v)/30.0).trunc() as usize)%12] }
fn label(id: &str) -> &str { india_basics::planet_label(id) }
fn slabel(id: &str) -> &str { india_basics::sign_label(id) }
fn benefic(id: &str,include_moon: bool) -> bool {
    ["Jupiter","Venus","Mercury"].contains(&id) || (include_moon && id=="Moon")
}
fn sign_map(data: &Value) -> Result<Map<String,Value>,String> {
    let mut out=Map::new();
    for pid in p::JYOTISH_PLANETS {
        if let Some(o)=object(data,pid) { out.insert(pid.into(),o["sign"].clone()); }
    }
    Ok(out)
}
pub fn compute_india_natal_method(method: &str, display: &Value, _params: &Value,
                                 d1: Option<&Value>) -> Result<Value, String> {
    let d1=d1.unwrap_or(display);
    let result=match method {
        "remedies" => remedies(d1),
        "functionalNature" => functional(display),
        "kartari" => kartari(display),
        "sudarshana" => sudarshana(d1),
        "outerPlanets" => outer(display),
        "compatibility" => Ok(json!({"available":false,"reason":"requires_second_chart",
            "supportedFutureMethods":["kuta_matching","tara_bala","yoni","graha_maitri"]})),
        "shashtiamsa" => shashtiamsa(d1),
        "sensitivePoints" => sensitive(display),
        "nadi" => nadi(display,d1),
        _ => return Err(format!("Unknown India natal method: {method}")),
    };
    match result {
        Ok(v) => Ok(v),
        Err(e) if method=="shashtiamsa" || method=="nadi" => Ok(json!({"available":false,"reason":e})),
        Err(_) if method!="sensitivePoints" => Ok(json!({"available":false})),
        Err(e) => Err(e),
    }
}

fn remedies(display: &Value) -> Result<Value,String> {
    static TABLES: OnceLock<Value> = OnceLock::new();
    let data=TABLES.get_or_init(||serde_json::from_str(include_str!("india_natal_tables.json")).unwrap());
    let sun=object(display,"Sun").map(lon).transpose()?;
    let mut weak=Vec::new();
    for pid in p::JYOTISH_PLANETS {
        if let Some(o)=object(display,pid) {
            let dignity=india_basics::source_dignity(pid,&o["sign"],&o["signlon"])?;
            let combust=if let Some(sun)=sun {p::is_combust(pid,lon(o)?,sun,o["movedir"]=="Retrograde")} else {false};
            if dignity=="debilitation" || combust { weak.push(pid); }
        }
    }
    let mut recommendations=Vec::new();
    for row in data["gemTable"].as_array().unwrap() {
        let pid=row["planet"].as_str().unwrap();
        if !weak.contains(&pid) {continue;}
        let good=benefic(pid,true);
        let mut result=Map::new();
        for field in ["planet","planetCn","gem","gemEn","metal","metalEn","finger","day",
            "mantraCount","deity","goodDeed","grain"] {result.insert(field.into(),row[field].clone());}
        result.insert("role".into(),json!(if good {"benefic"} else {"malefic"}));
        result.insert("recommend".into(),json!(good));
        result.insert("caution".into(),json!(!good));
        result.insert("note".into(),json!(if good {
            "功能吉星但力弱，可佩戴其宝石以增其力、加速其所许吉果；首次佩戴宜在该星所主之日且其力转强时。"
        } else {"功能凶星之宝石应尽量避免佩戴（恐增其凶性）；宜改以善行、布施或诵念真言等方式安抚。"}));
        recommendations.push(Value::Object(result));
    }
    Ok(json!({"table":data["gemTable"],"recommendations":recommendations,"meta":data["meta"]}))
}

fn class(h: usize) -> &'static str {
    match h {1=>"lagna-lord-benefic",5|9=>"trikona-benefic",6|8|12=>"dusthana-malefic",
        3|11=>"upachaya-malefic",4|7|10=>"kendra-neutral",_=>"maraka-neutral"}
}
fn rank(c: &str) -> usize {match c {"lagna-lord-benefic"=>1,"trikona-benefic"=>2,
    "dusthana-malefic"=>3,"upachaya-malefic"=>4,"kendra-neutral"=>5,_=>6}}
fn class_nature(c: &str) -> &'static str {match c {"lagna-lord-benefic"|"trikona-benefic"=>"benefic",
    "dusthana-malefic"|"upachaya-malefic"=>"malefic",_=>"neutral"}}
fn class_cn(c: &str) -> &'static str {match c {"lagna-lord-benefic"=>"命主吉","trikona-benefic"=>"三角吉",
    "dusthana-malefic"=>"凶舍凶","upachaya-malefic"=>"成长凶","kendra-neutral"=>"角宫中性",_=>"中性"}}
fn nature_cn(n: &str) -> &str {match n {"benefic"=>"吉","malefic"=>"凶","yogakaraka"=>"瑜伽卡拉卡",_=>"中性"}}
fn functional(display: &Value) -> Result<Value,String> {
    let Some(asc)=object(display,"Asc") else {return Ok(json!({"available":false}));};
    let lagna=sign(asc)?;
    let li=sidx(lagna).ok_or("Unknown lagna sign")?;
    let signs=sign_map(display)?;
    let bh=match li%3 {0=>11,1=>9,_=>7};
    let badhaka=LORDS[(li+bh-1)%12];
    let mut rows=Vec::new();
    for pid in p::JYOTISH_PLANETS {
        let natural=if benefic(pid,true) {"benefic"} else {"malefic"};
        let cn=label(pid);
        if ["North Node","South Node"].contains(&pid) {
            let (function,reason)=match signs.get(pid).and_then(Value::as_str) {
                None if !signs.contains_key(pid) => ("neutral","节点无星座主管；未提供落座，按中性论(实际随落宫与会主之宫主而变)".into()),
                None => ("neutral","节点无星座主管；落座未知，按中性论".into()),
                Some(s) => if let Some(si)=sidx(s) {
                    let h=(si+12-li)%12+1;
                    if [1,5,9].contains(&h) {("benefic",format!("{cn}落第{h}宫(三角宫)，偏吉(参考；节点功能随会主而变)"))}
                    else if [6,8,12].contains(&h) {("malefic",format!("{cn}落第{h}宫(凶舍)，偏凶(参考；节点功能随会主而变)"))}
                    else {("neutral",format!("{cn}落第{h}宫，按中性论(参考；节点功能随会主而变)"))}
                } else {("neutral","节点无星座主管；落座未知，按中性论".into())},
            };
            rows.push(json!({"planet":pid,"planetLabel":cn,"naturalNature":natural,"housesRuled":[],
                "functionalNature":function,"isYogakaraka":false,"isMaraka":false,"isBadhaka":false,"reason":reason}));
            continue;
        }
        let mut houses:Vec<usize>=LORDS.iter().enumerate().filter(|(_,lord)|**lord==pid)
            .map(|(si,_)|(si+12-li)%12+1).collect();
        houses.sort_unstable();
        let classes:Vec<&str>=houses.iter().map(|h|class(*h)).collect();
        let rep=classes.iter().min_by_key(|c|rank(c)).copied().unwrap_or("neutral");
        let lagna_lord=houses.contains(&1);
        let yoga=houses.iter().any(|h|[4,7,10].contains(h)) && houses.iter().any(|h|[5,9].contains(h));
        let maraka=(houses.contains(&2)||houses.contains(&7))&&!lagna_lord;
        let is_badhaka=pid==badhaka;
        let function=if yoga {"yogakaraka"} else {class_nature(rep)};
        let mut reason=vec![format!("{cn}：{}",if natural=="benefic" {"自然吉星"} else {"自然凶星"}),
            format!("主管 {}",houses.iter().map(|h|format!("第{h}宫({})",class_cn(class(*h)))).collect::<Vec<_>>().join("、"))];
        reason.push(if yoga {"→ 同主角宫与三角宫 ⇒ 瑜伽卡拉卡(最强吉)".into()}
            else if lagna_lord {"→ 命主(第1宫) ⇒ 恒吉".into()}
            else if classes.len()==2 && class_nature(classes[0])!=class_nature(classes[1]) {
                format!("→ 双宫吉凶相杂，按优先级取「{}」⇒ {}",class_cn(rep),nature_cn(function))
            } else {format!("→ {}",nature_cn(function))});
        let mut extras=Vec::new();
        if maraka {extras.push("马拉卡(主2/7夺命宫)".to_string());}
        if is_badhaka {extras.push(format!("障碍星(第{bh}宫主)"));}
        if !extras.is_empty() {reason.push(format!("；亦为 {}",extras.join("、")));}
        rows.push(json!({"planet":pid,"planetLabel":cn,"naturalNature":natural,"housesRuled":houses,
            "functionalNature":function,"isYogakaraka":yoga,"isMaraka":maraka,"isBadhaka":is_badhaka,"reason":reason.join(" ")}));
    }
    Ok(json!({"available":true,"lagnaSign":lagna,"grahas":rows}))
}

fn kartari(display: &Value) -> Result<Value,String> {
    let Some(asc)=object(display,"Asc") else {return Ok(json!({"available":false}));};
    let signs=sign_map(display)?;
    let mut targets=Vec::new();
    if let Some(s)=asc["sign"].as_str() {targets.push(("Lagna",s));}
    for pid in p::JYOTISH_PLANETS {if let Some(s)=signs.get(pid).and_then(Value::as_str) {targets.push((pid,s));}}
    let mut yogas=Vec::new();
    for (target,sign) in targets {
        let Some(si)=sidx(sign) else {continue;};
        let prev=p::SIGNS[(si+11)%12];
        let next=p::SIGNS[(si+1)%12];
        let occupants=|sg|p::JYOTISH_PLANETS.iter().copied().filter(|id|*id!=target && signs.get(*id).and_then(Value::as_str)==Some(sg)).collect::<Vec<_>>();
        let left=occupants(prev); let right=occupants(next);
        let kind=|side:&Vec<&str>| if side.is_empty() {None} else if side.iter().all(|id|benefic(id,true)) {Some("shubha")}
            else if side.iter().all(|id|["Sun","Mars","Saturn","North Node","South Node"].contains(id)) {Some("papa")} else {None};
        let (Some(a),Some(b))=(kind(&left),kind(&right)) else {continue;};
        if a!=b {continue;}
        yogas.push(json!({"target":target,"targetLabel":if target=="Lagna" {"命宫"} else {label(target)},
            "type":a,"typeLabel":if a=="shubha" {"吉夹 Shubha Kartari"} else {"凶夹 Papa Kartari"},
            "prevSign":prev,"nextSign":next,"prevPlanets":left,"nextPlanets":right,
            "prevLabels":left.iter().map(|s|label(s)).collect::<Vec<_>>(),"nextLabels":right.iter().map(|s|label(s)).collect::<Vec<_>>()}));
    }
    Ok(json!({"available":true,"yogas":yogas,"note":"夹击格局:前后相邻宫(12th & 2nd from)皆吉星=吉夹/皆凶星=凶夹"}))
}

fn sudarshana(d1: &Value) -> Result<Value,String> {
    let Some(asc)=object(d1,"Asc") else {return Ok(json!({"available":false}));};
    let signs=sign_map(d1)?;
    if signs.values().chain(std::iter::once(&asc["sign"]))
        .any(|s|s.is_array()||s.is_object()) {return Err("Unhashable source sign".into());}
    let lagna=asc["sign"].as_str();
    let sun=signs.get("Sun").and_then(Value::as_str);
    let moon=signs.get("Moon").and_then(Value::as_str);
    let from=|reference:Option<&str>,s:&str|reference.and_then(sidx).zip(sidx(s)).map(|(a,b)|(b+12-a)%12+1);
    let mut rows=Vec::new();
    for pid in p::JYOTISH_PLANETS {
        let Some(s)=signs.get(pid).and_then(Value::as_str).filter(|s|sidx(s).is_some()) else {continue;};
        rows.push(json!({"planet":pid,"planetLabel":label(pid),"sign":s,"houseFromLagna":from(lagna,s),
            "houseFromSun":from(sun,s),"houseFromMoon":from(moon,s)}));
    }
    Ok(json!({"available":true,"lagnaSign":lagna.filter(|s|sidx(s).is_some()),"sunSign":sun.filter(|s|sidx(s).is_some()),
        "moonSign":moon.filter(|s|sidx(s).is_some()),"rows":rows,
        "note":"Sudarshana Chakra 三盘合参:命宫/太阳/月亮分别为上升,同断一事三方印证"}))
}

fn outer(display: &Value) -> Result<Value,String> {
    let mut planets=Vec::new();
    for (pid,cn) in [("Uranus","天王 Ur"),("Neptune","海王 Ne"),("Pluto","冥王 Pl")] {
        let Some(o)=object(display,pid) else {continue;};
        let s=sign(o)?;
        let nk=india_dasha::nakshatra_from_lon(lon(o)?)?;
        let house=o["house"].as_str().and_then(|h|h.strip_prefix("House")).and_then(|h|h.parse::<i64>().ok());
        planets.push(json!({"id":pid,"label":cn,"sign":s,"signLabel":slabel(s),
            "signlon":p::round_decimal(p::source_number(&o["signlon"])?,2),"house":house,
            "nakshatra":nk["name"],"pada":nk["pada"],"retrograde":o["movedir"]=="Retrograde"}));
    }
    Ok(json!({"available":!planets.is_empty(),"planets":planets}))
}

fn shashtiamsa(d1: &Value) -> Result<Value,String> {
    let mut rows=Vec::new();
    for pid in p::JYOTISH_PLANETS {
        let Some(o)=object(d1,pid) else {continue;};
        let value=p::norm(lon(o)?);
        let nat=india_varga::shashtiamsa_nature(value);
        let s=sign_of(india_varga::varga_position(value,60,None));
        rows.push(json!({"planet":pid,"segment":nat["segment"],"deityIndex":nat["deityIndex"],"deity":nat["deity"],
            "nature":nat["nature"],"sign":s,"signLabel":slabel(s)}));
    }
    if rows.is_empty() {return Ok(json!({"available":false,"reason":"no_planets"}));}
    let benefics=rows.iter().filter(|r|r["nature"]=="benefic").count();
    Ok(json!({"available":true,"planets":rows,"beneficCount":benefics,"maleficCount":rows.len()-benefics,
        "note":"D60 六十分盘吉凶:本命经度落第几段(1..60);Krūra 恶段→凶,余吉。偶象神名逆序(61−段)。60 神名(BPHS 译本)已显。"}))
}

fn sign_pack(lon: f64) -> Value {
    let s=sign_of(lon); let lord=LORDS[sidx(s).unwrap()];
    json!({"sign":s,"signLabel":slabel(s),"lord":lord,"lordLabel":label(lord),
        "lordNature":if benefic(lord,false) {"benefic"} else if ["Sun","Mars","Saturn"].contains(&lord) {"malefic"} else {"neutral"}})
}
fn sphuta(parts: [Option<f64>;3],kind: &str) -> Value {
    if parts.iter().any(Option::is_none) {return json!({"available":false,"kind":kind,"reason":"missing_source_longitude"});}
    let value=p::norm(parts.iter().map(|v|p::norm(v.unwrap())).sum());
    let rasi=sign_pack(value); let nav=sign_pack(india_varga::varga_position(value,9,None));
    let (verdict,cn)=if rasi["lordNature"]=="benefic" && nav["lordNature"]=="benefic" {("favorable","两座主皆吉星,生育力佳")}
        else if rasi["lordNature"]=="malefic" && nav["lordNature"]=="malefic" {("unfavorable","两座主皆凶星,不利")}
        else {("mixed","座主吉凶相杂,中平")};
    json!({"available":true,"kind":kind,"lon":value,"rasi":rasi,"navamsa":nav,"verdict":verdict,
        "verdictLabel":cn,"basis":"落座与落 Navamsa 座之主星自然吉凶(古法口径)"})
}
pub fn gandanta(lon: f64) -> Value {
    let value=p::norm(lon);
    for (boundary,key,naks,cn) in [(0.0,"Pisces-Aries","Revati↔Ashwini","双鱼↔白羊"),
        (120.0,"Cancer-Leo","Ashlesha↔Magha","巨蟹↔狮子"),(240.0,"Scorpio-Sagittarius","Jyeshtha↔Mula","天蝎↔射手")] {
        let diff=(p::norm(value-boundary+180.0)-180.0).abs();
        if diff<=48.0/60.0+1e-9 {return json!({"inGandanta":true,"junction":key,"junctionLabel":cn,
            "nakshatraPair":naks,"side":if p::norm(value-boundary)>180.0 {"end"} else {"start"},
            "arcminToBoundary":p::round_decimal(diff*60.0,2)});}
    }
    json!({"inGandanta":false})
}
fn sandhi(lon: f64) -> Value {
    let within=p::norm(lon)%30.0;
    if within>=29.0 {json!({"inSandhi":true,"position":"sign_end","arcminToBoundary":p::round_decimal((30.0-within)*60.0,2)})}
    else if within<1.0 {json!({"inSandhi":true,"position":"sign_start","arcminToBoundary":p::round_decimal(within*60.0,2)})}
    else {json!({"inSandhi":false})}
}
fn nth(lon: f64,navamsa: bool) -> Value {
    let (n,idx,mid)=if navamsa {
        let idx=(p::segment_index(p::norm(lon),10.0/3.0,108) as usize+63)%108;
        (64,idx,idx as f64*(10.0/3.0)+(10.0/6.0))
    } else {
        let idx=(p::floor_div(p::norm(lon),10.0) as usize+21)%36;
        (22,idx,idx as f64*10.0+5.0)
    };
    let containing=sign_pack(mid);
    let varga=sign_pack(india_varga::varga_position(mid,if navamsa {9} else {3},None));
    let mut out=json!({"countedTo":n,"segmentIndex":idx+1,"containingSign":containing["sign"],
        "containingSignLabel":containing["signLabel"],"lord":varga["lord"],"lordLabel":varga["lordLabel"],
        "lordBasis":if navamsa {"D9 映射座之主(Kharesha 标准);所落 rasi 一并出参供对照"}
            else {"D3 映射座之主(标准);所落 rasi 一并出参供对照"}});
    let key=if navamsa {"navamsaSign"} else {"drekkanaSign"};
    out[key]=varga["sign"].clone(); out[format!("{key}Label")]=varga["signLabel"].clone();
    out
}
fn sensitive(display: &Value) -> Result<Value,String> {
    let mut lons=Map::new();
    for pid in p::JYOTISH_PLANETS {
        lons.insert(pid.into(),object(display,pid).map(lon).transpose()?.map_or(Value::Null,|v|json!(v)));
    }
    let asc=object(display,"Asc").map(lon).transpose()?;
    let mut bodies=lons.clone(); if let Some(v)=asc {bodies.insert("Lagna".into(),json!(v));}
    let mut hits=Vec::new();
    for (id,value) in &bodies {
        let Some(lon)=value.as_f64() else {continue;};
        let g=gandanta(lon); let s=sandhi(lon);
        if g["inGandanta"]==true || s["inSandhi"]==true {
            hits.push(json!({"body":id,"bodyLabel":label(id),"lon":p::norm(lon),
                "gandanta":if g["inGandanta"]==true {g} else {Value::Null},
                "rasiSandhi":if s["inSandhi"]==true {s} else {Value::Null}}));
        }
    }
    let moon=lons["Moon"].as_f64();
    let death=if let Some(asc)=asc {json!({"available":true,"drekkana22":nth(asc,false),
        "navamsa64FromLagna":nth(asc,true),"navamsa64FromMoon":moon.map(|v|nth(v,true)),
        "disclaimer":"古典风险指示,仅作研究性标注,不构成任何寿命预测"})}
        else {json!({"available":false,"reason":"missing_lagna"})};
    let l=|id|lons[id].as_f64();
    Ok(json!({"available":true,"beejaKshetra":{"beeja":sphuta([l("Sun"),l("Venus"),l("Jupiter")],"beeja"),
        "kshetra":sphuta([l("Moon"),l("Mars"),l("Jupiter")],"kshetra"),
        "note":"Beeja=(日+金+木)男精 / Kshetra=(月+火+木)女宫;古典生育力指示,仅供参考"},
        "gandanta":{"orbArcmin":48,"hits":hits,"note":"三处水火交界(双鱼↔白羊/巨蟹↔狮子/天蝎↔射手)±0°48′;Rasi Sandhi 为任意座界 ±1°,判力减分"},
        "deathIndicators":death,"mrityuBhaga":Value::Null}))
}

fn source_date_add(start: NaiveDateTime,days: f64) -> Option<NaiveDateTime> {
    let delta=india_dasha::timedelta_microseconds(days).ok()?;
    let date=start.checked_add_signed(Duration::microseconds(delta))?;
    (1..=9999).contains(&date.year()).then_some(date)
}
fn nadi(display: &Value,d1: &Value) -> Result<Value,String> {
    let moon=object(d1,"Moon").or_else(||object(display,"Moon"));
    let rahu=object(d1,"North Node").or_else(||object(display,"North Node"));
    let (Some(moon),Some(rahu))=(moon,rahu) else {
        return Ok(json!({"available":false,"reason":"missing_moon_or_rahu"}));
    };
    let m=p::norm(lon(moon)?); let r=p::norm(lon(rahu)?);
    let mut mid=p::norm((m+r)/2.0);
    if (r-m).abs()>180.0 {mid=p::norm(mid+180.0);}
    let mid_sign=sign_of(mid); let mid_index=sidx(mid_sign).unwrap();
    let mut d150=Vec::new(); let mut by_sign:Map<String,Value>=Map::new(); let mut lons=Map::new();
    for pid in p::JYOTISH_PLANETS {
        let Some(o)=object(d1,pid) else {continue;};
        let value=p::norm(lon(o)?);
        let si=((p::norm(value)/30.0).trunc() as usize)%12;
        let raw=p::segment_index(value%30.0,0.2,150) as usize;
        let number=if si%2==0 {raw+1} else {150-raw};
        let sg=p::SIGNS[si];
        let start=raw as f64*0.2;
        d150.push(json!({"planet":pid,"nadiamsa":number,"sign":sg,"signLabel":slabel(sg),
            "withinSignDeg":p::round_decimal(value%30.0,4),
            "startLon":p::round_decimal(si as f64*30.0+start,4),
            "endLon":p::round_decimal(si as f64*30.0+start+0.2,4),"name":Value::Null}));
        lons.insert(pid.into(),json!(value));
        match &o["sign"] {
            Value::String(own_sign)=>{by_sign.entry(own_sign).or_insert_with(||json!([])).as_array_mut().unwrap().push(json!(pid));},
            Value::Array(_)=>return Err("unhashable type: 'list'".into()),
            Value::Object(_)=>return Err("unhashable type: 'dict'".into()),
            _=>{},
        }
    }
    let mut combinations=Vec::new();
    for sg in p::SIGNS {
        if let Some(group)=by_sign.get(sg).and_then(Value::as_array).filter(|a|a.len()>=2) {
            combinations.push(json!({"sign":sg,"signLabel":slabel(sg),"planets":group,"count":group.len()}));
        }
    }
    let owns=|pid:&str,sg:&str|p::own_signs(pid).contains(&sg)
        || (pid=="North Node" && sg=="Aquarius") || (pid=="South Node" && sg=="Scorpio");
    let mut exchanges=Vec::new();
    for a in p::JYOTISH_PLANETS {
        for b in p::JYOTISH_PLANETS {
            if a>=b {continue;}
            let (Some(a_lon),Some(b_lon))=(lons.get(a).and_then(Value::as_f64),lons.get(b).and_then(Value::as_f64)) else {continue;};
            let a_sign=sign_of(a_lon); let b_sign=sign_of(b_lon);
            if a_sign==b_sign || !owns(b,a_sign) || !owns(a,b_sign) {continue;}
            let dual=["Scorpio","Aquarius"].contains(&a_sign) || ["Scorpio","Aquarius"].contains(&b_sign)
                || ["North Node","South Node"].contains(&a) || ["North Node","South Node"].contains(&b);
            exchanges.push(json!({"a":a,"b":b,"aSign":a_sign,"aSignLabel":slabel(a_sign),
                "bSign":b_sign,"bSignLabel":slabel(b_sign),"dualLord":dual}));
        }
    }
    let progression=if let Some(jup)=object(d1,"Jupiter") {
        let start_index=sidx(sign_of(lon(jup)?)).unwrap();
        let epoch=NaiveDate::from_ymd_opt(2000,1,1).unwrap().and_hms_opt(12,0,0).unwrap();
        let birth=p::source_number(&display["chart"]["date"]["jd"]).ok()
            .and_then(|jd|source_date_add(epoch,jd-2451545.0));
        let mut segments=Vec::new();
        for k in 0..24 {
            let sg=p::SIGNS[(start_index+k)%12];
            let mut segment=json!({"index":k+1,"sign":sg,"signLabel":slabel(sg),
                "startAge":k as f64,"endAge":(k+1) as f64,
                "natalPlanets":by_sign.get(sg).cloned().unwrap_or(json!([]))});
            if let Some(birth)=birth {
                let start=source_date_add(birth,k as f64*365.25).ok_or("date value out of range")?;
                let end=source_date_add(birth,(k+1) as f64*365.25).ok_or("date value out of range")?;
                segment["startDate"]=json!(india_dasha::date_string(start));
                segment["endDate"]=json!(india_dasha::date_string(end));
            }
            segments.push(segment);
        }
        json!({"rule":"one_year_per_sign","ruleLabel":"推进规则:每座 1 木星年(各 Bhrigu 派年数不同,版本可调)",
            "startSign":p::SIGNS[start_index],"segments":segments})
    } else {Value::Null};
    let significations:[&[&str];9]=[&["父","灵魂"],&["母","心"],&["兄弟","技术"],&["言","商"],
        &["子","智","夫(女命)"],&["妻","欲"],&["寿","业"],&["外缘"],&["解脱","旧业"]];
    let karakas:Vec<Value>=p::JYOTISH_PLANETS.iter().zip(significations).map(|(pid,terms)| {
        let mut row=json!({"planet":pid,"label":label(pid),"significations":terms});
        if *pid=="Jupiter" {row["primary"]=json!(true);}
        row
    }).collect();
    Ok(json!({"available":true,"bhriguBindu":{"lon":mid,"sign":mid_sign,"signLabel":slabel(mid_sign),
        "signIndex":mid_index,"signlon":mid%30.0,"nakshatra":india_dasha::nakshatra_from_lon(mid)?,"moonLon":m,"rahuLon":r},
        "d150":d150,"namesAvailable":false,"d150Note":"D150 纳地盘:各曜落第几个 nāḍiāṃśa(150/座,0°12′);150 专名待录入原典表,暂显号位。",
        "combinations":combinations,"exchanges":exchanges,"jupiterProgression":progression,"karakas":karakas,
        "combinationNote":"同座=合;仅出结构不出断语(组合字典原典未列全,不臆造)。",
        "note":"Bhrigu Bindu = Rahu/Moon 短弧中点;业力焦点,过运触发为重大应期。"}))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::OnceLock;
    fn oracle() -> &'static Value {
        static DATA: OnceLock<Value> = OnceLock::new();
        DATA.get_or_init(|| serde_json::from_str(include_str!("../test-data/india-natal-oracle.json")).unwrap())
    }
    fn compare(got: &Value, want: &Value, path: &str) {
        match (got,want) {
            (Value::Object(a),Value::Object(b)) => {
                assert_eq!(a.len(),b.len(),"{path} fields");
                for (k,v) in b { compare(&a[k],v,&format!("{path}/{k}")); }
            },
            (Value::Array(a),Value::Array(b)) => {
                assert_eq!(a.len(),b.len(),"{path} length");
                for (i,(a,b)) in a.iter().zip(b).enumerate() { compare(a,b,&format!("{path}/{i}")); }
            },
            (Value::Number(a),Value::Number(b)) => {
                let (a,b)=(a.as_f64().unwrap(),b.as_f64().unwrap());
                assert!((a-b).abs()<=2e-10,"{path}: {a} != {b}");
            },
            _ => assert_eq!(got,want,"{path}"),
        }
    }
    #[test]
    fn india_natal_independent_review_partial_object_boundaries() {
        let data:Value=serde_json::from_str(include_str!("../test-data/india-natal-review-boundary-oracle.json")).unwrap();
        for case in data["cases"].as_array().unwrap() {
            for (method,expected) in case["expected"].as_object().unwrap() {
                let actual=compute_india_natal_method(method,&case["display"],&case["params"],
                    (!case["d1"].is_null()).then_some(&case["d1"])).unwrap_or(Value::Null);
                compare(&actual,expected,&format!("review/{}/{}",case["id"],method));
            }
        }
    }
    #[test]
    fn india_natal_complete_original_methods() {
        for case in oracle()["cases"].as_array().unwrap() {
            for (method, expected) in case["expected"].as_object().unwrap() {
                let actual=compute_india_natal_method(method,&case["display"],&case["params"],
                    (!case["d1"].is_null()).then_some(&case["d1"])).unwrap_or(Value::Null);
                compare(&actual,expected,&format!("{}/{}",case["id"],method));
            }
        }
    }
    #[test]
    fn india_natal_actual_native_compound_charts() {
        for case in oracle()["cases"].as_array().unwrap().iter().filter(|c|c["native"]==true) {
            let d1=crate::india_kernel::compute_india_kernel(&case["params"]).unwrap();
            let mut display=d1.clone();
            let chartnum=case["chartnum"].as_i64().unwrap();
            if chartnum!=1 { crate::india_kernel::apply_india_varga(&mut display,chartnum,None).unwrap(); }
            for (method,expected) in case["expected"].as_object().unwrap() {
                let actual=compute_india_natal_method(method,&display,&case["params"],Some(&d1)).unwrap_or(Value::Null);
                compare(&actual,expected,&format!("native/{}/{}",case["id"],method));
            }
        }
    }
}
