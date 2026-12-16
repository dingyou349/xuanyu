//! Independent Windows Python 3.11 original astrostudy.astroextra source
//! source functions run with installed flatlib-ctrad2 / pyswisseph 2.10.3.2.
use super::*;
use super::original_derived_source::{harmonic,draconic,relocation,score_relative};
use serde_json::json;
#[path = "astro_current_derived_fixture.rs"]
mod current_derived_fixture;
#[path = "western_v315_fixture.rs"]
mod v315_fixture;

fn v315_relations(group: &str, index: usize, id: &Value, method: &Value,
                  request: &Value, source_request: &Value) -> &'static Value {
 let row=&v315_fixture::data()["derived"][group][index];
 assert_eq!(row["index"], index);
 assert_eq!(&row["id"], id);
 assert_eq!(&row["method"], method);
 assert_eq!(&row["request"], request);
 assert_eq!(&row["sourceRequest"], source_request);
 assert!(row["declParallel"].is_object());
 &row["declParallel"]
}
fn check_historical_contact_rows(actual:&Value,source:&Value,tolerance:f64){
 let lhs=actual.as_array().expect("native contact array");
 let rhs=source.as_array().expect("independent source array");
 let mut actual=lhs.iter();
 for b in rhs {
  let a=actual.find(|row|row[0]==b[0] && row[1]==b[1])
   .unwrap_or_else(||panic!("missing historical contact {b} in {lhs:?}"));
  assert!((a[2].as_f64().unwrap()-b[2].as_f64().unwrap()).abs()<tolerance,
   "independent source longitude orb {:.12} vs {:.12}",
   a[2].as_f64().unwrap(),b[2].as_f64().unwrap());
 }
}

fn radix()->Value{json!({"date":"2000/01/01","time":"12:00:00",
 "zone":"+08:00","lat":"39N54","lon":"116E24","hsys":3,"harmonic":9,"orb":2.0})}

#[test]
fn divisional_fixed_stars_follow_the_original_warm_phasis_path() {
    // In the original year-zero chart13 the warm Mercury/Saturn searches
    // are skipped, so the adjacent planet file remains active at the first
    // fixed-star read. All five warm lookups returned None in the reference.
    xuanyu_ephe::with_reference_ephemeris_request(xuanyu_ephe::ReferenceEphemerisPolicy::Fast, || {
        let session = xuanyu_ephe::EphemerisSession::new(None)?;
        for body in ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"] {
            assert_eq!(session.cached_phasis_event(body, 1721057.6666666667, 116.4, 39.9, || None), None);
        }
        drop(session);
        let result = original_derived_source::chart13(&json!({
            "date": "0000/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 0,
            "_sourcePerChartCalendar": true, "predictive": false
        }))?;
        let star = &result["chart"]["chart"]["fixedStars"][0];
        assert_eq!(star["id"], "Algenib");
        assert_eq!(star["lon"].as_f64(), Some(341.40155419085744));
        assert_eq!(star["lat"].as_f64(), Some(12.562667439318218));
        Ok(())
    }).unwrap();
}

#[test]
fn derived_v314_coordinates_and_declination_relations_match_reference(){
 let fixture:Value=serde_json::from_str(include_str!("../test-data/derived-v314.json")).unwrap();
 for (index,case) in fixture["cases"].as_array().unwrap().iter().enumerate(){
  let id=case["id"].as_str().unwrap();
  let natal=crate::astro_engine::compute_western_chart(&case["request"]).unwrap();
  let natal_lots=natal["lots"].as_array().unwrap();
  for expected in case["natalLots"].as_array().unwrap(){
   let got=natal_lots.iter().find(|lot|lot["id"]==expected["id"])
    .unwrap_or_else(||panic!("{id}: missing natal lot {}",expected["id"]));
   let a=got["lon"].as_f64().unwrap();let e=expected["lon"].as_f64().unwrap();
   assert!((a-e).abs()<0.0003,"{id}: natal {} longitude: {a} vs {e}",expected["id"]);
  }
  let result=match case["method"].as_str().unwrap(){
   "harmonic"=>harmonic(&case["request"]),"draconic"=>draconic(&case["request"]),
   "chart12"=>original_derived_source::chart12(&case["request"]),
   "chart13"=>original_derived_source::chart13(&case["request"]),
   method=>panic!("unknown method {method}")
  }.unwrap_or_else(|error|panic!("{id}: {error}"));
  let actual=&result["chart"];
  assert_eq!(actual["chart"]["isDiurnal"],case["isDiurnal"],"{id}: natal sect");
  let objects=actual["chart"]["objects"].as_array().unwrap();
  for expected in case["objects"].as_array().unwrap(){
   let name=expected["id"].as_str().unwrap();
   let got=objects.iter().find(|object|object["id"]==name)
    .unwrap_or_else(||panic!("{id}: missing {name}"));
   for key in ["lon","lat","ra","decl"]{
    match (got[key].as_f64(),expected[key].as_f64()){
     (Some(a),Some(e))=>assert!((a-e).abs()<0.0003,"{id}: {name} {key}: {a} vs {e}"),
     (None,None)=>{},_=>panic!("{id}: {name} {key}: {} vs {}",got[key],expected[key])
    }
   }
   assert_eq!(got["su28"],expected["su28"],"{id}: {name} mansion");
   for key in ["aboveHorizon","hayyiz"]{
    if !expected[key].is_null(){assert_eq!(got[key],expected[key],"{id}: {name} {key}");}
   }
  }
  let actual_stars=actual["chart"]["fixedStarSu28"].as_array().unwrap();
  let expected_stars=case["mansionStars"].as_array().unwrap();
  assert_eq!(actual_stars.len(),expected_stars.len(),"{id}: mansion star count");
  for (got,expected) in actual_stars.iter().zip(expected_stars){
   assert_eq!(got["id"],expected["id"],"{id}: mansion star order");
   for key in ["lon","lat","ra","decl","azimuth","altitudeTrue"]{
    let a=got[key].as_f64().unwrap();let e=expected[key].as_f64().unwrap();
    assert!((a-e).abs()<0.0003,"{id}: {} {key}: {a} vs {e}",expected["id"]);
   }
  }
  let lots=actual["lots"].as_array().unwrap();
  for expected in case["lots"].as_array().unwrap(){
   let got=lots.iter().find(|lot|lot["id"]==expected["id"])
    .unwrap_or_else(||panic!("{id}: missing lot {}",expected["id"]));
   let a=got["lon"].as_f64().unwrap();let e=expected["lon"].as_f64().unwrap();
   assert!((a-e).abs()<0.0003,"{id}: {} longitude: {a} vs {e}",expected["id"]);
  }
  let expected=v315_relations("derived314",index,&case["id"],&case["method"],&case["request"],&case["request"]);
  assert_eq!(expected["contraParallel"],case["declParallel"]["contraParallel"],"{id}: recorded contraparallels");
  assert_eq!(&actual["declParallel"],expected,"{id}: declination relations");
 }
}
fn check(actual:&Value,id:&str,original_natal:f64,original_derived:f64){
 let x=actual["positions"].as_array().unwrap().iter().find(|v|v["id"]==id).unwrap();
 assert!((x["natalLon"].as_f64().unwrap()-original_natal).abs()<0.0001,
  "{id} independently calculated natal longitude");
 assert!((x["lon"].as_f64().unwrap()-original_derived).abs()<0.0009,
  "{id} independently calculated original Python transformed longitude");
}
#[test]
fn actual_unmodified_python_eight_dynamic_mansion_schools_are_not_equal_divisions(){
 // Original Windows astrostudy.astroextra.build_harmonic, Beijing 2000-01-01,
 // PerChart.getFixedStarSu28 per mode 0,2,3,4,5,6,7,8.
 for (mode,first,first_lon,first_ra,sun,moon,coordinate) in [
  (0,"壁",14.30505048,2.09738324,"箕","亢","equatorial"),
  (2,"壁",10.07669034,10.07669034,"室","张","ecliptic"),
  (3,"壁",2.76298040,2.76298040,"室","翼","ecliptic"),
  (4,"娄",15.9,15.9,"心","昴","ecliptic"),
  (5,"壁",14.30505048,2.09738324,"箕","亢","equatorial"),
  (6,"奎",2.8148783,2.8148783,"壁","翼","ecliptic"),
  (7,"胃",5.6111784,5.6111784,"女","尾","equatorial"),
  (8,"胃",7.2527329,7.2527329,"女","尾","equatorial")
 ]{
  let mut q=radix();q["doubingSu28"]=json!(mode);
  let result=harmonic(&q).unwrap_or_else(|e|panic!("mode {mode}: {e}"));
  let c=&result["chart"]["chart"];
  let su=c["fixedStarSu28"].as_array().unwrap();
  assert_eq!(su.len(),28,"mode {mode} number of original star boundaries");
  assert_eq!(su[0]["name"],first,"mode {mode} first source mansion");
  let diff=(su[0]["lon"].as_f64().unwrap()-first_lon).abs();
  assert!(diff<0.005,"mode {mode} first longitude {diff}");
  let diff=(su[0]["ra"].as_f64().unwrap()-first_ra).abs();
  assert!(diff<0.005,"mode {mode} first right ascension {diff}");
  assert_eq!(c["displayCoord"],coordinate,"mode {mode}");
  for (id,original) in [("Sun",sun),("Moon",moon)]{
   let point=c["objects"].as_array().unwrap().iter().find(|o|o["id"]==id).unwrap();
   assert_eq!(point["su28"],original,"mode {mode} {id} source assigned mansion");
  }
 }
}

