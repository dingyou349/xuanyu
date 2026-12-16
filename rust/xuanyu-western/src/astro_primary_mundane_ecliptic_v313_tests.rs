use serde_json::Value;
use super::mundane_alcabitius_v313_tests::assert_rows;
fn source_cases()->Value {super::geometry_v314_tests::upgraded_fixture("primary-mundane-ecliptic", include_str!("../test-data/primary-mundane-ecliptic-v313.json"))}
fn assert_case(name:&str) {
 let fixture=source_cases();
 let case=fixture["cases"].as_array().unwrap().iter().find(|c|c["name"]==name).unwrap();
 let result=super::compute(&case["params"]).expect(name);
 assert_rows(name,result["pdlist"].as_array().unwrap(),case["rows"].as_array().unwrap());
}
#[test] fn porphyry_default_hangzhou(){assert_case("porphyry-default-hangzhou");}
#[test] fn porphyry_default_sydney(){assert_case("porphyry-default-sydney");}
#[test] fn equal_default_hangzhou(){assert_case("equal-default-hangzhou");}
#[test] fn equal_default_sydney(){assert_case("equal-default-sydney");}
#[test] fn porphyry_sidereal(){assert_case("porphyry-sidereal");}
#[test] fn porphyry_future(){assert_case("porphyry-future");}
#[test] fn porphyry_bce(){assert_case("porphyry-bce");}
#[test] fn porphyry_seconds(){assert_case("porphyry-seconds");}
#[test] fn porphyry_conjunction(){assert_case("porphyry-conjunction");}
#[test] fn porphyry_direct(){assert_case("porphyry-direct");}
#[test] fn porphyry_converse(){assert_case("porphyry-converse");}
#[test] fn porphyry_right(){assert_case("porphyry-right");}
#[test] fn porphyry_left(){assert_case("porphyry-left");}
#[test] fn porphyry_neo(){assert_case("porphyry-neo");}
#[test] fn porphyry_classic(){assert_case("porphyry-classic");}
#[test] fn porphyry_ignore_prom(){assert_case("porphyry-ignore-prom");}
#[test] fn porphyry_ignore_sig(){assert_case("porphyry-ignore-sig");}
#[test] fn porphyry_true_parallax(){assert_case("porphyry-true-parallax");}
#[test] fn porphyry_extra_cusps(){assert_case("porphyry-extra-cusps");}
#[test] fn porphyry_mirrors_terms(){assert_case("porphyry-mirrors-terms");}
#[test] fn porphyry_parallel(){assert_case("porphyry-parallel");}
#[test] fn porphyry_parallel_classic(){assert_case("porphyry-parallel-classic");}
#[test] fn porphyry_rapt(){assert_case("porphyry-rapt");}
#[test] fn porphyry_parallels_options(){assert_case("porphyry-parallels-options");}
#[test] fn porphyry_stars(){assert_case("porphyry-stars");}
#[test] fn porphyry_lots(){assert_case("porphyry-lots");}
#[test] fn porphyry_neo_solar_key(){assert_case("porphyry-neo-solar-key");}
#[test] fn porphyry_core_method(){assert_case("porphyry-core-method");}
#[test] fn porphyry_no_conjunction_mirrors(){assert_case("porphyry-no-conjunction-mirrors");}
#[test] fn equal_sidereal(){assert_case("equal-sidereal");}
#[test] fn equal_future(){assert_case("equal-future");}
#[test] fn equal_bce(){assert_case("equal-bce");}
#[test] fn equal_seconds(){assert_case("equal-seconds");}
#[test] fn equal_conjunction(){assert_case("equal-conjunction");}
#[test] fn equal_direct(){assert_case("equal-direct");}
#[test] fn equal_converse(){assert_case("equal-converse");}
#[test] fn equal_right(){assert_case("equal-right");}
#[test] fn equal_left(){assert_case("equal-left");}
#[test] fn equal_neo(){assert_case("equal-neo");}
#[test] fn equal_classic(){assert_case("equal-classic");}
#[test] fn equal_ignore_prom(){assert_case("equal-ignore-prom");}
#[test] fn equal_ignore_sig(){assert_case("equal-ignore-sig");}
#[test] fn equal_true_parallax(){assert_case("equal-true-parallax");}
#[test] fn equal_extra_cusps(){assert_case("equal-extra-cusps");}
#[test] fn equal_mirrors_terms(){assert_case("equal-mirrors-terms");}
#[test] fn equal_parallel(){assert_case("equal-parallel");}
#[test] fn equal_parallel_classic(){assert_case("equal-parallel-classic");}
#[test] fn equal_rapt(){assert_case("equal-rapt");}
#[test] fn equal_parallels_options(){assert_case("equal-parallels-options");}
#[test] fn equal_stars(){assert_case("equal-stars");}
#[test] fn equal_lots(){assert_case("equal-lots");}
#[test] fn equal_neo_solar_key(){assert_case("equal-neo-solar-key");}
#[test] fn equal_core_method(){assert_case("equal-core-method");}
#[test] fn equal_no_conjunction_mirrors(){assert_case("equal-no-conjunction-mirrors");}
#[test] fn porphyry_neo_direct(){assert_case("porphyry-neo-direct");}
#[test] fn porphyry_neo_converse(){assert_case("porphyry-neo-converse");}
#[test] fn porphyry_neo_parallels(){assert_case("porphyry-neo-parallels");}
#[test] fn porphyry_neo_long(){assert_case("porphyry-neo-long");}
#[test] fn equal_neo_direct(){assert_case("equal-neo-direct");}
#[test] fn equal_neo_converse(){assert_case("equal-neo-converse");}
#[test] fn equal_neo_parallels(){assert_case("equal-neo-parallels");}
#[test] fn equal_neo_long(){assert_case("equal-neo-long");}

#[test]
fn selected_ecliptic_event_markers_use_source_sky_pool() {
 let fixture=source_cases();
 for name in ["porphyry-default-hangzhou","equal-default-hangzhou",
              "porphyry-true-parallax","equal-true-parallax",
              "porphyry-neo","equal-neo"] {
  let case=fixture["cases"].as_array().unwrap().iter().find(|c|c["name"]==name).unwrap();
  let row=case["rows"].as_array().unwrap().iter().find(|r|
   r[2]=="N_North Node_0" && case["points"][r[1].as_str().unwrap()].is_object()).unwrap();
  let mut q=case["params"].clone();
  q["eventArc"]=row[0].clone(); q["eventDate"]=row[4].clone();
  q["eventPromittorId"]=row[1].clone(); q["eventSignificatorId"]=row[2].clone();
  q["eventCategory"]=row[3].clone(); q["spherePointIds"]=serde_json::json!([row[1],row[2]]);
  let got=crate::astro_primary_event_chart::compute(&q).unwrap();
  for (id,role) in [(row[1].as_str().unwrap(),"promittor"),(row[2].as_str().unwrap(),"significator")] {
   let marker=got["eventPoints"].as_array().unwrap().iter().find(|p|p["id"]==id && p["role"]==role).unwrap();
   let pool=got["sourcePoints"].as_array().unwrap().iter().find(|p|p["id"]==id).unwrap();
   for field in ["lon","lat","ra","decl","raZ","declZ"] {
    let expected=case["points"][id][field].as_f64().unwrap();
    assert!((marker["natal"][field].as_f64().unwrap()-expected).abs()<1e-7,"{name} {id} marker {field}");
    assert!((pool[field].as_f64().unwrap()-expected).abs()<1e-7,"{name} {id} pool {field}");
   }
  }
 }
}
