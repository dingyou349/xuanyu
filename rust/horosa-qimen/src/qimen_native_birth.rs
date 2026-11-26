//! 奇门公开五家真实生辰→原版 lunar-js 四柱/24节气→Rust 定元局→九宫。
 //! 金函使用专用主链，原版隐藏综合未校准不允许生产请求。
 //! 仅返回源九宫主计算和元局，不将尚未迁完的判词/显示段冒充整盘。
use serde_json::{json,Value};
use chrono::Duration;
use crate::civil_time::{Date as NaiveDate,DateTime as NaiveDateTime};
use std::collections::BTreeMap;

use std::sync::{OnceLock,Mutex};
fn cached_jieqi_seed(year:i32)->Result<Value,String>{
 if !(1..=9998).contains(&year){return Ok(json!({}))}
 // Original source coefficient tables are immutable. Limit repeated 24-term
 // generation for every chart without keeping an unlimited cache of years.
 static CACHE:OnceLock<Mutex<BTreeMap<i32,Value>>>=OnceLock::new();
 let cache=CACHE.get_or_init(||Mutex::new(BTreeMap::new()));
 if let Some(existing)=cache.lock().map_err(|_|"奇门节气缓存锁异常")?.get(&year).cloned(){return Ok(existing)}
 let seed=horosa_bazi::bazi_lunar::qimen_original_jieqi_seed(year)?;
 let mut guard=cache.lock().map_err(|_|"奇门节气缓存锁异常")?;
 if guard.len()>=32{let first=guard.keys().next().copied();if let Some(y)=first{guard.remove(&y);}}
 guard.insert(year,seed.clone());Ok(seed)
}
fn strv(v:&Value)->&str{v.as_str().unwrap_or("")}
/// 开关真值判定，与 `bazi_lunar::{positive_day_shift,current_late_zi}` 同口径
/// （契约层把 boolean 归一成 `Value::Bool`，旧调用方可能传 1/"1"/"true"）。
fn truthy(v:&Value)->bool{
 matches!(v,Value::Bool(true))||v.as_f64()==Some(1.0)||v.as_str()==Some("1")||v.as_str()==Some("true")
}
fn current(p:&Value)->Result<NaiveDateTime,String>{
 let date=strv(&p["date"]);let time=strv(&p["time"]);
 NaiveDateTime::parse(&format!("{date} {time}"))
  .ok_or_else(||"奇门公开五家出生时间必须为合法年月日/时分秒".into())
}
/// 参考 `vendor/kinqimen/jieqi.py:158-166` 的 `_jieqi_instant`：sxtwl 交节时刻**丢秒**成
/// HH:MM，再用 `:168-264` `get_current_jieqi_start_date` 的「cand <= now」取最近一次。
///
/// 不能继续用 lunar-js 种子（Swiss 口径）：2024 立春 sxtwl 16:26:53 / 本仓 16:27:07，
/// 请求 16:26 时参考判立春、我们判大寒（金标 qimen b13 就是这一格）。
/// 时区不参与（参考拿请求墙钟直比北京时交节，见 sxtwl_jieqi 模块头注释）。
fn source_jieqi(date:&str,time:&str)->Result<String,String>{
 let name=horosa_bazi::kin_civil_calendar::solar_term_name(&json!({"date":date,"time":time,"zone":"+08:00"}))?;
 Ok(match name.as_str(){"驚蟄"=>"惊蛰","穀雨"=>"谷雨","小滿"=>"小满","芒種"=>"芒种","處暑"=>"处暑",_=>name.as_str()}.to_string())
}