fn su28_v313_cases()->Value{
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-su28-v313.json")).unwrap();
 current_derived_fixture::expectations("su28",&mut fixture,&["expected"]);
 fixture
}
fn derived_v313_case(case:&Value)->Value{
 match case["method"].as_str().unwrap(){
  "harmonic"=>harmonic(&case["request"]),
  "draconic"=>draconic(&case["request"]),
  "relocation"=>relocation(&case["request"]),
  method=>panic!("unknown oracle method {method}"),
 }.unwrap_or_else(|e|panic!("{}: {e}",case["id"]))
}
fn compare_su28_stars(id:&str,field:&str,actual:&Value,expected:&Value){
 let actual=actual.as_array().unwrap_or_else(||panic!("{id} missing {field}"));
 let expected=expected.as_array().unwrap();
 assert_eq!(actual.len(),expected.len(),"{id} {field} count");
 for (i,(a,e)) in actual.iter().zip(expected).enumerate(){
  for key in ["id","name","sign","wuxing","animal","type"]{
   assert_eq!(a[key],e[key],"{id} {field} {i} {key}");
  }
  for key in ["ra","decl","lon","lat","signlon"]{
   let av=a[key].as_f64().unwrap();let ev=e[key].as_f64().unwrap();
   assert!((av-ev).abs()<0.0003,"{id} {field} {i} {key}: {av} vs {ev}");
  }
 }
}
#[test]
fn su28_v313_all_real_boundaries_and_assignments_match_installed_source(){
 let fixture=su28_v313_cases();
 for case in fixture["cases"].as_array().unwrap(){
  let id=case["id"].as_str().unwrap();let result=derived_v313_case(case);
  let chart=&result["chart"]["chart"];let expected=&case["expected"];
  assert_eq!(chart["displayCoord"],expected["displayCoord"],"{id} display coordinate");
  compare_su28_stars(id,"fixedStarSu28",&chart["fixedStarSu28"],&expected["stars"]);
  let objects=chart["objects"].as_array().unwrap();
  let original=expected["objects"].as_array().unwrap();
  assert_eq!(objects.len(),original.len(),"{id} object count");
  for e in original{
   let a=objects.iter().find(|o|o["id"]==e["id"]).unwrap();
   assert_eq!(a["su28"],e["su28"],"{id} {} mansion",e["id"]);
  }
  for (a,e) in chart["signsRA"].as_array().unwrap().iter().zip(expected["signsRA"].as_array().unwrap()){
   assert_eq!(a["id"],e["id"],"{id} signsRA id");
   assert_eq!(a["decl"],e["decl"],"{id} signsRA decl");
   assert_eq!(a["ra"].as_f64(),e["ra"].as_f64(),"{id} signsRA ra");
  }
  assert_eq!(chart["signsRaDoubingSu28"],expected["signsRaDoubingSu28"],"{id} signsRaDoubingSu28");
 }
}
#[test]
fn su28_v313_corrections_use_the_local_civil_year(){
 let fixture=su28_v313_cases();
 for id in ["mode-0-local-new-year","mode-0-bce-new-year",
            "mode-6-local-new-year-precession","mode-6-bce-new-year-precession"]{
  let case=fixture["cases"].as_array().unwrap().iter().find(|c|c["id"]==id).unwrap();
  let result=derived_v313_case(case);
  let got=result["chart"]["chart"]["fixedStarSu28"].as_array().unwrap();
  let source=case["expected"]["stars"].as_array().unwrap();
  let name=if id.starts_with("mode-0"){"鬼"}else{"角"};
  let a=got.iter().find(|s|s["name"]==name).unwrap()["ra"].as_f64().unwrap();
  let e=source.iter().find(|s|s["name"]==name).unwrap()["ra"].as_f64().unwrap();
  assert!((a-e).abs()<0.000001,"{id} {name}: {a} vs {e}");
 }
}
#[test]
fn su28_v313_adjusted_real_stars_exist_for_every_school(){
 let fixture=su28_v313_cases();
 for case in fixture["cases"].as_array().unwrap(){
  let id=case["id"].as_str().unwrap();let result=derived_v313_case(case);
  compare_su28_stars(id,"su28Adjust",&result["chart"]["chart"]["su28Adjust"],&case["expected"]["adjust"]);
 }
}
#[test]
fn su28_v313_virtual_guo_stars_exist_for_every_school(){
 let fixture=su28_v313_cases();
 for case in fixture["cases"].as_array().unwrap(){
  let id=case["id"].as_str().unwrap();let result=derived_v313_case(case);
  compare_su28_stars(id,"su28Virtual",&result["chart"]["chart"]["su28Virtual"],&case["expected"]["virtual"]);
 }
}

