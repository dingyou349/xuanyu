//! PerChart.setupPlanets/setupDignities on the current derived longitudes.
use serde_json::{json,Value};
use crate::astroextra_engine::DignitySet;
const SIGNS:[&str;12]=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const PLANETS:[&str;10]=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"];
const RULERS:[&str;12]=["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const EXALTS:[&str;12]=["Sun","Moon","","Jupiter","","Mercury","Saturn","","","Mars","","Venus"];
const KEYS:[&str;9]=["ruler","exalt","dayTrip","nightTrip","partTrip","term","face","fall","exile"];
pub fn update(chart:&mut Value,q:&Value)->Result<(),String>{
 let objects=chart["chart"]["objects"].as_array().ok_or("派生盘缺少星体")?;
 let find=|id:&str|objects.iter().find(|o|o["id"]==id);
 let asc=find("Asc").and_then(|o|o["lon"].as_f64()).ok_or("派生盘缺上升")?;
 let sun=find("Sun").and_then(|o|o["lon"].as_f64()).ok_or("派生盘缺太阳")?;
 let asc_idx=(asc/30.).floor() as usize;
 let mut by_sign=std::collections::HashMap::<String,Vec<&str>>::new();
 for id in PLANETS{
  if let Some(sign)=find(id).and_then(|p|p["sign"].as_str()){
   by_sign.entry(sign.to_owned()).or_default().push(id);
  }
 }
 let day=chart["chart"]["isDiurnal"].as_bool().ok_or("派生盘缺昼夜")?;
 let dignity=DignitySet::new(q,day)?;
 let penalties=match q.get("dignityDebilities"){
  Some(Value::Bool(false))=>false,Some(Value::Number(n))=>n.as_i64()!=Some(0),
  Some(Value::String(s))=>!matches!(s.as_str(),"0"|"false"|"False"),_=>true};
 let node_on=crate::western_objects::source_truthy(q.get("nodeExaltation"));
 for obj in chart["chart"]["objects"].as_array_mut().unwrap(){
  let id=obj["id"].as_str().unwrap_or("").to_owned();
  let planet=PLANETS.contains(&id.as_str());
  let node=node_on&&["North Node","South Node"].contains(&id.as_str());
  if !planet&&!node{continue;}
  let sign=obj["sign"].as_str().ok_or("派生盘星体缺星座")?.to_owned();
  let pos=obj["signlon"].as_f64().ok_or("派生盘星体缺度数")?;
  let info=dignity.info(&sign,pos);
  let owned=KEYS.iter().filter(|key|info.get(**key).and_then(Value::as_str)==Some(id.as_str())).copied().collect::<Vec<_>>();
  if node&&owned.is_empty(){continue;}
  let score:i32=owned.iter().map(|key|match *key{
   "ruler"=>5,"exalt"=>4,"dayTrip"|"nightTrip"|"partTrip"=>3,"term"=>2,"face"=>1,
   "fall" if penalties=>-4,"exile" if penalties=>-5,_=>0}).sum();
  obj["dignities"]=json!(info);obj["selfDignity"]=json!(owned);obj["score"]=json!(score);
  if !planet{continue;}
  let houses=(0..12).filter(|i|RULERS[(asc_idx+*i)%12]==id)
   .map(|i|format!("House{}",i+1)).collect::<Vec<_>>();
  obj["ruleHouses"]=json!(houses);
  if let Some(i)=(0..12).find(|i|EXALTS[(asc_idx+*i)%12]==id){obj["exaltHouse"]=json!(format!("House{}",i+1));}
  obj["isPeregrining"]=json!(!owned.iter().any(|k|!matches!(*k,"fall"|"exile")));
  let idx=SIGNS.iter().position(|x|*x==sign).ok_or("派生盘星座无效")?;
  let governed=SIGNS[(idx+9)%12];obj["governSign"]=json!(governed);
  obj["governPlanets"]=json!(by_sign.get(governed).cloned().unwrap_or_default());
  if id=="Moon"{
   let delta=(obj["lon"].as_f64().ok_or("月亮黄经缺失")?-sun).rem_euclid(360.);
   obj["moonPhase"]=json!(if delta<90.{"First Quarter"}else if delta<180.{"Second Quarter"}else if delta<270.{"Third Quarter"}else{"Last Quarter"});
  }
 }
 Ok(())
}
