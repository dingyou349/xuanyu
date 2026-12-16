//! Windows PerChart.getFixedStarSu28 actual unequal 28 mansion boundaries.
//! Nine native schools: 0 through 8 (including REAL and Guo74 DouBing).
//! mode2 and mode3 re-use independently goldened election mansion star kernels.
//! mode0/5/8 use real Swiss `fixstar_ut` equatorial decl/RA at natal JD.
//! mode6/7 use original medieval 365.2575-degree tables, not equal 1/28 steps.
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::{EphemerisSession, SiderealMode};
use crate::qizheng_election_mansion;
use xuanyu_ephe::chart_parameters;
use serde_json::{json,Value};
const NAMES:[&str;28]=["角","亢","氐","房","心","尾","箕","斗","牛","女","虚","危","室","壁",
 "奎","娄","胃","昴","毕","觜","参","井","鬼","柳","星","张","翼","轸"];
const IDS:[&str;28]=["Spica",",kaVir","Zubenelgenubi",",piSco","Alniyat",",epSco",
 "Alnasl",",phSgr","Dabih","Albali","Sadalsuud","Sadalmelik","Markab",
 "Alpheratz",",zeAnd","Sheratan",",41Ari","Electra",",epTau","Bellatrix",
 "Mintaka","Tejat",",etCnc",",deHya","Alphard",",nuHya","Alkes",",gaCrv"];
const ELEMENT:[&str;28]=["木","金","土","火","水","火","水","木","金","土","火","水","火","水",
 "木","金","土","火","水","火","水","木","金","土","火","水","火","水"];
const ANIMAL:[&str;28]=["木蛟","金龙","土貉","日兔","月狐","火虎","水豹","木獬",
 "金牛","土蝠","日鼠","月燕","火猪","水獝","木狼","金狗","土雉","日鸡",
 "月乌","火猴","水猿","木犴","金羊","土獐","日马","月鹿","火蛇","水蚓"];
// guo74.SuDeg, in NAMES order. The source starts at 房, 38 ancient
// degrees ahead of Alkaid at the previous (or current) 立春.
const GUO_WIDTHS:[f64;28]=[12.,9.,17.,7.,12.,9.,10.25,22.,9.,10.,14.,9.,20.,15.,
 12.,15.,11.,15.,15.,6.,9.,29.,5.,18.,13.,13.,13.,16.];
const MOIRA_NAMES:[&str;28]=["娄","胃","昴","毕","觜","参","井","鬼","柳","星","张","翼","轸",
 "角","亢","氐","房","心","尾","箕","斗","牛","女","虚","危","室","壁","奎"];
const CURRENT:[f64;28]=[15.9,26.3,41.1,53.2,69.,70.,81.8,112.3,115.2,130.5,136.4,
 151.4,170.1,187.2,200.,208.9,225.2,230.6,237.,255.6,266.3,290.1,298.,
 308.9,318.3,333.6,349.4,358.3];
// Source accumulates the individual widths in order; pre-rounded cumulative
// literals change the floating-point mansion boundaries.
const YUANMING_WIDTHS:[f64;28]=[12.1,9.2,16.3,5.6,6.5,19.1,10.4,25.2,7.2,11.35,
 8.9575,15.4,17.1,8.6,16.6,11.8,15.6,11.3,17.4,0.05,11.1,33.3,2.2,13.3,
 6.3,17.25,18.75,17.3];
const G6_JIYUAN:[f64;28]=[12.8799,9.597,16.5072,5.4678,6.2679,17.9289,9.4556,
 23.2952,6.8891,11.0704,9.0574,16.0068,18.3295,9.4258,17.9147,12.3994,
 15.9468,11.0416,16.5027,0.0465,10.2101,30.7689,2.1078,12.9485,6.3457,17.8726,
 20.1017,18.8721];
const G6_JINTUI:[f64;28]=[12.9946,9.713,16.632,5.3791,6.1774,17.7432,9.4066,
 23.1095,6.8009,10.8884,9.1486,16.2142,18.465,9.4517,18.03,12.535,
 16.1655,10.8552,16.3054,0.0463,10.1391,30.5298,2.077,12.7423,6.3952,18.114,
 20.248,18.9507];