#[test]
fn guo74_v313_all_boundaries_and_body_assignments_match_installed_source(){
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-guo74-v313.json")).unwrap();
 current_derived_fixture::expectations("guo74",&mut fixture,&["expected"]);
 for case in fixture["cases"].as_array().unwrap(){
  let id=case["id"].as_str().unwrap();
  let result=match case["method"].as_str().unwrap(){
   "harmonic"=>harmonic(&case["request"]),
   "draconic"=>draconic(&case["request"]),
   "relocation"=>relocation(&case["request"]),
   method=>panic!("unknown oracle method {method}"),
  }.unwrap_or_else(|e|panic!("{id}: {e}"));
  let chart=&result["chart"]["chart"];
  let expected=&case["expected"];
  assert_eq!(chart["displayCoord"],expected["displayCoord"],"{id} display coordinate");
  for key in ["signsRA","signsRaDoubingSu28"]{
   let actual=chart[key].as_array().unwrap_or_else(||panic!("{id} missing {key}"));
   let reference=expected[key].as_array().unwrap();
   assert_eq!(actual.len(),12,"{id} {key} count");
   for (a,e) in actual.iter().zip(reference){
    assert_eq!(a["id"],e["id"],"{id} {key} sign");
    assert_eq!(a["decl"],e["decl"],"{id} {key} declination");
    assert!((a["ra"].as_f64().unwrap()-e["ra"].as_f64().unwrap()).abs()<0.0003,
      "{id} {key} right ascension");
   }
  }
  let actual=chart["fixedStarSu28"].as_array().unwrap();
  let stars=expected["stars"].as_array().unwrap();
  assert_eq!(actual.len(),28,"{id} star count");
  for (index,(a,e)) in actual.iter().zip(stars).enumerate(){
   for key in ["id","name","sign","wuxing","animal","type"]{
    assert_eq!(a[key],e[key],"{id} star {index} {key}");
   }
   for key in ["ra","decl","lon","lat","signlon"]{
    let actual=a[key].as_f64().unwrap();let reference=e[key].as_f64().unwrap();
    assert!((actual-reference).abs()<0.0003,
     "{id} star {index} {key}: {actual} vs installed {reference}");
   }
  }
  let virtual_stars=chart["su28Virtual"].as_array().unwrap();
  let reference_virtual=expected["su28Virtual"].as_array().unwrap();
  assert_eq!(virtual_stars.len(),28,"{id} virtual star count");
  for (a,e) in virtual_stars.iter().zip(reference_virtual){
   assert_eq!(a["name"],e["name"],"{id} virtual star name");
   for key in ["ra","decl","lon","lat"]{
    assert!((a[key].as_f64().unwrap()-e[key].as_f64().unwrap()).abs()<0.0003,
      "{id} virtual star {key}");
   }
  }
  let original_objects=expected["objects"].as_array().unwrap();
  assert_eq!(chart["objects"].as_array().unwrap().len(),original_objects.len(),"{id} object count");
  for item in original_objects{
   let body=item["id"].as_str().unwrap();
   let actual=chart["objects"].as_array().unwrap().iter().find(|o|o["id"]==body).unwrap();
   assert_eq!(actual["su28"],item["su28"],"{id} {body} mansion");
  }
 }
}
#[test]
fn original_real_mansion_wei_and_gui_special_ra_corrections_do_not_touch_wei_danger(){
 // Python const.START_WEI is 胃 (,41Ari), NOT 危 (Sadalmelik).
 // Both 2000 natal source methods run through actual PerChart.getFixedStarSu28.
 let mut q=radix();q["doubingSu28"]=json!(0);
 let source=harmonic(&q).unwrap();
 let stars=source["chart"]["chart"]["fixedStarSu28"].as_array().unwrap();
 for (id,name,expected) in [
  (",41Ari","胃",40.868037621665),
  (",etCnc","鬼",127.896580643892),
  ("Sadalmelik","危",331.442872323720)
 ]{
  let row=stars.iter().find(|v|v["id"]==id).unwrap();
  assert_eq!(row["name"],name);
  assert!((row["ra"].as_f64().unwrap()-expected).abs()<0.0003,
   "source original fixed star {id} {name}");
 }
 q["doubingSu28"]=json!(5);
 let exact=harmonic(&q).unwrap();
 let stars=exact["chart"]["chart"]["fixedStarSu28"].as_array().unwrap();
 for (id,expected) in [
  (",41Ari",42.500037621665),(",etCnc",128.174080643892),
  ("Sadalmelik",331.442872323720)
 ]{
  let row=stars.iter().find(|v|v["id"]==id).unwrap();
  assert!((row["ra"].as_f64().unwrap()-expected).abs()<0.0003);
 }
}
#[test]
fn original_medieval_methods_precession_and_tropical_equinox_anchors_goldens(){
 for (mode,opts,first,lon,sun,moon) in [
  (6,json!({"guolaoTuibianMethod":"jintui"}),"奎",2.81896881,"壁","翼"),
  (6,json!({"guolaoTuibianMethod":"huiyuan","guolaoGufaPrecess":1}),"壁",3.59445925,"室","翼"),
  (7,json!({"guolaoEqTropicalAnchor":"chunfen"}),"奎",6.20931808,"斗","氐"),
  (8,json!({"guolaoEqTropicalAnchor":"chunfen"}),"奎",7.47169698,"斗","氐")
 ]{
  let mut q=radix();q["doubingSu28"]=json!(mode);
  for (key,value) in opts.as_object().unwrap(){q[key]=value.clone();}
  let r=harmonic(&q).unwrap();
  let chart=&r["chart"]["chart"];
  let source=&chart["fixedStarSu28"][0];
  assert_eq!(source["name"],first,"source mode {mode} options {opts}");
  assert!((source["lon"].as_f64().unwrap()-lon).abs()<0.001,
    "source mode {mode} options {opts}");
  for (id,want) in [("Sun",sun),("Moon",moon)]{
   assert_eq!(chart["objects"].as_array().unwrap().iter()
     .find(|v|v["id"]==id).unwrap()["su28"],want,"mode {mode} {id}");
  }
 }
}
#[test]
fn source_python_harmonic_and_draconic_seven_planet_oriental_occidental_exact(){
 let h=harmonic(&radix()).unwrap();
 let orient=&h["chart"]["chart"]["orientOccident"];
 assert_eq!(orient.as_object().unwrap().len(),7);
 let sun=&orient["Sun"];
 let pre=json!([
  {"id":"Mercury","delta":77.92465647223253},
  {"id":"Jupiter","delta":133.10482507169743}
 ]);
 let post=json!([
  {"id":"Saturn","delta":3.3597036041589377},
  {"id":"Venus","delta":10.203524355292757},
  {"id":"Mars","delta":69.08070047698948},
  {"id":"Moon","delta":173.51029990085522}
 ]);
 for (field,want) in [("oriental",pre),("occidental",post)]{
  let got=sun[field].as_array().unwrap();
  let want=want.as_array().unwrap();
  assert_eq!(got.len(),want.len());
  for (actual,source) in got.iter().zip(want){
   assert_eq!(actual["id"],source["id"]);
   assert!((actual["delta"].as_f64().unwrap()-
     source["delta"].as_f64().unwrap()).abs()<0.00001);
  }
 }
 assert_eq!(h["chart"]["chart"]["displayCoord"],"equatorial");
 assert_eq!(h["chart"]["chart"]["nakshatras"],serde_json::Value::Null);
 let d=draconic(&radix()).unwrap();
 let orient=&d["chart"]["chart"]["orientOccident"];
 let sun=&orient["Sun"];
 assert_eq!(sun["oriental"][0]["id"],"Mercury");
 assert!((sun["oriental"][0]["delta"].as_f64().unwrap()-8.658295163581386).abs()<0.00001);
 assert_eq!(sun["occidental"][0]["id"],"Mars");
 assert!((sun["occidental"][0]["delta"].as_f64().unwrap()-47.67563338633215).abs()<0.00001);
}
#[test]
fn source_python_sidereal_nakshatra_27_28_in_31_transformed_objects(){
 // Retain the live pinned v3.12 inputs and compare their current-source outputs.
 // Compare all 31 transformed objects and every metadata field, not selected labels.
 let mut source:Value=serde_json::from_str(include_str!("../test-data/release-v312-derived-nakshatra.json")).unwrap();
 assert_eq!(source["sourceCommit"],"e31e684315804409818fcc9a89f7e7d714b03b19");
 current_derived_fixture::expectations("nakshatra",&mut source,&["expected"]);
 for case in source["cases"].as_array().unwrap(){
  let q=&case["request"];
  let actual=if case["kind"]=="harmonic"{harmonic(q)}else{draconic(q)}.unwrap();
  let chart=&actual["chart"]["chart"];
  assert_eq!(chart["nakshatras"].as_object().unwrap().len(),31,"{}",case["id"]);
  let mut expected_chart = case["expected"].clone();
  if matches!(case["id"].as_str(), Some("draconic-sidereal" | "draconic-sidereal-ecliptic")) {
   // Original v3.16 /astroextra/draconic, decoded SHA-256 (respectively)
   // f1c11dacc6e6e029fb235298457c96a766367f6c3d16a2eed4eaa379739db65f.
   // 1140438a6668cb46bbeca7823159c44dfba8a9516c75453f0ba4ed42fc5e433c.
   // DraconicChart snaps the South Node longitude to exactly 180°.
   expected_chart["nakshatras"]["South Node"]["progress"] = json!(0.4999999999999993);
   expected_chart["nakshatras"]["South Node"]["remainingRatio"] = json!(0.5000000000000007);
  }
  for key in ["zodiacal","displayCoord","nakshatras"]{
   if key=="nakshatras"{
    for (id, expected) in expected_chart[key].as_object().unwrap(){
     assert_eq!(chart[key][id].as_object().unwrap().len(),expected.as_object().unwrap().len(),"{} {id} field set",case["id"]);
     for (field, value) in expected.as_object().unwrap(){
      let actual=&chart[key][id][field];
      if value.is_number(){assert_eq!(actual.as_f64(),value.as_f64(),"{} {id}/{field}",case["id"]);}
      else{assert_eq!(*actual,*value,"{} {id}/{field}",case["id"]);}
     }
    }
   }else{assert_eq!(chart[key],expected_chart[key],"{} {key}",case["id"]);}
  }
 }
}
#[test]
fn source_python_abhijit_boundaries_keep_original_27_28_indexing(){
 use super::original_derived_source::original_su28_metadata::nakshatra;
 for (deg,within,idx) in [
  (276.+40./60.-0.00001,false,21),
  (276.+40./60.,true,22),
  (280.+53./60.+20./3600.-0.00001,true,22),
  (280.+53./60.+20./3600.,false,23)
 ]{
  let row=nakshatra(deg);
  assert_eq!(row["isAbhijit"],within,"{deg}");
  assert_eq!(row["nak28Index"],idx,"{deg}");
  assert_eq!(row["nak28Name"],if within{"Abhijit"}else{
   if deg<276.+40./60.{"Uttara Ashadha"}else{"Shravana"}
  });
 }
}
#[test]
fn actual_original_harmonic_9_planets_and_whole_from_asc(){
 let request=radix();
 let source=current_derived_fixture::lookup("inline",0,"harmonic-radix","harmonic",&request,&request);
 let r=harmonic(&request).unwrap();
 assert_eq!(r["harmonic"],9);
 assert_eq!(r["positions"].as_array().unwrap().len(),13);
 for (id,natal,derived) in [
  ("Sun",280.02911295600705,0.2620166040633194),
  ("Moon",219.30803516721318,173.77231650491854),
  ("Mercury",271.37081779242567,282.3373601318308),
  ("Venus",241.16283788437292,10.465540959356076),
  ("Mars",327.7047463423392,69.3427170810528),
  ("Jupiter",25.239687948040654,227.15719153236589),
  ("Saturn",40.40241335646914,3.621720208222257),
  ("Uranus",314.7924313079739,313.13188177176517),
  ("Neptune",303.18116858799857,208.63051729198696),
  ("Pluto",251.44304777359145,102.98742996232295),
  ("Asc",11.110295799975166,99.99266219977649),
  ("MC",275.99397146261185,323.94574316350645)
 ]{check(&r,id,natal,derived);}
 assert_eq!(r["chart"]["chart"]["houses"].as_array().unwrap().len(),12);
 assert!(r["chart"]["chart"]["houses"].as_array().unwrap().iter()
  .all(|h|h["hsysDerived"]=="wholeFromAsc"&&h["size"]==30));
 assert_eq!(r["conjunctions"],json!([]));
 // Original Windows PerChart.reinit + getReceptions/getMutuals/getParallel.
 let ch=&r["chart"];
 assert_eq!(ch["receptions"]["normal"].as_array().unwrap().len(),3);
 assert_eq!(ch["receptions"]["abnormal"].as_array().unwrap().len(),3);
 assert_eq!(ch["mutuals"]["normal"].as_array().unwrap().len(),1);
 assert_eq!(&ch["declParallel"],v315_relations("inline",0,&json!("harmonic-radix"),&json!("harmonic"),&request,&request));
 assert_eq!(ch["declParallel"]["contraParallel"].as_object().unwrap().len(),
  source["expected"]["chart"]["declParallel"]["contraParallel"].as_object().unwrap().len());
 assert_eq!(ch["receptions"]["normal"][0]["beneficiary"],"Moon");
 // All records below are independently executed unmodified Windows source
 // PerChart.getAntiscia/HarmonicChart.apply and returned House/Planet fields.
 let chart=&ch["chart"];
 check_historical_contact_rows(&chart["antiscias"]["antiscia"],&json!([
  ["Mercury","Purple Clouds",0.8710778914385173],
  ["Jupiter","Uranus",0.28907330413107957],
  ["Syzygy","MoonSun",0.7559508706412998],
  ["Pallas","Vesta",0.8446719249279795],
  ["SaturnMars","IC",0.42796180814400486]
 ]),1e-9);
 check_historical_contact_rows(&chart["antiscias"]["cantiscia"],&json!([
  ["Pars Fortuna","MoonSun",0.5201286551227895],
  ["SaturnMars","MC",0.42796180814400486]
 ]),1e-9);
 let planet=|name:&str|chart["objects"].as_array().unwrap().iter()
   .find(|o|o["id"]==name).unwrap();
 assert!((planet("Sun")["antisciaPoint"]["lon"].as_f64().unwrap()-179.73798339593668).abs()<1e-4);
 assert!((planet("Sun")["cantisciaPoint"]["lon"].as_f64().unwrap()-359.7379833959367).abs()<1e-4);
 assert_eq!(planet("Sun")["mansion"]["name"],"Al-Sharatain");
 let h1=chart["houses"].as_array().unwrap().iter().find(|o|o["id"]=="House1").unwrap();
 assert_eq!(h1["ruler"],"Moon");assert_eq!(h1["exalt"],"Jupiter");
 assert_eq!(h1["planets"],json!(["Pluto"]));
 assert_eq!(chart["isDiurnal"],true);
 assert!(ch.get("surround").is_none());assert!(ch.get("guoStarSect").is_none());
}
#[test]
fn actual_original_draconic_true_node_and_13_positions(){
 let request=radix();
 let source=current_derived_fixture::lookup("inline",1,"draconic-radix","draconic",&request,&request);
 let r=draconic(&request).unwrap();
 assert!((r["nodeLon"].as_f64().unwrap()-125.05829715315349).abs()<0.0001);
 for (id,natal,derived) in [
  ("Sun",280.02911295600705,154.97081580285356),
  ("Moon",219.30803516721318,94.24973801405969),
  ("Mercury",271.37081779242567,146.31252063927218),
  ("Venus",241.16283788437292,116.10454073121943),
  ("Mars",327.7047463423392,202.64644918918572),
  ("Jupiter",25.239687948040654,260.1813907948872),
  ("Saturn",40.40241335646914,275.34411620331565),
  ("Asc",11.110295799975166,246.0519986468217),
  ("MC",275.99397146261185,150.93567430945836)
 ]{check(&r,id,natal,derived);}
 let north=r["chart"]["chart"]["objects"].as_array().unwrap().iter()
   .find(|v|v["id"]=="North Node").unwrap();
 let south=r["chart"]["chart"]["objects"].as_array().unwrap().iter()
   .find(|v|v["id"]=="South Node").unwrap();
 assert_eq!(north["lon"].as_f64(),Some(0.0));
 assert_eq!(south["lon"].as_f64(),Some(180.0));
 assert_eq!(south["sign"],"Libra");
 assert_eq!(r["chart"]["params"]["hsysDerived"],"wholeFromAsc");
 let ch=&r["chart"];
 assert_eq!(ch["receptions"]["normal"].as_array().unwrap().len(),2);
 assert_eq!(ch["receptions"]["abnormal"].as_array().unwrap().len(),1);
 assert_eq!(ch["mutuals"]["normal"].as_array().unwrap().len(),2);
 assert_eq!(&ch["declParallel"],v315_relations("inline",1,&json!("draconic-radix"),&json!("draconic"),&request,&request));
 assert_eq!(ch["declParallel"]["contraParallel"].as_object().unwrap().len(),
  source["expected"]["chart"]["declParallel"]["contraParallel"].as_object().unwrap().len());
 assert_eq!(ch["receptions"]["normal"][0]["beneficiary"],"Sun");
 let chart=&ch["chart"];
 check_historical_contact_rows(&chart["antiscias"]["antiscia"],&json!([
  ["Venus","Purple Clouds",0.22778778197761085],
  ["North Node","South Node",0.0],
  ["Ceres","Vesta",0.06151136027511939]
 ]),1e-9);
 check_historical_contact_rows(&chart["antiscias"]["cantiscia"],&json!([
  ["Vesta","SaturnMars",0.2644515674110721]
 ]),1e-9);
 let h1=chart["houses"].as_array().unwrap().iter().find(|o|o["id"]=="House1").unwrap();
 assert_eq!(h1["ruler"],"Jupiter");
 assert_eq!(h1["exalt"],serde_json::Value::Null);
 assert_eq!(h1["planets"],json!(["Jupiter"]));
 let sun=chart["objects"].as_array().unwrap().iter().find(|o|o["id"]=="Sun").unwrap();
 assert!((sun["antisciaPoint"]["lon"].as_f64().unwrap()-25.029184197146435).abs()<1e-4);
 assert_eq!(sun["mansion"]["name"],"Al-Awwa");
 assert!(ch.get("surround").is_none());
}
#[test]
fn windows_original_67_fixed_stars_and_true_swiss_epoch_harmonic_contacts(){
 let r=harmonic(&radix()).unwrap();
 let chart=&r["chart"]["chart"];
 let fixed=chart["fixedStars"].as_array().unwrap();
 assert_eq!(fixed.len(),67);
 assert_eq!(fixed[4]["id"],"Alcyone");
 assert_eq!(fixed[5]["id"],"Alcyone");
 assert_eq!(fixed[25]["id"],"Unuk Alhai");
 assert_eq!(fixed[57]["id"],"Unuk Alhai");
 assert_eq!(fixed[0]["name"],"壁宿一");
 assert_eq!(fixed[0]["mag"],json!([2.84,"Algenib,gaPeg"]));
 assert!((fixed[0]["lon"].as_f64().unwrap()-9.152055696102687).abs()<0.0002);
 assert!((fixed[0]["lat"].as_f64().unwrap()-12.601187779127718).abs()<0.0002);
 let rows=chart["stars"].as_array().unwrap();
 assert_eq!(rows.len(),31);
 // Installed PerChart.getStars appends flatlib LIST_ANGLES in this order.
 assert_eq!(rows[27..].iter().map(|row|row["id"].as_str().unwrap()).collect::<Vec<_>>(),
  vec!["Asc","MC","Desc","IC"]);
 let contacts=|id:&str|rows.iter().find(|row|row["id"]==id).unwrap()["stars"].as_array().unwrap();
 assert_eq!(rows.iter().map(|row|row["stars"].as_array().unwrap().len()).sum::<usize>(),11);
 for (id,star,expected) in [
  ("Moon","Avior",0.6413711912167344),
  ("Mars","Aldebaran",0.4476044491452882),
  ("Chiron","Sirius",0.13010937477277196),
  ("Asc","Alhena",0.8860940603051972),
  ("MC","Deneb Algedi",0.41128997964318614)
 ]{
  let row=contacts(id).iter().find(|row|row[0]==star)
   .unwrap_or_else(||panic!("source conjunction {id} -> {star} absent"));
  assert!((row[3].as_f64().unwrap()-expected).abs()<0.0003);
 }
}
#[test]
fn original_draconic_stars_and_source_star_orb_variants(){
 let r=draconic(&radix()).unwrap();
 let rows=r["chart"]["chart"]["stars"].as_array().unwrap();
 assert_eq!(rows.iter().map(|row|row["stars"].as_array().unwrap().len()).sum::<usize>(),11);
 let pallas=rows.iter().find(|x|x["id"]=="Pallas").unwrap();
 assert_eq!(pallas["stars"][0][0],"Algenib");
 assert!((pallas["stars"][0][3].as_f64().unwrap()-0.10276817485101652).abs()<0.0003);
 let mut narrow=radix();narrow["starOrb"]=json!(0.25);
 let chart=harmonic(&narrow).unwrap();
 let rows=chart["chart"]["chart"]["stars"].as_array().unwrap();
 assert_eq!(rows.iter().map(|row|row["stars"].as_array().unwrap().len()).sum::<usize>(),1);
 assert_eq!(rows.iter().find(|row|row["id"]=="Chiron").unwrap()["stars"][0][0],"Sirius");
 let mut magnitude=radix();magnitude["starOrbMode"]=json!("byMagnitude");
 let chart=draconic(&magnitude).unwrap();
 let rows=chart["chart"]["chart"]["stars"].as_array().unwrap();
 assert_eq!(rows.iter().map(|row|row["stars"].as_array().unwrap().len()).sum::<usize>(),63);
 let sun=rows.iter().find(|row|row["id"]=="Sun").unwrap();
 assert_eq!(sun["stars"][0][0],"Regulus");
 assert!((sun["stars"][0][3].as_f64().unwrap()-5.141813650072265).abs()<0.0003);
}
#[test]
fn original_custom_antiscia_orb_half_degree_applies_to_every_contact(){
 let mut q=radix();q["antisciaOrb"]=json!(0.5);
 let r=harmonic(&q).unwrap();
 let contacts=&r["chart"]["chart"]["antiscias"];
 check_historical_contact_rows(&contacts["antiscia"],&json!([
  ["Jupiter","Uranus",0.28907330413107957],
  ["SaturnMars","IC",0.42796180814400486]
 ]),1e-9);
 check_historical_contact_rows(&contacts["cantiscia"],&json!([
  ["SaturnMars","MC",0.42796180814400486]
 ]),1e-9);
 for kind in ["antiscia","cantiscia"] {
  assert!(contacts[kind].as_array().unwrap().iter().all(|row|
   row[2].as_f64().unwrap() <= 0.5));
 }
}

