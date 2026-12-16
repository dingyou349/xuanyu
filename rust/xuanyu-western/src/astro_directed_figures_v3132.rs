//! StarQue 3.13.2 `astrostudy/directed_figures.py` calculations.
//! These methods always use tropical natal coordinates; Michon's sidereal
//! reference is a separate Swiss user-defined ayanamsa.
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::chart_parameters;
use xuanyu_ephe::stable_order::{in_house_interval, snap_mod, sort_number_then};
use serde_json::{json, Value};
use std::cmp::Ordering;
#[path="astro_primary_solar_keys.rs"]
mod solar_keys;
#[path="astro_timelords_v314.rs"]
mod time_lords;
#[path="astro_chart_details_v314.rs"]
mod chart_details;
#[path="astro_chart_detail_patterns_v314.rs"]
mod chart_detail_patterns;
#[path="astro_mundane_cycles_v314.rs"]
mod mundane_cycles;

pub(super) fn calculate_mundane(params: &Value) -> Result<Value,String> {
    let mut q=chart_parameters::flatten_options(params)?;
    let fields=q.as_object_mut().ok_or("世俗周期参数必须是对象")?;
    for (key,alias) in [("lat","latitude"),("lon","longitude")] {
        if !fields.contains_key(key) {
            if let Some(value)=fields.get(alias).cloned() { fields.insert(key.into(),value); }
        }
    }
    for (key,value) in [("time",json!("12:00:00")),("zone",json!("+00:00")),
        ("lat",json!("0n00")),("lon",json!("0e00")),("hsys",json!(0))] {
        fields.entry(key).or_insert(value);
    }
    q["zodiacal"]=json!(0);
    mundane_cycles::validate_request(&q)?;
    let has_birth=q.get("date").is_some_and(|v|!v.is_null() && v.as_str()!=Some(""));
    let natal=if has_birth { Some(crate::astro_engine::compute_western_chart(&q)?) } else {None};
    // Both natal and primary directions acquire the Swiss session internally.
    // Complete them before taking the shared event-calculation session.
    let directions=if has_birth && mundane_cycles::table(&q)=="directions" {
        let mut primary=mundane_cycles::primary_options(&q);
        primary["pdYears"]=json!((365.25*mundane_cycles::direction_scale(&q)).ceil() as i64+1);
        Some(crate::astro_primary_direction_original::compute(&primary)?)
    } else {None};
    let ep=ephemeris::EphemerisSession::new(None)?;
    let frame=if let Some(natal)=natal.as_ref() {Some(frame(&q,&ep,natal)?)} else {None};
    mundane_cycles::calculate(&q,frame.as_ref(),natal.as_ref(),directions.as_ref(),&ep)
}

const TROPICAL_YEAR: f64 = 365.2422;
const BODY_IDS: [(&str, i32); 11] = [
    ("Sun", 0), ("Moon", 1), ("Mercury", 2), ("Venus", 3), ("Mars", 4),
    ("Jupiter", 5), ("Saturn", 6), ("Uranus", 7), ("Neptune", 8),
    ("Pluto", 9), ("North Node", 11),
];

