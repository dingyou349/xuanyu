//! Birth-time rectification event-evidence: original nested Vimshottari
//! and whole-sign occupation/ownership from webindiasrv::rectify_core.
use xuanyu_ephe::civil_calendar as civil;
use serde_json::{json,Value};
use std::collections::{BTreeSet,HashMap};
use crate::india_rectification_rules::compute_india_rectification_rule;
use crate::india_dasha::{nakshatra_from_lon,timedelta_microseconds};
use crate::india_kp_muhurta::sign_lord;
const ORDER:[&str;9]=["Ketu","Venus","Sun","Moon","Mars","Rahu","Jupiter","Saturn","Mercury"];
const YEARS:[f64;9]=[7.,20.,6.,10.,7.,18.,16.,19.,17.];
/// The source CivilDateTime stores an integer JDN and integer microseconds.
/// Keeping the same axis avoids Gregorian reinterpretation of Julian/BCE dates.
#[derive(Clone,Copy,PartialEq,Eq,PartialOrd,Ord)]
pub(crate) struct CivilTime{pub jdn:i64,micros:i64}
impl CivilTime{
    pub fn new(year:i32,month:i64,day:i64,hour:i64,minute:i64,second:i64)->Result<Self,String>{
        let valid=u32::try_from(month).ok().zip(u32::try_from(day).ok())
            .is_some_and(|(m,d)|civil::ymd_valid(year,m,d));
        if !valid{return Err(format!("民用日期不存在: {}{:04}-{month:02}-{day:02}",
            if year<0{"-"}else{""},year.unsigned_abs()));}
        if !(0..=23).contains(&hour)||!(0..=59).contains(&minute)||!(0..=59).contains(&second){
            return Err("时刻越界".into());
        }
        Ok(Self{jdn:(civil::julday_display(year,month as u32,day as u32,12.)+1e-9).floor() as i64,
            micros:(hour*3600+minute*60+second)*1_000_000})
    }
    fn add_micros(self,delta:i64)->Result<Self,String>{
        const DAY:i64=86_400_000_000;
        let micros=self.micros.checked_add(delta).ok_or("timedelta overflow")?;
        Ok(Self{jdn:self.jdn.checked_add(micros.div_euclid(DAY)).ok_or("timedelta overflow")?,
            micros:micros.rem_euclid(DAY)})
    }
    pub fn add_seconds(self,seconds:i64)->Result<Self,String>{
        self.add_micros(seconds.checked_mul(1_000_000).ok_or("timedelta overflow")?)
    }
    pub fn time(self)->String{
        let seconds=self.micros/1_000_000;
        format!("{:02}:{:02}:{:02}",seconds/3600,seconds/60%60,seconds%60)
    }
    pub fn datetime(self)->String{
        let (year,month,day,_)=civil::revjul(self.jdn as f64);
        format!("{} {}",civil::format_display_date(civil::display_year(year),month,day,'-'),self.time())
    }
}
pub(crate) fn source_text(value:&Value)->String{
    value.as_str().map(str::to_owned).unwrap_or_else(||crate::india_virtual_points::python_repr(value))
}
fn text_or(value:&Value,fallback:&str)->String{
    match value{
        Value::Null|Value::Bool(false)=>fallback.into(),
        Value::Number(n) if n.as_f64()==Some(0.)=>fallback.into(),
        Value::String(s) if s.is_empty()=>fallback.into(),
        Value::Array(a) if a.is_empty()=>fallback.into(),
        Value::Object(o) if o.is_empty()=>fallback.into(),
        v=>source_text(v),
    }
}
pub(crate) fn parse_date(value:&Value,ad:i64)->Result<(i32,i64,i64),String>{
    let text=source_text(value);
    let date=text.trim().split(' ').next().unwrap_or("").replace('/',"-");
    let fields=date.trim_start_matches('-').split('-').collect::<Vec<_>>();
    let mut parts=Vec::new();
    for i in 0..3{
        let raw=fields.get(i).ok_or("list index out of range")?;
        parts.push(crate::india_varga::parse_python_int(raw).ok_or_else(||format!(
            "invalid literal for int() with base 10: {}",crate::india_virtual_points::python_repr(&json!(raw))))?);
    }
    if parts[0]==0{return Err("历史纪年没有公元 0 年".into());}
    let mut year=i32::try_from(parts[0]).map_err(|_|"year out of range")?;
    if date.starts_with('-')||ad<0{year=-year.abs();}
    Ok((year,parts[1],parts[2]))
}
#[derive(Clone)]
pub(crate) struct Event{pub kind:String,pub date:CivilTime,pub houses:Value}
pub(crate) fn parse_events(data:&Value)->Result<(Vec<Event>,Vec<Value>),String>{
    let mut parsed=Vec::new();
    let mut skipped=Vec::new();
    // `d.get('rectifyEvents') or []` accepts every Python false value.
    match &data["rectifyEvents"]{
        Value::Null|Value::Bool(false)=>return Ok((parsed,skipped)),
        Value::Number(n) if n.as_f64()==Some(0.)=>return Ok((parsed,skipped)),
        Value::String(s) if s.is_empty()=>return Ok((parsed,skipped)),
        Value::Array(a) if a.is_empty()=>return Ok((parsed,skipped)),
        Value::Object(o) if o.is_empty()=>return Ok((parsed,skipped)),
        _=>{}
    }
    let rows=data["rectifyEvents"].as_array().ok_or("rectifyEvents is not a list")?;
    for (index,ev) in rows.iter().take(12).enumerate(){
        // The source exception handler also reads ev.get('date'). A
        // non-map therefore rejects the entire request, not one event.
        if !ev.is_object(){return Err("event is not an object".into());}
        let date=text_or(&ev["date"],"");
        let result:Result<Event,String>=(||{
            let (year,month,day)=parse_date(&json!(date),1)?;
            Ok(Event{kind:text_or(&ev["kind"],"custom"),date:CivilTime::new(year,month,day,0,0,0)?,
                houses:ev.get("houses").cloned().unwrap_or(Value::Null)})
        })();
        match result{Ok(event)=>parsed.push(event),Err(reason)=>skipped.push(json!({"index":index,"date":date,"reason":reason}))}
    }
    Ok((parsed,skipped))
}
fn add(dt:CivilTime,days:f64)->Result<CivilTime,String>{
    dt.add_micros(timedelta_microseconds(days)?)
}
fn order_index(name:&str)->Result<usize,String>{
    ORDER.iter().position(|x|*x==name).ok_or(format!("未知大运主星: {name}"))
}
fn sub_at(parent:usize,start:CivilTime,days:f64,event:CivilTime)
    ->Result<(usize,CivilTime,f64),String>{
    let mut tt=start;
    for k in 0..9{
        let index=(parent+k)%9;
        let period_days=days*YEARS[index]/120.;
        if event < add(tt,period_days)?{
            return Ok((index,tt,period_days));
        }
        tt=add(tt,period_days)?;
    }
    Ok((parent,start,days))
}
fn vimshottari(event:CivilTime,cand:CivilTime,moon:f64)
    ->Result<Option<[usize;3]>,String>{
    let nak=nakshatra_from_lon(moon)?;
    let lord=order_index(nak["lord"].as_str().ok_or("月宿无大运主")?)?;
    let rem=nak["remainingRatio"].as_f64().ok_or("月宿余量无效")?;
    let year_days=365.25;
    let balance=YEARS[lord]*rem*year_days;
    let mut t=add(cand,balance)?;
    let (major,major_start,major_days)=if event<t{
        (lord,add(cand,-YEARS[lord]*(1.-rem)*year_days)?,YEARS[lord]*year_days)
    }else{
        let mut found=None;
        for k in 1..=18{
            let index=(lord+k)%9;
            let days=YEARS[index]*year_days;
            if event<add(t,days)?{
                found=Some((index,t,days));break;
            }
            t=add(t,days)?;
        }
        let Some(f)=found else{return Ok(None)};
        f
    };
    let (antar,antar_start,antar_days)=sub_at(major,major_start,major_days,event)?;
    let (pratyantar,_,_)=sub_at(antar,antar_start,antar_days,event)?;
    Ok(Some([major,antar,pratyantar]))
}
pub fn signs_from_kernel(kernel:&Value)->HashMap<String,i64>{
    let mut result=HashMap::new();
    if let Some(rows)=kernel["chart"]["objects"].as_array(){
        for object in rows{
            if let (Some(id),Some(lon))=(object["id"].as_str(),object["lon"].as_f64()){
                let key=match id{"North Node"=>"Rahu","South Node"=>"Ketu",v=>v};
                result.insert(key.to_string(),(lon/30.).floor() as i64);
            }
        }
    }
    result
}
fn occupied_houses(planet:&str,lagna:i64,signs:&HashMap<String,i64>)->Vec<i64>{
    let mut result=BTreeSet::new();
    if let Some(index)=signs.get(planet){
        result.insert((index-lagna).rem_euclid(12)+1);
    }
    for i in 0..12{
        if sign_lord(i+1)==planet{result.insert((i-lagna).rem_euclid(12)+1);}
    }
    result.into_iter().collect()
}
pub(crate) fn score_events(events:&[Event],candidate:CivilTime,
    moon:f64,lagna_lon:f64,planet_signs:&HashMap<String,i64>,
    cache:&mut HashMap<String,Value>)->Result<Vec<Value>,String>{
    let lagna=(lagna_lon/30.).floor() as i64;
    let nak=nakshatra_from_lon(moon)?;
    let remaining=nak["remainingRatio"].as_f64().unwrap_or(0.);
    let bucket=(remaining*1000.).round_ties_even() as i64;
    let nindex=(moon/(360./27.)).trunc() as i64;
    let mut results=Vec::new();
    for ev in events {
        let key=format!("{lagna}|{nindex}|{bucket}|{}|{}",
            ev.date.jdn,ev.kind);
        if let Some(cached)=cache.get(&key){
            results.push(cached.clone());continue;
        }
        let Some(lords)=vimshottari(ev.date,candidate,moon)? else {continue};
        let payload=json!({"kind":ev.kind,
            "customHouses":ev.houses,
            "lordHouses":{
                "maha":occupied_houses(ORDER[lords[0]],lagna,planet_signs),
                "antar":occupied_houses(ORDER[lords[1]],lagna,planet_signs),
                "pratyantar":occupied_houses(ORDER[lords[2]],lagna,planet_signs)}
        });
        let value=compute_india_rectification_rule("event_score",&payload)?;
        cache.insert(key,value.clone());
        results.push(value);
    }
    Ok(results)
}
