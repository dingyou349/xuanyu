//! Windows astrostudy/pd_release.py & perpredict.py:592-754
//! Release is an independent PD framework, with an aphetic selected
//! significator, seven-planet anareta rays and a mandatory disclaimer.
//! Never infer a human lifespan from these historical direction arcs.
#[path = "astro_primary_release_dignity.rs"]
mod dignity;
use super::{norm,pd_anniversary_date,projection_engine,Point,FLAGS};
use crate::{astro_engine, astro_predictive_original};
use horosa_ephe as ephemeris;
use horosa_ephe::chart_parameters;
use serde_json::{json,Value};

pub(super) const DISCLAIMER:&str="释放框架(hyleg-anareta)为古典寿限技术的还原:仅展示定向弧与对应年龄。寿命计算是历史技术,各家规则分歧极大,不应据以预测真实寿命。";
const APHETIC_HOUSES:[usize;5]=[1,10,11,7,9];
const SEVEN:[&str;7]=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];

fn house_of(lon:f64,cusps:&[f64;12])->usize{
    for i in 0..12 {
        let a=norm(cusps[i]);
        let b=norm(cusps[(i+1)%12]);
        let mut span=norm(b-a);
        if span<=0. {span=360.;}
        if norm(lon-a)<span {return i+1;}
    }
    1
}
fn select_hyleg(candidates:&[(&str,f64)],cusps:&[f64;12],day:bool)
    ->(Option<Point>,Vec<Value>){
    let order=if day{
        ["Sun","Moon","Asc","Pars Fortuna","Syzygy"]
    }else{
        ["Moon","Sun","Asc","Pars Fortuna","Syzygy"]
    };
    let mut trail=Vec::new();
    let mut selected:Option<Point>=None;
    for name in order {
        let Some(&(_,lon))=candidates.iter().find(|(id,_)|*id==name)
            else{continue};
        let house=house_of(lon,cusps);
        let acceptable=APHETIC_HOUSES.contains(&house);
        let chosen=acceptable&&selected.is_none();
        trail.push(json!({"name":name,"lon":(lon*1e4).round()/1e4,
            "house":house,"aphetic":acceptable,"chosen":chosen}));
        if chosen {
            selected=Some(Point{name:format!("N_{name}_0"),body:name.into(),
                lon,lat:0.,is_angle:name=="Asc"});
        }
    }
    // Original pd_release.select_hyleg fallback: candidate[0] if no
    // aphetic house is found (normally unreachable with a proper Asc).
    if selected.is_none()&&!trail.is_empty(){
        trail[0]["chosen"]=json!(true);
        let name=trail[0]["name"].as_str().unwrap_or("Asc");
        selected=Some(Point{name:format!("N_{name}_0"),body:name.into(),
            lon:trail[0]["lon"].as_f64().unwrap_or(0.),lat:0.,is_angle:name=="Asc"});
    }
    (selected,trail)
}
fn anareta_promissors(points:&[Point],aspects:&[(f64,String)])->Vec<Point>{
    let mut out=Vec::new();
    for point in points {
        let mal=point.body=="Mars"||point.body=="Saturn";
        for (asp,_) in aspects {
            if !mal&&*asp!=90.0&&*asp!=180.0 {continue;}
            if *asp==0.0 {
                out.push(point.clone());
            }else if *asp==180.0 {
                out.push(Point{name:format!("N_{}_180",point.body),
                    body:point.body.clone(),lon:norm(point.lon+180.),
                    lat:0.,is_angle:false});
            }else {
                for (prefix,lon) in [("D",point.lon+*asp),("S",point.lon-*asp)]{
                    out.push(Point{name:format!("{prefix}_{}_{:.0}",point.body,asp.trunc()),
                        body:point.body.clone(),lon:norm(lon),lat:0.,is_angle:false});
                }
            }
        }
    }
    out
}
fn frame_code(q:&Value)->Result<u8,String>{
    Ok(match q["pdFrame"].as_str().unwrap_or("alcabitius"){
      "alcabitius"=>b'B',"placidus"=>b'P',"regiomontanus"=>b'R',
      "campanus"=>b'C',"topocentric"=>b'T',"meridian"|"equal_hour_circle"=>b'X',
      "porphyry"=>b'O',"equal"=>b'A',"wholesign"=>b'W',"morinus"=>b'M',
      "koch"=>b'K',
      other=>return Err(format!("释放主限定局 {other} 宫制没有原版映射")),
    })
}
pub(super) fn compute_release(q:&Value)->Result<Value,String>{
    let lat=chart_parameters::coordinate(q.get("lat").or_else(||q.get("latitude")),0.,90.)?;
    let southern=lat<0.&&crate::western_objects::source_truthy(q.get("southchart"));
    let mut physical_q=q.clone();
    if southern {physical_q["southchart"]=json!(false);}
    let natal=astro_engine::compute_western_chart(&physical_q)?;
    let objects=natal["chart"]["objects"].as_array()
        .ok_or("释放框架缺少原生本命星体")?;
    let get=|id:&str|->Option<(f64,f64)>{
        objects.iter().find(|o|o["id"]==id)
            .and_then(|o|o["lon"].as_f64().map(|lon|
                (lon,o["lat"].as_f64().unwrap_or(0.))))
    };
    let lon=chart_parameters::coordinate(q.get("lon").or_else(||q.get("longitude")),0.,180.)?;
    let time=chart_parameters::chart_time(q)?;
    let years=chart_parameters::number(q.get("pdYears")).unwrap_or(100.);
    if !(0.1..=3000.).contains(&years){return Err("释放主限年数必须在0.1至3000之间".into());}
    let aspects=super::parse_aspects(q)?;
    // Independent prenatal syzygy calculation occurs before EphemerisSession
    // lock; source permits absence when no valid natal syzygy can be found.
    let syzygy=astro_predictive_original::calculate("prenatal_syzygy",&physical_q)
        .ok().and_then(|v|v["hylegDegree"].as_f64());
    // The original select_hyleg reads sidereal natal bodies, but
    // _polarSafeHousesEx produces geographic (tropical) cusps and RAMC.
    // Maintain that distinction and apply the selected sidereal mode to
    // solar time keys only, never to tropical reference house cusps.
    let sidereal=chart_parameters::is_sidereal(q);
    let (_,mode)=chart_parameters::ayanamsa(q);
    let ep=ephemeris::EphemerisSession::new(if sidereal{Some(mode)}else{None})?;
    let eps=ep.planet(time.jd,-1,FLAGS)?[1];
    let placidus=ep.houses(time.jd,lat,lon,b'P',0)?.angles;
    let armc=norm(placidus[2]);
    let frame=frame_code(q)?;
    let houses=super::original_polar_safe_houses(&ep,time.jd,lat,lon,frame)?;
    let cusps: [f64;12]=houses.cusps;
    let day=natal["isDiurnal"].as_bool().unwrap_or(true);
    let mut candidates=Vec::new();
    for name in ["Sun","Moon","Asc","Pars Fortuna"]{
        if let Some((longitude,_))=get(name){
            candidates.push((name,longitude));
        }
    }
    if let Some(x)=syzygy{candidates.push(("Syzygy",x));}
    let (mut hyleg,trail)=select_hyleg(&candidates,&cusps,day);
    let mut proms=Vec::new();
    for name in SEVEN{
        let (longitude,latitude)=get(name).ok_or(
            format!("释放主限原版七政对象 {name} 缺失"))?;
        proms.push(Point{name:format!("N_{name}_0"),body:name.into(),
            lon:longitude,lat:latitude,is_angle:false});
    }
    // Alcocoden identifies essential dignity/aspects from the *natal*
    // seven-planet longitudes, never their 90°/180° Anareta rays. In the
    // original, anareta_promissors and the natal chart are separate data.
    let seven_lons=proms.iter().map(|p|(p.body.clone(),p.lon)).collect::<Vec<_>>();
    let proms=anareta_promissors(&proms,&aspects);
    // The original release framework treats Field Plane as zodiacal here:
    // it uses zero latitude and emits Z, even though ordinary Field Plane
    // has its own aspect-direction geometry.
    let pdtype=q["pdtype"].as_i64().unwrap_or(0);
    let is_zodiacal=matches!(pdtype,0|4);
    let projection=q["pdProjection"].as_str().unwrap_or("ptolemy");
    // Original getPrimaryDirectionRelease maps unknown and non-closed
    // projections onto Placidus; Ptolemy uses the same Placidus closure.
    let method=if ["placidus","regiomontanus","campanus","topocentric",
        "placidus_under_pole","zodiacal","ra_direct"].contains(&projection) {
        projection
    }else{"placidus"};
    let Some(mut sig)=hyleg.take() else{
        return Err("释放主限缺少原版 Hyleg 有效候选，拒绝生成伪造事件".into());
    };
    if !is_zodiacal&&sig.body!="Asc"&&sig.body!="Syzygy"{
        sig.lat=get(&sig.body).map(|x|x.1).unwrap_or(0.);
    }
    let mut arcs=Vec::<(f64,String,String,String)>::new();
    for pt in &proms{
        if pt.body==sig.body {continue;}
        let mut point=pt.clone();
        if is_zodiacal{point.lat=0.;}
        let Some(arc)=projection_engine::release_arc(
            &ep,&point,&sig,armc,lat,eps,method,is_zodiacal)
        else{continue};
        if !arc.is_finite()||arc.abs()<1e-9||arc.abs()>years{continue;}
        arcs.push((arc,pt.name.clone(),sig.name.clone(),
            if is_zodiacal{"Z"}else{"M"}.into()));
    }
    arcs.sort_by(|a,b|a.0.abs().total_cmp(&b.0.abs())
        .then(a.0.total_cmp(&b.0)).then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2)));
    let time_key=ephemeris::primary_time_key::PrimaryTimeKey::from_options(&ep,time.jd,lat,lon,q)?;
    let rows=arcs.into_iter().map(|(arc,prom,sig,cat)|->Result<Value,String>{
        let age=time_key.years_of_arc(arc)?;
        let (_,date)=pd_anniversary_date(&ep,time.jd,age,time.zone_offset,
            ephemeris::civil_calendar::primary_year_days_option(q.get("pdYearDays")));
        Ok(json!([arc,prom,sig,cat,date]))
    }).collect::<Result<Vec<_>,String>>()?;
    let label_turn=if southern{180.}else{0.};
    let hhouse=house_of(sig.lon,&cusps);
    let display_hyleg_lon=norm(sig.lon+label_turn);
    let display_seven_lons=if southern{seven_lons.iter().map(|(name,lon)|(name.clone(),norm(*lon+label_turn))).collect()}else{seven_lons.clone()};
    let alcocoden=dignity::identify(display_hyleg_lon,&display_seven_lons,q,day)?;
    let mut display_trail=trail.clone();
    if southern {
        for item in &mut display_trail {
            if let Some(lon)=item["lon"].as_f64(){item["lon"]=json!(norm(lon+label_turn));}
        }
    }
    let hyleg_info=json!({"name":sig.body,"lon":display_hyleg_lon,
        "house":hhouse,"sect":if day{"diurnal"}else{"nocturnal"}});
    Ok(json!({
        "pdlist":rows,"count":rows.len(),"projection":projection,
        "pdFramework":"release","pdtype":pdtype,
        "zodiacal":if sidereal{"Sidereal"}else{"Tropical"},
        "siderealAyanamsa":if sidereal{Some(chart_parameters::ayanamsa(q).0)}else{None},
        "pdReleaseInfo":{
            "hyleg":hyleg_info,"candidates":display_trail,
            "anaretaCount":proms.len(),"priority":APHETIC_HOUSES,
            "alcocoden":alcocoden,"disclaimer":DISCLAIMER
        },
        "limitations":[
          "Alcocoden default original dignities and aspect scores verified on source function; nondefault faces variants require further complete golden coverage",
          "No complete independent Windows perpredict full birth-record pdReleaseInfo/row matrix; source AST hyleg, anareta functions verified",
          "Traditional technique for historical analysis only; no lifespan estimates"
        ]
    }))
}