#[derive(Clone)]
struct Point { id: &'static str, lon: f64, lat: f64, speed: f64 }
struct Frame {
    jd: f64, target_jd: f64, zone: f64, birth: String,
    phi: f64, armc: f64, eps_true: f64, eps_mean: f64,
    cusps: [f64; 12], points: Vec<Point>,
}
impl Frame {
    fn age(&self) -> f64 { (self.target_jd - self.jd) / TROPICAL_YEAR }
    fn point(&self, id: &str) -> &Point {
        self.points.iter().find(|p| p.id == id).expect("fixed natal body roster")
    }
    fn date_of(&self, jd: f64) -> String {
        ephemeris::civil_calendar::local_datetime(jd, self.zone)["datetime"]
            .as_str().unwrap_or("").to_string()
    }
    fn head(&self) -> Value {
        json!({"birth":self.birth,"targetJd":self.target_jd,
            "target":self.date_of(self.target_jd),"age":self.age(),"armc":self.armc,
            "epsTrue":self.eps_true,"epsMean":self.eps_mean})
    }
}
use crate::western_primitives::norm360 as norm;
fn distance(a: f64, b: f64) -> f64 { ((a - b + 180.0).rem_euclid(360.0) - 180.0).abs() }
fn number(p: &Value, key: &str, fallback: f64) -> f64 {
    chart_parameters::number(p.get(key)).unwrap_or(fallback)
}
fn flag(p: &Value, key: &str) -> bool {
    match p.get(key) {
        Some(Value::Bool(b)) => *b,
        Some(Value::String(s)) => matches!(s.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes" | "on"),
        Some(Value::Number(n)) => n.as_i64() == Some(1),
        _ => false,
    }
}

fn frame(p: &Value, ep: &ephemeris::EphemerisSession, natal:&Value) -> Result<Frame, String> {
    if p.get("date").and_then(Value::as_str).unwrap_or("").trim().is_empty() {
        return Err("推运图需要真实出生日期".into());
    }
    let birth = chart_parameters::chart_time(p)?;
    let phi = chart_parameters::coordinate(p.get("lat").or_else(|| p.get("latitude")), 0.0, 90.0)?;
    let lon = chart_parameters::coordinate(p.get("lon").or_else(|| p.get("longitude")), 0.0, 180.0)?;
    let target_jd = if let Some(date) = p.get("targetDate").and_then(Value::as_str).filter(|s| !s.is_empty()) {
        let mut q = p.clone();
        q["date"] = json!(date);
        q["time"] = json!(p.get("targetTime").and_then(Value::as_str).unwrap_or("12:00:00"));
        ephemeris::civil_calendar::reset_ad_for_date(&mut q);
        chart_parameters::chart_time(&q)?.jd
    } else {
        ephemeris::runtime_clock::utc_now()?.timestamp_millis() as f64 / 86_400_000.0 + 2_440_587.5
    };
    let nut = ep.planet(birth.jd, -1, ephemeris::SWIEPH)?;
    let angles = ep.houses(birth.jd, phi, lon, b'P', 0)
        .or_else(|_| ep.houses(birth.jd, phi, lon, b'O', 0))?;
    // The source reads the actual natal chart's house objects, including
    // custom MC-centred and Fortune whole-sign systems and south-chart mode.
    let houses=natal["chart"]["houses"].as_array().ok_or("本命盘缺少宫头")?;
    let mut cusps=[0.0;12];
    for (i,cusp) in cusps.iter_mut().enumerate(){
        *cusp=houses.iter().find(|h|h["id"]==format!("House{}",i+1))
            .and_then(|h|h["lon"].as_f64()).ok_or_else(||format!("本命盘缺少第 {} 宫头",i+1))?;
    }
    let mut points = Vec::new();
    for (id, body) in BODY_IDS {
        let v = ep.planet(birth.jd, body, ephemeris::SWIEPH | ephemeris::SPEED)?;
        points.push(Point { id, lon: norm(v[0]), lat: v[1], speed: v[3] });
    }
    for (id, l) in [("Asc", angles.angles[0]), ("MC", angles.angles[1])] {
        points.push(Point { id, lon: norm(l), lat: 0.0, speed: 0.0 });
    }
    Ok(Frame { jd: birth.jd, target_jd, zone: birth.zone_offset,
        birth: format!("{} {}", birth.date_text.replace('/', "-"), birth.time_text),
        phi, armc: angles.angles[2], eps_true: nut[0], eps_mean: nut[1], cusps, points })
}
fn house_of(lon: f64, cusps: &[f64; 12]) -> usize {
    for i in 0..12 {
        if in_house_interval(lon, cusps[i], cusps[(i + 1) % 12]) {
            return i + 1;
        }
    }
    1
}

#[cfg(test)]
mod house_tests {
    use super::house_of;

    #[test]
    fn v315_jay_cusp_uses_the_house_starting_at_that_cusp() {
        let cusps = [72.55258554651198, 95.1, 118.4, 144.9, 176.2, 212.8,
            252.55258554651198, 275.1, 298.4, 324.9, 356.2, 32.8];
        for delta in [-2e-11, 0.0, 2e-11] {
            assert_eq!(house_of(cusps[0] + delta, &cusps), 1);
            assert_eq!(house_of(cusps[6] + delta, &cusps), 7);
        }
        assert_eq!(house_of(cusps[0] - 0.001, &cusps), 12);
    }
}

const RULERS: [&str; 12] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
    "Venus", "Pluto", "Jupiter", "Saturn", "Uranus", "Neptune"];
const SWAPPED_SIGNS: [usize; 4] = [1, 2, 5, 6];

fn family(separation: f64, orb: f64) -> (&'static str, Option<f64>, Option<f64>) {
    let families = [("en",30.0,false), ("re",20.0,false), ("ta",18.0,false),
        ("mi",360.0/14.0,false), ("bl",15.0,true)];
    let mut best: Option<(f64, usize, &str, f64, f64)> = None;
    for (rank, (code, step, odd)) in families.into_iter().enumerate() {
        let k = if odd { (((separation / step - 1.0) / 2.0).round_ties_even() * 2.0 + 1.0).max(1.0) }
            else { (separation / step).round_ties_even() };
        let exact = k * step;
        let dev = separation - exact;
        if dev.abs() <= orb + 1e-9 && best.as_ref().map_or(true, |v| (dev.abs(), rank) < (v.0, v.1)) {
            best = Some((dev.abs(), rank, code, exact, dev));
        }
    }
    best.map_or(("no", None, None), |v| (v.2, Some(v.3), Some(v.4)))
}

fn michon(frame: &Frame, p: &Value, ep: &ephemeris::EphemerisSession) -> Value {
    let orb = number(p, "orb", 1.0).clamp(0.1, 5.0);
    let swap = flag(p, "mzSwap");
    let equal = flag(p, "mzEqual");
    let mut rulers = RULERS;
    if swap {
        for i in SWAPPED_SIGNS { rulers[i] = if rulers[i] == "Venus" { "Mercury" } else { "Venus" }; }
    }
    let mut cusps = frame.cusps;
    if equal { for (i, cusp) in cusps.iter_mut().enumerate() { *cusp = norm(frame.point("Asc").lon - 15.0 + 30.0 * i as f64); } }
    let ayan = ep.ayanamsa_in_sidereal_mode(frame.jd, ephemeris::SiderealMode {
        mode: 255, t0: 2_451_545.0, ayan_t0: 26.0 + 37.0 / 60.0 + 18.0 / 3600.0,
    });
    let planets: Vec<_> = frame.points.iter().filter(|point| RULERS.contains(&point.id))
        .map(|point| json!({"id":point.id,"lon":point.lon,"sidLon":norm(point.lon - ayan)})).collect();
    let mut superpositions = Vec::new();
    for n in 0..12 {
        let sid = (n + 11) % 12;
        let p1 = rulers[n]; let p2 = rulers[sid];
        let sep = distance(frame.point(p1).lon, frame.point(p2).lon);
        let (f, exact, dev) = family(sep, orb);
        let house = house_of(30.0 * n as f64, &cusps);
        superpositions.push(json!({"n":n+1,"tropicalSign":n,"siderealSign":sid,
            "p1":p1,"p2":p2,"sep":sep,"family":f,"exact":exact,"dev":dev,
            "house0":house,"house1":house%12+1,
            "mercuryVenus":SWAPPED_SIGNS.contains(&n)||SWAPPED_SIGNS.contains(&sid)}));
    }
    let mut interactions = Vec::new();
    for a in 0..12 { for b in (a+1)..12 {
        let (ta,tb) = (rulers[a],rulers[b]);
        let (sa,sb) = (rulers[(a+11)%12],rulers[(b+11)%12]);
        let ts = distance(frame.point(ta).lon, frame.point(tb).lon);
        let ss = distance(frame.point(sa).lon, frame.point(sb).lon);
        let (tf,te,td) = family(ts,orb); let (sf,se,sd) = family(ss,orb);
        interactions.push(json!({"a":a+1,"b":b+1,"tropical":[ta,tb],"sidereal":[sa,sb],
            "tropicalSep":ts,"tropicalFamily":tf,"tropicalExact":te,"tropicalDev":td,"tropicalSame":ta==tb,
            "siderealSep":ss,"siderealFamily":sf,"siderealExact":se,"siderealDev":sd,"siderealSame":sa==sb}));
    }}
    let mut out = frame.head();
    out.as_object_mut().unwrap().extend(json!({"technique":"michon","orb":orb,
        "swapMercuryVenus":swap,"equalHouses":equal,"ayanamsa":ayan,"cusps":cusps,
        "planets":planets,"superpositions":superpositions,"interactions":interactions}).as_object().unwrap().clone());
    out
}

// The reference uses the same spherical rotation for both directions, with
// the opposite obliquity for its inverse.  Keep the explicit clamping of
// circumpolar ascensional difference: it is part of the source contract.
fn ecl_to_eq(lon: f64, lat: f64, eps: f64) -> (f64, f64) {
    let (l, b, e) = (lon.to_radians(), lat.to_radians(), eps.to_radians());
    let ra = (l.sin() * e.cos() - b.tan() * e.sin()).atan2(l.cos()).to_degrees();
    let dec = (b.sin() * e.cos() + b.cos() * e.sin() * l.sin()).clamp(-1.0, 1.0).asin().to_degrees();
    (norm(ra), dec)
}
fn norm24(x: f64) -> f64 { x.rem_euclid(24.0) }
fn signed12(x: f64) -> f64 { (x + 12.0).rem_euclid(24.0) - 12.0 }
fn signed180(x: f64) -> f64 { (x + 180.0).rem_euclid(360.0) - 180.0 }
fn mundane_hours_eq(ra: f64, dec: f64, armc: f64, phi: f64) -> f64 {
    let ad = (phi.to_radians().tan() * dec.to_radians().tan()).clamp(-1.0,1.0).asin().to_degrees();
    let (dsa,nsa)=(90.0+ad,90.0-ad);
    let h=signed180(armc-ra);
    if h.abs() <= dsa { if dsa <= 0.0 {0.0} else {norm24(6.0*h/dsa)} }
    else if nsa <= 0.0 {12.0}
    else if h > 0.0 {6.0+6.0*(h-dsa)/nsa}
    else {12.0+6.0*(h+180.0)/nsa}
}
fn mundane_hours(lon:f64,lat:f64,armc:f64,phi:f64,eps:f64)->f64 {
    let (ra,dec)=ecl_to_eq(lon,lat,eps); mundane_hours_eq(ra,dec,armc,phi)
}
fn ecliptic_point_at_hours(target:f64,armc:f64,phi:f64,eps:f64)->Option<f64> {
    let f=|lon:f64| signed12(mundane_hours(lon,0.0,armc,phi,eps)-target);
    let (mut prev_lon,mut prev)=(0.0,f(0.0));
    for i in 1..=360 {
        let lon=i as f64; let cur=f(lon);
        if prev==0.0 {return Some(norm(prev_lon));}
        if prev*cur<0.0 && (cur-prev).abs()<6.0 {
            let (mut a,mut b,mut fa)=(prev_lon,lon,prev);
            for _ in 0..60 {let m=0.5*(a+b);let fm=f(m);if fa*fm<=0.0{b=m}else{a=m;fa=fm}}
            return Some(norm(0.5*(a+b)));
        }
        prev_lon=lon;prev=cur;
    }
    None
}
fn fortune_hours(sun:f64,moon:f64)->(f64,f64) {
    let diff=moon-sun;(norm24(18.0+diff),norm24(18.0-diff))
}
fn neroman_point(lon:f64,lat:f64,arc:f64,eps:f64,keep:bool)->(f64,f64) {
    if keep {let (ra,dec)=ecl_to_eq(lon,lat,eps);ecl_to_eq(norm(ra-arc),dec,-eps)}
    else {
        let (ra,_)=ecl_to_eq(lon,0.0,eps);let r=norm(ra-arc).to_radians();
        (norm(r.sin().atan2(r.cos()*eps.to_radians().cos()).to_degrees()),lat)
    }
}
fn neroman(frame:&Frame,p:&Value)->Value {
    let mut k=number(p,"nerK",273.18); if k<=0.0{k=273.18;}
    let mut t0=number(p,"nerT0",0.75); if t0<=0.0{t0=0.75;}
    let keep=flag(p,"nerKeepDec"); let orb=number(p,"orb",1.0).max(0.0);
    let max_age=number(p,"maxAge",100.0).clamp(1.0,150.0);
    let arc=k*(1.0+frame.age().max(0.0)/t0).ln(); let eps=frame.eps_mean;
    let evolved:Vec<_>=frame.points.iter().map(|v|{
        let (lon,lat)=neroman_point(v.lon,v.lat,arc,eps,keep && v.id!="Asc" && v.id!="MC");
        json!({"id":v.id,"lon":lon,"lat":lat,"natalLon":v.lon})
    }).collect();
    let natal:Vec<_>=frame.points.iter().map(|v|json!({"id":v.id,"lon":v.lon,"lat":v.lat,"speed":v.speed})).collect();
    let cusps:Vec<_>=frame.cusps.iter().map(|v|neroman_point(*v,0.0,arc,eps,false).0).collect();
    let mut contacts=Vec::new();
    for a in &evolved {for b in &frame.points {for asp in [0,60,90,120,180] {
        let dev=distance(a["lon"].as_f64().unwrap(),b.lon)-asp as f64;
        if dev.abs()<=orb {contacts.push(json!({"evolved":a["id"],"natal":b.id,"asp":asp,"orb":dev}));}
    }}}
    let contacts = sort_number_then(contacts, |row| row["orb"].as_f64().unwrap().abs(), |_, _| Ordering::Equal);
    let mut events=Vec::new(); let max_arc=k*(1.0+max_age/t0).ln();
    for mover in ["Asc","MC"] {let (ra0,_)=ecl_to_eq(frame.point(mover).lon,0.0,eps);
        for target in &frame.points {for asp in [0,90,180] {
            for side in if asp==90 {vec![1.0,-1.0]} else {vec![1.0]} {
                let (rat,_)=ecl_to_eq(norm(target.lon+side*asp as f64),0.0,eps);
                let mut a=norm(ra0-rat);
                while a<=max_arc {
                    if a>1e-9 || target.id!=mover {
                        let age=t0*((a/k).exp()-1.0);
                        events.push(json!({"mover":mover,"target":target.id,"asp":asp,"arc":a,"age":age,
                            "date":frame.date_of(frame.jd+age*TROPICAL_YEAR)}));
                    }
                    a+=360.0;
                }
            }
        }}
    }
    let events = sort_number_then(events, |row| row["age"].as_f64().unwrap(), |a, b|
        a["mover"].as_str().unwrap().cmp(b["mover"].as_str().unwrap())
        .then_with(||a["target"].as_str().unwrap().cmp(b["target"].as_str().unwrap()))
        .then_with(||a["asp"].as_i64().unwrap().cmp(&b["asp"].as_i64().unwrap())));
    let mut out=frame.head();out.as_object_mut().unwrap().extend(json!({"technique":"neroman","k":k,"t0":t0,
        "keepDeclination":keep,"orb":orb,"arc":arc,"natal":natal,"natalCusps":frame.cusps,
        "evolved":evolved,"evolvedCusps":cusps,"contacts":contacts,"events":events,"maxAge":max_age}).as_object().unwrap().clone());out
}

fn jay_row(frame:&Frame,ep:&ephemeris::EphemerisSession,age:f64,current:bool)->Result<Value,String> {
    let armc=norm(frame.armc+30.0*age);
    let angles=ep.houses_armc(armc,frame.phi,frame.eps_true,b'P')?.angles;
    let asc=norm(angles[0]); let mc=norm(angles[1]);
    let mut row=json!({"age":age,"armc":armc,"Asc":asc,"MC":mc,"house":house_of(asc,&frame.cusps),
        "date":frame.date_of(frame.jd+age*TROPICAL_YEAR),"current":current});
    let mut hps=Vec::new();
    for id in ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"] {
        let pt=frame.point(id); let hp=mundane_hours(pt.lon,pt.lat,frame.armc,frame.phi,frame.eps_true);
        hps.push(hp); row[id]=json!(ecliptic_point_at_hours(hp,armc,frame.phi,frame.eps_true));
    }
    row["Tyche"]=json!(ecliptic_point_at_hours(fortune_hours(hps[0],hps[1]).0,armc,frame.phi,frame.eps_true));
    Ok(row)
}
fn jay(frame:&Frame,p:&Value,ep:&ephemeris::EphemerisSession)->Result<Value,String> {
    let mut start=number(p,"jayFrom",-1.0).round_ties_even();
    if start<0.0 {start=(frame.age().max(0.0)/12.0).floor()*12.0;}
    // Validate before converting to an integer or adding twelve. A malformed
    // request must not overflow the year range in a native service process.
    if start>10_000.0 {return Err("周日小限起始年龄不能超过 10000 岁".into());}
    let start=start as i32;
    let rows=(start..start+12).map(|n|jay_row(frame,ep,n as f64,false)).collect::<Result<Vec<_>,_>>()?;
    let current=jay_row(frame,ep,frame.age().max(0.0),true)?;
    let mut natal=json!({});
    for id in ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Asc","MC"] {natal[id]=json!(frame.point(id).lon);}
    let s=frame.point("Sun");let m=frame.point("Moon");
    let (hs,hm)=(mundane_hours(s.lon,s.lat,frame.armc,frame.phi,frame.eps_true),mundane_hours(m.lon,m.lat,frame.armc,frame.phi,frame.eps_true));
    natal["Tyche"]=json!(ecliptic_point_at_hours(fortune_hours(hs,hm).0,frame.armc,frame.phi,frame.eps_true));
    let mut out=frame.head();out.as_object_mut().unwrap().extend(json!({"technique":"jay","from":start,"current":current,
        "rows":rows,"natal":natal,"natalCusps":frame.cusps}).as_object().unwrap().clone());Ok(out)
}