/// 参考 `jieqi.py:506-560` `gangzhi()` 的年/月柱修正：
/// 基准是 **sxtwl 日级**（按日期取干支），只有当「该日有 12 節 且请求时刻 < 交节时刻」
/// 才回退一天取 before(1) 的月柱（立春兼换年柱）。
///
/// 我们的四柱来自 lunar-js（Swiss 口径、瞬时精确），在交节当日交节前会给出**新月柱**，
/// 与参考的日级基准相反 —— 金标 qimen b13（2024-02-04 16:26，立春 16:26:53）期望
/// 甲辰年/丙寅月，我们原先给癸卯年/乙丑月。这里只在「当日有节且未到时刻」这一格改写，
/// 其余日期保持瞬时口径（与日级基准等价）。
fn day_level_year_month(opts:&Value,wall_date:&str,wall_time:&str)->Result<Option<(String,String)>,String>{
 if NaiveDate::parse(wall_date).is_some_and(|d|d.year()<1900){return Ok(None)}
 let Some(instant)=horosa_bazi::sxtwl_jieqi::term_on_date(wall_date)? else{return Ok(None)};
 // 只有 12 節 才换月建（中氣不换）
 if !horosa_bazi::sxtwl_jieqi::is_jie(instant.index){return Ok(None)}
 let wall_minute=wall_time.split(':').take(2).try_fold(0u16,|acc,part|{
   part.trim().parse::<u16>().map(|value|acc*60+value)
 }).map_err(|_|"奇门出生时间分钟解析失败".to_string())?;
 // 日级基准：取当日 23:59:59 在该日的四柱（当日交节已过）
 let mut params=opts.clone();
 params["date"]=json!(wall_date);
 params["time"]=json!("23:59:59");
 let mut calendar=horosa_bazi::kin_civil_calendar::compute_calendar(&params)?;
 // 参考：请求时刻 < 交节时刻（分钟粒度）则退回前一日
 if wall_minute<instant.minute{
  let date=NaiveDate::parse(wall_date).ok_or("奇门出生日期解析失败")?;
  let previous=date-Duration::days(1);
  let mut previous_params=opts.clone();
  previous_params["date"]=json!(previous.text());
  previous_params["time"]=json!("12:00:00");
  calendar=horosa_bazi::kin_civil_calendar::compute_calendar(&previous_params)?;
 }
 let pillars=&calendar["pillars"];
 let year=pillars["year"].as_str().unwrap_or("");
 let month=pillars["month"].as_str().unwrap_or("");
 if year.chars().count()!=2||month.chars().count()!=2{return Err("奇门日级四柱缺失".into())}
 Ok(Some((year.to_string(),month.to_string())))
}
pub fn calculate_birth(params:&Value)->Result<Value,String>{
 let flattened=horosa_ephe::chart_parameters::flatten_options(params)?;
 let mut opts=flattened.clone();
 let raw_school=opts["school"].as_str().unwrap_or("");
 match raw_school{
  "阴盘"=>{opts["school"]=json!("转盘");opts["qijuMethod"]=json!("shuzi");},
  "飛盤"=>opts["school"]=json!("飞盘"),
  "飞转"|"飛轉"=>opts["school"]=json!("混合"),
  _=>{}
 }

 let family=opts["paiPanType"].as_i64().or_else(||opts["paiPanType"].as_str().and_then(|x|x.parse::<i64>().ok())).unwrap_or(3);
 if !(0..=4).contains(&family){return Err("仅支持原版公开年/月/日/时/刻，综合盘未校准，金函独立排盘".into())}
 if opts.get("school").is_none(){opts["school"]=json!("转盘");}
 if opts.get("qijuMethod").is_none(){opts["qijuMethod"]=json!("zhirun");}
 // True solar time requires an actual geographical longitude. Never silently
 // produce a misleading source chart using an unspecified default city.
 let time_alg=opts["timeAlg"].as_i64().or_else(||opts["timeAlg"].as_str().and_then(|s|s.parse::<i64>().ok())).unwrap_or(0);
 if time_alg==0{
  let longitude=flattened["lon"].as_f64().or_else(||flattened["longitude"].as_f64())
    .or_else(||flattened["lon"].as_str().and_then(|x|x.parse::<f64>().ok()));
  if longitude.is_none_or(|x|!x.is_finite()||x.abs()>180.){
   return Err("奇门真太阳时必须提供有效经度，拒绝静默使用虚构位置".into())
  }
 }
 let clock=current(&flattened)?;
 // Original lunar-javascript port is the authoritative algorithm for its
 // Exact2 civil-day pillar and actual solar term timestamps, not a JS bridge.
 let calendar=horosa_bazi::kin_civil_calendar::compute_calendar(&flattened)?;
 let source=&calendar["pillars"];
 for key in ["year","month","day","hour"]{
  if source[key].as_str().is_none_or(|s|s.chars().count()!=2){
   return Err(format!("原版四柱 {key} 无效，拒绝生成九宫"))
  }
 }
 let year=clock.year();
 let mut seeds=serde_json::Map::new();
 for y in [year-1,year,year+1]{
  seeds.insert(y.to_string(),cached_jieqi_seed(y)?);
 }
 let seeds=Value::Object(seeds);
 let wall_date=strv(&flattened["date"]).to_owned();
 let wall_time=strv(&flattened["time"]).to_owned();
 let jq=source_jieqi(&wall_date,&wall_time)?;
 let mut year_pillar=source["year"].clone();
 let mut month_pillar=source["month"].clone();
 if let Some((year_text,month_text))=day_level_year_month(&flattened,&wall_date,&wall_time)?{
  year_pillar=json!(year_text);month_pillar=json!(month_text);
 }
 // ── 时柱口径（kinqimen）：`after23NewDay` 与 `lateZiHourUseNextDay` 是**两条独立轴** ──
 // 实测参考端 `webqimensrv.py`（把两开关设到 `jieqi` 线程局部后由 kinqimen.Qimen 消费）：
 //   日柱只随 after23NewDay 进位（23h 时 a=1→次日、a=0→当日）；
 //   时干取「进位日的子时干」当 **a 或 l 任一为真**，只有 a=0 且 l=0 才用当日子时干。
 // 例（1990-01-01 23:30，当日丙寅/次日丁卯）：
 //   a1l1→庚子  a1l0→庚子  a0l1→庚子  a0l0→戊子
 // 本端 `bazi_lunar` 的时干只随 l（八字口径），故 a=1,l=0 会算成当日子时干 ——
 // 与参考端差一个字，进而把值符旬首、天盘、九星、八门、八神整盘带偏（实测 198 个字段）。
 // 奇门按 kinqimen 口径取 `a || l`，因此仅此一格需要补算；其余三格两口径同值。
 let mut hour_pillar=source["hour"].clone();
 {
  let after23=truthy(&flattened["after23NewDay"]);
  let late_zi=truthy(&flattened["lateZiHourUseNextDay"]);
  if (1..=9999).contains(&clock.year())&&clock.hour()==23&&after23&&!late_zi{
   let mut forced=flattened.clone();
   if let Some(obj)=forced.as_object_mut(){obj.insert("lateZiHourUseNextDay".into(),json!(true));}
   let alt=horosa_bazi::kin_civil_calendar::compute_calendar(&forced)?;
   let alt_hour=alt["pillars"]["hour"].clone();
   if alt_hour.as_str().is_some_and(|s|s.chars().count()==2){hour_pillar=alt_hour;}
  }
 }
 let birth=json!({"date":flattened["date"],"time":flattened["time"],
  "ganzhi":{"year":year_pillar,"month":month_pillar,"day":source["day"],"time":hour_pillar},
  "options":opts,"jieqi":jq,"seeds":seeds,
  "solstices":seeds});
 let mut result=crate::qimen_native_planes::from_source_calendar(&birth)?;
 result["calendarProvenance"]=json!("Rust original lunar-javascript calendar and original 24 JieQi source coefficients; no JavaScript or synthetic fixture");
 result["sourceCalendar"]=json!({"pillars":{"year":year_pillar,"month":month_pillar,
   "day":source["day"],"hour":hour_pillar},"currentJieqi":jq,
   "apparentParts":calendar["apparentParts"],"nongli":calendar["nongli"],
   "dayPillarShift":calendar["dayPillarShift"],"lateZiHourUseNextDay":calendar["lateZiHourUseNextDay"],
   "date":flattened["date"],"time":flattened["time"],"zone":flattened["zone"]});
 Ok(result)
}
#[cfg(test)]
mod tests{
 use super::*;

