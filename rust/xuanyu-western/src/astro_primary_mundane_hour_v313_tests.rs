use serde_json::Value;
use super::mundane_alcabitius_v313_tests::assert_rows;
fn source_cases()->Value {super::geometry_v314_tests::upgraded_fixture("primary-mundane-hour", include_str!("../test-data/primary-mundane-hour-v313.json"))}
fn assert_case(name:&str) {
 let fixture=source_cases();
 let case=fixture["cases"].as_array().unwrap().iter().find(|c|c["name"]==name).unwrap();
 let result=super::compute(&case["params"]).expect(name);
 assert_rows(name,result["pdlist"].as_array().unwrap(),case["rows"].as_array().unwrap());
}
#[test] fn meridian_default_hangzhou(){assert_case("meridian-default-hangzhou");}
#[test] fn meridian_default_sydney(){assert_case("meridian-default-sydney");}
#[test] fn equal_hour_default_hangzhou(){assert_case("equal_hour_circle-default-hangzhou");}
#[test] fn equal_hour_default_sydney(){assert_case("equal_hour_circle-default-sydney");}
#[test] fn meridian_sidereal(){assert_case("meridian-sidereal");}
#[test] fn meridian_future(){assert_case("meridian-future");}
#[test] fn meridian_bce(){assert_case("meridian-bce");}
#[test] fn meridian_seconds(){assert_case("meridian-seconds");}
#[test] fn meridian_conjunction(){assert_case("meridian-conjunction");}
#[test] fn meridian_direct(){assert_case("meridian-direct");}
#[test] fn meridian_converse(){assert_case("meridian-converse");}
#[test] fn meridian_right(){assert_case("meridian-right");}
#[test] fn meridian_left(){assert_case("meridian-left");}
#[test] fn meridian_neo(){assert_case("meridian-neo");}
#[test] fn meridian_classic(){assert_case("meridian-classic");}
#[test] fn meridian_ignore_prom(){assert_case("meridian-ignore-prom");}
#[test] fn meridian_ignore_sig(){assert_case("meridian-ignore-sig");}
#[test] fn meridian_true_parallax(){assert_case("meridian-true-parallax");}
#[test] fn meridian_extra_cusps(){assert_case("meridian-extra-cusps");}
#[test] fn meridian_mirrors_terms(){assert_case("meridian-mirrors-terms");}
#[test] fn meridian_parallel(){assert_case("meridian-parallel");}
#[test] fn meridian_parallel_classic(){assert_case("meridian-parallel-classic");}
#[test] fn meridian_rapt(){assert_case("meridian-rapt");}
#[test] fn meridian_parallels_options(){assert_case("meridian-parallels-options");}
#[test] fn meridian_stars(){assert_case("meridian-stars");}
#[test] fn meridian_lots(){assert_case("meridian-lots");}
#[test] fn meridian_neo_solar_key(){assert_case("meridian-neo-solar-key");}
#[test] fn meridian_core_method(){assert_case("meridian-core-method");}
#[test] fn meridian_no_conjunction_mirrors(){assert_case("meridian-no-conjunction-mirrors");}
#[test] fn equal_hour_circle_sidereal(){assert_case("equal_hour_circle-sidereal");}
#[test] fn equal_hour_circle_future(){assert_case("equal_hour_circle-future");}
#[test] fn equal_hour_circle_bce(){assert_case("equal_hour_circle-bce");}
#[test] fn equal_hour_circle_seconds(){assert_case("equal_hour_circle-seconds");}
#[test] fn equal_hour_circle_conjunction(){assert_case("equal_hour_circle-conjunction");}
#[test] fn equal_hour_circle_direct(){assert_case("equal_hour_circle-direct");}
#[test] fn equal_hour_circle_converse(){assert_case("equal_hour_circle-converse");}
#[test] fn equal_hour_circle_right(){assert_case("equal_hour_circle-right");}
#[test] fn equal_hour_circle_left(){assert_case("equal_hour_circle-left");}
#[test] fn equal_hour_circle_neo(){assert_case("equal_hour_circle-neo");}
#[test] fn equal_hour_circle_classic(){assert_case("equal_hour_circle-classic");}
#[test] fn equal_hour_circle_ignore_prom(){assert_case("equal_hour_circle-ignore-prom");}
#[test] fn equal_hour_circle_ignore_sig(){assert_case("equal_hour_circle-ignore-sig");}
#[test] fn equal_hour_circle_true_parallax(){assert_case("equal_hour_circle-true-parallax");}
#[test] fn equal_hour_circle_extra_cusps(){assert_case("equal_hour_circle-extra-cusps");}
#[test] fn equal_hour_circle_mirrors_terms(){assert_case("equal_hour_circle-mirrors-terms");}
#[test] fn equal_hour_circle_parallel(){assert_case("equal_hour_circle-parallel");}
#[test] fn equal_hour_circle_parallel_classic(){assert_case("equal_hour_circle-parallel-classic");}
#[test] fn equal_hour_circle_rapt(){assert_case("equal_hour_circle-rapt");}
#[test] fn equal_hour_circle_parallels_options(){assert_case("equal_hour_circle-parallels-options");}
#[test] fn equal_hour_circle_stars(){assert_case("equal_hour_circle-stars");}
#[test] fn equal_hour_circle_lots(){assert_case("equal_hour_circle-lots");}
#[test] fn equal_hour_circle_neo_solar_key(){assert_case("equal_hour_circle-neo-solar-key");}
#[test] fn equal_hour_circle_core_method(){assert_case("equal_hour_circle-core-method");}
#[test] fn equal_hour_circle_no_conjunction_mirrors(){assert_case("equal_hour_circle-no-conjunction-mirrors");}
#[test] fn meridian_neo_direct(){assert_case("meridian-neo-direct");}
#[test] fn meridian_neo_converse(){assert_case("meridian-neo-converse");}
#[test] fn meridian_neo_parallels(){assert_case("meridian-neo-parallels");}
#[test] fn meridian_neo_long(){assert_case("meridian-neo-long");}
#[test] fn equal_hour_circle_neo_direct(){assert_case("equal_hour_circle-neo-direct");}
#[test] fn equal_hour_circle_neo_converse(){assert_case("equal_hour_circle-neo-converse");}
#[test] fn equal_hour_circle_neo_parallels(){assert_case("equal_hour_circle-neo-parallels");}
#[test] fn equal_hour_circle_neo_long(){assert_case("equal_hour_circle-neo-long");}

#[test]
fn selected_hour_event_markers_use_source_sky_pool() {
 let fixture=source_cases();
 for name in ["meridian-default-hangzhou","equal_hour_circle-default-hangzhou",
              "meridian-true-parallax","equal_hour_circle-true-parallax",
              "meridian-neo","equal_hour_circle-neo"] {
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