const G6_HUIYUAN:[f64;28]=[12.9774,9.6194,16.4558,5.5114,6.275,17.7959,9.4481,
 23.1693,6.871,11.1525,9.0003,16.0136,18.4529,9.4015,18.0082,12.4618,
 15.8523,11.1346,16.4142,0.0461,10.143,30.6442,2.1033,13.0316,6.3109,17.8512,
 20.2317,18.8804];
fn name_index(name:&str)->Result<usize,String>{
 NAMES.iter().position(|v|*v==name).ok_or_else(||format!("未知原版二十八宿 {name}"))
}
fn star(name:&str,lon:f64,ra:f64,decl:f64,lat:f64)->Result<Value,String>{
 let idx=name_index(name)?;
 let slon=lon.rem_euclid(360.);
 let signs=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio",
  "Sagittarius","Capricorn","Aquarius","Pisces"];
 Ok(json!({"id":IDS[idx],"name":name,"wuxing":ELEMENT[idx],"animal":ANIMAL[idx],
  "lon":slon,"ra":ra.rem_euclid(360.),"decl":decl,"lat":lat,
  "sign":signs[(slon/30.).floor() as usize],"signlon":slon%30.,
  "type":"Fixed Star","azimuth":0.,"altitudeTrue":0.,"altitudeAppa":0.,
  "lonspeed":0.,"latspeed":0.}))
}
fn adjusted_real_stars(swe:&EphemerisSession,jd:f64,year:i32,mode:i64,south:bool,
 sidereal:bool,geo_lon:f64,geo_lat:f64)->Result<Vec<Value>,String>{
 let flags=ephemeris::SWIEPH|ephemeris::SPEED|
    if sidereal{ephemeris::SIDEREAL}else{0};
 let tropical_offset=if sidereal{swe.apparent_ayanamsa(jd,flags)?}else{0.};
 let mut result=Vec::new();
 for i in 0..28{
  let (ecl,eq)=swe.flatlib_star_coordinates(jd,IDS[i],flags)?;
  // PerChart.relocateSouthObjects calls Object.relocate: longitude/sign
  // rotate, but the source star's equatorial RA and declination do not.
  let mut ra=eq[0];
  let lon=(ecl[0]+if south{180.}else{0.}).rem_euclid(360.);
  if mode==0{
   if NAMES[i]=="胃"{
    if year<=2000{ra=ra-0.000053625*(year as f64+2000.)-1.4175;}
    else{ra=ra-0.00003*(year as f64-2000.)-1.632;}
   }else if NAMES[i]=="鬼"{
    if year<=2000{ra=ra-0.000255*(year as f64+2000.)+0.7425;}
    else{ra=ra-0.0001725*(year as f64-2000.)-0.2775;}
   }
  }
  ra=if (90. ..270.).contains(&ra){ra-0.004}else{ra+0.004};
  let hor=swe.horizontal(jd,geo_lon,geo_lat,150.,(ecl[0]+tropical_offset).rem_euclid(360.),ecl[1]);
  let (mag,mag_name)=swe.fixstar_mag(IDS[i]).unwrap_or((0.,IDS[i].to_string()));
  let mut item=star(NAMES[i],lon,ra,eq[1],ecl[1])?;
  let fields=item.as_object_mut().unwrap();fields.remove("lonspeed");fields.remove("latspeed");
  fields.insert("azimuth".into(),json!(hor[0]));fields.insert("altitudeTrue".into(),json!(hor[1]));
  fields.insert("altitudeAppa".into(),json!(hor[2]));fields.insert("mag".into(),json!([mag,mag_name]));
  result.push(item);
 }
 result.sort_by(|a,b|a["ra"].as_f64().unwrap().total_cmp(&b["ra"].as_f64().unwrap()));
 Ok(result)
}
fn source_mode(q:&Value)->Result<i64,String>{
 let raw=q.get("doubingSu28").or_else(||q.get("su28Mode"));
 let mode=raw.and_then(|v|v.as_i64().or_else(||v.as_bool().map(i64::from)).or_else(||
  v.as_str().and_then(|s|match s.trim().to_ascii_lowercase().as_str(){
   "true"=>Some(1),"false"|""=>Some(0),s=>s.parse().ok()
  }))).unwrap_or(0);
 if !(0..=8).contains(&mode){return Err("原版二十八宿模式必须在0至8之间".into());}
 Ok(mode)
}
fn lichun_jd(swe:&EphemerisSession,year:i32,zone:f64)->Result<f64,String>{
 // YearJieQi seeds 立春 on local February 2 and applies Newton steps until
 // the source's 0.0003° stopping criterion. Keep historical civil BCE years.
 let astronomical=if year<0{year+1}else{year};
 let mut jd=ephemeris::julian_day(astronomical,2,2,0.,year>=1583)-zone/24.;
 for _ in 0..30{
  let sun=swe.planet_fresh(jd,0,ephemeris::SWIEPH|ephemeris::SPEED)?;
  if !sun[3].is_finite()||sun[3]<=0.{return Err("立春太阳速度无效".into());}
  let delta=(315.-sun[0]+180.).rem_euclid(360.)-180.;
  jd+=delta/sun[3];
  if delta.abs()<=0.0003{return Ok(jd);}
 }
 Err("立春迭代未收敛".into())
}
fn guo74(swe:&EphemerisSession,q:&Value,jd:f64,south:bool,real_stars:Option<&[Value]>)->Result<Vec<Value>,String>{
 let time=chart_parameters::chart_time(q)?;
 let mut year=time.year;
 let mut spring=lichun_jd(swe,year,time.zone_offset)?;
 if spring>jd{
  year-=1;
  if year==0{year=-1;}
  spring=lichun_jd(swe,year,time.zone_offset)?;
 }
 let flags=ephemeris::SWIEPH|ephemeris::SPEED;
 let alkaid=swe.fixed_star_fresh(spring,"Alkaid",flags|ephemeris::EQUATORIAL)?[0];
 let total: f64=GUO_WIDTHS.iter().sum();
 let mut ra=alkaid+38./total*360.;
 let mut stars=Vec::with_capacity(28);
 for index in (3..28).chain(0..3){
  let decl=if let Some(stars)=real_stars{
   // The source reuses the real birth-epoch star batch after visiting 立春.
   // The adjusted real-star mode's RA correction leaves declination intact.
   stars.iter().find(|star|star["id"]==IDS[index]).and_then(|star|star["decl"].as_f64())
    .ok_or("二十八宿距星缺少赤纬")?
  }else{
   swe.fixed_star_fresh(jd,IDS[index],flags|ephemeris::EQUATORIAL)?[1]
  };
  // Guo74 calls swisseph.cotrans([ra, decl, 1], 1), literally 1 degree.
  let eclip=swe.transform_coordinates(ra,decl,1.);
  // Source relocates the virtual stars only after assigning planets. Its
  // Object.relocate changes longitude/sign but leaves RA and decl unchanged.
  let lon=(eclip[0]+if south{180.}else{0.}).rem_euclid(360.);
  stars.push(star(NAMES[index],lon,ra,decl,eclip[1])?);
  ra=(ra+GUO_WIDTHS[index]/total*360.).rem_euclid(360.);
 }
 Ok(stars)
}
pub fn compute(q:&Value,chart:&mut Value)->Result<(),String>{
 let mode=source_mode(q)?;
 let year=chart_parameters::chart_time(q)?.year;
 let jd=chart["chart"]["date"]["jd"].as_f64().ok_or("缺少原版命盘真实出生JD")?;
 let sidereal=chart_parameters::is_sidereal(q);
 let (_,sid)=chart_parameters::ayanamsa(q);
 let moira_mode=SiderealMode{mode:255,
  t0:ephemeris::julian_day(1300,1,1,0.,true),ayan_t0:4.};
 // Mode 3's boundary offset uses a separate fixed Moira ayanamsa; raw
 // stars still use the actual chart's sidereal context.
 let moira_ayan=if mode==3{Some(EphemerisSession::new(Some(moira_mode))?.ayanamsa(jd))}else{None};
 let swe=EphemerisSession::new(if sidereal{Some(sid)}else{None})?;
 let south=crate::western_objects::source_truthy(q.get("southchart")) &&
  chart["chart"]["geo"]["lat"].as_f64().unwrap_or(0.)<0.;
 let geo_lat=chart["chart"]["geo"]["lat"].as_f64().ok_or("缺少实际纬度")?;
 let geo_lon=chart["chart"]["geo"]["lon"].as_f64().ok_or("缺少实际经度")?;
 let mut stars=match mode{
  0|5=>adjusted_real_stars(&swe,jd,year,mode,south,sidereal,geo_lon,geo_lat)?,
  1=>guo74(&swe,q,jd,south,None)?,
  2=>{
   let obliquity=swe.planet(jd,-1,0)?[0];
   qizheng_election_mansion::bounds(2,jd,obliquity,0.)?.into_iter()
    .map(|(lon,n)|star(&n,lon,lon,0.,0.)).collect::<Result<Vec<_>,_>>()?
  },
  3=>{
   // The Windows source uses its own 1300-01-01, 4° user ayan.
   let ayan=moira_ayan.unwrap();
   qizheng_election_mansion::bounds(3,jd,23.44,ayan)?.into_iter()
    .map(|(lon,n)|star(&n,lon,lon,0.,0.)).collect::<Result<Vec<_>,_>>()?
  },
  4=>{
   MOIRA_NAMES.iter().enumerate().map(|(i,n)|star(n,CURRENT[i],CURRENT[i],0.,0.))
    .collect::<Result<Vec<_>,_>>()?
  },
  6=>{
   let method=q["guolaoTuibianMethod"].as_str().unwrap_or("jiyuan");
   let (widths,anchor)=match method {
    "jiyuan"=>(G6_JIYUAN,195.9349872984375),
    "jintui"=>(G6_JINTUI,195.9934375),
    "huiyuan"=>(G6_HUIYUAN,195.956964619853),
    _=>return Err(format!("未知原版古法推变方法 {method}"))
   };
   let scale:f64=360./365.2575;
   let mut anchor=(anchor*scale).rem_euclid(360.);
   if crate::western_objects::source_truthy(q.get("guolaoGufaPrecess")) {
    anchor=(anchor+(year as f64-1280.)*(50.29/3600.)).rem_euclid(360.);
   }
   let mut cum=0.;
   let mut out=Vec::new();
   for (i,n) in NAMES.iter().enumerate(){
    let lon=(anchor+cum).rem_euclid(360.);
    out.push(star(n,lon,lon,0.,0.)?);
    cum+=widths[i]*scale;
   }
   out
  },
  7=>{
   let scale=360./365.2575;
   let mut cumulative=[0.0_f64;28];
   for i in 1..28{cumulative[i]=cumulative[i-1]+YUANMING_WIDTHS[i-1];}
   let anchor=q["guolaoEqTropicalAnchor"]=="chunfen";
   let offset=if anchor{
    (0.-(cumulative[13]+2.3)*scale).rem_euclid(360.)
   }else{(270.-cumulative[8]*scale).rem_euclid(360.)};
   NAMES.iter().enumerate().map(|(i,n)|{
    let ra=(cumulative[i]*scale+offset).rem_euclid(360.);
    star(n,ra,ra,0.,0.)
   }).collect::<Result<Vec<_>,_>>()?
  },
  8=>{
   let base=adjusted_real_stars(&swe,jd,year,5,south,sidereal,geo_lon,geo_lat)?;
   let ra=|id:&str|->Result<f64,String>{
    base.iter().find(|s|s["id"]==id).and_then(|s|s["ra"].as_f64())
     .ok_or_else(||format!("真实二十八宿距星 {id} 缺少赤经"))
   };
   let scale=360./365.2575;
   let offset=if q["guolaoEqTropicalAnchor"]=="chunfen" {
    let anchor=(ra("Alpheratz")?+2.3*scale).rem_euclid(360.);
    (0.-anchor).rem_euclid(360.)
   }else{(270.-ra("Dabih")?).rem_euclid(360.)};
   let mut out=Vec::new();
   for item in base{
    let name=item["name"].as_str().ok_or("原版距星缺中文宿名")?;
    let adjusted=(item["ra"].as_f64().unwrap()+offset).rem_euclid(360.);
    out.push(star(name,adjusted,adjusted,0.,0.)?);
   }
   out
  },
  _=>return Err(format!("不支持原版二十八宿模式 {mode}"))
 };
 let bylon=matches!(mode,2|3|4|6);
 let axis=if bylon{"lon"}else{"ra"};
 stars.sort_by(|a,b|a[axis].as_f64().unwrap().total_cmp(&b[axis].as_f64().unwrap()));
 if stars.len()!=28{return Err("原版二十八宿星界不是28条".into());}
 let keys=stars.iter().map(|star|(star[axis].as_f64().unwrap(),star["name"].as_str().unwrap().to_string()))
  .collect::<Vec<_>>();
 if let Some(objects)=chart["chart"]["objects"].as_array_mut(){
  for obj in objects{
   // PerChart.setPlanetSu28 operates only on LIST_ALL_POINTS, excluding
   // the three derived midpoint objects even when they have an RA.
   if !matches!(obj["id"].as_str(),Some("Sun"|"Moon"|"Mercury"|"Venus"|"Mars"|
    "Jupiter"|"Saturn"|"Uranus"|"Neptune"|"Pluto"|"Chiron"|"North Node"|
    "South Node"|"Syzygy"|"Pars Fortuna"|"Dark Moon"|"Purple Clouds"|"Pholus"|
    "Ceres"|"Pallas"|"Juno"|"Vesta"|"Intp_Apog"|"Intp_Perg"|"MC"|"IC"|"Asc"|"Desc")){
    if let Some(fields)=obj.as_object_mut(){fields.remove("su28");}
    continue;
   }
   if let Some(value)=obj[axis].as_f64(){
    obj["su28"]=json!(qizheng_election_mansion::mansion(&keys,value)?);
   }
  }
 }
 let signs=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio",
  "Sagittarius","Capricorn","Aquarius","Pisces"];
 chart["chart"]["signsRA"]=json!(signs.iter().enumerate().map(|(i,id)|
  json!({"id":id,"ra":i as f64*30.,"decl":0})).collect::<Vec<_>>());
 // PerChart exposes the adjusted real-star list regardless of the chosen
 // mansion school. It is separate from fixedStarSu28 for nonzero modes.
 let adjusted=if mode==0{stars.clone()}else{adjusted_real_stars(&swe,jd,year,0,south,sidereal,geo_lon,geo_lat)?};
 // getVirtualFixedStarSu28 computes Guo74 for every school, independent of
 // the boundaries used for assigning planets in fixedStarSu28.
 let mut virtual_stars=if mode==1{stars.clone()}else{
  guo74(&swe,q,jd,south,swe.reference_fast().then_some(adjusted.as_slice()))?
 };
 chart["chart"]["su28Adjust"]=json!(adjusted);
 virtual_stars.sort_by(|a,b|a["ra"].as_f64().unwrap().total_cmp(&b["ra"].as_f64().unwrap()));
 chart["chart"]["su28Virtual"]=json!(virtual_stars);
 if mode==1{
  // 原版 Guo74.virtualSu28 stores 房's initial RA as eastRa; the
  // special zodiac ring is rotated relative to this anchor.
  let east=stars.iter().find(|s|s["name"]=="房").and_then(|s|s["ra"].as_f64())
   .ok_or("斗柄盘缺少房宿赤经")?;
  chart["chart"]["signsRaDoubingSu28"]=json!(signs.iter().enumerate().map(|(i,id)|
   json!({"id":id,"ra":(east-225.+i as f64*30.).rem_euclid(360.),"decl":0}))
   .collect::<Vec<_>>());
 }else{chart["chart"]["signsRaDoubingSu28"]=json!([]);}
 chart["chart"]["fixedStarSu28"]=json!(stars);
 chart["chart"]["displayCoord"]=json!(if bylon{"ecliptic"}else{"equatorial"});
 chart["params"]["doubingSu28"]=json!(mode);
 Ok(())
}