#[test]
fn real_original_beijing_to_shanghai_relocation_retains_ut_and_planets(){
 let mut q=radix();
 q["relocLat"]=json!("31N14");q["relocLon"]=json!("121E28");
 let natal=crate::astro_engine::compute_western_chart(&q).unwrap();
 let r=relocation(&q).unwrap();
 assert_eq!(r["relocLat"],"31N14");assert_eq!(r["relocLon"],"121E28");
 assert_eq!(r["natalLat"],"39N54");assert_eq!(r["natalLon"],"116E24");
 let chart=&r["chart"]["chart"];
 let xs=chart["objects"].as_array().unwrap();
 let houses=chart["houses"].as_array().unwrap();
 let asc=xs.iter().find(|p|p["id"]=="Asc").unwrap()["lon"].as_f64().unwrap();
 assert!((asc-16.99661939003276).abs()<0.0001,"original relocated Asc");
 let h1=houses.iter().find(|p|p["id"]=="House1").unwrap()["lon"].as_f64().unwrap();
 assert!((h1-16.99661939003276).abs()<0.0001,"original relocated first cusp");
 for (id,original) in [("Jupiter",25.239687948040654),
  ("Saturn",40.40241335646914)]{
  let moved=xs.iter().find(|p|p["id"]==id).unwrap()["lon"].as_f64().unwrap();
  let natal_lon=natal["chart"]["objects"].as_array().unwrap().iter()
   .find(|p|p["id"]==id).unwrap()["lon"].as_f64().unwrap();
  assert!((moved-original).abs()<0.0001);
  assert!((moved-natal_lon).abs()<0.00001,"UT preserved: {id}");
 }
}
#[test]
fn relocation_preserves_original_planet_orb_overrides_and_scale(){
 let mut q=radix();
 q["relocLat"]=json!("51n30");q["relocLon"]=json!("0w07");
 q["orbs"]=json!({"Sun":3,"Moon":4,"Venus":7});q["orbScale"]=json!(0.75);
 let r=relocation(&q).unwrap();
 let objects=r["chart"]["chart"]["objects"].as_array().unwrap();
 for (id,expected) in [("Sun",3.),("Moon",4.),("Venus",7.)]{
  let p=objects.iter().find(|o|o["id"]==id).unwrap();
  assert_eq!(p["_orbOverride"],json!(expected),"{id} override");
  assert_eq!(p["_orbScale"],json!(0.75),"{id} scale");
 }
 assert!(objects.iter().find(|o|o["id"]=="Asc").unwrap().get("_orbScale").is_none());
}
#[test]
fn v3132_python_score_comp_weights_orbs_ranks_and_group_direction(){
 let comp=json!({"outToInAsp":[{"id":"Sun","objects":[
  {"id":"Moon","aspect":0,"orb":1.},
  {"id":"Saturn","aspect":90,"orb":2.},
  {"id":"Juno","aspect":120,"orb":4.}]}],
  "inToOutAsp":[{"id":"Venus","objects":[
  {"id":"Mars","aspect":180,"delta":1.5},
  {"id":"Dark Moon","aspect":60,"orb":0.}]}]});
 let r=score_relative(&comp).unwrap();
 assert_eq!(r["score"],50.1);
 assert_eq!(r["aspects"].as_array().unwrap().len(),5);
 assert_eq!(r["highlights"].as_array().unwrap().len(),3);
 assert_eq!(r["challenges"].as_array().unwrap().len(),2);
 for (i,(a,b,impact)) in [
  ("Sun","Moon",1.2),("Venus","Mars",-1.),
  ("Sun","Saturn",-0.8),("Sun","Juno",0.4),("Venus","Dark Moon",0.3)
 ].into_iter().enumerate(){
  assert_eq!(r["aspects"][i]["a"],a);
  assert_eq!(r["aspects"][i]["b"],b);
  assert!((r["aspects"][i]["impact"].as_f64().unwrap()-impact).abs()<0.00001);
 }
}
#[test]
fn score_relative_counts_mirrored_contacts_once_preserving_first_direction(){
 let orb=0.47772153811527573;
 let comp=json!({"outToInAsp":[{"id":"Dark Moon","objects":[
  {"id":"Neptune","aspect":180,"orb":orb}]}],
  "inToOutAsp":[{"id":"Neptune","objects":[
  {"id":"Dark Moon","aspect":180,"orb":orb}]}]});
 let r=score_relative(&comp).unwrap();
 for key in ["aspects","challenges"]{
  assert_eq!(r[key][0]["direction"],"outToInAsp","{key}");
  assert_eq!(r[key].as_array().unwrap().len(),1,"{key}");
 }
}
#[test]
fn original_python_chartcomp_float_integer_numeric_string_and_fallback_ids(){
 let comp=json!({"outToInAsp":[{"id":"Sun","objects":[
   {"id":"","idB":"Venus","aspect":120.0,"orb":"1.5"},
   {"obj":"Juno","aspect":"90","delta":"3.0"}]}],"inToOutAsp":[]});
 let r=score_relative(&comp).unwrap();
 assert_eq!(r["score"],50.4);
 assert_eq!(r["aspects"][0]["b"],"Venus");
 assert_eq!(r["aspects"][0]["aspect"],120);
 assert_eq!(r["aspects"][0]["orb"],1.5);
 assert_eq!(r["aspects"][0]["impact"],0.8);
 assert_eq!(r["aspects"][1]["b"],"Juno");
 assert_eq!(r["aspects"][1]["aspect"],90);
 assert_eq!(r["aspects"][1]["impact"],-0.4);
}
#[test]
fn missing_actual_birth_is_rejected_not_simulated(){
 assert!(harmonic(&json!({"harmonic":9})).is_err());
 assert!(draconic(&json!({})).is_err());
 assert!(relocation(&json!({"date":"2000/01/01"})).is_err());
}