#[derive(Clone)]
struct Mover {id:&'static str,ra:f64,dec:f64,lot_hp:Option<f64>}
impl Mover {
    fn at(&self,arc:f64,frame:&Frame)->f64 {
        self.lot_hp.map_or_else(||mundane_hours_eq(self.ra,self.dec,norm(frame.armc+arc),frame.phi),
            |hp|norm24(hp+arc/15.0))
    }
}
fn roots<F:Fn(f64)->f64>(f:F,lo:f64,hi:f64)->Vec<f64> {
    let span=(hi-lo).max(0.0);let n=((span/0.25).ceil() as usize).max(1);
    let (mut a0,mut f0)=(lo,f(lo));let mut roots=Vec::new();
    for i in 1..=n {let a1=lo+span*i as f64/n as f64;let f1=f(a1);
        if f0==0.0 {roots.push(a0)} else if f0*f1<0.0 && (f1-f0).abs()<6.0 {
            let (mut a,mut b,mut fa)=(a0,a1,f0);
            for _ in 0..60 {let m=0.5*(a+b);let fm=f(m);if fa*fm<=0.0{b=m}else{a=m;fa=fm}}
            roots.push(0.5*(a+b));
        }
        a0=a1;f0=f1;
    }
    if f0==0.0 && roots.last().is_none_or(|a|*a!=a0){roots.push(a0)} roots
}
fn bezza(frame:&Frame,p:&Value,ep:&ephemeris::EphemerisSession)->Result<Value,String> {
    let orb=number(p,"orb",1.0).clamp(0.05,10.0);let age=frame.age().max(0.0);
    let sun_ra=|delta:f64|->Result<f64,String>{Ok(ep.planet(frame.jd+delta,0,ephemeris::SWIEPH|ephemeris::EQUATORIAL)?[0])};
    let ra0=sun_ra(0.0)?;let raw=sun_ra(age)?-ra0;let arc=raw+360.0*((age-raw)/360.0).round_ties_even();
    let mut movers=Vec::new();
    for id in ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Asc","MC"] {
        let pt=frame.point(id);let (ra,dec)=ecl_to_eq(pt.lon,pt.lat,frame.eps_true);
        movers.push(Mover{id,ra,dec,lot_hp:None});
    }
    let (ty,da)=fortune_hours(movers[0].at(0.0,frame),movers[1].at(0.0,frame));
    movers.push(Mover{id:"Tyche",ra:0.0,dec:0.0,lot_hp:Some(ty)});
    movers.push(Mover{id:"Daimon",ra:0.0,dec:0.0,lot_hp:Some(da)});
    let rows:Vec<_>=movers.iter().map(|m|{
        let hp0=m.at(0.0,frame);let hp1=m.at(arc,frame);
        let lon=m.lot_hp.map_or_else(||Some(frame.point(m.id).lon),|_|ecliptic_point_at_hours(hp0,frame.armc,frame.phi,frame.eps_true));
        json!({"id":m.id,"lon":lon,"hp0":snap_mod(hp0,24.0),"hp1":snap_mod(hp1,24.0),
            "dp":ecliptic_point_at_hours(hp1,frame.armc,frame.phi,frame.eps_true)})
    }).collect();
    let (lo,hi)=((arc-orb).max(0.0),arc+orb);let mut contacts=Vec::new();
    for moving in &movers {for prm in movers.iter().take(7) {
        if moving.id==prm.id{continue} let hp_prm=prm.at(0.0,frame);let hp_pid=moving.at(0.0,frame);
        for asp in [0,4,6,8,12] {for side in if asp==0||asp==12{vec![1.0]}else{vec![1.0,-1.0]} {
            let target=norm24(hp_prm+side*asp as f64);
            for a in roots(|x|signed12(moving.at(x,frame)-target),lo,hi){contacts.push(json!({"kind":"mun","pid":moving.id,"prm":prm.id,"asp":asp,"arc":a}));}
        }}
        for (kind,s) in [("par",0.0),("apar",12.0)] {let target=norm24(s-hp_prm);
            for a in roots(|x|signed12(moving.at(x,frame)-target),lo,hi){contacts.push(json!({"kind":kind,"pid":moving.id,"prm":prm.id,"asp":0,"arc":a}));}
        }
        for asp in [0,60,90,120,180] {for side in if asp==0||asp==180{vec![1.0]}else{vec![1.0,-1.0]} {
            let (ra,dec)=ecl_to_eq(norm(frame.point(prm.id).lon+side*asp as f64),0.0,frame.eps_true);
            for a in roots(|x|signed12(mundane_hours_eq(ra,dec,norm(frame.armc+x),frame.phi)-hp_pid),lo,hi){
                contacts.push(json!({"kind":"zod","pid":moving.id,"prm":prm.id,"asp":asp,"arc":a}));
            }
        }}
    }}
    let mut contacts = sort_number_then(contacts, |row| row["arc"].as_f64().unwrap(), |a, b|
        a["kind"].as_str().unwrap().cmp(b["kind"].as_str().unwrap())
        .then_with(||a["pid"].as_str().unwrap().cmp(b["pid"].as_str().unwrap()))
        .then_with(||a["prm"].as_str().unwrap().cmp(b["prm"].as_str().unwrap()))
        .then_with(||a["asp"].as_i64().unwrap().cmp(&b["asp"].as_i64().unwrap())));
    for c in &mut contacts {let a=c["arc"].as_f64().unwrap();
        let c_age=solar_keys::solar_arc_years(a,false,|d,_|sun_ra(d))?;
        c["d"]=json!(a-arc);c["age"]=json!(c_age);c["date"]=json!(frame.date_of(frame.jd+c_age*TROPICAL_YEAR));
    }
    let mut out=frame.head();out.as_object_mut().unwrap().extend(json!({"technique":"bezza","orb":orb,"arc":arc,
        "points":rows,"contacts":contacts}).as_object().unwrap().clone());Ok(out)
}