 #[test]
 fn full_original_civil_birth_native_rpc_fails_closed_for_hidden_invalid_and_missing_location(){
  let sample=json!({"date":"2026-05-18","time":"10:30:00","zone":"+08:00",
    "lon":116.4,"lat":39.9,"options":{"paiPanType":3,"school":"转盘","qijuMethod":"zhirun","timeAlg":1}});
  let ret=crate::test_shim::universal_backend_rpc("dunjia/native-five-families-from-birth".into(),Some(sample.clone())).unwrap();
  assert_eq!(ret["ResultCode"],0);
  assert_eq!(ret["nativeFiveFamiliesBirthToJuAndNinePalaces"],true);
  assert_eq!(ret["fullQimenModuleAvailable"],false);
  assert_eq!(ret["Result"]["cells"].as_array().unwrap().len(),9);
  assert_eq!(ret["Result"]["sourceCalendar"]["pillars"]["year"].as_str().unwrap().chars().count(),2);
  for ty in [5,6,99]{
   let mut input=sample.clone();
   input["options"]["paiPanType"]=json!(ty);
   assert!(calculate_birth(&input).is_err(),"Undeclared/inaccessible family {ty}");
  }
  for date in ["","2026-02-30","1582-10-10","0000-05-18"]{
   let mut input=sample.clone();input["date"]=json!(date);
   assert!(calculate_birth(&input).is_err(),"Invalid/unsupported date {date}");
  }
  let mut solar=sample.clone();
  solar["options"]["timeAlg"]=json!(0);
  solar.as_object_mut().unwrap().remove("lon");
  assert!(calculate_birth(&solar).is_err(),"True-solar time without longitude must fail closed");
 }
 #[test]
 fn real_civil_birth_composed_against_recorded_windows_full_pan_cases(){
  let doc = crate::qimen_native_planes::source_nine_planes_fixture();
  let mut tested=[0usize;5];
  let mut boundary=std::collections::HashMap::<String,usize>::new();
  for (i,row) in doc["cases"].as_array().unwrap().iter().enumerate(){
   let ty=row["options"]["paiPanType"].as_i64().unwrap_or(-1);
   if !(0..=4).contains(&ty){continue}
   let date=strv(&row["date"]);let time=strv(&row["time"]);
   // The historical recording fixes lunar input independently of option switches.
   // For 23h it uses lunar-js Exact2 (civil-day pillar), not today's UI default.
   if time.starts_with("23:"){
    // 夹具的 23h 各「开关变体」行**不是独立录制**的：同一 (date, paiPanType) 下
    // a=1,l=1 与 a=0,l=0 给出同一个时柱、而缺省行又给出另一个 —— 拿它们当期望值会
    // 把实现钉在错的口径上。故此处只取开关缺省行作录制口径的边界校验；
    // 23h × (after23NewDay, lateZiHourUseNextDay) 四格的权威校验见下方
    // `qimen_hour_pillar_follows_kinqimen_day_boundary_rule`（期望值取自参考端 kinqimen 服务实测）
    // 与 `scripts/audit/gen-qimen-options-sweep.mjs`（参考端后端 vs 本端后端逐字段，64 组合）。
    if row["options"]["after23NewDay"]==1 || row["options"]["lateZiHourUseNextDay"]==0{continue}
    let entry=boundary.entry(format!("{date}/{ty}")).or_default();
    if *entry>=2{continue}
    *entry+=1;
   }
   let mut req=json!({"date":date,"time":time,"zone":"+08:00",
     "lon":116.4,"lat":39.9,"options":row["options"]});
   if time.starts_with("23:"){
    // The source generator supplied Exact2 day and lunar-js next-day hour;
    // make that captured input explicit instead of relying on current defaults.
    assert!(row["options"].get("after23NewDay").is_none(),"fixture changed day switch in case {i}");
    assert!(row["options"].get("lateZiHourUseNextDay").is_none(),"fixture changed hour switch in case {i}");
    assert_eq!(row["sourceNongli"]["dayGanZi"],row["ganzhi"]["day"],"fixture day basis {i}");
    assert_eq!(row["sourceNongli"]["time"],row["ganzhi"]["time"],"fixture hour basis {i}");
    req["after23NewDay"]=json!(0);
    req["lateZiHourUseNextDay"]=json!(1);
   }
   let got=calculate_birth(&req).unwrap_or_else(|e|panic!("native birth case {i}: {e}"));
   assert_eq!(got["juText"],row["ju"],"source birth Ju case {i}");
   assert_eq!(got["cells"],row["expect"]["cells"],"original independent Windows birth pan {i}");
   assert_eq!(got["ganzhi"],row["ganzhi"],"original civil birth pillars {i}");
   tested[ty as usize]+=1;
  }
  assert_eq!(tested,[274,409,274,139,274],"all full calendar→native main pan source cases except fixture-inconsistent 23h option variants");
 }

