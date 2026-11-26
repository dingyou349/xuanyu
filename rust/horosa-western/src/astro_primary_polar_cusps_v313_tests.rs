//! Independent 3.13 polar-safe cusp and event outputs.
use serde_json::{json,Value};

fn cases()->Value {
 serde_json::from_str(include_str!("../test-data/primary-polar-cusps-v313.json")).unwrap()
}

#[test]
fn polar_cusps_feed_source_direction_rows() {
 let fixture=cases();
 for case in fixture["cases"].as_array().unwrap() {
  let name=case["name"].as_str().unwrap();
  let got=super::compute(&case["params"]).expect(name);
  let key=|r:&Value|format!("{}|{}|{}",r[1],r[2],r[3]);
  let expected=case["rows"].as_array().unwrap();
  let actual=got["pdlist"].as_array().unwrap();
  let want_keys:std::collections::HashSet<_>=expected.iter().map(key).collect();
  let got_keys:std::collections::HashSet<_>=actual.iter().map(key).collect();
  if want_keys!=got_keys {
   eprintln!("{name}: missing={:?}; unexpected={:?}",
    want_keys.difference(&got_keys).collect::<Vec<_>>(),got_keys.difference(&want_keys).collect::<Vec<_>>());
  }
  super::mundane_alcabitius_v313_tests::assert_rows(name,
   actual,expected);
 }
}

#[test]
fn polar_cusps_feed_source_sky_points() {
 let fixture=cases();
 for case in fixture["cases"].as_array().unwrap() {
  let name=case["name"].as_str().unwrap();
  let got=crate::astro_primary_sky_geometry::compute(&case["params"]).expect(name);
  for (id,want) in case["points"].as_object().unwrap() {
   let point=&got["points"][id];
   for field in ["lon","lat","ra","decl","raZ","declZ"] {
    let a=point[field].as_f64().unwrap_or_else(||panic!("{name} missing {id}.{field}"));
    let b=want[field].as_f64().unwrap();
    assert!((a-b).abs()<1e-7,"{name} {id}.{field}: {a} != {b}");
   }
  }
 }
}

#[test]
fn polar_cusps_feed_selected_event_markers() {
 let fixture=cases();
 for case in fixture["cases"].as_array().unwrap() {
  let name=case["name"].as_str().unwrap();
  let points=case["points"].as_object().unwrap();
  let row=case["rows"].as_array().unwrap().iter().find(|row|
   points.contains_key(row[1].as_str().unwrap()) || points.contains_key(row[2].as_str().unwrap())
  ).unwrap();
  let mut q=case["params"].clone();
  q["eventArc"]=row[0].clone();q["eventDate"]=row[4].clone();
  q["eventPromittorId"]=row[1].clone();q["eventSignificatorId"]=row[2].clone();
  q["eventCategory"]=row[3].clone();q["spherePointIds"]=json!([row[1],row[2]]);
  let got=crate::astro_primary_event_chart::compute(&q).expect(name);
  for (id,role) in [(row[1].as_str().unwrap(),"promittor"),(row[2].as_str().unwrap(),"significator")] {
   let Some(want)=points.get(id) else {continue};
   let marker=got["eventPoints"].as_array().unwrap().iter()
    .find(|m|m["id"]==id&&m["role"]==role).unwrap();
   for field in ["lon","lat","ra","decl","raZ","declZ"] {
    let a=marker["natal"][field].as_f64().unwrap();let b=want[field].as_f64().unwrap();
    assert!((a-b).abs()<1e-7,"{name} {id}.{field}: {a} != {b}");
   }
  }
 }
}

#[test]
fn polar_cusps_feed_release_selection() {
 let fixture=cases();
 for case in fixture["releases"].as_array().unwrap() {
  let name=case["name"].as_str().unwrap();
  let got=super::compute(&case["params"]).expect(name);
  super::mundane_alcabitius_v313_tests::assert_rows(name,
   got["pdlist"].as_array().unwrap(),case["rows"].as_array().unwrap());
 }
}