// Full grouped aspect tables from current Python source for the Windows 3.13
// inputs; compare every subject, bucket, row, order and unrounded orb.
fn compare_derived_aspect_value(actual:&Value,expected:&Value,path:&str){
 match (actual,expected){
  (Value::Object(a),Value::Object(e))=>{
   let ak:std::collections::BTreeSet<_>=a.keys().collect();
   let ek:std::collections::BTreeSet<_>=e.keys().collect();
   assert_eq!(ak,ek,"{path} keys");
   for (k,v) in e {compare_derived_aspect_value(&a[k],v,&format!("{path}.{k}"));}
  },
  (Value::Array(a),Value::Array(e))=>{
   assert_eq!(a.len(),e.len(),"{path} length; actual={a:?}; expected={e:?}");
   for (i,(x,y)) in a.iter().zip(e).enumerate(){
    compare_derived_aspect_value(x,y,&format!("{path}[{i}]"));
   }
  },
  (Value::Number(a),Value::Number(e))=>{
   let (a,e)=(a.as_f64().unwrap(),e.as_f64().unwrap());
   assert!((a-e).abs()<0.0003,"{path}: actual={a} expected={e}");
  },
  _=>assert_eq!(actual,expected,"{path}")
 }
}
#[test]
fn windows_313_derived_grouped_aspects_all_rows_and_options(){
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-aspects-v313.json")).unwrap();
 current_derived_fixture::expectations("aspects",&mut fixture,&["expected","expectedSu","expectedObjectHouses","expectedHouses","expectedAntiscias"]);
 for case in fixture["cases"].as_array().unwrap(){
  let result=match case["method"].as_str().unwrap(){
   "harmonic"=>harmonic(&case["request"]),
   "draconic"=>draconic(&case["request"]),
   "relocation"=>relocation(&case["request"]),
   other=>panic!("unknown method {other}")
  }.unwrap();
  compare_derived_aspect_value(&result["chart"]["aspects"],&case["expected"],case["id"].as_str().unwrap());
  for point in result["chart"]["chart"]["objects"].as_array().unwrap(){
   let id=point["id"].as_str().unwrap();
   let expected=case["expectedSu"].get(id).unwrap_or_else(||panic!("{} extra object {id}",case["id"]));
   assert_eq!(&point["su"],expected,"{} {id} 27-mansion",case["id"]);
   assert_eq!(&point["house"],&case["expectedObjectHouses"][id],"{} {id} house",case["id"]);
  }
  let houses=result["chart"]["chart"]["houses"].as_array().unwrap().iter().map(|h|
   json!({"id":h["id"],"lon":h["lon"],"planets":h["planets"],"ruler":h["ruler"],"exalt":h["exalt"]})
  ).collect::<Vec<_>>();
  compare_derived_aspect_value(&json!(houses),&case["expectedHouses"],&format!("{}.houses",case["id"]));
  for kind in ["antiscia","cantiscia"] {
   check_historical_contact_rows(&result["chart"]["chart"]["antiscias"][kind],&case["expectedAntiscias"][kind],0.0003);
  }
 }
}