 /// 23h 日界两开关的**权威口径**：期望值取自参考端 kinqimen 服务（`POST 127.0.0.1:19089/qimen/pan`）
 /// 实测，非本地推演。
 ///
 /// 语义（实测结论）：两条轴相互独立 ——
 ///   · 日柱只随 `after23NewDay`（23h：1→次日、0→当日）；
 ///   · 时干取「进位日的子时干」当 **after23NewDay 或 lateZiHourUseNextDay 任一为真**，
 ///     只有二者皆假才用当日子时干。
 /// 1990-01-01 23:30（当日丙寅、次日丁卯）：a1l1/a1l0/a0l1 → 庚子，a0l0 → 戊子。
 ///
 /// 修复前本端 `bazi_lunar` 的时干只随 `lateZiHourUseNextDay`（八字口径），
 /// a=1,l=0 会算成当日子时干，与参考端差一个字，并把值符旬首/天盘/九星/八门/八神整盘带偏
 /// （实测 198 个字段不一致）。
 #[test]
 fn qimen_hour_pillar_follows_kinqimen_day_boundary_rule(){
  let cases:[(i64,i64,&str,&str);4]=[
   (1,1,"丁卯","庚子"),
   (1,0,"丁卯","庚子"),   // ← 修复前错成 丙寅/戊子
   (0,1,"丙寅","庚子"),
   (0,0,"丙寅","戊子"),
  ];
  for (after23,late_zi,day,want_hour) in cases{
   let req=json!({"date":"1990-01-01","time":"23:30:00","zone":"+08:00",
    "lon":116.4,"lat":39.9,
    "options":{"paiPanType":3,"school":"转盘","qijuMethod":"zhirun","timeAlg":1,
     "after23NewDay":after23,"lateZiHourUseNextDay":late_zi}});
   let got=calculate_birth(&req).unwrap_or_else(|e|panic!("birth a={after23} l={late_zi}: {e}"));
   let gz=&got["ganzhi"];
   assert_eq!(strv(&gz["day"]),day,"日柱 a={after23} l={late_zi}");
   assert_eq!(strv(&gz["time"]),want_hour,"时柱 a={after23} l={late_zi}");
  }
 }

 /// 非 23h 时刻两开关都不应影响盘面（参考端同：两开关只在 hour==23 生效）。
 #[test]
 fn qimen_day_boundary_switches_are_noop_outside_23h(){
  let build=|a:i64,l:i64|json!({"date":"1990-01-01","time":"22:30:00","zone":"+08:00",
   "lon":116.4,"lat":39.9,
   "options":{"paiPanType":3,"school":"转盘","qijuMethod":"zhirun","timeAlg":1,
    "after23NewDay":a,"lateZiHourUseNextDay":l}});
  let base=calculate_birth(&build(1,1)).unwrap();
  for (a,l) in [(1,0),(0,1),(0,0)]{
   let got=calculate_birth(&build(a,l)).unwrap();
   assert_eq!(got["ganzhi"],base["ganzhi"],"22:30 两开关应无作用 a={a} l={l}");
   assert_eq!(got["juText"],base["juText"],"22:30 局式应不变 a={a} l={l}");
  }
 }
}
