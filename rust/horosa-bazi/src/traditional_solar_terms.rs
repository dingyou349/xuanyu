//! Native, input-dependent 24 solar terms (tropical solar longitude).
//! This is a real Swiss-ephemeris computation, not an adapted fixture.
//! Result geometry is usable before the complete original fenzhi envelope is ported.
use horosa_ephe as ephemeris;
use horosa_ephe::{EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Value};

const NAMES: [&str;24]=[
  "小寒","大寒","立春","雨水","惊蛰","春分","清明","谷雨",
  "立夏","小满","芒种","夏至","小暑","大暑","立秋","处暑",
  "白露","秋分","寒露","霜降","立冬","小雪","大雪","冬至"
];
/// 原版 `jieqiconst.SouthEarthJieQi`：南半球节气名按季节对冲（对称映射）。
const SOUTH_EARTH: [(&str,&str);24]=[
  ("小寒","小暑"),("大寒","大暑"),("立春","立秋"),("雨水","处暑"),
  ("惊蛰","白露"),("春分","秋分"),("清明","寒露"),("谷雨","霜降"),
  ("立夏","立冬"),("小满","小雪"),("芒种","大雪"),("夏至","冬至"),
  ("小暑","小寒"),("大暑","大寒"),("立秋","立春"),("处暑","雨水"),
  ("白露","惊蛰"),("秋分","春分"),("寒露","清明"),("霜降","谷雨"),
  ("立冬","立夏"),("小雪","小满"),("大雪","芒种"),("冬至","夏至")
];
pub fn is_solar_term(name: &str) -> bool {
    NAMES.contains(&name)
}
pub fn south_swap(name:&str)->&str{
  SOUTH_EARTH.iter().find(|(n,_)|*n==name).map(|(_,s)|*s).unwrap_or(name)
}
fn latitude_of(params:&Value)->Result<f64,String>{
  let value=&params["lat"]; let value=if value.is_null(){&params["latitude"]}else{value};
  if value.is_null(){return Ok(0.);}
  let n=value.as_f64()
    .or_else(||value.as_str().and_then(|s|s.trim().parse::<f64>().ok()))
    .ok_or("Invalid latitude")?;
  if !n.is_finite()||!(-90.0..=90.0).contains(&n){return Err("Invalid latitude".into());}
  Ok(n)
}
pub fn year_of(params: &Value) -> Result<i32,String> {
    let year=params["year"].as_i64().or_else(||params["year"].as_str().and_then(|s|s.parse().ok()))
        .or_else(||params["date"].as_str().and_then(|s|s.get(0..4)).and_then(|s|s.parse().ok()))
        .ok_or("Missing year for 24 solar terms")?;
    let year=i32::try_from(year).map_err(|_|"Solar term year out of range")?;
    if !(1800..=2399).contains(&year) {return Err("Solar term year outside verified Swiss ephemeris range (1800–2399)".into());}
    Ok(year)
}
fn zone_of(params:&Value)->Result<f64,String> {
  let value=&params["zone"];
  if value.is_null() {return Ok(0.);}
  if let Some(n)=value.as_f64() {
    return if (-14.0..=14.0).contains(&n) {Ok(n)}else{Err("Zone offset out of range".into())};
  }
  let s=value.as_str().ok_or("Unsupported zone format")?;
  if s=="Z"||s=="UTC" {return Ok(0.);}
  let (sign,body)=match s.chars().next() {Some('+')=>(1.,&s[1..]),Some('-')=>(-1.,&s[1..]),_=>(1.,s)};
  let mut parts=body.split(':');
  let hours: f64=parts.next().ok_or("Invalid zone hours")?.parse().map_err(|_|"Invalid zone hours")?;
  let min: f64=if let Some(s)=parts.next(){s.parse().map_err(|_|"Invalid zone minutes")?}else{0.};
  if parts.next().is_some() || hours>14. || min>=60. || hours<0. || min<0. || (hours==14. && min>0.) {
     return Err("Zone offset out of range".into());
  }
  Ok(sign*(hours+min/60.))
}
#[allow(dead_code)]
fn zoned_time(jd:f64, zone:f64)->String {
    let (year,month,day,hour)=ephemeris::reverse_julian_day(jd+zone/24.0+0.5/86400.,true);
    let sec=(hour*3600.0).floor() as u32;
    format!("{year:04}-{month:02}-{day:02} {:02}:{:02}:{:02}",sec/3600,(sec/60)%60,sec%60)
}
pub fn compute_solar_terms(params:&Value)->Result<Value,String>{
   let year=year_of(params)?;
   let zone=zone_of(params)?;
   let south=latitude_of(params)?<0.;
   let session=EphemerisSession::new(None)?;
   let jan5=ephemeris::julian_day(year,1,5,0.,true);
   let mut terms=Vec::with_capacity(24);
   for (index,name) in NAMES.iter().enumerate(){
      let target=(285.+index as f64*15.).rem_euclid(360.);
      let mut jd=jan5+index as f64*365.2422/24.;
      let mut converged=false;
      for _ in 0..30 {
          let sun=session.planet(jd,0,SWIEPH|SPEED)?;
          if !sun[3].is_finite() || sun[3]<=0. {return Err("Invalid solar velocity".into())}
          let delta=(target-sun[0]+180.).rem_euclid(360.)-180.;
          jd+=delta/sun[3];
          if delta.abs()<1e-7 {converged=true;break;}
      }
      if !converged{return Err(format!("Solar longitude root did not converge for {name}"));}
      let final_sun=session.planet(jd,0,SWIEPH|SPEED)?;
      let err=(final_sun[0]-target+180.).rem_euclid(360.)-180.;
      if err.abs()>1e-6{return Err(format!("Solar longitude precision error for {name}: {err}"));}
      // 24 气（含中气）与十二节共用同一条 legacy 格式化链：
      // `jieqiconst.cnTimeRounded` = `Datetime.fromJD(jd + 0.5/86400, tz).toCNString()`，
      // 秒取 Swiss `swe_jdut1_to_utc` 后截断（见 docs/parity/2026-10-23-jieqi-exact-port-spec.md §2）。
      // 原先用本地 `zoned_time` 的纯算术反算，会与金标差 ±1 秒（calendar b03/b05/b07/b11/b20）。
      // 原版 `YearJieQi.computeJieQi` 在南半球（lat<0）按 `SouthEarthJieQi` 改名，时刻不变。
      let display=if south{south_swap(name)}else{*name};
      terms.push(json!({"jieqi":display,"solarLongitude":target,"jd":jd,"time":crate::bazi_calendar::cn_time_rounded(&session,jd,zone)}));
   }
   Ok(json!({"fenzhi":{"year":year,"zoneHours":zone,"terms":terms,
      "calculationBasis":"native Swiss Ephemeris tropical longitude",
      "parityStatus":"solar-term geometry only; legacy full interpretive envelope pending"}}))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn dynamic_solar_term_geometry_and_timeline(){
    let a=compute_solar_terms(&json!({"year":2026,"zone":"+08:00"})).unwrap();
    let b=compute_solar_terms(&json!({"year":2027,"zone":"+08:00"})).unwrap();
    let terms=a["fenzhi"]["terms"].as_array().unwrap();
    assert_eq!(terms.len(),24);
    for (i,row) in terms.iter().enumerate(){
       assert_eq!(row["jieqi"],json!(NAMES[i]));
       assert!((row["solarLongitude"].as_f64().unwrap()-(285.+15.*i as f64).rem_euclid(360.)).abs()<1e-10);
       if i>0 {assert!(row["jd"].as_f64().unwrap()>terms[i-1]["jd"].as_f64().unwrap());}
    }
    assert_ne!(a["fenzhi"]["terms"][2]["time"],b["fenzhi"]["terms"][2]["time"]);
    assert!(terms[2]["time"].as_str().unwrap().starts_with("2026-02"));
    assert_eq!(a["fenzhi"]["zoneHours"],json!(8.));
 }
 #[test]
 fn timezone_only_changes_local_time_not_solar_longitude(){
    let a=compute_solar_terms(&json!({"year":2026,"zone":"+00:00"})).unwrap();
    let b=compute_solar_terms(&json!({"year":2026,"zone":"+08:00"})).unwrap();
    assert_eq!(a["fenzhi"]["terms"][5]["jd"],b["fenzhi"]["terms"][5]["jd"]);
    assert_ne!(a["fenzhi"]["terms"][5]["time"],b["fenzhi"]["terms"][5]["time"]);
 }
 #[test]
 fn invalid_inputs_cannot_become_preset_year(){
    for p in [json!({}),json!({"year":3000}),json!({"year":2026,"zone":"+16:00"})] {
      assert!(compute_solar_terms(&p).is_err());
    }
 }
}
