//! Real UNMODIFIED Windows astroextra.py source outputs, executed on
//! CPython 3.11 + source flatlib-ctrad2 + pyswisseph 2.10.3.2.
use super::*;
use super::audit_cycles_source::{great_conjunctions,planet_cycles,barbault,eclipse_detail};
use serde_json::json;
#[test]
fn windows_ancient_cycles_cover_the_years_offered_by_the_desktop_controls(){
 fn normalize_numbers(value:serde_json::Value)->serde_json::Value{
  use serde_json::{Number,Value};
  match value{
   Value::Number(n)=>Value::Number(Number::from_f64(n.as_f64().unwrap()).unwrap()),
   Value::Array(items)=>Value::Array(items.into_iter().map(normalize_numbers).collect()),
   Value::Object(items)=>Value::Object(items.into_iter().map(|(k,v)|(k,normalize_numbers(v))).collect()),
   other=>other,
  }
 }
 let source:serde_json::Value=serde_json::from_str(include_str!("../test-data/mundane-cycles-ancient-v313.json")).unwrap();
 for case in source["cases"].as_array().unwrap(){
  let params=&case["params"];
  let result=match case["method"].as_str().unwrap(){
   "great_conjunctions"=>great_conjunctions(params),
   "planet_cycles"=>planet_cycles(params),
   "barbault"=>barbault(params),
   other=>panic!("unexpected method {other}"),
  }.unwrap();
  let mut expected=case["expected"].clone();
  if case["method"]=="barbault"{expected["harm"]=json!(1);} // New metadata, unchanged historical values.
  assert_eq!(normalize_numbers(result),normalize_numbers(expected),"{}: {}",case["method"],params);
 }
}
#[test]
fn windows_1981_jupiter_saturn_threepass_and_2020_great_conjunction_goldens(){
 let r=great_conjunctions(&json!({"startYear":1980,"endYear":1982})).unwrap();
 assert_eq!(r["startYear"],1980);
 assert_eq!(r["conjunctions"],json!([
   {"jd":2444605.3918,"year":1980,"month":12,"day":31,
     "hour":21.4024,"lon":189.5,"sign":6},
   {"jd":2444668.296,"year":1981,"month":3,"day":4,
     "hour":19.1033,"lon":188.11,"sign":6},
   {"jd":2444809.6776,"year":1981,"month":7,"day":24,
     "hour":4.2615,"lon":184.93,"sign":6}
 ]),"three exact Windows original retrograde crossing dates");
 let r=great_conjunctions(&json!({"startYear":2019,"endYear":2021})).unwrap();
 assert_eq!(r["conjunctions"],json!([
   {"jd":2459205.2643,"year":2020,"month":12,"day":21,
     "hour":18.3436,"lon":300.49,"sign":10}
 ]));
}
#[test]
fn windows_cross_planet_cycles_including_1993_threepass_and_helio(){
 let r=planet_cycles(&json!({"startYear":1991,"endYear":1995,
   "p1":"Uranus","p2":"Neptune","aspect":0})).unwrap();
 assert_eq!(r["events"],json!([
   {"jd":2449020.8376,"year":1993,"month":2,"day":2,
    "hour":8.1033,"lon":289.56,"sign":9},
   {"jd":2449219.8294,"year":1993,"month":8,"day":20,
    "hour":7.905,"lon":288.8,"sign":9},
   {"jd":2449285.3388,"year":1993,"month":10,"day":24,
    "hour":20.1309,"lon":288.54,"sign":9},
 ]));
 assert_eq!(r["p1"],"Uranus");assert_eq!(r["p2"],"Neptune");
 let r=planet_cycles(&json!({"startYear":2019,"endYear":2021,
   "p1":"Jupiter","p2":"Saturn","aspect":180,"center":"helio"})).unwrap();
 assert_eq!(r["events"],json!([]));
 assert_eq!(r["center"],"helio");
}
#[test]
fn windows_barbault_fiveplanets_2019_2021_extrema_full_source_values(){
 let r=barbault(&json!({"startYear":2019,"endYear":2021,"stepMonths":6})).unwrap();
 assert_eq!(r["maxIndex"],1800.);
 assert_eq!(r["planets"],json!(["Jupiter","Saturn","Uranus","Neptune","Pluto"]));
 assert_eq!(r["points"],json!([
   {"year":2019,"month":1,"index":672.79},
   {"year":2019,"month":7,"index":677.32},
   {"year":2020,"month":1,"index":573.83},
   {"year":2020,"month":7,"index":537.08},
   {"year":2021,"month":1,"index":504.14},
   {"year":2021,"month":7,"index":512.98},
 ]));
 assert_eq!(r["extrema"],json!([
   {"year":2019,"month":7,"index":677.32,"kind":"max"},
   {"year":2021,"month":1,"index":504.14,"kind":"min"},
 ]));
 let r=barbault(&json!({"startYear":2020,"endYear":2020,
   "planets":["Jupiter","Saturn","Uranus"],"stepMonths":1})).unwrap();
 assert_eq!(r["maxIndex"],540.);
 let expected=[232.05,218.34,208.29,201.53,199.82,203.59,
   211.69,220.93,225.89,223.88,215.26,202.74];
 let rows=r["points"].as_array().unwrap();
 for (i,v) in expected.iter().enumerate(){
   assert_eq!(rows[i]["index"],json!(v),"2020 source month {}",i+1);
 }
 assert_eq!(r["extrema"],json!([
   {"year":2020,"month":5,"index":199.82,"kind":"min"},
   {"year":2020,"month":9,"index":225.89,"kind":"max"},
 ]));
}
#[test]
fn windows_solar_lunar_eclipse_duration_and_year_month_influence_rules(){
 let solar=eclipse_detail(&json!({"date":"2024/04/08","time":"18:00:00",
   "zone":"+00:00","eclipseKind":"solar"})).unwrap();
 assert_eq!(solar,json!({"kind":"solar","durationHours":5.16,
   "influence":5.2,"influenceUnit":"年"}));
 let lunar=eclipse_detail(&json!({"date":"2024/03/25","time":"07:00:00",
   "zone":"+00:00","eclipseKind":"lunar"})).unwrap();
 assert_eq!(lunar,json!({"kind":"lunar","durationHours":4.65,
   "influence":4.7,"influenceUnit":"月"}));
}
#[test]
fn cycles_reject_unsupported_center_duplicates_and_invalid_apparent_inputs(){
 assert!(planet_cycles(&json!({"startYear":2020,"endYear":2021,
   "p1":"Venus","p2":"Venus"})).is_err());
 assert!(planet_cycles(&json!({"center":"topo","startYear":2020,
   "endYear":2021})).unwrap_err().contains("gpsLon"));
 assert!(barbault(&json!({"startYear":2020,"endYear":2021,
   "planets":["Saturn","Saturn"]})).is_err());
 assert!(eclipse_detail(&json!({"date":"2024/04/08",
   "eclipseKind":"illegal"})).is_err());
}