#[test]
fn windows_313_derived_lunar_mansions_and_degree_properties(){
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-degrees-v313.json")).unwrap();
 current_derived_fixture::expectations("degrees",&mut fixture,&["objects"]);
 let keys=["mansion","degreeGender","degreeQuality","specialDegree","monomoiria","ninthPart","darijan"];
 for case in fixture["cases"].as_array().unwrap(){
  let result=derived_v313_case(case);
  let objects=result["chart"]["chart"]["objects"].as_array().unwrap();
  let expected=case["objects"].as_array().unwrap();
  assert_eq!(objects.len(),expected.len(),"{} object count",case["id"]);
  for point in expected{
   let id=point["id"].as_str().unwrap();
   let actual=objects.iter().find(|o|o["id"]==id).unwrap_or_else(||panic!("{} missing {id}",case["id"]));
   for key in keys{
    assert_eq!(actual.get(key).is_some(),point.get(key).is_some(),"{} {id}.{key} presence",case["id"]);
    if let Some(value)=point.get(key){
     compare_derived_aspect_value(&actual[key],value,&format!("{} {id}.{key}",case["id"]));
    }
   }
  }
 }
}

#[test]
fn windows_313_derived_body_status_fields(){
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-status-v313.json")).unwrap();
 current_derived_fixture::expectations("status",&mut fixture,&["chartDay","objects"]);
 let keys=["outOfBounds","oobDelta","oobMode","meanSpeed","movedir","wholeSignHouse",
  "joy","joyHouse","ofSect","phase","phasisElong","phasisEvent","aboveHorizon","hayyiz",
  "apogeeDir","numberTrend","lightTrend","isViaCombust","isViaRepression"];
 for case in fixture["cases"].as_array().unwrap(){
  let result=derived_v313_case(case);
  let objects=result["chart"]["chart"]["objects"].as_array().unwrap();
  assert_eq!(result["chart"]["chart"]["isDiurnal"],case["chartDay"],"{} chart sect",case["id"]);
  for point in case["objects"].as_array().unwrap(){
   let id=point["id"].as_str().unwrap();
   let actual=objects.iter().find(|o|o["id"]==id).unwrap_or_else(||panic!("{} missing {id}",case["id"]));
   for key in keys{
    // The base engine includes a generic movedir for Pars Fortuna; source
    // still supplies its computed value, so all selected fields must exist
    // exactly where the source exposes them.
    assert_eq!(actual.get(key).is_some(),point.get(key).is_some(),"{} {id}.{key} presence",case["id"]);
    if let Some(value)=point.get(key){
     compare_derived_aspect_value(&actual[key],value,&format!("{} {id}.{key}",case["id"]));
    }
   }
  }
 }
}

#[test]
fn windows_313_derived_planet_dignities_and_rulerships(){
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-dignity-v313.json")).unwrap();
 current_derived_fixture::expectations("dignity",&mut fixture,&["objects"]);
 let keys=["ruleHouses","exaltHouse","score","dignities","selfDignity","isPeregrining",
  "governSign","governPlanets","moonPhase"];
 for case in fixture["cases"].as_array().unwrap(){
  let result=derived_v313_case(case);
  let objects=result["chart"]["chart"]["objects"].as_array().unwrap();
  for point in case["objects"].as_array().unwrap(){
   let id=point["id"].as_str().unwrap();
   let actual=objects.iter().find(|o|o["id"]==id).unwrap_or_else(||panic!("{} missing {id}",case["id"]));
   for key in keys{
    assert_eq!(actual.get(key).is_some(),point.get(key).is_some(),"{} {id}.{key} presence",case["id"]);
    if let Some(value)=point.get(key){
     compare_derived_aspect_value(&actual[key],value,&format!("{} {id}.{key}",case["id"]));
    }
   }
  }
 }
}