// The wheel must use the same transformation as the tables, including the
// lesser bodies and lots from the real natal chart. The chart is calculated
// before acquiring this module's Swiss session (the ephemeris lock is global).
fn relocated_chart(mut natal:Value,method:&str,result:&Value,frame:&Frame,p:&Value,
                   ep:&ephemeris::EphemerisSession)->Result<Value,String> {
    let arc=result["arc"].as_f64().unwrap_or(0.0);
    let armc1=result["current"]["armc"].as_f64().unwrap_or(frame.armc);
    let keep=flag(p,"nerKeepDec");
    let transform=|lon:f64,lat:f64|->(f64,f64){
        match method {
            "neroman"=>neroman_point(lon,lat,arc,frame.eps_mean,keep),
            "bezzafigure"=>{
                let hp=mundane_hours(lon,lat,norm(frame.armc+arc),frame.phi,frame.eps_true);
                (ecliptic_point_at_hours(hp,frame.armc,frame.phi,frame.eps_true).unwrap_or(lon),0.0)
            },
            "jayprofection"=>{
                let hp=mundane_hours(lon,lat,frame.armc,frame.phi,frame.eps_true);
                (ecliptic_point_at_hours(hp,armc1,frame.phi,frame.eps_true).unwrap_or(lon),0.0)
            },
            _=>(lon,lat),
        }
    };
    let axis=|name:&str,lon:f64|->f64 {
        match method {
            "neroman"=>neroman_point(lon,0.0,arc,frame.eps_mean,false).0,
            "jayprofection"=>result["current"][name].as_f64().unwrap_or(lon),
            _=>transform(lon,0.0).0,
        }
    };
    let asc=axis("Asc",frame.point("Asc").lon);let mc=axis("MC",frame.point("MC").lon);
    let mut cusps=frame.cusps;
    match method {
        "neroman"=>for (i,c) in cusps.iter_mut().enumerate(){*c=result["evolvedCusps"][i].as_f64().unwrap_or(*c);},
        "jayprofection"=>if let Ok(h)=ep.houses_armc(armc1,frame.phi,frame.eps_true,b'P'){cusps=h.cusps;},
        _=>{},
    }
    let hsys=chart_parameters::house_system(p.get("hsys"));
    if let Some(objects)=natal["chart"]["objects"].as_array_mut() {
        for object in objects.iter_mut(){
            let id=object["id"].as_str().unwrap_or("").to_owned();
            let lon=object["lon"].as_f64().ok_or("推运盘星体缺少黄经")?;
            let lat=object["lat"].as_f64().unwrap_or(0.0);
            let (lon2,lat2)=match id.as_str(){"Asc"=>(asc,lat),"MC"=>(mc,lat),
                "Desc"=>(norm(asc+180.0),lat),"IC"=>(norm(mc+180.0),lat),_=>transform(lon,lat)};
            crate::western_objects::relocate(object,lon2);object["lat"]=json!(lat2);
            if let Some(house)=crate::western_objects::house_by_longitude(lon2,&cusps,hsys,p){object["house"]=json!(house);}
        }
        objects.sort_by(|a,b|a["lon"].as_f64().unwrap_or(0.0).total_cmp(&b["lon"].as_f64().unwrap_or(0.0)));
    }
    if let Some(houses)=natal["chart"]["houses"].as_array_mut(){
        for house in houses.iter_mut(){
            if let Some(i)=house["id"].as_str().and_then(|s|s.strip_prefix("House")).and_then(|s|s.parse::<usize>().ok()).filter(|i|(1..=12).contains(i)){
                crate::western_objects::relocate(house,cusps[i-1]);house["size"]=json!(norm(cusps[i%12]-cusps[i-1]));
            }
        }
        houses.sort_by(|a,b|a["lon"].as_f64().unwrap_or(0.0).total_cmp(&b["lon"].as_f64().unwrap_or(0.0)));
    }
    if let Some(lots)=natal["lots"].as_array_mut(){for lot in lots.iter_mut(){
        if let Some(lon)=lot["lon"].as_f64(){let (new,lat)=transform(lon,lot["lat"].as_f64().unwrap_or(0.0));
            crate::western_objects::relocate(lot,new);lot["lat"]=json!(lat);}
    }}
    Ok(natal)
}