#[cfg(test)]
mod release_source_goldens {
 use super::*;
 #[test]
 fn v314_release_rows_and_info_match_source_matrix(){
  fn compare(got:&Value,want:&Value,path:&str,differences:&mut Vec<String>){
   match (got,want){
    (Value::Number(a),Value::Number(b))=>if (a.as_f64().unwrap()-b.as_f64().unwrap()).abs()>=1e-7{differences.push(format!("{path}: {got} != {want}"));},
    (Value::Array(a),Value::Array(b))=>{if a.len()!=b.len(){differences.push(format!("{path}: length {} != {}",a.len(),b.len()));}for(i,(x,y))in a.iter().zip(b).enumerate(){compare(x,y,&format!("{path}[{i}]"),differences);}},
    (Value::Object(a),Value::Object(b))=>{for key in a.keys().filter(|key|!b.contains_key(*key)){differences.push(format!("{path}.{key}: unexpected"));}for(key,value)in b{match a.get(key){Some(x)=>compare(x,value,&format!("{path}.{key}"),differences),None=>differences.push(format!("{path}.{key}: missing"))}}},
    _ if got!=want=>differences.push(format!("{path}: {got} != {want}")),_=>{}
   }
  }
  let fixture:Value=serde_json::from_str(include_str!("../test-data/release-v314.json")).unwrap();
  let mut differences=Vec::new();
  for case in fixture["cases"].as_array().unwrap(){
   let name=case["name"].as_str().unwrap();
   let actual=compute_release(&case["params"]).unwrap_or_else(|e|panic!("{name}: {e}"));
   compare(&actual["pdlist"],&case["rows"],&format!("{name}.rows"),&mut differences);
   compare(&actual["pdReleaseInfo"],&case["info"],&format!("{name}.info"),&mut differences);
  }
  assert!(differences.is_empty(),"{} differences; first 40: {}",differences.len(),differences.iter().take(40).cloned().collect::<Vec<_>>().join("; "));
 }
 #[test]
 fn full_release_rows_and_info_match_reference_option_matrix(){
    fn compare(got:&Value,want:&Value,path:&str){
      match (got,want){
        (Value::Number(a),Value::Number(b))=>assert!(
          (a.as_f64().unwrap()-b.as_f64().unwrap()).abs()<1e-7,
          "{path}: got {got}, expected {want}"),
        (Value::Array(a),Value::Array(b))=>{
          assert_eq!(a.len(),b.len(),"{path}: array length");
          for (i,(x,y)) in a.iter().zip(b).enumerate(){compare(x,y,&format!("{path}[{i}]"));}
        },
        (Value::Object(a),Value::Object(b))=>{
          assert_eq!(a.len(),b.len(),"{path}: keys got {a:?}, want {b:?}");
          for (key,value) in b {compare(a.get(key).unwrap_or(&Value::Null),value,&format!("{path}.{key}"));}
        },
        _=>assert_eq!(got,want,"{path}"),
      }
    }
    let cases:Value=serde_json::from_str(include_str!("../test-data/release-options-v312.json")).unwrap();
    let v313:Value=serde_json::from_str(include_str!("../test-data/release-topocentric-v313.json")).unwrap();
    for case in cases.as_array().unwrap(){
      let name=case["name"].as_str().unwrap();
      let actual=compute_release(&case["params"]).expect(name);
      let newer=v313["cases"].as_array().unwrap().iter().find(|item|item["name"]==name);
      // The installed 3.13 Topocentric pole is signed; retain the older
      // source metadata oracle but use the new version's independently
      // captured event rows for those exact same requests.
      if case["params"]["pdProjection"]=="topocentric" {
         let newer=newer.expect("missing 3.13 Topocentric reference");
         assert_eq!(case["params"],newer["params"],"{name} request changed");
         compare(&actual["pdlist"],&newer["rows"],&format!("{name}.rows"));
      }else{
         compare(&actual["pdlist"],&case["rows"],&format!("{name}.rows"));
      }
      compare(&actual["pdReleaseInfo"],&case["info"],&format!("{name}.info"));
    }
 }
 #[test]
 fn authentic_windows_pd_release_selector_house_and_sect_oracles(){
    let cusps=std::array::from_fn(|i|i as f64*30.);
    assert_eq!(house_of(0.,&cusps),1);
    assert_eq!(house_of(29.999,&cusps),1);
    assert_eq!(house_of(30.,&cusps),2);
    assert_eq!(house_of(359.9,&cusps),12);
    let fixtures=[
      (true,vec![("Sun",45.),("Moon",275.),("Asc",5.)],
       "Moon",10,"Sun",2),
      (true,vec![("Sun",45.),("Moon",75.),("Asc",5.)],
       "Asc",1,"Sun",2),
      (false,vec![("Sun",275.),("Moon",280.),("Asc",5.)],
       "Moon",10,"Moon",10),
    ];
    for (day,pts,expect_name,expect_house,first,first_house) in fixtures {
      let (hyleg,candidates)=select_hyleg(&pts,&cusps,day);
      assert_eq!(hyleg.unwrap().body,expect_name);
      assert_eq!(candidates[0]["name"],first);
      assert_eq!(candidates[0]["house"],first_house);
      assert!(candidates.iter().any(|c|c["name"]==expect_name
          && c["house"]==expect_house && c["chosen"]==true));
      assert_eq!(candidates.iter().filter(|c|c["chosen"]==true).count(),1);
    }
 }
 #[test]
 fn authentic_original_anareta_promissor_names_positions_and_latitudes(){
    // Golden directly executed from Windows pd_release.py AST, as ordered
    // in SOURCE_PROM: 8 Saturn, 3 Venus, 8 Mars (19 total).
    let planets=[
      Point{name:"N_Saturn_0".into(),body:"Saturn".into(),lon:10.,lat:1.,is_angle:false},
      Point{name:"N_Venus_0".into(),body:"Venus".into(),lon:100.,lat:-1.,is_angle:false},
      Point{name:"N_Mars_0".into(),body:"Mars".into(),lon:230.,lat:2.,is_angle:false}
    ];
    let aspects=super::super::parse_aspects(&json!({"pdaspects":[0,60,90,120,180]})).unwrap();
    let rows=anareta_promissors(&planets,&aspects);
    assert_eq!(rows.len(),19);
    let gold=[
      ("N_Saturn_0",10.,1.),("D_Saturn_60",70.,0.),("S_Saturn_60",310.,0.),
      ("D_Saturn_90",100.,0.),("S_Saturn_90",280.,0.),
      ("D_Saturn_120",130.,0.),("S_Saturn_120",250.,0.),
      ("N_Saturn_180",190.,0.),
      ("D_Venus_90",190.,0.),("S_Venus_90",10.,0.),("N_Venus_180",280.,0.),
      ("N_Mars_0",230.,2.),("D_Mars_60",290.,0.),("S_Mars_60",170.,0.),
      ("D_Mars_90",320.,0.),("S_Mars_90",140.,0.),
      ("D_Mars_120",350.,0.),("S_Mars_120",110.,0.),("N_Mars_180",50.,0.)
    ];
    for (point,(id,longitude,latitude)) in rows.iter().zip(gold){
      assert_eq!(point.name,id);
      assert!((point.lon-longitude).abs()<1e-12,"{id}");
      assert!((point.lat-latitude).abs()<1e-12,"{id}");
    }
 }
 #[test]
 fn releases_are_genuine_natal_anareta_to_single_hyleg_with_metadata(){
    let mut q=json!({"date":"1990/03/15","time":"12:30:00",
      "zone":"+08:00","lat":"39N54","lon":"116E28",
      "pdFramework":"release","pdProjection":"ptolemy","pdFrame":"alcabitius",
      "pdTimeKey":"Ptolemy","pdtype":0,"pdYears":100,
      "pdaspects":[0,60,90,120,180]});
    let result=super::super::compute(&q).unwrap();
    let info=&result["pdReleaseInfo"];
    let target=info["hyleg"]["name"].as_str().unwrap();
    let rows=result["pdlist"].as_array().unwrap();
    assert!(!rows.is_empty(),"release original birth fixture produced no arcs");
    assert!(APHETIC_HOUSES.contains(&(info["hyleg"]["house"].as_u64().unwrap() as usize)));
    assert_eq!(info["anaretaCount"],json!(31)); // 2 malefics × 8 + five others × 3
    assert!(info["disclaimer"].as_str().unwrap().contains("不应据以预测真实寿命"));
    for row in rows{
      assert_eq!(row[2],format!("N_{target}_0"));
      assert_eq!(row[3],"Z");
      assert!(row[1].as_str().unwrap().starts_with("N_")
          ||row[1].as_str().unwrap().starts_with("D_")
          ||row[1].as_str().unwrap().starts_with("S_"));
      assert_eq!(row.as_array().unwrap().len(),5);
      assert!(row[0].as_f64().unwrap().abs()<=100.);
    }
    q["time"]=json!("23:30:00");
    let night=super::super::compute(&q).unwrap();
    assert_eq!(night["pdReleaseInfo"]["candidates"][0]["name"],"Moon");
    q["pdtype"]=json!(1);
    let worldly=super::super::compute(&q).unwrap();
    assert_eq!(worldly["pdlist"][0][3],"M");
    assert_ne!(worldly["pdlist"],night["pdlist"]);
 }
 fn assert_v313_release_rows(fixture:&Value){
    let actual=super::super::compute(&fixture["params"]).unwrap();
    assert_eq!(actual["pdtype"],fixture["params"]["pdtype"]);
    let expected=fixture["rows"].as_array().unwrap();
    let got=actual["pdlist"].as_array().unwrap();
    assert_eq!(got.len(),expected.len(),"release event count");
    for (i,(actual,expected)) in got.iter().zip(expected).enumerate(){
       let a=actual.as_array().unwrap();
       let e=expected.as_array().unwrap();
       assert_eq!(a.len(),e.len(),"row {i} width");
       assert!((a[0].as_f64().unwrap()-e[0].as_f64().unwrap()).abs()<1e-7,
          "row {i} arc: actual {}, reference {}",a[0],e[0]);
       assert_eq!(&a[1..],&e[1..],"row {i}");
    }
 }
 #[test]
 fn field_plane_release_matches_installed_v313_rows(){
    let fixture:Value=serde_json::from_str(include_str!("../test-data/release-field-plane-v313.json")).unwrap();
    assert_v313_release_rows(&fixture);
 }
 #[test]
 fn topocentric_release_western_hyleg_matches_installed_v313_rows(){
    let fixture:Value=serde_json::from_str(include_str!("../test-data/release-topocentric-v313.json")).unwrap();
    for case in fixture["cases"].as_array().unwrap(){assert_v313_release_rows(case);}
 }
 #[test]
 fn alcocoden_uses_the_true_natal_seven_not_anareta_aspect_rays(){
   let q=json!({"date":"1990/03/15","time":"12:30:00",
     "zone":"+08:00","lat":"39N54","lon":"116E28",
     "pdFramework":"release","pdProjection":"ptolemy","pdYears":100,
     "pdaspects":[0,60,90,120,180]});
   let full=super::super::compute(&q).unwrap();
   let mut subset=q.clone();
   // Source release uses the same natal planet dictionary for Alcocoden;
   // deleting P rays must not shift Venus/Moon/Mercury by +90 degrees.
   subset["pdaspects"]=json!([90,180]);
   let reduced=super::super::compute(&subset).unwrap();
   assert_ne!(full["pdReleaseInfo"]["anaretaCount"],
      reduced["pdReleaseInfo"]["anaretaCount"]);
   assert_eq!(full["pdReleaseInfo"]["hyleg"],
      reduced["pdReleaseInfo"]["hyleg"]);
   assert_eq!(full["pdReleaseInfo"]["alcocoden"],
      reduced["pdReleaseInfo"]["alcocoden"],
      "Alcocoden must not depend on Anareta rays");
 }
 #[test]
 fn release_is_independent_of_ordinary_direction_switches(){
    let q=json!({"date":"1990/03/15","time":"12:30:00",
       "zone":"+08:00","lat":"39N54","lon":"116E28",
       "pdFramework":"release","pdProjection":"ptolemy","pdYears":100});
    let a=super::super::compute(&q).unwrap();
    let mut b=q.clone();
    b["pdDirect"]=json!(0);b["pdConverse"]=json!(0);
    b["pdParallel"]=json!(1);b["pdTerms"]=json!(1);
    b["pdAntiscia"]=json!(1);
    assert_eq!(a["pdlist"],super::super::compute(&b).unwrap()["pdlist"]);
    assert!(a["pdlist"].as_array().is_some_and(|r|!r.is_empty()));
 }
}