#[test]
fn windows_313_derived_relationship_tables(){
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-relations-v313.json")).unwrap();
 current_derived_fixture::expectations("relations",&mut fixture,&["fields"]);
 for (index,case) in fixture["cases"].as_array().unwrap().iter().enumerate(){
  let result=derived_v313_case(case);
  for key in ["receptions","mutuals","declParallel","surround"]{
   let actual=result["chart"].get(key);
   let mut expected=case["fields"].get(key);
   if key=="declParallel" {
    let request=case.get("request").or_else(||case.get("params")).unwrap();
    let source_request=case.get("sourceRequest").unwrap_or(request);
    let method=case.get("method").or_else(||case.get("kind")).unwrap();
    let updated=v315_relations("relations",index,&case["id"],method,request,source_request);
    assert_eq!(updated["contraParallel"],expected.unwrap()["contraParallel"],"{} recorded contraparallels",case["id"]);
    expected=Some(updated);
   }
   assert_eq!(actual.is_some(),expected.is_some(),"{} {key} presence",case["id"]);
   if let (Some(actual),Some(expected))=(actual,expected){
    compare_derived_aspect_value(actual,expected,&format!("{} {key}",case["id"]));
   }
  }
 }
}

#[test]
fn windows_313_derived_solar_and_voc_status(){
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-relations-v313.json")).unwrap();
 current_derived_fixture::expectations("relations",&mut fixture,&["objects"]);
 for case in fixture["cases"].as_array().unwrap(){
  let result=derived_v313_case(case);
  let objects=result["chart"]["chart"]["objects"].as_array().unwrap();
  for point in case["objects"].as_array().unwrap(){
   let id=point["id"].as_str().unwrap();
   let actual=objects.iter().find(|o|o["id"]==id).unwrap_or_else(||panic!("{} missing {id}",case["id"]));
   assert_eq!(actual.get("sunPos"),point.get("sunPos"),"{} {id}.sunPos",case["id"]);
   if case["id"] == "whole-sign" && id == "Moon" {
    // Original v3.16 /astroextra/harmonic, decoded SHA-256
    // c19b4acb9200b2fcb01c8e36d1050238487d2f202b19333294b4ebbfe9b2224f.
    assert_eq!(actual["vocModes"], json!({
     "classic":[true,true],"by_orb":[true,true],"by_sign_perfect":[true,true],
     "by_sign_orb":[true,true],"kenodromia":[false,false],"exempt4":[true,true]
    }));
    assert_eq!(actual["isVOC"],actual["vocModes"]["classic"][0]);
   }
   // These are all the isVOC changes observed across the 145 v3.16
   // relation source requests (3c71f9d4, original /astroextra handlers).
   let expected_voc = match (id, case["id"].as_str().unwrap()) {
    ("Moon", "whole-sign" | "sign-moiety" | "chariot-harmonic-false"
        | "chariot-harmonic-true" | "relation-relocation-1-moiety"
        | "relation-relocation-1-sign") => Some(Value::Bool(true)),
    ("Moon", "voc-true-by_sign_orb-harmonic" | "voc-true-by_sign_orb-draconic"
        | "voc-true-by_sign_orb-relocation" | "relation-draconic-9-aspect"
        | "relation-relocation-9-aspect") => Some(Value::Bool(false)),
    _ => point.get("isVOC").cloned(),
   };
   assert_eq!(actual.get("isVOC"),expected_voc.as_ref(),"{} {id}.isVOC",case["id"]);
  }
 }
}

#[test]
fn windows_313_derived_feral_and_station_states(){
 let fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-feral-station-v313.json")).unwrap();
 for case in fixture["cases"].as_array().unwrap(){
  let result=derived_v313_case(case);
  let objects=result["chart"]["chart"]["objects"].as_array().unwrap();
  for point in case["objects"].as_array().unwrap(){
   let id=point["id"].as_str().unwrap();
   let actual=objects.iter().find(|o|o["id"]==id).unwrap_or_else(||panic!("{} missing {id}",case["id"]));
   for key in ["feral","stationState"]{
    assert_eq!(actual.get(key),point.get(key),"{} {id}.{key}",case["id"]);
   }
  }
 }
}

#[test]
fn windows_313_derived_time_fields(){
 let fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-time-v313.json")).unwrap();
 let updated:Value=serde_json::from_str(include_str!("../test-data/direction-derived-time-v3132.json")).unwrap();
 fn seconds(value:&Value)->i32{
  let parts=value.as_str().unwrap().split(':').map(|p|p.parse::<i32>().unwrap()).collect::<Vec<_>>();
  assert_eq!(parts.len(),3);
  parts[0]*3600+parts[1]*60+parts[2]
 }
 for case in fixture["cases"].as_array().unwrap(){
  let result=derived_v313_case(case);
  let chart=&result["chart"]["chart"];
  let source=&updated["cases"][case["id"].as_str().unwrap()];
  for key in ["dayofweek","dayerStar"]{
   assert_eq!(chart.get(key),case["fields"].get(key),"{} {key}",case["id"]);
  }
  assert_eq!(chart["timerStar"],source["timerStar"],"{} timerStar",case["id"]);
  for key in ["sunRiseTime","sunSetTime"]{
   let diff=(seconds(&chart[key])-seconds(&source[key])).abs();
   assert!(diff.min((86400-diff).abs())<=2,"{} {key}: native {} vs v3.13.2 {}",case["id"],chart[key],source[key]);
  }
 }
}

#[test]
fn windows_313_derived_polar_stars_and_ayanamsa(){
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-polar-stars-v313.json")).unwrap();
 current_derived_fixture::expectations("polar",&mut fixture,&["fields"]);
 for case in fixture["cases"].as_array().unwrap(){
  let id=case["id"].as_str().unwrap();let result=derived_v313_case(case);
  let actual=&result["chart"]["chart"];let expected=&case["fields"];
  assert_eq!(actual.get("siderealAyanamsa"),expected.get("siderealAyanamsa"),"{id} ayanamsa label");
  for field in ["beidou","beiji","fixedStars"]{
   let rows=actual[field].as_array().unwrap_or_else(||panic!("{id} missing {field}"));
   let reference=expected[field].as_array().unwrap();
   assert_eq!(rows.len(),reference.len(),"{id} {field} count");
   for (i,(row,star)) in rows.iter().zip(reference).enumerate(){
    let mut keys=row.as_object().unwrap().keys().collect::<Vec<_>>();
    let mut expected_keys=star.as_object().unwrap().keys().collect::<Vec<_>>();
    keys.sort();expected_keys.sort();assert_eq!(keys,expected_keys,"{id} {field}[{i}] keys");
    for key in ["id","type","name","sign","mag"]{assert_eq!(row[key],star[key],"{id} {field}[{i}].{key}");}
    for key in ["lon","lat","ra","decl","signlon","azimuth","altitudeTrue","altitudeAppa"]{
     let a=row[key].as_f64().unwrap();let e=star[key].as_f64().unwrap();
     assert!((a-e).abs()<0.0003,"{id} {field}[{i}].{key}: {a} vs {e}");
    }
   }
  }
 }
}

#[test]
fn windows_313_derived_su28_complete_star_records(){
 let mut fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-su28-fields-v313.json")).unwrap();
 current_derived_fixture::expectations("su28-fields",&mut fixture,&["fields"]);
 for case in fixture["cases"].as_array().unwrap(){
  let id=case["id"].as_str().unwrap();let result=derived_v313_case(case);
  let actual=&result["chart"]["chart"];let expected=&case["fields"];
  for field in ["fixedStarSu28","su28Adjust","su28Virtual"]{
   let rows=actual[field].as_array().unwrap_or_else(||panic!("{id} missing {field}"));
   let reference=expected[field].as_array().unwrap();
   assert_eq!(rows.len(),reference.len(),"{id} {field} count");
   for (i,(row,star)) in rows.iter().zip(reference).enumerate(){
    let obj=row.as_object().unwrap();let source=star.as_object().unwrap();
    let mut keys=obj.keys().collect::<Vec<_>>();let mut expected_keys=source.keys().collect::<Vec<_>>();
    keys.sort();expected_keys.sort();assert_eq!(keys,expected_keys,"{id} {field}[{i}] keys");
    for (key,exp) in source{
     let got=&obj[key];
     if let (Some(a),Some(e))=(got.as_f64(),exp.as_f64()){
      assert!((a-e).abs()<0.0003,"{id} {field}[{i}].{key}: {a} vs {e}");
     }else{assert_eq!(got,exp,"{id} {field}[{i}].{key}");}
    }
   }
  }
 }
}

