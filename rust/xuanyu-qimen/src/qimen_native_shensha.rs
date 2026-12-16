//! 原版 Windows 奇门神煞全集：30+条按四柱干支查源静态法表。
 //! 规则和顺序来自未改动 DunJiaCalc.js.buildQimenShenSha，法表哈希见源生成器。
 use serde_json::{json,Value};
 fn t(v:&Value)->&str{v.as_str().unwrap_or("")}
 fn first(v:&Value)->String{t(v).chars().next().map(|x|x.to_string()).unwrap_or_default()}
 fn last(v:&Value)->String{t(v).chars().nth(1).map(|x|x.to_string()).unwrap_or_default()}
 pub fn compute(ganzhi:&Value,diurnal:&Value)->Value{
  let src:Value=serde_json::from_str(include_str!("../test-data/qimen-shensha-original-source-tables.json"))
   .expect("真实星阙静态神煞常量");
  let v=&src["values"];
  let dg=first(&ganzhi["day"]);let dz=last(&ganzhi["day"]);
  let mz=last(&ganzhi["month"]);let yz=last(&ganzhi["year"]);let tz=last(&ganzhi["time"]);
  let daygui=t(&v["DayGuiDunJia"][&dg]).to_string();
  let nightgui=t(&v["NightGuiDunJia"][&dg]).to_string();
  let gui=if diurnal==true{daygui.as_str()}else if diurnal==false{nightgui.as_str()}else{""};
  let mu=if diurnal==true{nightgui.as_str()}else if diurnal==false{daygui.as_str()}else{""};
  let defs=[
   ("日干","日禄","stem"),("日干","日德","stem"),
   ("月支","天马","month"),("日支","日马","day"),("年支","年马","year"),
   ("日支","桃花","day"),("日支","破碎","day"),
   ("月支","生气","month"),("月支","死气","month"),("年支","病符","year"),
   ("月支","血支","month"),("年支","孤辰","year"),("年支","寡宿","year"),
   ("年支","丧门","year"),("年支","吊客","year"),("月支","成神","month"),
   ("月支","会神","month"),("月支","解神","month"),("月支","天目","month"),
   ("月支","医星","month"),("月支","月厌","month"),("月支","月破","month"),
   ("月支","贼神","month"),("日干","贵人","gui"),
   ("日干","游都","stem"),("日干","文昌","stem"),
   ("月支","丧车","month"),("日干","幕贵","mu")
  ];
  let mut all=Vec::<Value>::new();
  for (group,name,kind) in defs{
   let (table,key)=match kind{
    "stem"=>("QIMEN_SHENSHA_DAY_STEMS",dg.as_str()),
    "day"=>("QIMEN_SHENSHA_DAY_BRANCH",dz.as_str()),
    "month"=>("QIMEN_SHENSHA_MONTH_BRANCH",mz.as_str()),
    "year"=>("QIMEN_SHENSHA_YEAR_BRANCH",yz.as_str()),
    _=>("", "")
   };
   let mut result=if kind=="gui"{gui.to_owned()}else if kind=="mu"{mu.to_owned()}
   else {v[table][name][key].as_array().map(|a|a.iter().filter_map(Value::as_str).collect::<String>()).unwrap_or_default()};
   if result.is_empty(){result="—".into()}
   all.push(json!({"group":group,"name":name,"value":result}));
  }
  let groups=["日干","日支","月支","年支"].map(|name|{
   json!({"group":name,"items":all.iter().filter(|item|item["group"]==name).cloned().collect::<Vec<_>>()})
  });
  let names=["日禄","日德","天马","日马","年马"];
  let summary=names.iter().filter_map(|name|all.iter().find(|x|x["name"]==*name).cloned()).collect::<Vec<_>>();
  json!({"summary":summary,"groups":groups,"allItems":all,
   "refs":{"dayGan":dg,"dayZhi":dz,"monthZhi":mz,"yearZhi":yz,"timeZhi":tz,
    "dayGui":daygui,"nightGui":nightgui,"isDiurnal":diurnal}})
 }
 #[cfg(test)]
 mod tests{
  use super::*;
  #[test]
  fn all_1650_windows_original_shensha_full_arrays_groups_refs(){
   let golden:Value=serde_json::from_str(include_str!("../test-data/qimen-original-native-nine-planes.json")).unwrap();
   let mut tested=0;
   for (i,row) in golden["cases"].as_array().unwrap().iter().enumerate(){
    if row["options"]["paiPanType"].as_i64().unwrap_or(6)>=5{continue}
    let shen=compute(&row["ganzhi"],&row["originalPanCore"]["isDiurnal"]);
    assert_eq!(shen,row["originalPanCore"]["shenSha"],"original Windows complete shensha case {i}");
    tested+=1;
   }
   assert_eq!(tested,1650);
  }
 }