pub(super) fn calculate(method: &str, params: &Value) -> Result<Value, String> {
    if method=="neroman" {
        let k=number(params,"nerK",273.18);
        let t0=number(params,"nerT0",0.75);
        // The UI allows K up to 5000 and t0 down to 0.01. Unbounded values
        // can produce an effectively infinite loop when enumerating events.
        if k>5000.0 {return Err("演进弧常数不能超过 5000".into());}
        if t0>0.0 && t0<0.01 {return Err("演进出生前年数不能小于 0.01".into());}
    }
    if method=="jayprofection" && number(params,"jayFrom",-1.0)>10_000.0 {
        return Err("周日小限起始年龄不能超过 10000 岁".into());
    }
    let include_chart=method!="michon" && method!="timelords" && method!="chartdetails" && (params.get("withChart").is_none()||flag(params,"withChart"));
    let mut q=params.clone();q["zodiacal"]=json!(0);
    let mut natal=crate::astro_engine::compute_western_chart(&q)?;
    if include_chart {
        super::original_derived_source::prepare_directed_chart(&mut natal,&q)?;
    }
    // Independent syzygy calculation acquires the ephemeris lock itself.
    let perfection_only=method=="chartdetails" && params["detailTable"]=="perfections";
    let syzygy=if (method=="chartdetails" && !perfection_only) || (method=="timelords" && (params["releaser"]=="Syzygy" || params["movingStart"]=="Syzygy")) {
        crate::astro_predictive_original::prenatal_syzygy(&q).ok()
    } else { None };
    let (hour_lord,day_lord)=if (method=="chartdetails" && !perfection_only) || (method=="timelords" && matches!(params["method"].as_str().unwrap_or("turn"), "turn" | "orb")) {
        let mut hours=q.clone();
        hours["planetaryHourMethod"]=json!("unequal");
        if hours.get("lat").is_none() { hours["lat"]=hours["latitude"].clone(); }
        if hours.get("lon").is_none() { hours["lon"]=hours["longitude"].clone(); }
        let planetary=crate::planetary_hours::compute_planetary_hours(&hours).ok().flatten();
        let current=planetary.as_ref()
            .and_then(|v|v["hours"].as_array()?.iter().find(|row|row["current"]==true)
                .and_then(|row|row["ruler"].as_str()).map(str::to_owned));
        let day=if method=="chartdetails" {
            Some(match planetary.as_ref().and_then(|v|v["dayRuler"].as_str()).filter(|s|!s.is_empty()) {
                Some(name)=>name.to_string(), None=>crate::perchart_timing::dayer_star(&q,&natal)?.to_string()
            })
        } else { None };
        (Some(match current { Some(name)=>name, None=>crate::perchart_timing::timer_star(&q,&natal)? }), day)
    } else { (None,None) };
    let ep = ephemeris::EphemerisSession::new(None)?;
    let mut frame = frame(params, &ep, &natal)?;
    // The reference uses physical cusps for these tables even when the
    // natal chart is displayed with a 180-degree southern label turn.
    if matches!(method, "timelords" | "chartdetails") && frame.phi<0.0 && crate::western_objects::source_truthy(params.get("southchart")) {
        for cusp in &mut frame.cusps { *cusp=norm(*cusp-180.0); }
    }
    let mut result=match method {
        "michon" => Ok(michon(&frame, params, &ep)),
        "neroman" => Ok(neroman(&frame, params)),
        "bezzafigure" => bezza(&frame, params, &ep),
        "jayprofection" => jay(&frame, params, &ep),
        "timelords" => time_lords::calculate(&frame, params, &natal, syzygy.as_ref().and_then(|v|v["hylegDegree"].as_f64()), hour_lord.as_deref(), &ep),
        "chartdetails" => chart_details::calculate(&frame, params, &natal, hour_lord.as_deref(), day_lord.as_deref(), syzygy.as_ref(), &ep),
        _ => Err(format!("Unknown directed figure technique: {method}")),
    }?;
    if include_chart {
        let mut chart=relocated_chart(natal,method,&result,&frame,params,&ep)?;
        drop(ep);
        super::original_derived_source::reinitialize_directed_chart(&mut chart,&q)?;
        result["chart"]=chart;
    }
    Ok(result)
}
