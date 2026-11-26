//! Pure KP Prashna source rules; ported from india/prashna.py.
 //! Unlike a chart fixture, these functions compute directly from requested inputs.
use crate::india_kp_muhurta;
use serde_json::{json, Value};
use std::collections::BTreeSet;

pub(crate) struct QuestionTime {
    pub date: String,
    pub time: String,
    pub label: String,
    pub dasha_time: Option<String>,
}

/// The service parses a civil label, then gives only its Gregorian equivalent
/// to datetime-based dasha arithmetic. BCE labels keep the rest of the chart.
pub(crate) fn parse_question_time(raw: &str) -> Result<QuestionTime, String> {
    use horosa_ephe::civil_calendar as civil;
    let text=crate::india_varga::normalize_python_numeric_string(raw)
        .ok_or("问事时刻格式无效")?.replace('-',"/");
    let (date,time)=text.trim().split_once(' ').unwrap_or((text.trim(),"12:00:00"));
    let time=if time.is_empty(){"12:00:00"}else{time};
    let (year,month,day)=civil::parse_date(date,1)?;
    let display_year=civil::display_year(year);
    if !civil::ymd_valid(display_year,month,day){return Err("问事民用日期不存在".into());}
    let parts=time.split(':').map(crate::india_varga::parse_python_int).collect::<Option<Vec<_>>>()
        .ok_or("问事时刻格式无效")?;
    if !(2..=3).contains(&parts.len()) || !(0..=23).contains(&parts[0])
        || !(0..=59).contains(&parts[1]) || parts.get(2).is_some_and(|s|!(0..=59).contains(s)) {
        return Err("问事时刻越界".into());
    }
    let time=format!("{:02}:{:02}:{:02}",parts[0],parts[1],parts.get(2).copied().unwrap_or(0));
    let label=format!("{} {time}",civil::format_display_date(display_year,month,day,'-'));
    let dasha_time=crate::india_dasha::source_birth(Some(&label))
        .map(|time|time.format("%Y-%m-%d %H:%M:%S").to_string());
    if year>=1 && dasha_time.is_none(){return Err("问事日期超出 datetime 范围".into());}
    Ok(QuestionTime { date:civil::format_display_date(display_year,month,day,'/'),time,label,dasha_time })
}

fn int_of(value: &Value) -> Option<i64> {
    match value {
        Value::Number(n) => n.as_i64().or_else(|| n.as_f64().filter(|f| f.is_finite() && f.abs() < i64::MAX as f64).map(|f| f.trunc() as i64)),
        Value::String(s) => {
            let normalized = crate::india_varga::normalize_python_numeric_string(s)?;
            normalized.parse::<i64>().ok()
        },
        Value::Bool(b) => Some(i64::from(*b)),
        _ => None,
    }
}

pub fn horary_segment(number: &Value) -> Value {
    let Some(n) = int_of(number).filter(|n| (1..=249).contains(n)) else {return Value::Null};
    india_kp_muhurta::kp_249_table()
        .as_array()
        .and_then(|rows| rows.get((n - 1) as usize))
        .cloned()
        .unwrap_or(Value::Null)
}

pub fn horary_target_lon(number: &Value) -> Value {
    let segment = horary_segment(number);
    let Some((start, end)) = segment["startLon"].as_f64().zip(segment["endLon"].as_f64()) else {return Value::Null};
    json!((start + end) / 2.0)
}

pub fn house_of_lon(lon: Option<f64>, cusps: &[f64]) -> Option<usize> {
    let v = lon?.rem_euclid(360.0);
    if cusps.len() < 12 {return None;}
    for i in 0..12 {
        let a = cusps[i].rem_euclid(360.0);
        let b = cusps[(i + 1) % 12].rem_euclid(360.0);
        if (a <= b && a <= v && v < b) || (a > b && (v >= a || v < b)) {
            return Some(i + 1);
        }
    }
    None
}