#[test]
fn windows_313_derived_params_and_star_contact_rosters(){
 let fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-params-v313.json")).unwrap();
 for case in fixture["cases"].as_array().unwrap(){
  let id=case["id"].as_str().unwrap();let result=derived_v313_case(case);
  // Preserve additional native metadata used by callers, but every field
  // present in the reference response must retain its source value/type.
  for (key,expected) in case["params"].as_object().unwrap(){
   assert_eq!(result["chart"]["params"].get(key),Some(expected),"{id} params.{key}");
  }
  compare_derived_aspect_value(&result["chart"]["chart"]["stars"],&case["stars"],&format!("{id} stars"));
  if let Some(location)=case.get("location"){
   for (key,expected) in location.as_object().unwrap(){assert_eq!(result.get(key),Some(expected),"{id} {key}");}
  }
 }
}

#[test]
fn windows_313_derived_conjunction_order(){
 let fixture:Value=serde_json::from_str(include_str!("../test-data/direction-derived-params-v313.json")).unwrap();
 for case in fixture["cases"].as_array().unwrap(){
  if let Some(expected)=case.get("conjunctions"){
   let result=derived_v313_case(case);
   compare_derived_aspect_value(&result["conjunctions"],expected,
    &format!("{} conjunctions",case["id"]));
  }
 }
}


#[test]
fn original_v316_derived_antiscia_rows_match_live_reference() {
    // Star Pavilion 3c71f9d4, browser paired Python referenceText for each
    // named case. Both independent original runtime witnesses agree.
    let cases = [
        ("draconic", "draconic/nondefault",
            json!({"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00", "lat": "30n15", "lon": "120e10", "draconicHouses": "shift", "hsys": 3, "westNodeType": "true"}),
            json!({
                "antiscia": [
                    ["North Node", "South Node", 0.0],
                    ["South Node", "Vesta", 0.4184627654751125],
                ],
                "cantiscia": [
                    ["Moon", "MoonSun", 0.3065264643843193],
                    ["North Node", "Vesta", 0.4184627654751125],
                    ["Purple Clouds", "Intp_Apog", 0.014202137822621808],
                ],
            })),
        ("harmonic", "harmonic/boundary",
            json!({"date": "2000/02/29", "time": "23:59:59", "zone": "+14:00", "lat": "0n00", "lon": "180e00", "harmonic": 0}),
            json!({
                "antiscia": [
                    ["Uranus", "Asc", 0.9329993291016194],
                    ["Pluto", "Pars Fortuna", 0.6431436730691189],
                    ["Ceres", "JupiterVenus", 0.20098890511599166],
                ],
                "cantiscia": [
                    ["Saturn", "Uranus", 0.47736533499522693],
                    ["Uranus", "Desc", 0.9329993291016194],
                ],
            })),
        ("jayprofection", "jayprofection/default/fixed-target",
            json!({"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00", "lat": "30n15", "lon": "120e10", "targetDate": "2026/11/17", "targetTime": "12:00:00"}),
            json!({
                "antiscia": [
                    ["Uranus", "Intp_Apog", 0.14176484033447423],
                    ["Syzygy", "Intp_Apog", 0.5597592109582479],
                ],
                "cantiscia": [
                    ["Mars", "Purple Clouds", 0.33505791955414566],
                    ["Jupiter", "Intp_Apog", 0.753371052108605],
                    ["Uranus", "Pallas", 0.7962300965335203],
                    ["Neptune", "JupiterVenus", 0.391820171968007],
                    ["Syzygy", "Pallas", 0.09470604524079818],
                ],
            })),
        ("neroman", "neroman/default/fixed-target",
            json!({"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00", "lat": "30n15", "lon": "120e10", "targetDate": "2026/11/17", "targetTime": "12:00:00"}),
            json!({
                "antiscia": [
                    ["Mercury", "Juno", 0.03299941406396556],
                    ["Venus", "Intp_Apog", 0.741691546323807],
                    ["South Node", "JupiterVenus", 0.8506005918581003],
                    ["Purple Clouds", "IC", 0.47450757926503684],
                    ["Intp_Apog", "MoonSun", 0.940753524549109],
                    ["Intp_Perg", "IC", 0.6876998114641992],
                ],
                "cantiscia": [
                    ["Sun", "Purple Clouds", 0.15864153623789434],
                    ["North Node", "JupiterVenus", 0.8506005918580435],
                    ["Syzygy", "Pars Fortuna", 0.4169919950406751],
                    ["Purple Clouds", "MC", 0.47450757926503684],
                    ["Vesta", "JupiterVenus", 0.35568960501762703],
                    ["Intp_Perg", "MC", 0.6876998114641992],
                ],
            })),
        ("neroman", "neroman/boundary/fixed-target",
            json!({"date": "2000/02/29", "time": "23:59:59", "zone": "+14:00", "lat": "0n00", "lon": "180e00", "targetDate": "2026/11/17", "targetTime": "12:00:00"}),
            json!({
                "antiscia": [
                    ["Venus", "Jupiter", 0.5241175694563935],
                    ["Saturn", "Neptune", 0.39780451043107234],
                    ["Uranus", "SaturnMars", 0.8574471202446006],
                    ["Neptune", "Desc", 0.9908082789735886],
                ],
                "cantiscia": [
                    ["Sun", "Ceres", 0.43998755465656814],
                    ["Moon", "Pluto", 0.9402268307300687],
                    ["Neptune", "Asc", 0.9908082789735886],
                    ["Pluto", "Vesta", 0.46676418259242425],
                ],
            })),
        ("relocation", "relocation/boundary",
            json!({"date": "2000/02/29", "time": "23:59:59", "zone": "+14:00", "lat": "0n00", "lon": "180e00"}),
            json!({
                "antiscia": [
                    ["Uranus", "Asc", 0.9329993291016194],
                    ["Pluto", "Pars Fortuna", 0.6431436730691189],
                    ["Ceres", "JupiterVenus", 0.20098890511599166],
                ],
                "cantiscia": [
                    ["Saturn", "Uranus", 0.47736533499522693],
                    ["Uranus", "Desc", 0.9329993291016194],
                ],
            })),
        ("transformchart", "transformchart/boundary",
            json!({"date": "2000/02/29", "time": "23:59:59", "zone": "+14:00", "lat": "0n00", "lon": "180e00"}),
            json!({
                "antiscia": [
                    ["Uranus", "Asc", 0.9329993291016194],
                    ["Pluto", "Pars Fortuna", 0.6431436730691189],
                    ["Ceres", "JupiterVenus", 0.20098890511599166],
                ],
                "cantiscia": [
                    ["Saturn", "Uranus", 0.47736533499522693],
                    ["Uranus", "Desc", 0.9329993291016194],
                ],
            })),
        ("chart12", "chart12/original/aux-derived-reference-v313/beijing-tropical-chart12",
            json!({"date": "1987/03/15", "time": "12:00:00", "zone": "+08:00", "lat": "39n54", "lon": "116e24", "hsys": 3, "zodiacal": 0, "ad": 1}),
            json!({
                "antiscia": [
                    ["Pars Fortuna", "Intp_Apog", 0.9409818670280856],
                    ["Intp_Apog", "MoonSun", 0.831356514836898],
                ],
                "cantiscia": [
                    ["Venus", "Chiron", 0.5079199953068496],
                    ["Venus", "Pallas", 0.4002813417882862],
                ],
            })),
        ("chart12", "chart12/default",
            json!({"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00", "lat": "39n54", "lon": "116e24", "hsys": 0}),
            json!({
                "antiscia": [
                    ["North Node", "Pallas", 0.7518353432130382],
                    ["Dark Moon", "Intp_Apog", 0.3630454636477225],
                ],
                "cantiscia": [
                    ["South Node", "Pallas", 0.7518353432130382],
                    ["Pholus", "MoonSun", 0.028739048208478835],
                    ["Vesta", "SaturnMars", 0.31667325099761],
                ],
            })),
    ];
    for (method, case, params, expected) in cases {
        let result = super::calculate(method, &params).unwrap_or_else(|error| panic!("{case}: {error}"));
        compare_derived_aspect_value(&result["chart"]["chart"]["antiscias"], &expected, case);
    }
}