pub fn own_houses_by_cusp(cusps: &[f64]) -> Value {
    const LORDS: [&str; 12] = ["Mars","Venus","Mercury","Moon","Sun","Mercury",
      "Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
    const NINE: [&str; 9] = ["Ketu","Venus","Sun","Moon","Mars","Rahu","Jupiter","Saturn","Mercury"];
    let mut result = serde_json::Map::new();
    for key in NINE {result.insert(key.to_string(), json!([]));}
    if cusps.len() < 12 {return Value::Object(result);}
    for (i, cusp) in cusps.iter().take(12).enumerate() {
        let index = ((cusp.rem_euclid(360.0) / 30.0) as usize).min(11);
        result.get_mut(LORDS[index]).unwrap().as_array_mut().unwrap().push(json!(i + 1));
    }
    Value::Object(result)
}

fn matter_group(matter: &str) -> Option<(&'static str, &'static [i64], i64, &'static [i64])> {
    match matter {
        "marriage" => Some(("婚姻",&[2,7,11],7,&[1,6,10])),
        "wealth" => Some(("财务",&[2,6,10,11],11,&[])),
        "children" => Some(("子女",&[2,5,11],5,&[])),
        "career" => Some(("事业",&[2,6,10,11],10,&[])),
        "illness" => Some(("疾病",&[6,8,12],6,&[])),
        "travel" => Some(("外出",&[3,9,12],9,&[])),
        "general" => Some(("通用(不裁决)",&[],1,&[])),
        _ => None,
    }
}
fn as_python_list(rows: &[i64]) -> String {
    if rows.is_empty() {"无".to_string()} else {format!("{rows:?}")}
}
pub fn judge_matter(matter: &str, csl_houses: &Value, primary_house: Option<i64>) -> Value {
    let Some((label, houses, default_primary, negatives)) = matter_group(matter) else {
        return json!({"available":false,"reason":"unknown_matter"});
    };
    let primary = primary_house.filter(|p| *p != 0).unwrap_or(default_primary);
    if matter == "general" {
        return json!({"available":true,"matter":matter,"label":label,
            "verdict":"undetermined","chain":["通用问事不设宫组,不作成否裁决"],"primaryHouse":primary});
    }
    let indicated = csl_houses.as_array().map(|rows| rows.iter().filter_map(int_of).collect::<BTreeSet<_>>()).unwrap_or_default();
    let s: Vec<i64> = indicated.iter().copied().collect();
    let hit: Vec<i64> = houses.iter().copied().filter(|h| indicated.contains(h)).collect();
    let neg_hit: Vec<i64> = negatives.iter().copied().filter(|h| indicated.contains(h)).collect();
    let mut chain = vec![
       format!("主判宫 = 第 {primary} 宫({label};可手改)"),
       format!("该宫 CSL 指示宫 = {}", as_python_list(&s)),
       format!("事项宫组 {:?} → 命中 {}", houses, as_python_list(&hit)),
    ];
    if !negatives.is_empty() { chain.push(format!("阻碍宫组 {:?} → 命中 {}", negatives, as_python_list(&neg_hit))); }
    let (verdict, reason) = match (hit.is_empty(), neg_hit.is_empty()) {
      (false,true) => ("favorable", "结论:成(命中事项宫组且无阻碍)"),
      (false,false) => ("mixed", "结论:成中有碍(事项与阻碍宫组同时命中)"),
      (true,false) => ("unfavorable", "结论:不成(仅命中阻碍宫组)"),
      _ => ("unfavorable", "结论:不成(未命中事项宫组)"),
    };
    chain.push(reason.to_string());
    json!({"available":true,"matter":matter,"label":label,"houses":houses,
      "negation":negatives,"primaryHouse":primary,"hit":hit,
      "negationHit":neg_hit,"verdict":verdict,"chain":chain})
}

pub fn solve_asc_jd<F: Fn(f64) -> Option<f64>>(
    asc_fn: F, target: Option<f64>, jd_center: f64,
    window_days: Option<f64>, coarse_n: usize, iters: usize
) -> (Option<f64>,Option<f64>) {
    const SIDEREAL_DAY: f64 = 0.9972695663;
    let Some(target) = target else {return (None,None)};
    if coarse_n == 0 {return (None,None);}
    let half = window_days.unwrap_or(SIDEREAL_DAY / 2.0);
    let (lo,hi)=(jd_center-half, jd_center+half);
    let f = |jd| asc_fn(jd).map(|asc| (asc-target+180.0).rem_euclid(360.0)-180.0);
    let (mut prev_jd,mut prev_val)=(None::<f64>,None::<f64>);
    let mut bracket=None;
    for i in 0..=coarse_n {
       let jd=lo+(hi-lo)*i as f64/coarse_n as f64;
       let Some(val)=f(jd) else {prev_jd=None;prev_val=None;continue;};
       if val.abs()<1e-9 {return (Some(jd),Some(0.0));}
       if let (Some(pjd),Some(pv))=(prev_jd,prev_val) {
         if (pv<0.0)!=(val<0.0) && (val-pv).abs()<180.0 {
           bracket=Some((pjd,jd,pv));break;
         }
       }
       prev_jd=Some(jd); prev_val=Some(val);
    }
    let Some((mut a,mut b,mut fa))=bracket else {return (None,None)};
    for _ in 0..iters {
      let mid=(a+b)/2.0;
      let Some(fm)=f(mid) else {return (None,None)};
      if fm.abs()<1e-7 {return (Some(mid),Some(fm.abs()));}
      if (fa<0.0)!=(fm<0.0) {b=mid;} else {a=mid;fa=fm;}
    }
    let mid=(a+b)/2.0;
    (Some(mid), f(mid).map(f64::abs))
}

/// Question-time Vimshottari path, exactly one active 9-sibling branch per
/// level, not an exponential precomputed Dasha tree.
pub fn horary_vimshottari_path(
    moon_lon: Option<f64>, question_dt: Option<&str>, year_days: f64, depth: usize
) -> Result<Value,String> {
    use chrono::{Duration,NaiveDateTime};
    let Some((lon, question)) = moon_lon.zip(question_dt) else {
        return Ok(json!({"available":false,"reason":"missing_moon_or_time"}));
    };
    let at=NaiveDateTime::parse_from_str(question,"%Y-%m-%d %H:%M:%S")
      .or_else(|_|NaiveDateTime::parse_from_str(question,"%Y-%m-%dT%H:%M:%S"))
      .map_err(|error| format!("Invalid Prashna question datetime: {error}"))?;
    let nak=crate::india_dasha::nakshatra_from_lon(lon)?;
    const ORDER: [&str;9]=["Ketu","Venus","Sun","Moon","Mars","Rahu","Jupiter","Saturn","Mercury"];
    const YEARS: [f64;9]=[7.,20.,6.,10.,7.,18.,16.,19.,17.];
    let lord=nak["lord"].as_str().ok_or("Prashna moon nakshatra lacks lord")?;
    let start_idx=ORDER.iter().position(|s| *s==lord).ok_or("Unknown Vimshottari lord")?;
    let remaining=nak["remainingRatio"].as_f64().ok_or("Missing remaining nakshatra proportion")?;
    let elapsed_years=YEARS[start_idx]*(1.0-remaining);
    let delta=|days:f64|->Result<Duration,String>{
      Ok(Duration::microseconds(crate::india_dasha::timedelta_microseconds(days)?))
    };
    let mut cur_start=at.checked_sub_signed(delta(elapsed_years*year_days)?).ok_or("Prashna Dasha start date overflow")?;
    let mut cur_days=YEARS[start_idx]*year_days;
    let mut cur_lord=start_idx;
    let mut levels=Vec::new();
    const LEVEL_NAMES: [&str;5]=["Maha","Antar","Pratyantar","Sookshma","Prana"];
    let iso=|d:NaiveDateTime|{
      let mut formatted=d.format("%Y-%m-%dT%H:%M:%S").to_string();
      if d.and_utc().timestamp_subsec_micros()!=0 {
        formatted.push_str(&format!(".{:06}",d.and_utc().timestamp_subsec_micros()));
      }
      formatted
    };
    for (level_index,level_name) in LEVEL_NAMES.iter().enumerate().take(depth.min(5)) {
      let mut t=cur_start;
      let mut siblings=Vec::with_capacity(9);
      let mut active=None;
      for k in 0..9 {
        let idx=(cur_lord+k)%9;
        let sub_days=if level_index>0 {
           cur_days*YEARS[idx]/120.0
        } else {
           YEARS[idx]*year_days
        };
        let end=t.checked_add_signed(delta(sub_days)?).ok_or("Prashna Dasha end date overflow")?;
        let mut row=json!({
          "lord":ORDER[idx],
          "start":t.format("%Y-%m-%d %H:%M").to_string(),
          "end":end.format("%Y-%m-%d %H:%M").to_string(),
          "startIso":iso(t),"endIso":iso(end)
        });
        if t<=at && at<end {
           row["active"]=json!(true);
           active=Some((idx,t,sub_days));
        }
        siblings.push(row);
        t=end;
      }
      levels.push(json!({"level":level_index+1,"levelName":level_name,"periods":siblings}));
      if let Some((idx,t,days))=active {
        cur_lord=idx;cur_start=t;cur_days=days;
      }else{break;}
    }
    Ok(json!({"available":true,"seedLord":lord,"moonNakshatra":nak,
       "yearLengthDays":year_days,"levels":levels}))
}

/// Source KP timing windows: Ruling Planets add +2, each matter house
/// matched by window lord +1, then +0.1 for each depth level.
pub fn timing_windows(levels:&Value, rp_set:&Value, matter_houses:&Value, houses_by_planet:&Value, top_k:usize)->Value {
  let mut candidates:Vec<(usize,Value)>=Vec::new();
  let rp:std::collections::HashSet<String>=rp_set.as_array().into_iter().flatten()
      .filter_map(Value::as_str).map(str::to_owned).collect();
  let mh:std::collections::HashSet<i64>=matter_houses.as_array().into_iter().flatten()
      .filter_map(Value::as_i64).collect();
  for level in levels.as_array().into_iter().flatten() {
    let depth=level["level"].as_i64().unwrap_or(0);
    for p in level["periods"].as_array().into_iter().flatten() {
       let Some(lord)=p["lord"].as_str() else {continue};
       let mut reasons=Vec::<String>::new();
       let mut score=0.0f64;
       if rp.contains(lord) {
          score+=2.0;
          reasons.push(format!("窗主 {lord} ∈ RP"));
       }
       let mut overlap=houses_by_planet[lord].as_array().into_iter().flatten()
          .filter_map(Value::as_i64).filter(|v|mh.contains(v)).collect::<Vec<_>>();
       overlap.sort_unstable();
       overlap.dedup();
       if !overlap.is_empty() {
         score+=overlap.len() as f64;
         reasons.push(format!("窗主指示宫命中 {:?}",overlap));
       }
       score+=depth as f64*0.1;
       if score>0.0 {
         let rounded=(score*100.0).round_ties_even()/100.0;
         candidates.push((candidates.len(),json!({"level":depth,"levelName":level["levelName"],
           "lord":lord,"start":p["start"],"end":p["end"],
           "active":p["active"].as_bool().unwrap_or(false),"score":rounded,"reasons":reasons})));
       }
    }
  }
  // Stable sorting preserves the source insertion order for equal scores.
  candidates.sort_by(|a,b| b.1["score"].as_f64().unwrap_or(0.0)
     .partial_cmp(&a.1["score"].as_f64().unwrap_or(0.0))
     .unwrap_or(std::cmp::Ordering::Equal).then(a.0.cmp(&b.0)));
  Value::Array(candidates.into_iter().take(top_k).map(|(_,v)|v).collect())
}

/// Nine actual question-time graha positions and the original KP A/B/C/D
/// significance and node-proxy hierarchy. No natal D1 substitutes here.
pub(crate) fn question_time_significators(
    cusps:&[f64], chart:&Value
) -> Result<(Value,Value,Value),String> {
    use std::collections::{BTreeMap,BTreeSet};
    let own=own_houses_by_cusp(cusps);
    let mut planets=serde_json::Map::new();
    let mut houses_by_planet:BTreeMap<String,BTreeSet<i64>>=BTreeMap::new();
    let mut same_sign:BTreeMap<i64,Vec<String>>=BTreeMap::new();
    let objects=chart["objects"].as_array()
        .ok_or("KP 问时九曜缺少原生宫位星表")?;
    for id in ["Sun","Moon","Mars","Mercury","Jupiter","Venus",
               "Saturn","North Node","South Node"] {
        let Some(o)=objects.iter().find(|o|o["id"].as_str()==Some(id)) else {continue};
        let Some(lon)=o["lon"].as_f64() else {continue};
        let key=match id {"North Node"=>"Rahu","South Node"=>"Ketu",_=>id};
        let sign_no=((lon.rem_euclid(360.)/30.).floor() as i64)+1;
        let house=house_of_lon(Some(lon),cusps).map(|v|v as i64);
        let nak=crate::india_kp_muhurta::kp_levels(lon,2)?["Nak"].clone();
        let mut assigned=own[key].as_array().cloned().unwrap_or_default()
            .iter().filter_map(Value::as_i64).collect::<BTreeSet<_>>();
        if let Some(h)=house {assigned.insert(h);}
        houses_by_planet.insert(key.into(),assigned);
        same_sign.entry(sign_no).or_default().push(key.into());
        planets.insert(key.into(),json!({"sign":sign_no,"house":house,
            "starLord":nak,"ownHouses":own[key]}));
    }
    let mut proxy=serde_json::Map::new();
    for node in ["Rahu","Ketu"] {
        let Some(pd)=planets.get(node) else {continue};
        let sign=pd["sign"].as_i64().ok_or("KP 北南交点没有星座")?;
        let conj=same_sign.get(&sign).cloned().unwrap_or_default()
            .into_iter().filter(|planet|planet!="Rahu"&&planet!="Ketu").collect::<Vec<_>>();
        let sign_lord=crate::india_kp_muhurta::sign_lord(sign);
        let star_lord=pd["starLord"].as_str().unwrap_or("");
        let source_candidates=[
            ("conjunct",conj),
            ("signLord",vec![sign_lord.to_string()]),
            ("starLord",vec![star_lord.to_string()])
        ];
        let mut basis:Option<&str>=None;
        let mut assigned=BTreeSet::new();
        for (kind,candidates) in source_candidates {
            let mut union=BTreeSet::new();
            for planet in candidates {
                if let Some(houses)=houses_by_planet.get(&planet) {
                    union.extend(houses.iter().copied());
                }
            }
            if !union.is_empty() {
                basis=Some(kind);assigned=union;break;
            }
        }
        let extra=assigned.iter().copied().collect::<Vec<_>>();
        proxy.insert(node.into(),json!({"basis":basis,"houses":extra}));
        if !assigned.is_empty() {
            if let Some(pd) = planets.get_mut(node) {
                let mut owned = pd["ownHouses"].as_array().cloned().unwrap_or_default()
                    .iter().filter_map(Value::as_i64).collect::<BTreeSet<_>>();
                owned.extend(assigned.iter().copied());
                pd["ownHouses"] = json!(owned.into_iter().collect::<Vec<_>>());
                pd["ownHousesBasis"] = json!("node_proxy");
            }
        }
        houses_by_planet.entry(node.into()).or_default().extend(extra);
    }
    let signification=crate::india_kp_muhurta::significators(
        &Value::Object(planets),None)?;
    // Keep the source's post-node-proxy house map. Timing windows depend
    // on these real placements, NOT the ranked A/B/C/D significator rows.
    Ok((signification,Value::Object(proxy),json!(houses_by_planet)))
}

/// The original KP question judgement consumes the *ranked* significator
/// houses of the selected cusp sub-lord, then reports A/B/C/D evidence.
fn question_time_judgement(
    data:&Value, csl:&Value, significators:&Value
) -> Result<Value,String> {
    let matter=data["prashnaMatter"].as_str().filter(|s|!s.is_empty())
        .unwrap_or("general");
    let fallback=matter_group(matter).or_else(||matter_group("general")).unwrap().2;
    let requested_primary=data.get("prashnaPrimaryHouse").unwrap_or(&Value::Null);
    // Python uses int(data.get("prashnaPrimaryHouse") or fallback).
    // Empty lists and objects are falsey; invalid nonempty strings still
    // raise and produce the source kp_block_error response.
    let primary=if requested_primary.is_null()||requested_primary==false||
        requested_primary==0||requested_primary==""||
        requested_primary.as_array().is_some_and(Vec::is_empty)||
        requested_primary.as_object().is_some_and(serde_json::Map::is_empty) {
        fallback
    } else {
        int_of(requested_primary).ok_or("KP 问事主判宫原版 int() 参数无效")?
    };
    let primary=if (1..=12).contains(&primary) {primary} else {fallback};
    let lord=csl[(primary-1) as usize]["subLord"].as_str().unwrap_or("");
    let sig=&significators[lord];
    let ranked=sig["ranked"].as_array().cloned().unwrap_or_default();
    let mut judgement=judge_matter(matter,&json!(ranked),Some(primary));
    if judgement["available"]!=true||lord.is_empty(){return Ok(judgement);}
    let chain=judgement["chain"].as_array_mut().ok_or("KP 裁决缺少原版判链")?;
    chain.insert(1,json!(format!("第 {primary} 宫 CSL = {lord}")));
    let mut tiers=serde_json::Map::new();
    for tier in ["A","B","C","D"] {
        tiers.insert(tier.into(),json!(sig[tier].as_array().cloned().unwrap_or_default()));
    }
    judgement["cslSigTiers"]=Value::Object(tiers.clone());
    let hit=judgement["hit"].as_array().cloned().unwrap_or_default();
    if !hit.is_empty(){
        let mut by_tier=serde_json::Map::new();
        let mut words=Vec::new();
        for tier in ["A","B","C","D"] {
            let overlap=tiers[tier].as_array().unwrap().iter().filter(|h|hit.contains(h))
                .cloned().collect::<Vec<_>>();
            if !overlap.is_empty() {
                words.push(format!("{tier}={:?}",overlap.iter().filter_map(Value::as_i64)
                    .collect::<Vec<_>>()));
                by_tier.insert(tier.into(),json!(overlap));
            }
        }
        if !by_tier.is_empty() {
            judgement["hitByTier"]=Value::Object(by_tier);
            judgement["chain"].as_array_mut().unwrap().push(
                json!(format!("命中来源(强度 A>B>C>D):{}",words.join("、"))));
        }
    }
    Ok(judgement)
}

/// Source webindiasrv._prashna_kp_block §17.3-4: RP is computed from
/// the *actual question-time* ascendant (never the horary number's target).
/// Civil weekday and last-sunrise weekday are intentionally kept separate.
fn question_time_vara_ruling_planets(
    chart:&Value, params:&Value,
    jd:f64, lat:f64, lon:f64, real_asc_override:Option<f64>
)->Result<(Value,Value),String> {
    const WEEKDAY:[&str;7]=["Moon","Mars","Mercury","Jupiter","Venus","Saturn","Sun"];
    let objects=chart["objects"].as_array().ok_or("KP 问时九曜缺少星历表")?;
    let asc=real_asc_override.or_else(||objects.iter()
        .find(|o|o["id"]=="Asc").and_then(|o|o["lon"].as_f64()));
    let moon=objects.iter().find(|o|o["id"]=="Moon").and_then(|o|o["lon"].as_f64());
    let (Some(asc),Some(moon))=(asc,moon) else {
        return Ok((Value::Null,Value::Null));
    };
    let zone=params.get("zone").map(|v| {
        if let Some(n)=v.as_f64(){return n;}
        let raw=v.as_str().unwrap_or("").trim();
        if let Ok(n)=raw.parse::<f64>() {return n;}
        let sign=if raw.starts_with('-'){-1.}else{1.};
        let clean=raw.trim_start_matches(['+','-']);
        if let Some((hour,minute))=clean.split_once(':'){
            if let (Ok(h),Ok(m))=(hour.parse::<f64>(),minute.parse::<f64>()){
                return sign*(h+m/60.);
            }
        }
        0.0
    }).unwrap_or(0.0);
    // The original civil day is kernel.dateTime.date.dayofweek(),
    // based on Swiss JD (Julian-calendar dates before Gregorian reform).
    // Using chrono proleptic-Gregorian weekday differs for 1400 CE.
    let civil=(crate::india_primitives::local_weekday(jd,zone)-1).rem_euclid(7);
    let sunrise_weekday=(crate::india_primitives::vedic_weekday(jd,lat,lon,zone).0-1).rem_euclid(7);
    let vara=json!({"civil":WEEKDAY[civil as usize],
        "sunrise":WEEKDAY[sunrise_weekday as usize],
        "basisUsed":"sunrise",
        "note":"日界=日出;民用日口径并列回显,二者不同时以日出为准"});
    let asc_nak=crate::india_dasha::nakshatra_from_lon(asc)?["lord"].clone();
    let moon_nak=crate::india_dasha::nakshatra_from_lon(moon)?["lord"].clone();
    let asc_sub=crate::india_kp_muhurta::kp_levels(asc,2)?["Sub"].clone();
    let moon_sub=crate::india_kp_muhurta::kp_levels(moon,2)?["Sub"].clone();
    let rp=crate::india_kp_muhurta::ruling_planets_extended(
        (asc/30.).floor() as i64+1,&asc_nak,
        (moon/30.).floor() as i64+1,&moon_nak,
        sunrise_weekday,&asc_sub,&moon_sub);
    Ok((vara,rp))
}

/// Exact KP horary question-number Ascendant solver and Swiss Placidus cusp
/// calculation. Unlike the pure number table, this depends on the real frozen
/// question time, geo position and Krishnamurti sidereal ephemeris.
pub fn kp_horary_cusps(data: &Value) -> Result<Value,String> {
    use horosa_ephe::{EphemerisSession, SiderealMode, SIDEREAL};
    let raw = data.get("prashnaTime").and_then(Value::as_str)
        .filter(|s|!s.trim().is_empty())
        .ok_or("KP 问事宫始必须传入已冻结的 prashnaTime")?;
    let parsed = parse_question_time(raw)?;
    let number = data.get("prashnaNumber").unwrap_or(&Value::Null);
    let Some(n) = int_of(number) else {
        return Ok(json!({"available":false,"reason":"missing_or_invalid_number"}));
    };
    if !(1..=249).contains(&n) {
        return Ok(json!({"available":false,"reason":"number_out_of_range"}));
    }
    let target = horary_target_lon(&json!(n)).as_f64()
        .ok_or("KP 原版问数 249 分段缺失")?;
    let mut params = data.clone();
    let obj = params.as_object_mut().ok_or("KP 问事参数必须为 JSON 对象")?;
    obj.insert("date".into(),json!(parsed.date));
    obj.insert("time".into(),json!(parsed.time));
    obj.insert("siderealMode".into(),json!("krishnamurti"));
    obj.insert("indiaHsys".into(),json!(3));
    obj.insert("hsys".into(),json!(3));
    obj.remove("chartnum");
    horosa_ephe::civil_calendar::reset_ad_for_date(&mut params);
    // Source Pos accepts latitude outside +/-90, whereas the native natal
    // kernel rejects it. Use a safe latitude ONLY for deriving the civil JD;
    // the actual Swiss house calculation below retains the source latitude.
    let source_lat=data.get("lat").or_else(||data.get("latitude"))
        .and_then(Value::as_f64);
    let mut jd_params=params.clone();
    if source_lat.is_some_and(|v|v.abs()>90.0) {jd_params["lat"]=json!(0.0);}
    let kernel=crate::india_kernel::compute_india_kernel(&jd_params)?;
    let ch=&kernel["chart"];
    let (jd,lat,lon)=(ch["date"]["jd"].as_f64().ok_or("KP 缺少问时儒略日")?,
        source_lat.unwrap_or(ch["geo"]["lat"].as_f64().ok_or("KP 缺少纬度")?),
        ch["geo"]["lon"].as_f64().ok_or("KP 缺少经度")?);
    // Source _prashna_kp_block overwrites siderealMode but does NOT remove
    // an existing indiaAyanamsa. IndiaChartKernel gives indiaAyanamsa priority;
    // preserve this surprising legacy behavior until the upstream source changes.
    let source_ayanamsa=params.get("indiaAyanamsa")
        .or_else(||params.get("ayanamsa"))
        .or_else(||params.get("siderealMode"))
        .unwrap_or(&Value::Null);
    let mode=crate::india_kernel::normalize_ayanamsa(source_ayanamsa)["mode"]
        .as_i64().ok_or("KP 岁差制无对应原版编号")? as i32;
    let session=EphemerisSession::new(Some(SiderealMode{mode,t0:0.0,ayan_t0:0.0}))?;
    let houses=|day:f64|->Option<Vec<f64>>{
        session.houses(day,lat,lon,b'P',SIDEREAL).ok()
            .map(|h|h.cusps.iter().map(|c|c.rem_euclid(360.)).collect())
    };
    let requested=data["prashnaCuspMode"].as_str().unwrap_or("asc_driven_placidus");
    let mut cusp_mode=if requested=="time_placidus" {"time_placidus"}
        else {"asc_driven_placidus"};
    let mut cusps=if cusp_mode=="asc_driven_placidus" {
        let (root,_) = solve_asc_jd(|day|houses(day).and_then(|h|h.first().copied()),
            Some(target),jd,None,96,60);
        root.and_then(&houses)
    } else {None};
    let failed_asc_root=cusp_mode=="asc_driven_placidus" && cusps.is_none();
    let mut mismatch=Value::Null;
    if cusp_mode=="time_placidus" || cusps.is_none() {
        if let Some(current)=houses(jd) {
            if cusp_mode=="time_placidus" || cusps.is_none(){
                let diff=((current[0]-target+180.).rem_euclid(360.)-180.).abs();
                mismatch=json!(crate::india_primitives::round_decimal(diff,4));
                cusps=Some(current);
                cusp_mode="time_placidus";
            }
        }
    }
    let mut notes=vec!["KP 框架强制:KP Ayanamsa + Placidus(与页面岁差选择解耦)".to_string()];
    if failed_asc_root && cusps.is_some() {
        notes.push("上升反解未收敛,退化为问事时刻 Placidus(cuspAscMismatchDeg 已给)".into());
    }
    if cusps.is_none(){
        cusps=Some((0..12).map(|i|(target+i as f64*30.).rem_euclid(360.)).collect());
        cusp_mode="equal_from_asc";
        notes.push("Placidus 极区不可算,降级等宫(自问数上升起)".into());
    }
    let precise_cusps=cusps.unwrap();
    // The original Prashna assembler receives full-precision Swiss cusps;
    // rounding before KP subdivision can cross a real sub-lord boundary.
    let csl=crate::india_kp_muhurta::cuspal_sublords(
        &precise_cusps.iter().map(|c|json!(c)).collect::<Vec<_>>()
    )?;
    let (significators,node_proxy,houses_by_planet)=question_time_significators(&precise_cusps,ch)?;
    let judgement=question_time_judgement(data,&csl,&significators)?;
    // Original Python accepts latitude beyond the physical [-90,90] range.
    // Our natal kernel uses lat=0 solely to obtain the civil JD in that case.
    // RP must instead consume the actual Swiss question-time Asc at source lat.
    let real_asc_override=if lat.abs()>90.0 {
        houses(jd).and_then(|v|v.first().copied())
    } else {None};
    // Swiss sessions hold one global non-reentrant ephemeris lock.
    // Release the sidereal houses session before searching sunrise with
    // a fresh tropical session, or KP RPC deadlocks indefinitely.
    let _=houses;
    drop(session);
    let (vara,ruling_planets)=question_time_vara_ruling_planets(
        ch,&params,jd,lat,lon,real_asc_override)?;
    // Source _prashna_kp_block accepts only these original year-length
    // constants, including the 1e-6 float tolerance around each.
    let mut year_days=365.25f64;
    if let Some(raw)=data.get("dashaYearLength") {
        let candidate=raw.as_f64().or_else(||raw.as_str().and_then(|s|s.parse::<f64>().ok()))
            .or_else(||raw.as_bool().map(|b|if b{1.0}else{0.0}));
        if let Some(dy)=candidate {
            if [365.25,365.2425,360.0,365.2422,365.2563]
                .iter().any(|c|(dy-c).abs()<1e-6) {year_days=dy;}
        }
    }
    // 5 layers / 9 siblings per layer: only the containing branch is
    // expanded.  The original scores ALL 45 windows before selecting top 8.
    let moon_lon=ch["objects"].as_array()
        .and_then(|rows|rows.iter().find(|o|o["id"]=="Moon"))
        .and_then(|o|o["lon"].as_f64());
    let dasha_path=horary_vimshottari_path(moon_lon,parsed.dasha_time.as_deref(),year_days,5)?;
    let matter=data["prashnaMatter"].as_str().filter(|s|!s.is_empty()).unwrap_or("general");
    let matter_houses=matter_group(matter).or_else(||matter_group("general")).unwrap().1;
    // Source assembler reports the resolved primary even for unsupported
    // matters (whose separate judgement correctly says unknown_matter).
    let fallback_primary=matter_group(matter).or_else(||matter_group("general")).unwrap().2;
    let requested_primary=data.get("prashnaPrimaryHouse").and_then(int_of)
        .filter(|value|*value!=0).unwrap_or(fallback_primary);
    let source_primary=if (1..=12).contains(&requested_primary) {
        requested_primary
    } else {fallback_primary};
    let windows=timing_windows(&dasha_path["levels"],&ruling_planets["set"],
        &json!(matter_houses),&houses_by_planet,8);
    let invariant=if cusp_mode=="asc_driven_placidus" {
        json!(csl[0]["subLord"]==horary_segment(&json!(n))["subLord"])
    } else {Value::Null};
    let rounded=precise_cusps.into_iter().map(|c|
        crate::india_primitives::round_decimal(c,6)).collect::<Vec<_>>();
    Ok(json!({"available":true,"number":n,"targetLon":target,
        "matter":matter,"primaryHouse":source_primary,
        "kpFrame":{"indiaAyanamsa":"krishnamurti","indiaHsys":3},
        "cuspMode":cusp_mode,"cuspAscMismatchDeg":mismatch,
        "cusps":rounded,"ownHousesBasis":"cusp","notes":notes,
        "segment":horary_segment(&json!(n)),
        "cuspalSubLords":csl,"invariantCslMatchesSegment":invariant,
        "significators":significators,"nodeProxy":node_proxy,
        "judgement":judgement,"vara":vara,"rulingPlanets":ruling_planets,
        "dashaPath":dasha_path,"timingWindows":windows}))
}

/// Windows StarQue webindiasrv._prashna_tajika_block uses the original
/// question-time page D1; NEVER the KP number-driven Ascendant/cusps.
pub fn tajika_horary_block(data:&Value)->Result<Value,String>{
    let raw=data["prashnaTime"].as_str()
        .filter(|s|!s.trim().is_empty()).ok_or("Tajika 必须有冻结的 prashnaTime")?;
    let parsed=parse_question_time(raw)?;
    let mut params=data.clone();
    let obj=params.as_object_mut().ok_or("Tajika 问事不是 JSON 对象")?;
    obj.insert("date".into(),json!(parsed.date));
    obj.insert("time".into(),json!(parsed.time));
    obj.remove("chartnum");
    horosa_ephe::civil_calendar::reset_ad_for_date(&mut params);
    // The original Pos/flatlib accepts out-of-physical latitude values
    // for which Rust Input rejects. Derive only latitude-independent JD
    // and geocentric planets using a safe temporary location; recover the
    // exact question-time Ascendant via Swiss at the requested latitude.
    let source_lat=params["lat"].as_f64().or_else(||params["latitude"].as_f64());
    let unusual_lat=source_lat.is_some_and(|lat|lat.abs()>90.0);
    let mut calc_params=params.clone();
    if unusual_lat {calc_params["lat"]=json!(0.0);}
    let kernel=match crate::india_kernel::compute_india_kernel(&calc_params) {
        Ok(kernel)=>kernel,
        Err(_)=>return Ok(json!({"available":false,"reason":"page_kernel_error"})),
    };
    let chart=&kernel["chart"];
    let objects=chart["objects"].as_array().ok_or("Tajika 无原生问时九曜")?;
    let (asc_override,diurnal_override)=if unusual_lat {
        use horosa_ephe::{EphemerisSession,SiderealMode,SIDEREAL};
        let mode=crate::india_kernel::normalize_ayanamsa(
            params.get("indiaAyanamsa").or_else(||params.get("ayanamsa"))
                .or_else(||params.get("siderealMode")).unwrap_or(&Value::Null)
        )["mode"].as_i64().ok_or("Tajika 无原版岁差模式")? as i32;
        let session=EphemerisSession::new(Some(SiderealMode{mode,t0:0.,ayan_t0:0.}))?;
        let jd=chart["date"]["jd"].as_f64().ok_or("Tajika 问时没有 JD")?;
        let lon=params["lon"].as_f64().ok_or("Tajika 问时没有经度")?;
        let house=session.houses(jd,source_lat.unwrap(),lon,b'P',SIDEREAL)?;
        let sun=objects.iter().find(|p|p["id"]=="Sun")
            .ok_or("Tajika 问时太阳未能计算")?;
        let is_day=crate::india_kernel::diurnal(&session,jd,sun,house.angles[1],source_lat.unwrap())?;
        (Some(house.angles[0]),Some(is_day))
    } else {(None,None)};
    let Some(asc_lon)=asc_override.or_else(||objects.iter().find(|p|p["id"]=="Asc")
        .and_then(|p|p["lon"].as_f64())) else {
        return Ok(json!({"available":false,"reason":"missing_lagna"}));
    };
    let mut lons=serde_json::Map::new();
    let mut retro=serde_json::Map::new();
    for name in crate::india_tajaka_pure::SEVEN_PLANETS {
        if let Some(lon)=objects.iter().find(|p|p["id"]==name)
            .and_then(|p|p["lon"].as_f64()){
            lons.insert(name.into(),json!(lon));
            retro.insert(name.into(),json!(objects.iter().find(|p|p["id"]==name)
                .is_some_and(|p|p["movedir"]=="Retrograde")));
        }
    }
    let index=(asc_lon/30.0).floor().rem_euclid(12.) as usize;
    let asc_sign=crate::india_primitives::SIGNS[index];
    let lagna_lord=crate::india_tajaka_pure::sign_lord(asc_sign)
        .ok_or("Tajika 上升星座缺少主星")?;
    let matter=data["prashnaMatter"].as_str().filter(|s|!s.is_empty())
        .unwrap_or("general");
    let default_primary=matter_group(matter).or_else(||matter_group("general")).unwrap().2;
    let primary=data.get("prashnaPrimaryHouse").and_then(int_of)
        .filter(|v|*v!=0).unwrap_or(default_primary);
    let karya_sign=crate::india_primitives::SIGNS[
        (index as i64+primary-1).rem_euclid(12) as usize];
    let karya_lord=crate::india_tajaka_pure::sign_lord(karya_sign)
        .ok_or("Tajika 事项宫缺少主星")?;
    let mut out=json!({"available":true,"frame":"page","lagnaLord":lagna_lord,
        "karyaLord":karya_lord,"primaryHouse":primary,
        "note":"Tājika 分块不含罗计(SEVEN_PLANETS 既有口径)"});
    if lons.contains_key(lagna_lord)&&lons.contains_key(karya_lord){
        if lagna_lord==karya_lord{
            out["ithasala"]=Value::Null;
            out["selfLordNote"]=json!("Lagna 主即事项主(同曜),Ithasala 不适用 → 看其力量与位置");
        }else{
            out["ithasala"]=crate::india_tajaka_pure::compute_india_tajaka_pure(
                "ithasala_detail",&json!({"a_planet":lagna_lord,
                "a_lon":lons[lagna_lord],"b_planet":karya_lord,
                "b_lon":lons[karya_lord],"a_retro":retro[lagna_lord],"b_retro":retro[karya_lord]}))?;
        }
        let higher=crate::india_tajaka_pure::compute_india_tajaka_pure(
            "detect_higher_yogas",&json!({"planet_lons":lons,"retro":retro}))?;
        out["higherYogas"]=crate::india_tajaka_pure::compute_india_tajaka_pure(
            "higher_yogas_for_pair",&json!({"higher":higher,"lord_a":lagna_lord,"lord_b":karya_lord}))?;
    }else{
        out["ithasala"]=Value::Null;
    }
    let saham_key=match matter{
        "marriage"=>"vivaha","wealth"=>"artha","children"=>"putra",
        "career"=>"karma","illness"=>"roga","travel"=>"paradesa",
        _=>"karyasiddhi"
    };
    let sahams=crate::india_tajaka_pure::compute_india_tajaka_pure(
        "all_sahams",&json!({"planet_lons":lons,"lagna_lon":asc_lon,
           "lagna_sign":asc_sign,"day_birth":diurnal_override.unwrap_or_else(||chart["isDiurnal"].as_bool().unwrap_or(true))}))?;
    let mut saham=sahams.get(saham_key).cloned().unwrap_or(Value::Null);
    if let Some(obj)=saham.as_object_mut(){obj.insert("key".into(),json!(saham_key));}
    out["saham"]=saham;
    Ok(out)
}

/// Parashari source service uses the *page* question-time chart, plus
/// an independent natal Moon for Tara/Chandra. Missing natal is not a
/// license to substitute question-time Moon as natal.
pub fn parashari_horary_block(data:&Value,natal:Option<&Value>)->Result<Value,String>{
    let raw=data["prashnaTime"].as_str()
        .filter(|s|!s.trim().is_empty()).ok_or("Parashari 需要冻结的 prashnaTime")?;
    let parsed=parse_question_time(raw)?;
    let mut params=data.clone();
    let obj=params.as_object_mut().ok_or("Parashari 参数不是对象")?;
    obj.insert("date".into(),json!(parsed.date));
    obj.insert("time".into(),json!(parsed.time));
    obj.remove("chartnum");
    horosa_ephe::civil_calendar::reset_ad_for_date(&mut params);
    let source_lat=params["lat"].as_f64().or_else(||params["latitude"].as_f64());
    let abnormal=source_lat.is_some_and(|v|v.abs()>90.0);
    let mut calc_params=params.clone();
    if abnormal {calc_params["lat"]=json!(0.0);}
    let mut q=match crate::india_kernel::compute_india_kernel(&calc_params) {
        Ok(kernel)=>kernel,
        Err(_)=>return Ok(json!({"available":false,"reason":"page_kernel_error"})),
    };
    if abnormal {
        // The original Pos/flatlib accepts 91° and Swiss itself can
        // calculate a page Asc there, unlike strict natal Rust validation.
        use horosa_ephe::{EphemerisSession,SiderealMode,SIDEREAL};
        let mode=crate::india_kernel::normalize_ayanamsa(
            params.get("indiaAyanamsa").or_else(||params.get("ayanamsa"))
                .or_else(||params.get("siderealMode")).unwrap_or(&Value::Null)
        )["mode"].as_i64().ok_or("Parashari 无岁差模式")? as i32;
        let session=EphemerisSession::new(Some(SiderealMode{mode,t0:0.,ayan_t0:0.}))?;
        let jd=q["chart"]["date"]["jd"].as_f64().ok_or("Parashari 无 JD")?;
        let lon=params["lon"].as_f64().ok_or("Parashari 无经度")?;
        let hsys=params.get("indiaHsys").or_else(||params.get("hsys"))
            .unwrap_or(&Value::Null);
        let (code,_)=crate::india_kernel::normalize_house_system(hsys);
        let hcode=if code==0||code==5{b'P'}else{b'P'};
        let hs=session.houses(jd,source_lat.unwrap(),lon,hcode,SIDEREAL)?;
        let asc_lon=hs.angles[0];
        let sign=crate::india_primitives::sign_of_lon(asc_lon);
        let sun=q["chart"]["objects"].as_array()
            .and_then(|rows|rows.iter().find(|o|o["id"]=="Sun"))
            .ok_or("Parashari 无太阳")?;
        let day=crate::india_kernel::diurnal(&session,jd,sun,hs.angles[1],source_lat.unwrap())?;
        q["chart"]["isDiurnal"]=json!(day);
        // Special Lagna/Hora uses the *original* latitude for sunrise,
        // including the source Swiss polar status (-2 -> JD zero).
        q["chart"]["geo"]["lat"]=json!(source_lat.unwrap());
        q["params"]["lat"]=json!(source_lat.unwrap());
        for object in q["chart"]["objects"].as_array_mut()
            .ok_or("Parashari 无问时行星")?.iter_mut(){
            if object["id"]=="Asc"{
                object["lon"]=json!(asc_lon);
                object["sign"]=json!(sign);
                object["signlon"]=json!(asc_lon.rem_euclid(30.));
            }
        }
        // The source reinitializes object.house from the rebuilt page cusps;
        // Yoga rules read that value directly rather than deriving from Asc.
        let cusps=if code==0 || code==5 {
            let start=if code==0 {(asc_lon/30.0).floor()*30.0}else{asc_lon};
            (0..12).map(|i|(start+i as f64*30.0).rem_euclid(360.0)).collect::<Vec<_>>()
        }else{hs.cusps.to_vec()};
        for object in q["chart"]["objects"].as_array_mut().ok_or("Parashari 无问时行星")? {
            if let Some(lon)=object["lon"].as_f64() {
                let index=(0..12).find(|i|{
                    let size=(cusps[(i+1)%12]-cusps[*i]).rem_euclid(360.0);
                    (lon-cusps[*i]).rem_euclid(360.0) < if size>0.0{size}else{30.0}
                }).unwrap_or(0);
                object["house"]=json!(format!("House{}",index+1));
            }
        }
    }
    let objects=q["chart"]["objects"].as_array().ok_or("Parashari 无问时行星")?;
    let mut out=json!({"available":true,"frame":"page"});
    if let Some(asc)=objects.iter().find(|o|o["id"]=="Asc"){
        if let (Some(lon),Some(sign))=(asc["lon"].as_f64(),asc["sign"].as_str()){
            out["lagna"]=json!({"sign":sign,
                "signLabel":crate::india_basics::sign_label(sign),"lon":lon});
        }
    }
    let pan=crate::india_basics::compute_india_basic_method("panchanga",&q,&params,Some(&q))?;
    out["moon"]=json!({"nakshatra":pan["nakshatra"],
        "tithi":pan["tithi"],"paksha":pan["tithi"]["paksha"]});
    let yogas=crate::india_yogas::compute_india_yogas(&q)?;
    let mut seen=BTreeSet::new();
    out["yogas"]=json!(yogas["items"].as_array().map(|rows|rows.iter()
        .filter(|r|r["status"]=="present" && seen.insert(r["id"].to_string())).take(12)
        .map(|r|json!({"key":r["id"],"name":r["zhName"].as_str().filter(|s|!s.is_empty()).map(|s|json!(s)).unwrap_or_else(||r["name"].clone()),"nameEn":r["name"]})).collect::<Vec<_>>())
        .unwrap_or_default());
    out["arudha"]=crate::india_basics::compute_india_basic_method(
        "arudha",&q,&params,Some(&q)).unwrap_or(Value::Null);
    out["supplementaryLagnas"]=crate::india_virtual_points::compute_india_virtual_points(
        &q,&params,Some(&q)).ok().map(|v|v["supplementaryLagnas"].clone())
        .unwrap_or(Value::Null);
    let natal_moon=natal.and_then(|n|n["chart"]["objects"].as_array())
        .and_then(|rows|rows.iter().find(|o|o["id"]=="Moon"))
        .and_then(|o|o["lon"].as_f64());
    let question_moon=objects.iter().find(|o|o["id"]=="Moon");
    if let (Some(nlon),Some(qmoon))=(natal_moon,question_moon){
        let qlon=qmoon["lon"].as_f64().ok_or("Parashari 问时月无经度")?;
        let nidx=crate::india_dasha::nakshatra_from_lon(nlon)?["index"].clone();
        let qidx=crate::india_dasha::nakshatra_from_lon(qlon)?["index"].clone();
        out["taraBala"]=crate::india_transit::compute_india_transit_pure(
            "tara_bala",&json!({"natal_moon_nak_index":nidx,
                "transit_planet_nak_index":qidx}))?;
        let nsign=crate::india_primitives::sign_of_lon(nlon);
        let qsign=crate::india_primitives::sign_of_lon(qlon);
        let house=crate::india_transit::compute_india_transit_pure(
            "house_from",&json!({"reference_sign":nsign,"target_sign":qsign}))?;
        let good=crate::india_transit::compute_india_transit_pure(
            "good_houses_for",&json!({"planet":"Moon"}))
            .unwrap_or(Value::Null);
        out["chandraBala"]=json!({"house":house,
            "good":good.as_array().map(|rows|rows.contains(&house))
                .unwrap_or([1,3,6,7,10,11].contains(&house.as_i64().unwrap_or(0)))});
    }else{
        out["taraBala"]=Value::Null;
        out["chandraBala"]=Value::Null;
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::OnceLock;
    #[test]
    fn original_parashari_question_page_source_golden(){
        let mut count=0;
        for case in cases()["cases"].as_array().unwrap(){
            let Some(expected)=case["expected"]["parashari"].as_object() else {continue};
            let actual=parashari_horary_block(&case["data"],
                case.get("natal").filter(|v|!v.is_null()))
                .unwrap_or_else(|e|panic!("{} {e}",case["id"]));
            for (field,value) in expected{
                compare(&actual[field],value,&format!("{} parashari.{field}",case["id"]));
            }
            assert_eq!(actual.as_object().unwrap().len(),expected.len(),
                "{} original Parashari shape",case["id"]);
            count+=1;
        }
        assert_eq!(count,139);
    }
    #[test]
    fn parashari_requires_frozen_question_and_does_not_fake_natal_moon(){
        let case=&cases()["cases"][249];
        let natal=&case["natal"];
        let mut p=case["data"].clone();
        let with=parashari_horary_block(&p,Some(natal)).unwrap();
        let without=parashari_horary_block(&p,None).unwrap();
        assert!(with["taraBala"].is_object());
        assert_eq!(without["taraBala"],Value::Null);
        assert_eq!(without["chandraBala"],Value::Null);
        assert_eq!(without["arudha"],with["arudha"]);
        p["prashnaTime"]=json!("2026-10-12 17:08:30");
        let shifted=parashari_horary_block(&p,Some(natal)).unwrap();
        assert_ne!(shifted["lagna"],with["lagna"]);
        p["prashnaTime"]=json!("not-date");
        assert!(parashari_horary_block(&p,Some(natal)).is_err());
    }
    #[test]
    fn parashari_rpc_computes_actual_natal_moon_from_birth_fields(){
        let case=&cases()["cases"][249];
        let input=case["data"].clone();
        let envelope=crate::test_shim::universal_backend_rpc(
            "india/prashna/parashari-page".into(),Some(input.clone())).unwrap();
        assert_eq!(envelope["ResultCode"],0);
        assert_eq!(envelope["completePrashnaAvailable"],false);
        compare(&envelope["Result"],&case["expected"]["parashari"],
            "RPC computed natal D1 and original Parashari question service");
        let mut p=input;
        p["withNatalMoon"]=json!(false);
        let no_natal=crate::test_shim::universal_backend_rpc(
            "india/prashna/parashari-page".into(),Some(p)).unwrap();
        assert_eq!(no_natal["Result"]["taraBala"],Value::Null);
        assert_eq!(no_natal["Result"]["chandraBala"],Value::Null);
    }
    #[test]
    fn original_tajika_prashna_page_blocks_source_golden() {
        // Python webindiasrv::_prashna_tajika_block was executed independently;
        // this file is never an input to the production Rust computation.
        let mut count=0;
        for case in cases()["cases"].as_array().unwrap(){
            let updated=crate::india_current_source_tests::prashna_expected(case);
            let Some(expected)=updated["tajika"].as_object() else {continue};
            let actual=tajika_horary_block(&case["data"])
                .unwrap_or_else(|e|panic!("{}: {e}",case["id"]));
            for (field,value) in expected {
                compare(&actual[field],value,
                    &format!("{} tajika.{field}",case["id"]));
            }
            assert_eq!(actual.as_object().unwrap().len(),expected.len(),
                "{} Tajika exact source fields",case["id"]);
            count+=1;
        }
        assert_eq!(count,138,"must cover every original Tajika service oracle");
    }
    #[test]
    fn tajika_question_time_and_matter_are_dynamic_not_natal_or_kp() {
        let base=&cases()["cases"][249]["data"];
        let routed=crate::test_shim::universal_backend_rpc(
            "india/prashna/tajika-page".into(),Some(base.clone())).unwrap();
        assert_eq!(routed["ResultCode"],0);
        assert_eq!(routed["completePrashnaAvailable"],false);
        assert_eq!(routed["Result"],cases()["cases"][249]["expected"]["tajika"]);
        let mut changed=base.clone();
        changed["prashnaMatter"]=json!("wealth");
        let wealth=tajika_horary_block(&changed).unwrap();
        assert_ne!(wealth["karyaLord"],routed["Result"]["karyaLord"]);
        assert_ne!(wealth["saham"]["key"],routed["Result"]["saham"]["key"]);
        changed["prashnaTime"]=json!("2026-10-12 17:01:29");
        assert_ne!(tajika_horary_block(&changed).unwrap()["saham"]["lon"],
            wealth["saham"]["lon"]);
        changed["prashnaTime"]=json!("invalid");
        assert!(tajika_horary_block(&changed).is_err());
    }
    #[test]
    fn kp_question_time_rpc_and_frozen_clock_are_not_mocked() {
        let input=cases()["cases"][250]["data"].clone();
        let routed=crate::test_shim::universal_backend_rpc(
            "india/prashna/kp-cusps".into(),Some(input.clone())).unwrap();
        assert_eq!(routed["ResultCode"],json!(0));
        assert_eq!(routed["completePrashnaAvailable"],json!(false));
        assert_eq!(routed["Result"]["cuspMode"],json!("time_placidus"));
        assert_eq!(routed["Result"]["cusps"].as_array().unwrap().len(),12);
        let mut changed=input.clone();
        changed["prashnaTime"]=json!("2026-10-11 14:04:56");
        assert_ne!(kp_horary_cusps(&changed).unwrap()["cusps"],routed["Result"]["cusps"]);
        changed["prashnaNumber"]=json!(null);
        assert_eq!(kp_horary_cusps(&changed).unwrap()["reason"],"missing_or_invalid_number");
        changed["prashnaTime"]=json!("invalid-date");
        assert!(kp_horary_cusps(&changed).is_err());
    }
    #[test]
    fn kp_rpc_dasha_and_timing_are_dynamic_not_fixed_golden_values() {
        let input=cases()["cases"][249]["data"].clone();
        let expected=&cases()["cases"][249]["expected"]["kp"];
        let routed=crate::test_shim::universal_backend_rpc(
            "india/prashna/kp-cusps".into(),Some(input.clone())).unwrap();
        let native=&routed["Result"];
        assert_eq!(routed["completePrashnaAvailable"],false);
        compare(&native["dashaPath"],&expected["dashaPath"],"KP RPC dasha");
        assert_eq!(native["timingWindows"],expected["timingWindows"]);
        let levels=native["dashaPath"]["levels"].as_array().unwrap();
        assert_eq!(levels.len(),5);
        assert!(levels.iter().all(|lv|lv["periods"].as_array().is_some_and(|rows|rows.len()==9)));
        assert_eq!(native["timingWindows"].as_array().unwrap().len(),8);
        let mut changed=input.clone();
        changed["dashaYearLength"]=json!(360.0);
        let shorter=kp_horary_cusps(&changed).unwrap();
        assert_eq!(shorter["dashaPath"]["yearLengthDays"],360.0);
        assert_ne!(shorter["dashaPath"]["levels"],native["dashaPath"]["levels"],
            "User-selected original 360-day year length must affect native periods");
        changed["dashaYearLength"]=json!(900);
        let refused=kp_horary_cusps(&changed).unwrap();
        assert_eq!(refused["dashaPath"]["yearLengthDays"],365.25,
            "Unknown year lengths fall back to original default");
        changed["dashaYearLength"]=json!(365.25);
        changed["prashnaMatter"]=json!("general");
        let general=kp_horary_cusps(&changed).unwrap();
        assert_ne!(general["timingWindows"],native["timingWindows"],
            "Actual matter-house matching must affect ranked candidate windows");
    }
    #[test]
    fn original_frozen_kp_question_placidus_cusps_source_golden() {
        // Original independent webindiasrv.py _prashna_kp_block, executed
        // with a fixed clock and pinned Swiss, never production fixtures.
        let indices=(0..249).chain([249,250,252,255,260,265,270,275,280,300,320,345,360,380,390,398,399,400,401,402,403,404,405]);
        for i in indices {
            let c=&cases()["cases"][i];
            let expected=&c["expected"]["kp"];
            if expected["available"]!=true {continue;}
            let actual=kp_horary_cusps(&c["data"])
                .unwrap_or_else(|e|panic!("{}: {e}",c["id"]));
            for key in ["available","number","kpFrame","cuspMode",
                "cuspAscMismatchDeg","ownHousesBasis","notes"] {
                assert_eq!(actual[key],expected[key],"{} field {key}",c["id"]);
            }
            let got=actual["cusps"].as_array().unwrap();
            let want=expected["cusps"].as_array().unwrap();
            assert_eq!(got.len(),want.len(),"{} cusps",c["id"]);
            for (j,(a,b)) in got.iter().zip(want).enumerate() {
                let d=(a.as_f64().unwrap()-b.as_f64().unwrap()).abs();
                assert!(d<=0.00002,"{} cusp {j}: {a} != {b}",c["id"]);
            }
            assert_eq!(actual["segment"],expected["segment"],"{} number segment",c["id"]);
            assert_eq!(actual["invariantCslMatchesSegment"],expected["invariantCslMatchesSegment"],"{} first CSL invariant",c["id"]);
            let source_csl=expected["cuspalSubLords"].as_array().unwrap();
            let native_csl=actual["cuspalSubLords"].as_array().unwrap();
            assert_eq!(native_csl.len(),source_csl.len(),"{} CSL rows",c["id"]);
            for (j,(native,source)) in native_csl.iter().zip(source_csl.iter()).enumerate(){
                for field in ["house","nakIndex","starLord","subLord","chain"] {
                    assert_eq!(native[field],source[field],"{} CSL[{j}].{field}",c["id"]);
                }
                assert!((native["cuspLon"].as_f64().unwrap()-source["cuspLon"].as_f64().unwrap()).abs()<=0.00002,
                    "{} CSL[{j}] precision: {} != {}",c["id"],native["cuspLon"],source["cuspLon"]);
            }
            assert_eq!(actual["significators"],expected["significators"],
                "{} question-time KP significators",c["id"]);
            assert_eq!(actual["nodeProxy"],expected["nodeProxy"],
                "{} question-time KP node proxies",c["id"]);
            assert_eq!(actual["judgement"],expected["judgement"],
                "{} source KP CSL matter judgement",c["id"]);
            assert_eq!(actual["vara"],expected["vara"],
                "{} source last-sunrise Vara / civil weekday",c["id"]);
            assert_eq!(actual["rulingPlanets"],expected["rulingPlanets"],
                "{} question-time Ruling Planets 7 components",c["id"]);
            compare(&actual["dashaPath"],&expected["dashaPath"],
                &format!("{} source question-time five-level Dasha",c["id"]));
            assert_eq!(actual["timingWindows"],expected["timingWindows"],
                "{} source KP top-8 Timing Windows",c["id"]);
            // The production RPC adds a user-facing targetLon; all 20
            // original Python KP fields themselves must be present and equal.
            for (key,source) in expected.as_object().unwrap() {
                if key=="cusps"||key=="cuspalSubLords"||key=="dashaPath" {continue;}
                assert_eq!(&actual[key],source,"{} full original KP field {key}",c["id"]);
            }
        }
    }
    fn cases() -> &'static Value {
       static DATA: OnceLock<Value> = OnceLock::new();
       DATA.get_or_init(|| {
          serde_json::from_str(include_str!("../test-data/india-prashna-oracle.json")).unwrap()
       })
    }
    fn compare(actual: &Value, expected: &Value, path: &str) {
       match expected {
          Value::Number(n) => {
             let (x,y)=(actual.as_f64().unwrap_or(f64::NAN),n.as_f64().unwrap());
             assert!((x-y).abs()<=1e-8,"{path}: {actual} != {expected}");
          },
          Value::Object(obj) => {
             let a=actual.as_object().unwrap_or_else(||panic!("{path}: expected object, got {actual}"));
             assert_eq!(a.len(),obj.len(),"{path}: object fields");
             for (k,v) in obj {compare(&a[k],v,&format!("{path}.{k}"));}
          },
          Value::Array(items)=>{
             let a=actual.as_array().unwrap_or_else(||panic!("{path}: expected array, got {actual}"));
             assert_eq!(a.len(),items.len(),"{path}: array length");
             for (i,v) in items.iter().enumerate() {compare(&a[i],v,&format!("{path}[{i}]"));}
          },
          _=>assert_eq!(actual,expected,"{path}"),
       }
    }
    #[test]
    fn timing_windows_original_rule_and_ranking() {
      let lv=json!([{"level":2,"levelName":"Antar","periods":[
        {"lord":"Venus","start":"a","end":"b","active":true},
        {"lord":"Mars","start":"b","end":"c"},
        {"lord":"Mercury","start":"c","end":"d"}
      ]}]);
      let out=timing_windows(&lv,&json!(["Venus"]),&json!([2,7,11]),&json!({
        "Venus":[2,7],"Mars":[2,11],"Mercury":[5]
      }),2);
      let arr=out.as_array().unwrap();
      assert_eq!(arr.len(),2);
      assert_eq!(arr[0]["lord"],"Venus");
      assert_eq!(arr[0]["score"],json!(4.2));
      assert_eq!(arr[1]["lord"],"Mars");
      assert_eq!(arr[1]["score"],json!(2.2));
      assert_eq!(arr[1]["active"],false);
    }
    #[test]
    fn source_246_horary_vimshottari_paths_exact_dates_and_microseconds() {
      for c in cases()["pureCases"].as_array().unwrap().iter()
        .filter(|c|c["method"]=="horary_vimshottari_path") {
        let p=&c["params"];
        let actual=horary_vimshottari_path(p["moon_lon"].as_f64(),p["question_dt"].as_str(),
            p["year_days"].as_f64().unwrap_or(365.25),5).unwrap();
        compare(&actual,&c["expected"],c["id"].as_str().unwrap());
      }
    }
    #[test]
    fn source_horary_249_numbers_and_python_number_grammar() {
       for c in cases()["pureCases"].as_array().unwrap() {
          match c["method"].as_str().unwrap() {
             "horary_segment" => compare(&horary_segment(&c["params"]["number"]),&c["expected"],c["id"].as_str().unwrap()),
             "horary_target_lon" => compare(&horary_target_lon(&c["params"]["number"]),&c["expected"],c["id"].as_str().unwrap()),
             _=>{},
          }
       }
    }
    #[test]
    fn source_judgement_all_matter_groups_and_cases() {
       for c in cases()["pureCases"].as_array().unwrap().iter().filter(|c|c["method"]=="judge_matter") {
          let expected=&c["expected"];
          let actual=judge_matter(c["params"]["matter"].as_str().unwrap(),&c["params"]["primary_csl_houses"],c["params"]["primary_house"].as_i64());
          compare(&actual,expected,c["id"].as_str().unwrap());
       }
    }
    #[test]
    fn source_asc_solver_callback_geometry_and_gaps() {
       for c in cases()["pureCases"].as_array().unwrap().iter().filter(|c|c["method"]=="solve_asc_jd") {
         let p=&c["params"];
         let callback=&p["callback"];
         let kind=callback["kind"].as_str().unwrap();
         let center=callback["center"].as_f64().unwrap();
         let rate=callback["rate"].as_f64().unwrap_or(360.);
         let offset=callback["offset"].as_f64().unwrap_or(0.);
         let result=solve_asc_jd(|jd| {
             if kind=="missing" || (kind=="gap" && (jd-center).abs()<0.0001) {None}
             else {Some(((jd-center)*rate+offset).rem_euclid(360.))}
           },p["target_lon"].as_f64(),p["jd_center"].as_f64().unwrap(),
           p["window_days"].as_f64(),p["coarse_n"].as_u64().unwrap_or(96) as usize,
           p["iters"].as_u64().unwrap_or(60) as usize);
         compare(&json!(result),&c["expected"],c["id"].as_str().unwrap());
       }
    }
    #[test]
    fn cusp_boundaries_wrap_and_missing_input() {
      let cusps=(0..12).map(|x|x as f64*30.0).collect::<Vec<_>>();
      assert_eq!(house_of_lon(Some(29.999999),&cusps),Some(1));
      assert_eq!(house_of_lon(Some(30.0),&cusps),Some(2));
      assert_eq!(house_of_lon(Some(-1.0),&cusps),Some(12));
      assert_eq!(house_of_lon(None,&cusps),None);
      assert_eq!(own_houses_by_cusp(&cusps)["Mars"],json!([1,8]));
    }
}
